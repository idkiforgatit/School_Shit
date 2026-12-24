"use client";

import type { LocalAudioTrack, RemoteTrack, Room } from "livekit-client";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { Area } from "./plan";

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

// Each invite has one independent LiveKit room per area on the floor plan.
export function useVoice(area: Area | null) {
  const stop = useRef<() => void>(() => {});
  const current = useRef<Room | null>(null);
  const speakingInvite = useRef<string | null>(null);
  const [call, setCall] = useState(initial);
  const [attempt, setAttempt] = useState<number | null>(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const microphone = useCallback(async (session: Room, invite: string, enabled: boolean) => {
    if (!enabled) speakingInvite.current = null;
    setBusy(true);
    setNotice("");
    let pending: LocalAudioTrack | undefined;
    try {
      const me = session.localParticipant;
      const { createLocalAudioTrack, Track } = await import("livekit-client");
      if (current.current !== session) return;
      const mic = me.getTrackPublication(Track.Source.Microphone)?.track;
      if (mic) {
        await me.setMicrophoneEnabled(enabled);
        if (current.current !== session) mic.stop();
      } else if (enabled) {
        // A permission prompt may outlive a room. Never publish into an old session.
        pending = await createLocalAudioTrack({ echoCancellation: true, noiseSuppression: true });
        if (current.current !== session) return;
        await me.publishTrack(pending, { source: Track.Source.Microphone });
        if (current.current !== session) return;
        pending = undefined;
      }
      if (current.current === session) {
        speakingInvite.current = me.isMicrophoneEnabled ? invite : null;
        setCall((prev) => ({ ...prev, muted: !me.isMicrophoneEnabled }));
      }
    } catch {
      if (current.current === session) {
        speakingInvite.current = null;
        if (session.localParticipant.isMicrophoneEnabled) stop.current();
        else setNotice("Check microphone access and try again.");
      }
    } finally {
      pending?.stop();
      if (current.current === session) setBusy(false);
    }
  }, []);

  // Shut down the previous room before painting the new one. Leaving voice
  // altogether persists across walks, lessons and changes to the invite.
  useLayoutEffect(() => {
    if (!area || attempt === null) return;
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
        for (const { track } of room.localParticipant.audioTrackPublications.values()) track?.stop();
        void room.disconnect();
      }
      if (status) {
        speakingInvite.current = null;
        setCall({ ...initial, status });
        setNotice("");
        setBusy(false);
      }
    }
    async function connect(location: Area) {
      // Strict Mode or a rapid room change can cancel this setup immediately.
      await Promise.resolve();
      if (disposed) return;
      setCall(initial);
      setBusy(false);
      setNotice("");
      const invite = studyRoom();
      const response = await fetch("/api/voice", {
        method: "POST",
        headers: { "x-study-room": invite, "x-study-area": location },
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
      if (disposed) return;
      sync();
      if (speakingInvite.current === invite) await microphone(session, invite, true);
    }

    function changeInvite() {
      close("connecting");
      setAttempt((n) => n === null ? null : n + 1);
    }
    const leave = () => {
      close("left");
      setAttempt(null);
    };
    stop.current = leave;
    window.addEventListener("hashchange", changeInvite);
    window.addEventListener("pagehide", leave);
    void connect(area).catch(() => close("offline"));
    return () => {
      window.removeEventListener("hashchange", changeInvite);
      window.removeEventListener("pagehide", leave);
      close();
    };
  }, [area, attempt, microphone]);

  async function toggle() {
    const session = current.current;
    if (!session || call.status !== "connected" || busy) return;
    await microphone(session, studyRoom(), !session.localParticipant.isMicrophoneEnabled);
  }

  return {
    ...call, area, busy, notice, toggle,
    leave: () => stop.current(),
    join: () => { setCall(initial); setAttempt((n) => (n ?? 0) + 1); },
    listen: async () => {
      setNotice("");
      try { await current.current?.startAudio(); }
      catch { setNotice("Allow sound in your browser."); }
    },
  };
}

export type Voice = ReturnType<typeof useVoice>;
