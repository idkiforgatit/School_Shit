"use client";

import type { LocalAudioTrack, RemoteTrack, Room } from "livekit-client";
import { useEffect, useRef, useState } from "react";

type Speaker = { name: string; muted: boolean; talking: boolean };
type Call = {
  status: "connecting" | "connected" | "reconnecting" | "offline" | "unconfigured" | "left";
  blocked: boolean;
  muted: boolean;
  talking: boolean;
  peers: Speaker[];
};

const initial: Call = { status: "connecting", blocked: false, muted: true, talking: false, peers: [] };

function studyRoom() {
  const url = new URL(window.location.href);
  const invite = new URLSearchParams(url.hash.slice(1)).get("voice");
  if (invite) return invite;
  const id = crypto.randomUUID();
  url.hash = "voice=" + id;
  window.history.replaceState(window.history.state, "", url);
  return id;
}

// One connection per Campus, even when the Three.js scene is replaced.
export function useVoice() {
  const stop = useRef<() => void>(() => {});
  const current = useRef<Room | null>(null);
  const [call, setCall] = useState(initial);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let disposed = false;
    let room: Room | undefined;
    const controller = new AbortController();
    const audio = new Map<RemoteTrack, HTMLMediaElement>();
    function detach(track: RemoteTrack) {
      const element = audio.get(track);
      if (!element) return;
      track.detach(element);
      element.remove();
      audio.delete(track);
    }
    function close(status?: Call["status"]) {
      if (disposed) return;
      disposed = true;
      controller.abort();
      current.current = null;
      audio.forEach((_, track) => detach(track));
      if (room) {
        room.removeAllListeners();
        void room.disconnect();
      }
      if (status) {
        setCall({ ...initial, status });
        setNotice("");
        setBusy(false);
      }
    }
    async function connect() {
      const response = await fetch("/api/voice", {
        method: "POST",
        headers: { "x-study-room": studyRoom() },
        signal: controller.signal,
      });
      if (!response.ok) return close(response.status === 503 ? "unconfigured" : "offline");
      const [{ url, token }, { Room, RoomEvent, Track, ConnectionState }] = await Promise.all([
        response.json(), import("livekit-client"),
      ]);
      if (disposed) return;
      const session = new Room({ publishDefaults: { stopMicTrackOnMute: true } });
      room = session;
      current.current = session;
      function sync() {
        if (disposed) return;
        const me = session.localParticipant;
        setCall({
          status: session.state === ConnectionState.Connected ? "connected"
            : session.state === ConnectionState.Connecting ? "connecting" : "reconnecting",
          muted: !me.isMicrophoneEnabled,
          talking: me.isSpeaking && me.isMicrophoneEnabled,
          blocked: !session.canPlaybackAudio,
          peers: Array.from(session.remoteParticipants.values(), (p) => ({
            name: p.name || "Student", muted: !p.isMicrophoneEnabled, talking: p.isMicrophoneEnabled && p.isSpeaking,
          })),
        });
      }
      session
        .on(RoomEvent.TrackSubscribed, (track) => {
          if (track.kind !== Track.Kind.Audio || audio.has(track)) return;
          const element = track.attach();
          audio.set(track, element);
          document.body.appendChild(element);
          sync();
        })
        .on(RoomEvent.TrackUnsubscribed, (track) => { detach(track); sync(); })
        .on(RoomEvent.TrackUnpublished, sync)
        .on(RoomEvent.ConnectionStateChanged, sync)
        .on(RoomEvent.AudioPlaybackStatusChanged, sync)
        .on(RoomEvent.ParticipantConnected, sync)
        .on(RoomEvent.ParticipantDisconnected, sync)
        .on(RoomEvent.ActiveSpeakersChanged, sync)
        .on(RoomEvent.TrackMuted, sync)
        .on(RoomEvent.TrackUnmuted, sync)
        .on(RoomEvent.LocalTrackPublished, sync)
        .on(RoomEvent.LocalTrackUnpublished, sync)
        .on(RoomEvent.Disconnected, () => close("offline"));
      if (url === "ws://127.0.0.1:7880") {
        // LiveKit 1.14 advertises its TLS proxy on port 443. Here the browser and
        // relay share loopback, so connect directly using LiveKit's own
        // short-lived credentials. Recheck this SDK hook on client upgrades.
        session.engine.client.on("joined", (join) => {
          join.iceServers = join.iceServers.filter((server) =>
            server.urls.includes("turns:127.0.0.1:443?transport=tcp"),
          );
          for (const server of join.iceServers) {
            server.urls = ["turn:127.0.0.1:7881?transport=tcp"];
          }
        });
      }
      await session.connect(url, token);
      sync();
    }

    function changeInvite() {
      close("connecting");
      setAttempt((n) => n + 1);
    }
    const leave = () => close("left");
    stop.current = leave;
    window.addEventListener("hashchange", changeInvite);
    window.addEventListener("pagehide", leave);
    void connect().catch(() => close("offline"));
    return () => {
      window.removeEventListener("hashchange", changeInvite);
      window.removeEventListener("pagehide", leave);
      close();
    };
  }, [attempt]);

  async function toggle() {
    const session = current.current;
    if (!session || call.status !== "connected" || busy) return;
    setBusy(true);
    setNotice("");
    let pending: LocalAudioTrack | undefined;
    try {
      const me = session.localParticipant;
      const { createLocalAudioTrack, Track } = await import("livekit-client");
      if (current.current !== session) return;
      const mic = me.getTrackPublication(Track.Source.Microphone)?.track;
      if (mic) {
        await me.setMicrophoneEnabled(!me.isMicrophoneEnabled);
        if (current.current !== session) mic.stop();
      } else {
        // Wait for permission before announcing a publication to other participants.
        pending = await createLocalAudioTrack({ echoCancellation: true, noiseSuppression: true });
        if (current.current !== session) return;
        await me.publishTrack(pending, { source: Track.Source.Microphone });
        if (current.current !== session) return;
        pending = undefined;
      }
      if (current.current === session) setCall((prev) => ({ ...prev, muted: !me.isMicrophoneEnabled }));
    } catch {
      if (current.current === session) {
        if (session.localParticipant.isMicrophoneEnabled) stop.current();
        else setNotice("Check microphone access and try again.");
      }
    } finally {
      pending?.stop();
      if (current.current === session) setBusy(false);
    }
  }

  return {
    ...call, busy, notice, toggle,
    leave: () => stop.current(),
    join: () => { setCall(initial); setAttempt((n) => n + 1); },
    listen: async () => {
      setNotice("");
      try { await current.current?.startAudio(); }
      catch { setNotice("Allow sound in your browser."); }
    },
  };
}

export type Voice = ReturnType<typeof useVoice>;
