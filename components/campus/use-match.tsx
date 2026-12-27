"use client";
// Calling a friend to a game for two, and starting it on both screens. The rules are in match.ts, duel.ts and hockey.ts.

import { type ReactNode, type RefObject, useEffect, useEffectEvent, useRef, useState } from "react";
import { type Call, isOn } from "./calls";
import { ACT, type Match, READY } from "./match";
import type { Look } from "./people";
import type { Question } from "./questions";
import { type Poster, type Quiz, Sheet } from "./quiz-panel";
import { readQuestions, writeQuestions } from "./race";
import { t } from "./say";
import { Lobby, useHost, useInvite } from "./together";
import { Slab, useKey } from "./ui";
import type { Together } from "./use-friends";
import { useCover } from "./use-room";
import type { Me } from "./wardrobe";
import type { World } from "./world";

const MOST = 20; // questions: they come again after that
let begunLast = ""; // whoever leaves a game and opens the table again isn't in it once more

/** Who you play against, and since when. The name stays when they leave. */
export type Rival = { name: string; look: Look; start: number };

export function useMatch(kind: "planes" | "hockey", { world, together, quiz, me, onStart }: { world: RefObject<World | null>; together: Together; quiz: Quiz; me: Me; onStart: (match: Match, next: () => Question, rival: Rival) => void }) {
  const call = together.calls[kind];
  const { you, say, now, last, mates, name } = together;
  const { mine, lobby, other, note } = useHost(call, together);
  const { invite, note: sent } = useInvite();
  const alone = !mates.length;

  /** Calls a friend. Both get the same questions. */
  function challenge() {
    const round = quiz.round(() => {});
    say({ kind, text: writeQuestions(Array.from({ length: MOST }, round.next)) });
  }
  const join = () => {
    if (call) say({ kind: "in", of: call.id });
  };

  const begin = useEffectEvent((call: Call) => {
    const id = call.id;
    if (begunLast === `${id} ${call.begun!.at}`) return;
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
        return there && Math.abs(there.race) === id ? there : undefined;
      },
      say: (...n) => say({ kind: "act", of: id, n }),
    };
    begunLast = `${id} ${call.begun!.at}`;
    onStart(match, () => questions[i++ % questions.length], { name: name(foe), look: them.look, start });
  });
  const begun = mine && call?.begun ? call : undefined;
  useEffect(() => {
    if (!begun) return;
    const timer = setTimeout(() => begin(begun));
    return () => clearTimeout(timer);
  }, [begun]);

  return {
    alone,
    /** On to a game, or to get somebody for it, and what the button for that says. `other` waits for you to join. */
    go: other ? join : alone ? invite : challenge,
    label: other ? t`Join ${other}` : alone ? t("Invite a friend") : t("Play a friend"),
    other,
    /** What came of it. */
    note: alone ? sent : note,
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

/** Before a game for two. It takes a friend who is here. */
export function Choose({ world, quiz, duo, title, children, ...poster }: Poster & { world: RefObject<World | null>; quiz: Quiz; duo: ReturnType<typeof useMatch>; title: [label: string, big: string]; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  useKey("KeyE", (down) => void (down && duo.go()));
  return (
    <Sheet ref={panel} label={title[0]} title={title[1]} {...poster} quiz={quiz} actions={<Slab size="l" tone={poster.tone === "blue" ? "marigold" : "tomato"} letter="E" onClick={duo.go}>{duo.label}</Slab>}>
      <p className="text-title-3-medium">{children}</p>
      <p role="status" className="text-title-3-semibold empty:hidden">{duo.note || (duo.alone ? t("It takes two, and you're the only one here.") : "")}</p>
    </Sheet>
  );
}
