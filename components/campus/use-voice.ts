"use client";

import { useEffect, useState } from "react";
import { FRIENDS } from "./people";

/** Everyone who can talk: "You", then the friends. */
export const VOICES = ["You", ...FRIENDS.map((f) => f.name)];

/**
 * Who is talking and who is muted. The whole app reads voice from here and nowhere else.
 * Sample behaviour for now: put the real voice chat in here, return the same three things, and
 * the mic button, the faces and the name tags all follow.
 */
export function useVoice() {
  const [muted, setMuted] = useState(false);
  const [talking, setTalking] = useState("Maya");

  useEffect(() => {
    const wait = muted && talking === "You" ? 0 : 2000 + Math.random() * 2000;
    const timer = setTimeout(() => {
      const others = VOICES.filter((name) => name !== talking && !(muted && name === "You"));
      setTalking(others[Math.floor(Math.random() * others.length)]);
    }, wait);
    return () => clearTimeout(timer);
  }, [talking, muted]);

  return { muted, toggleMute: () => setMuted((m) => !m), talking };
}
export type Voice = ReturnType<typeof useVoice>;
