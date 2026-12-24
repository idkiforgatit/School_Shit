"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import { Kbd } from "@/components/base/kbd/kbd";
import { cx } from "@/utils/cx";
import type { Question } from "./questions";
import { Ended, Explained, type Quiz, Sheet, Topics, type Tried, useQuiz } from "./quiz-panel";
import { GATES, type News } from "./rail";
import { TouchButton, useKey } from "./ui";
import { useCover } from "./use-room";
import type { World } from "./world";

type WorldRef = RefObject<World | null>;
/** How the ride stands. `read` is what you got wrong and may read about now. */
type State = { quiet: boolean; question?: Question; read?: { question: Question; hint: string }; asked: number; say: string; good: boolean; tried: Tried[]; /** It is over, but you still see how. */ ended?: boolean; over?: "won" | "lost" };

const SWIPE = 24; // px

/** The rail chase: what it asks, the ride, and what to look at again. */
export function RidePanel({ world }: { world: WorldRef }) {
  const quiz = useQuiz("rails", 0.25);
  const [state, setState] = useState<State>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function start(quiet: boolean) {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    const round = quiz.round((tried) => setState((s) => s && { ...s, tried: [...s.tried, tried] }));
    const on = await world.current
      ?.ride(quiet, round.next, quiz.skill, (news: News) => {
        if (news.kind === "ask") round.asked();
        if (news.kind === "right" || news.kind === "wrong") round.tried(news.question, news.kind === "right");
        if (news.kind === "over") {
          if (quiet) return world.current?.stop();
          round.over(news.won);
          setTimeout(() => setState((s) => s && { ...s, over: news.won ? "won" : "lost" }), news.won ? 900 : 2600); // first you see how it ended
        }
        setState((s) => s && { ...s, ...told(news, s) });
      })
      .catch(() => setFailed(true));
    if (on) setState({ quiet, asked: 0, say: quiet ? "" : "Blot is behind you. Look in the mirror.", good: false, tried: [] });
    setBusy(false);
  }

  if (!state) return <Choose world={world} quiz={quiz} busy={busy} failed={failed} onGo={start} />;
  if (state.over) return <Result world={world} state={state} cards={quiz.cards} onAgain={() => start(false)} />;
  return <Riding world={world} state={state} />;
}

/** What happened, in a few words. `was` is how it stood before. */
function told(news: News, was: State): Partial<State> {
  switch (news.kind) {
    case "ask": return { question: news.question, asked: was.asked + 1, say: "", good: false, read: undefined };
    case "right": return { question: undefined, say: news.again ? "You knew it this time. Extra boost!" : "Right! Boost!", good: true };
    case "wrong": return { question: undefined, say: "", read: news };
    case "bump": return { say: "That track was blocked.", good: false };
    case "near": return { say: "It's right behind you!", good: false };
    case "over": return { question: undefined, ended: true, say: news.won ? "You got away!" : "", good: true };
    default: return {};
  }
}

function Choose({ world, quiz, busy, failed, onGo }: { world: WorldRef; quiz: Quiz; busy: boolean; failed: boolean; onGo: (quiet: boolean) => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  useKey("KeyE", (down) => down && onGo(false));
  // Loads while you read
  useEffect(() => void import("./blot").then((m) => m.loadBlot()).catch(() => {}), []);
  return (
    <Sheet
      ref={panel}
      label="The old railway"
      actions={
        <div className="grid grid-cols-2 gap-2">
          <TouchButton variant="secondary" disabled={busy} onClick={() => onGo(true)} className="h-14 text-title-3-semibold">Quiet ride</TouchButton>
          <TouchButton disabled={busy} onClick={() => onGo(false)} className="h-14 text-title-3-semibold">Race Blot</TouchButton>
        </div>
      }
    >
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-title-1-semibold text-text-primary">Ride to {world.current?.old ? "the basement" : "Old Street"}</h2>
        <p className="text-headline-regular text-text-secondary">
          Blot runs after your cart. Every wall has three arches with an answer over each: the right one boosts you, behind a wrong one you crash. On a quiet ride nobody follows and nobody asks.
        </p>
      </div>
      <Topics quiz={quiz} />
      <p role="status" className={cx("text-body-regular text-text-tertiary", !failed && "sr-only")}>{failed ? "The railway didn't load. Check your connection and try again." : ""}</p>
    </Sheet>
  );
}

/* ---------- on the rails ---------- */

function Riding({ world, state }: { world: WorldRef; state: State }) {
  const { quiet, question, read, asked, say, good, ended } = state;
  const [lane, setLane] = useState(0);
  const [reading, setReading] = useState(false);
  const [steered, setSteered] = useState(false);
  const [sure, setSure] = useState<string>(); // the question you went full speed for
  const [picked, setPicked] = useState<string>(); // the question you chose a track for
  const top = useRef<HTMLDivElement>(null);
  const gap = useRef<HTMLSpanElement>(null);
  const way = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    world.current?.cover(0, 0, 0);
    return world.current?.onLabels(() => {
      const on = world.current?.train;
      if (!on) return;
      const { rail, glass } = on;
      setLane(rail.lane); // React skips it when nothing changed
      setReading(rail.held);
      if (top.current) top.current.style.top = `${glass.top + glass.height + 8}px`;
      if (gap.current) {
        gap.current.textContent = `${Math.max(1, Math.round(rail.gap))} m`;
        gap.current.toggleAttribute("data-near", rail.gap < 9);
      }
      if (way.current && rail.asking) way.current.style.scale = `${Math.max(0, Math.min(1, rail.asking.far / 104))} 1`;
    });
  }, [world]);

  const choose = (to: number) => {
    setSteered(true);
    if (question) setPicked(question.id + asked);
    world.current?.train?.rail.take(to);
  };
  const steer = (by: -1 | 1) => choose(Math.max(0, Math.min(2, (world.current?.train?.rail.lane ?? 1) + by)));
  const ready = question && picked === question.id + asked;
  const boost = () => {
    if (reading) return world.current?.train?.rail.leave();
    if (!question || !ready) return;
    setSure(question.id + asked);
    world.current?.train?.sure();
  };
  useKey("KeyA", (down) => down && steer(-1));
  useKey("ArrowLeft", (down) => down && steer(-1));
  useKey("KeyD", (down) => down && steer(1));
  useKey("ArrowRight", (down) => down && steer(1));
  useKey("Digit1", (down) => down && choose(0));
  useKey("Digit2", (down) => down && choose(1));
  useKey("Digit3", (down) => down && choose(2));
  useKey("KeyW", (down) => down && boost());
  useKey("ArrowUp", (down) => down && boost());
  useKey("KeyE", (down) => down && boost());
  useKey("Space", (down) => down && boost());

  // A tap goes to the side you tap, a swipe the way you swipe
  const from = useRef<{ x: number; done: boolean }>(null);

  return (
    <>
      <div
        aria-hidden
        className="absolute inset-0 touch-none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          from.current = { x: e.clientX, done: false };
        }}
        onPointerMove={(e) => {
          if (!from.current || Math.abs(e.clientX - from.current.x) < SWIPE) return;
          steer(e.clientX > from.current.x ? 1 : -1);
          from.current = { x: e.clientX, done: true };
        }}
        onPointerUp={(e) => {
          if (from.current && !from.current.done) steer(e.clientX > innerWidth / 2 ? 1 : -1);
          from.current = null;
        }}
        onPointerCancel={() => {
          from.current = null;
        }}
      />

      {quiet ? null : (
        <div ref={top} className="dark hud on-scene font-display pointer-events-none absolute inset-x-4 flex flex-col items-center gap-1 text-center">
          <p className={cx("flex items-baseline gap-4 text-headline-semibold", ended && "invisible")}>
            <span>Blot <span ref={gap} className="text-title-2-bold tabular-nums data-near:text-accent-500" /></span>
            <span>{asked ? `Question ${asked} of ${GATES}` : `${GATES} questions to go`}</span>
          </p>
          <p role="status" className={cx("max-w-xl text-title-2-semibold text-balance", good && "text-accent-500")}>{question || reading ? "" : say}</p>
        </div>
      )}

      {question ? (
        <section aria-label="Which arch?" className="dark hud font-display pointer-events-none absolute inset-x-0 bottom-0 mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] *:pointer-events-auto landscape:max-lg:grid landscape:max-lg:grid-cols-4 landscape:max-lg:gap-2 landscape:max-lg:pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <div role="alert" className="on-scene text-center landscape:max-lg:col-span-4">
            <p className={cx("text-balance", question.ask.length > 34 ? "text-title-1-bold" : "text-display-3-bold landscape:max-lg:text-title-1-bold")}>{question.ask}</p>
            <p className="sr-only">{question.options.map(({ text }, i) => `${i + 1}: ${text}`).join(", ")}</p>
          </div>
          <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-background-tertiary-default landscape:max-lg:col-span-4">
            <span ref={way} className="block h-full origin-left rounded-full bg-accent-500 rtl:origin-right" />
          </div>
          {/* In the order of the tracks, also where people read from the right */}
          <div dir="ltr" role="group" aria-label="Your track" className="grid grid-cols-3 gap-2 landscape:max-lg:col-span-3">
            {question.options.map(({ text }, i) => (
              <TouchButton
                key={question.id + i}
                variant="secondary"
                aria-pressed={lane === i}
                onClick={() => choose(i)}
                className={cx("h-auto min-h-14 bg-background-primary-default px-2 py-2 text-title-3-semibold whitespace-normal *:shrink", lane === i && "border-transparent ring-3 ring-accent-500")}
              >
                <Kbd aria-hidden className="me-1 hidden size-6 rounded-md pointer-fine:inline-flex">{i + 1}</Kbd>
                {text}
              </TouchButton>
            ))}
          </div>
          <TouchButton disabled={!ready || sure === question.id + asked} onClick={boost} className="h-14 text-title-3-semibold landscape:max-lg:h-auto landscape:max-lg:px-2 landscape:max-lg:text-headline-semibold">
            <Kbd aria-hidden className="me-1 hidden size-6 rounded-md pointer-fine:inline-flex">W</Kbd>
            {sure === question.id + asked ? "Full speed!" : ready ? "I'm sure, full speed" : "Pick a track"}
          </TouchButton>
        </section>
      ) : reading && read ? (
        <Explained question={read.question} words={read.hint} onGo={boost} />
      ) : steered || ended ? null : (
        <p className="dark hud on-scene font-display pointer-events-none absolute inset-x-4 bottom-10 text-center text-title-3-semibold">
          <span className="pointer-coarse:hidden">A and D change tracks</span>
          <span className="hidden pointer-coarse:inline">Tap left or right to change tracks</span>
        </p>
      )}
    </>
  );
}

function Result({ world, state, cards, onAgain }: { world: WorldRef; state: State; cards: boolean; onAgain: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  return (
    <Ended
      ref={panel}
      title={state.over === "won" ? "You got away" : `Blot got you at question ${Math.max(1, state.asked)} of ${GATES}`}
      none="It got you before the first question."
      tried={state.tried}
      cards={cards}
      onDone={() => world.current?.stop()}
      onAgain={onAgain}
    />
  );
}
