"use client";
// What the learning games share on screen (duel-panel.tsx, hunt-panel.tsx): what they ask, their sheets, labels on the picture, and what to look at again.

import { RiArrowRightLine } from "@remixicon/react";
import { type ReactNode, type RefObject, useEffect, useMemo, useRef } from "react";
import { Kbd } from "@/components/base/kbd/kbd";
import { ScrollFade, useScrollFade } from "@/components/foundations/scroll-fade/scroll-fade";
import { cx } from "@/utils/cx";
import type { Sight } from "./flight";
import { practised, useDecks } from "./laptop/decks";
import { dayOf } from "./laptop/leitner";
import { isRecord, useSaved } from "./laptop/saved";
import { cardTopic, createQuiz, type Question, TOPICS } from "./questions";
import { TouchButton, useKey } from "./ui";

export type Tried = { question: Question; right: boolean };
export type Quiz = ReturnType<typeof useQuiz>;

const isPart = (v: unknown, from: number, to: number): v is number => typeof v === "number" && v >= from && v <= to;
const check = (v: unknown) =>
  isRecord(v) && typeof v.topic === "string" && isPart(v.level, 1, 5) && Number.isInteger(v.level) && isPart(v.skill, 0, 1) ? { topic: v.topic, level: v.level, skill: v.skill } : undefined;

/** What a game asks, how hard, and how good the other side is, from 0 to 1. Kept for next time under `name`. */
export function useQuiz(name: string, skill: number) {
  const [decks, changeDecks] = useDecks();
  const [saved, save] = useSaved(name, { topic: TOPICS[0].id, level: 2, skill }, check);
  const topics = useMemo(() => [...TOPICS, ...decks.flatMap((d) => cardTopic(d.id, d.name || "New deck", d.cards) ?? [])], [decks]);
  const topic = topics.find((t) => t.id === saved.topic) ?? topics[0];
  const kept = useRef<{ id: string; quiz: ReturnType<typeof createQuiz> }>(null); // so what you missed still comes back when you play again
  return {
    topics,
    topic: topic.id,
    skill: saved.skill,
    /** Whether it asks cards made on the laptop. */
    cards: decks.some((d) => d.id === topic.id),
    choose: (id: string) => save((was) => ({ ...was, topic: id })),
    /** Questions for one game. `hear` gets your first try at each: only that one counts. */
    round(hear: (tried: Tried) => void) {
      if (kept.current?.id !== topic.id) kept.current = { id: topic.id, quiz: createQuiz(topic, saved.level) };
      const { quiz } = kept.current;
      let first = true;
      return {
        next: quiz.next,
        /** There is a new question. */
        asked: () => void (first = true),
        /** `right` is undefined when somebody else was faster. */
        tried(question: Question, right?: boolean) {
          if (!first) return;
          first = false;
          quiz.answered(question, right);
          if (right === undefined) return;
          hear({ question, right });
          changeDecks((all) => all.map((d) => (d.id === topic.id ? practised(d, question.id, right, dayOf(new Date())) : d)));
        },
        /** Next time the other side is about as good as you. */
        over: (won: boolean) => save((was) => ({ ...was, level: quiz.level, skill: Math.max(0, Math.min(1, was.skill + (won ? 0.1 : -0.12))) })),
      };
    },
  };
}

/** A plum sheet at the bottom, or beside the picture on a phone held sideways. Its text scrolls when there is no room, its `actions` always show. */
export function Sheet({ ref, label, actions, children }: { ref: RefObject<HTMLDivElement | null>; label: string; actions: ReactNode; children: ReactNode }) {
  const fade = useScrollFade();
  useEffect(() => ref.current?.focus({ preventScroll: true }), [ref]); // a screen reader reads it then
  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-label={label}
      className="dark hud absolute inset-x-0 bottom-0 mx-auto flex max-h-[70dvh] w-full flex-col gap-3 rounded-t-3xl bg-background-primary-default px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] lg:max-w-xl landscape:max-lg:start-auto landscape:max-lg:top-0 landscape:max-lg:max-h-none landscape:max-lg:w-96 landscape:max-lg:justify-center-safe landscape:max-lg:rounded-s-3xl landscape:max-lg:rounded-e-none outline-none"
    >
      <div className="relative -mx-5 -mt-1 flex min-h-0 flex-col">
        <div onScroll={fade.onScroll} className="flex min-h-0 flex-col gap-4 overflow-y-auto px-5 py-1 *:shrink-0">{children}</div>
        <ScrollFade progress={fade.progress} />
      </div>
      {actions}
    </section>
  );
}

/** Before a game: how it goes, and what it asks. */
export function Topics({ quiz }: { quiz: Quiz }) {
  return (
    <div role="group" aria-label="What it asks" className="flex flex-wrap gap-2">
      {quiz.topics.map(({ id, name }) => (
        <TouchButton
          key={id}
          variant="secondary"
          aria-pressed={quiz.topic === id}
          onClick={() => quiz.choose(id)}
          className={cx("max-w-full", quiz.topic === id && "border-transparent ring-3 ring-accent-500")}
        >
          <span className="truncate">{name}</span>
        </TouchButton>
      ))}
    </div>
  );
}

/** The game waits while you read what was right. Without `onGo` there is nothing to go on with. */
export function Explained({ question, words, onGo, sheet }: { question: Question; words: string; onGo?: () => void; /** On a surface of its own, where the picture behind is too bright. */ sheet?: boolean }) {
  return (
    <section aria-label="What was right" aria-live="assertive" className={cx("dark hud font-display absolute inset-x-0 bottom-0 mx-auto flex w-full max-w-3xl flex-col items-center gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]", sheet && "max-w-2xl rounded-t-3xl bg-background-primary-default pt-4 text-text-primary")}>
      <div className={cx("flex flex-col items-center gap-1 text-center", !sheet && "on-scene")}>
        <p className="text-title-3-semibold text-balance">{question.ask}</p>
        <p className="text-title-1-bold text-balance text-accent-500">{question.why}</p>
        <p className="max-w-xl text-title-3-semibold text-balance">{words}</p>
      </div>
      {onGo ? (
        <TouchButton onClick={onGo} className="h-14 w-full max-w-sm text-title-3-semibold">
          <Kbd aria-hidden className="me-1 hidden size-6 rounded-md pointer-fine:inline-flex">E</Kbd>
          Go on
        </TouchButton>
      ) : null}
    </section>
  );
}

/** After a game: how it ended, what you got wrong and why, and another go. */
export function Ended({ ref, title, none, tried, cards, onDone, onAgain }: { ref: RefObject<HTMLDivElement | null>; title: string; none: string; tried: Tried[]; cards: boolean; onDone: () => void; onAgain: () => void }) {
  const missed = tried.filter((t, i) => !t.right && tried.findIndex((o) => !o.right && o.question.id === t.question.id) === i);
  const first = tried.filter((t, i) => tried.findIndex((o) => o.question.id === t.question.id) === i);
  const still = missed.some(({ question }) => !tried.findLast((o) => o.question.id === question.id)?.right);
  const ready = useRef(false); // a tap that was meant for the game doesn't count here
  useEffect(() => {
    const timer = setTimeout(() => void (ready.current = true), 600);
    return () => clearTimeout(timer);
  }, []);
  const once = (what: () => void) => () => void (ready.current && what());
  useKey("KeyE", (down) => void (down && ready.current && onAgain()));
  return (
    <Sheet
      ref={ref}
      label="How it ended"
      actions={
        <div className="grid grid-cols-2 gap-2">
          <TouchButton variant="secondary" onClick={once(onDone)} className="h-14 text-title-3-semibold">Done</TouchButton>
          <TouchButton onClick={once(onAgain)} className="h-14 text-title-3-semibold">Again</TouchButton>
        </div>
      }
    >
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-title-1-semibold text-text-primary">{title}</h2>
        <p className="text-headline-regular text-text-secondary">
          {tried.length ? `You got ${first.filter((t) => t.right).length} of ${first.length} right the first time.` : none}
          {still && cards ? " What you still missed is back in your cards for today." : ""}
        </p>
      </div>
      {missed.length ? (
        <ul aria-label="Look at these again" className="flex flex-col gap-3">
          {missed.map(({ question }) => (
            <li key={question.id} className="flex flex-col">
              <span className="font-display text-title-3-semibold text-text-primary">{question.ask}</span>
              <span className="text-headline-regular text-text-secondary">{question.why}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </Sheet>
  );
}

export type Taken = { x: number; y: number }[];

/** Puts a label on its spot, or at the edge of the picture on the side where that spot is, clear of the ones already there and below `top`. */
export function place(element: HTMLElement, at: Sight | undefined, taken: Taken, middle = false, top = 0) {
  element.style.visibility = at ? "visible" : "hidden";
  if (!at) return;
  const host = element.offsetParent;
  const { offsetWidth: w, offsetHeight: h } = element;
  const inside = (v: number, size: number, from: number, to: number) => Math.max(from, Math.min(to - size, v - size / 2));
  const wide = host?.clientWidth ?? 0;
  const tall = host?.clientHeight ?? 0;
  const x = inside(at.x, w, 10, wide - 10);
  let y = at.edge === undefined ? at.y - (middle ? 32 : h / 2) : inside(at.y, h, Math.min(190, tall * 0.42), tall - 190);
  y = Math.max(top, y);
  if (at.edge !== undefined) {
    while (taken.some((o) => Math.abs(o.x - x) < 110 && Math.abs(o.y - y) < 34)) y += 6;
    taken.push({ x, y });
  }
  // Clear of the camera of a phone held sideways
  element.style.transform = `translate(clamp(env(safe-area-inset-left, 0px), ${x}px, calc(${wide - w}px - env(safe-area-inset-right, 0px))), ${y}px)`;
  element.toggleAttribute("data-edge", at.edge !== undefined);
  element.toggleAttribute("data-far", at.far > 34);
  if (at.edge !== undefined) element.style.setProperty("--way", `${at.edge}rad`);
}

/** The arrow in a label that `place` moves, seen when it is at the edge. Its label needs the class "group". */
export const Way = () => <RiArrowRightLine aria-hidden className="hidden size-6 rotate-(--way) group-data-edge:block" />;
