"use client";
// Calling a friend to a game for two, and starting it on both screens. The rules are in match.ts, duel.ts and hockey.ts.

import { type RefObject, useEffect, useEffectEvent, useState } from "react";
import { type Call, isOn } from "./calls";
import { ACT, type Match, READY } from "./match";
import { FRIENDS, type Look, RIVAL } from "./people";
import type { Question } from "./questions";
import type { Quiz } from "./quiz-panel";
import { readQuestions, writeQuestions } from "./race";
import { t } from "./say";
import { Lobby, useHost } from "./together";
import { Slab, type Tone } from "./ui";
import type { Together } from "./use-friends";
import type { Me } from "./wardrobe";
import type { World } from "./world";

const MOST = 20; // questions: they come again after that

/** Who you play against, and since when. The name stays when they leave. */
export type Rival = { name: string; look: Look; start: number };

export function useMatch(kind: "planes" | "hockey", { world, together, quiz, me, onStart }: { world: RefObject<World | null>; together: Together; quiz: Quiz; me: Me; onStart: (match: Match, next: () => Question, rival: Rival) => void }) {
  const call = together.calls[kind];
  const { you, say, now, last, mates, name } = together;
  const { mine, lobby, other } = useHost(call, together);
  const [asked, setAsked] = useState<number>(); // the call you know has come to nothing

  /** Calls a friend. Both get the same questions. */
  function challenge() {
    const round = quiz.round(() => {});
    setAsked(undefined);
    say({ kind, text: writeQuestions(Array.from({ length: MOST }, round.next)) });
  }
  const join = () => {
    if (call) say({ kind: "in", of: call.id });
  };

  const begin = useEffectEvent((call: Call) => {
    const id = call.id;
    const foe = call.joined.find((one) => one !== you);
    const them = mates.find((m) => m.id === foe);
    const questions = readQuestions(call.text);
    if (foe === undefined || now() > call.begun!.at + READY + 3000) return;
    if (!questions || !them) return say({ kind: "act", of: id, n: [ACT.quit] });
    let i = 0;
    const start = call.begun!.at + READY;
    const match: Match = {
      id, foe, start, now, side: call.by === you ? 0 : 1,
      last() {
        const there = last(foe);
        return there?.race === id ? there : undefined;
      },
      say: (...n) => say({ kind: "act", of: id, n }),
    };
    onStart(match, () => questions[i++ % questions.length], { name: name(foe), look: them.look, start });
  });
  const begun = mine && call?.begun ? call : undefined;
  useEffect(() => {
    if (!begun) return;
    const timer = setTimeout(() => begin(begun));
    return () => clearTimeout(timer);
  }, [begun]);

  const off = call?.off && call.by === you && call.id !== asked;
  return {
    challenge,
    join,
    /** Who waits for you to join. */
    other,
    /** Somebody real is here. */
    friends: mates.some((m) => m.id > 0),
    /** Nobody came. */
    note: off ? t("Nobody could play just now.") : "",
    /** You play the computer instead. */
    forget: () => setAsked(call?.id),
    waiting: call && (lobby || (begun && isOn(call, now()))) ? <Lobby world={world} call={call} who={call.joined} together={together} me={me} /> : null,
  };
}

/** Three, two, one. */
export function Countdown({ start, now }: { start: number; now: () => number }) {
  const [left, setLeft] = useState(9);
  useEffect(() => {
    const look = () => setLeft(Math.ceil((start - now()) / 1000));
    look();
    const timer = setInterval(look, 100);
    return () => clearInterval(timer);
  }, [start, now]);
  if (left < 1) return null;
  return (
    <p role="status" className="hud on-scene pointer-events-none absolute inset-x-4 top-1/3 text-center">
      <span className="shout shout-xl">{left < 4 ? left : t("Ready?")}</span>
    </p>
  );
}

/** Who to play: a friend when there is one, or the computer. */
export function Against({ duo: { other, friends, join, challenge }, tone, alone, onGo }: { duo: ReturnType<typeof useMatch>; tone: Tone; /** What it says when you play the computer. */ alone: string; onGo: () => void }) {
  if (!other && !friends) return <Slab size="l" tone={tone} letter="E" onClick={onGo}>{alone}</Slab>;
  return (
    <>
      <Slab size="l" tone={tone} letter="E" onClick={other ? join : challenge} className="flex-auto!">{other ? t`Join ${other}` : t("Play a friend")}</Slab>
      <Slab size="l" tone="ink" aria-label={t`Play ${t(FRIENDS[RIVAL].name)}`} onClick={onGo} className="flex-none!">{t(FRIENDS[RIVAL].name)}</Slab>
    </>
  );
}
