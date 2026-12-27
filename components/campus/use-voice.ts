"use client";
// Voice chat over the line to your friends (friends.ts): no other server. You hear who is near you, or only your group: see near.ts and meet.ts.

import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { numberOf } from "./calls";
import type { Friends } from "./friends";
import { loudness } from "./near";
import { t } from "./say";
import { openSoundLine, type SoundLine } from "./sound-line";
import type { World } from "./world";

type Call = { status: "left" | "connecting" | "connected" | "offline"; /** The browser wants a tap before it plays anything. */ blocked: boolean; muted: boolean; talking: boolean };
const LEFT: Call = { status: "left", blocked: false, muted: true, talking: false };
const PATIENCE = 6000; // ms without a line until we say that it doesn't work

export function useVoice(net: RefObject<Friends | null>, world: RefObject<World | null>) {
  const [call, setCall] = useState(LEFT);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [hushed, setHushed] = useState<number[]>([]); // who you don't want to hear
  const sound = useRef<SoundLine>(null);
  const joined = useRef(0); // which time you joined, 0 is not now
  const quiet = useRef(hushed);
  useEffect(() => void (quiet.current = hushed), [hushed]);
  const change = useCallback((next: Partial<Call>) => setCall((was) => (Object.entries(next).some(([k, v]) => was[k as keyof Call] !== v) ? { ...was, ...next } : was)), []);

  const leave = useCallback(() => {
    joined.current = 0;
    sound.current?.close();
    sound.current = null;
    setCall(LEFT);
    setBusy(false);
    setNotice("");
  }, []);

  const listen = useCallback(async (on: boolean) => {
    const line = sound.current;
    if (!line) return;
    setBusy(true);
    setNotice("");
    try {
      await line.listen(on);
      if (sound.current === line) change({ muted: !on });
    } catch {
      if (sound.current !== line) return;
      change({ muted: true });
      setNotice(t("Your microphone is blocked. Allow it in the browser."));
    } finally {
      if (sound.current === line) setBusy(false);
    }
  }, [change]);

  /** Call it from a tap. Your microphone is on once the browser has asked you. */
  const join = useCallback(async () => {
    if (joined.current) return;
    const mine = (joined.current = performance.now());
    setNotice("");
    setCall({ ...LEFT, status: "connecting" });
    try {
      const line = await openSoundLine((packet) => net.current?.speak(packet), {
        talking: (talking) => change({ talking }),
        lost: () => change({ muted: true }),
      });
      if (joined.current !== mine) return line.close();
      sound.current = line;
      await listen(true);
    } catch {
      if (joined.current !== mine) return;
      leave();
      setNotice(t("Voice doesn't work in this browser."));
    }
  }, [net, change, listen, leave]);

  const inCall = call.status !== "left";
  useEffect(() => {
    if (!inCall) return;
    let since = performance.now();
    const look = () => {
      const [friends, line] = [net.current, sound.current];
      if (friends?.live) since = performance.now();
      if (!line) return;
      change({ blocked: line.blocked, status: friends?.live ? "connected" : performance.now() - since > PATIENCE ? "offline" : "connecting" });
      if (!friends) return;
      friends.onVoice = line.hear;
      friends.onAlone = () => void (sound.current && listen(false).then(() => setNotice(t("Your group is over, so your microphone is off."))));
      if (friends.guests.length && friends.live) line.link(friends.room, friends.key);
      else if (!friends.guests.length) line.link();
      line.keep(friends.guests.map((g) => g.id));
      // Without a connection nobody is here, and then they come back
      if (friends.guests.length) setHushed((was) => (was.every((id) => friends.guests.some((g) => g.id === id)) ? was : was.filter((id) => friends.guests.some((g) => g.id === id))));
      for (const { id, group } of friends.guests) {
        const at = friends.last(id);
        const together = Boolean(friends.group) && group === friends.group;
        const head = together ? undefined : world.current?.head(numberOf(id, friends.you));
        const side = head?.shown ? Math.max(-0.7, Math.min(0.7, (head.x / innerWidth - 0.5) * 1.4)) : 0;
        line.place(id, !at || quiet.current.includes(id) ? 0 : together ? 1 : loudness(friends.mine, at), side);
      }
    };
    const timer = setInterval(look, 100);
    // A phone stops the sound while you are in another app
    const wake = () => void (document.hidden || sound.current?.wake());
    document.addEventListener("visibilitychange", wake);
    addEventListener("pointerdown", wake);
    addEventListener("pagehide", leave);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", wake);
      removeEventListener("pointerdown", wake);
      removeEventListener("pagehide", leave);
    };
  }, [inCall, net, world, change, leave, listen]);
  useEffect(() => leave, [leave]);

  return {
    ...call, busy, notice, hushed, join, leave,
    toggle: () => listen(call.muted),
    wake: () => void sound.current?.wake(),
    /** Whether you hear somebody at all. Only for you. */
    hush: (id: number) => setHushed((was) => (was.includes(id) ? was.filter((o) => o !== id) : [...was, id])),
  };
}

export type Voice = ReturnType<typeof useVoice>;
