"use client";
// What the learning games share on screen (duel-panel.tsx, hunt-panel.tsx): what they ask, their sheets, labels on the picture, and what to look at again.

import { RiArrowDownSLine, RiArrowRightLine } from "@remixicon/react";
import { type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { ScrollFade, useScrollFade } from "@/components/foundations/scroll-fade/scroll-fade";
import { cx } from "@/utils/cx";
import type { Sight } from "./flight";
import { practised, useDecks } from "./laptop/decks";
import { dayOf } from "./laptop/leitner";
import { isRecord, useSaved } from "./laptop/saved";
import { dueMistakes, today, tried as noted } from "./learn";
import { cardTopic, createQuiz, type Question, TOPICS } from "./questions";
import { list, t } from "./say";
import { Slab, type Tone, useKey } from "./ui";
import { useClasses } from "./use-classes";
import { useLearned } from "./use-learned";

export type Tried = { question: Question; right: boolean };
export type Quiz = ReturnType<typeof useQuiz>;

const isPart = (v: unknown, from: number, to: number): v is number => typeof v === "number" && v >= from && v <= to;
const check = (v: unknown) =>
  isRecord(v) && typeof v.topic === "string" && isPart(v.level, 1, 5) && Number.isInteger(v.level) && isPart(v.skill, 0, 1) ? { topic: v.topic, level: v.level, skill: v.skill } : undefined;

/** What a game asks, how hard, and how good the other side is, from 0 to 1. Kept for next time under `name`. The class you picked goes for all games. */
export function useQuiz(name: string, skill: number) {
  const { study, classes, place, made, subject, choose } = useClasses();
  const [decks, changeDecks] = useDecks();
  const [learned, learn] = useLearned();
  const [saved, save] = useSaved(name, { topic: "", level: 2, skill }, check);
  const cards = useMemo(() => decks.flatMap((d) => cardTopic(d.id, d.name || t("New deck"), d.cards) ?? []), [decks]);
  const ready = classes.filter((c) => c.materials.some((m) => m.state === "ready"));
  const quick = subject ? [subject.topic, ...subject.parts] : made && ready.length ? [] : TOPICS; // a room is about one thing
  const topic = study?.topic ?? [...quick, ...cards].find((t) => t.id === saved.topic) ?? quick[0] ?? TOPICS[0];
  const kept = useRef<{ id: string; quiz: ReturnType<typeof createQuiz> }>(null); // so what you missed still comes back when you play again
  return {
    quick,
    cards,
    topic: topic.id,
    /** What that is called. */
    about: study ? (place?.name ?? topic.name) : topic.name,
    /** The ones there is something to ask about, and the one you are in. */
    classes: ready,
    inClass: study && place?.id,
    pickClass: (id: string) => choose({ id }),
    /** Questions in parts that Claude made for this class. */
    riddles: study?.riddles ?? [],
    skill: saved.skill,
    /** What happens to the ones you still miss. */
    later: study ? t("What you still missed comes back in the next games.") : decks.some((d) => d.id === topic.id) ? t("What you still missed is back in your cards for today.") : "",
    choose(id: string) {
      choose({ id: "" });
      save((was) => ({ ...was, topic: id }));
    },
    /** Questions for one game. `hear` gets your first try at each: only that one counts. */
    round(hear: (tried: Tried) => void) {
      if (kept.current?.id !== topic.id) kept.current = { id: topic.id, quiz: createQuiz(topic, saved.level) };
      const { quiz } = kept.current;
      quiz.missed(study ? dueMistakes(learned, today()).flatMap(({ probe }) => study.asked.get(probe.ask) ?? []) : []);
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
          const probe = study?.asked.get(question.ask);
          if (probe) learn((now) => noted(now, probe, right, today()));
          changeDecks((all) => all.map((d) => (d.id === topic.id ? practised(d, question.id, right, dayOf(new Date())) : d)));
        },
        /** Next time the other side is about as good as you. */
        over: (won: boolean) => save((was) => ({ ...was, level: quiz.level, skill: Math.max(0, Math.min(1, was.skill + (won ? 0.1 : -0.12))) })),
      };
    },
  };
}

export type Poster = { tone?: Tone; shape?: "wing" | "tunnel" | "torn" | "drip" | "rink" };

/** A poster beside the picture, or along the bottom when the screen is upright. What doesn't fit scrolls, its `actions` always show. */
export function Sheet({ ref, label, title, tone = "white", shape, small, quiz, actions, children }: Poster & {
  ref: RefObject<HTMLDivElement | null>;
  label: string;
  title: string;
  /** The title doesn't shout. */
  small?: boolean;
  /** For a game that asks something: you can change about what. */
  quiz?: Quiz;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const fade = useScrollFade();
  const [choosing, setChoosing] = useState(false);
  useEffect(() => ref.current?.focus({ preventScroll: true }), [ref]); // a screen reader reads it then
  const wing = shape === "wing" && !choosing;
  const about = quiz ? (
    <p className={cx("flex max-w-full min-w-0 items-center gap-2 text-headline-semibold", !wing && "pt-1 landscape:flex-col landscape:items-end landscape:gap-1.5")}>
      {t("Asks about")}
      <Slab size="s" tone={tone === "white" ? "ink" : "white"} trailingIcon={RiArrowDownSLine} aria-label={t`Asks about ${quiz.about}. Change it`} onClick={() => setChoosing(true)} className="max-w-full min-w-0">{quiz.about}</Slab>
    </p>
  ) : null;
  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-label={label}
      className={cx(
        `hud paper paper-${tone} poster`, !choosing && shape && `poster-${shape}`,
        "absolute inset-x-0 bottom-0 flex max-h-[80dvh] flex-col outline-none landscape:inset-y-0 landscape:start-auto landscape:max-h-none landscape:w-[56%] landscape:max-w-152",
      )}
    >
      <div className={cx("relative flex min-h-0 flex-1 flex-col ps-6 pe-5 pt-8 pb-3 landscape:ps-14 landscape:pt-3", !choosing && (shape === "torn" ? "landscape:ps-[21%]" : shape === "tunnel" && "landscape:ps-[19%]"))}>
        <div onScroll={fade.onScroll} className={cx("flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain py-2 *:shrink-0", wing && "landscape:items-end landscape:text-end")}>
          {choosing && quiz ? (
            <Topics quiz={quiz} onDone={() => setChoosing(false)} />
          ) : (
            <>
              <div className="flex items-start justify-between gap-4 portrait:flex-col">
                {/* A game's name stands in two lines, as on a poster */}
                <h2 className={cx("shout", small ? "shout-md" : title.length < 6 ? "shout-xl" : title.length < 13 ? "shout-lg" : "shout-md", quiz && !wing && "shrink-0 landscape:w-min", tone === "white" && "text-accent-500")}>{title}</h2>
                {wing ? null : about}
              </div>
              {children}
              {wing ? about : null}
            </>
          )}
        </div>
        <ScrollFade progress={fade.progress} />
      </div>
      {actions && !choosing ? <div className="flex shrink-0 pb-[env(safe-area-inset-bottom)] landscape:ps-6 [&>*]:-ms-1.5 [&>*]:min-w-0 [&>*]:flex-1">{actions}</div> : null}
    </section>
  );
}

/** What a game can ask about: first the classes of this room, then a few quick ones, then your own cards from the laptop. */
function Topics({ quiz, onDone }: { quiz: Quiz; onDone: () => void }) {
  const some = (label: string, topics: { id: string; name: string }[], picked = quiz.topic, pick = quiz.choose) =>
    topics.length ? (
      <div role="group" aria-label={label} className="flex flex-col gap-1.5">
        <p aria-hidden className="text-headline-medium">{label}</p>
        <div className="flex flex-wrap gap-1.5">
          {topics.map(({ id, name }) => (
            <Slab
              key={id}
              aria-pressed={picked === id}
              tone={picked === id ? "ink" : "white"}
              onClick={() => {
                pick(id);
                onDone();
              }}
              className="h-12 max-w-full"
            >
              {name}
            </Slab>
          ))}
        </div>
      </div>
    ) : null;
  return (
    <>
      <h2 className="shout shout-md">{t("Ask me about")}</h2>
      {some(t("Your classes"), quiz.classes, quiz.inClass ?? "", quiz.pickClass)}
      {some(t("Or something quick"), quiz.quick)}
      {some(t("Your cards"), quiz.cards)}
    </>
  );
}

/** The game waits while you read what was right. Without `onGo` there is nothing to go on with. */
export function Explained({ question, words, onGo }: { question: Question; words: string; onGo?: () => void }) {
  return (
    <section aria-label={t("What was right")} aria-live="assertive" className="card-in hud paper paper-white absolute inset-x-0 bottom-0 mx-auto flex w-full max-w-4xl flex-col gap-3 pt-4 pb-[env(safe-area-inset-bottom)] landscape:flex-row landscape:items-stretch landscape:pt-0">
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-6 landscape:py-4">
        <p className="text-headline-medium text-balance">{question.ask}</p>
        <p className="text-display-4-bold text-balance text-state-success-text max-lg:text-title-1-bold">{question.why}</p>
        <p className="text-title-3-regular text-balance">{words}</p>
      </div>
      {onGo ? <Slab tone="tomato" size="l" letter="E" onClick={onGo} className="landscape:h-auto landscape:min-w-52">{t("Go on")}</Slab> : null}
    </section>
  );
}

/** After a game: how it ended, what you got wrong and why, and another go. */
export function Ended({ ref, title, note, none, tried, later, knew, again = t("Again"), onDone, onAgain, children, ...poster }: Poster & { ref: RefObject<HTMLDivElement | null>; title: string; /** The score, in words. */ note?: string; none: string; tried: Tried[]; later: string; /** Which friends got it right. */ knew?: (question: Question) => string[]; again?: string; onDone: () => void; onAgain: () => void; children?: ReactNode }) {
  const missed = tried.filter((one, i) => !one.right && tried.findIndex((o) => !o.right && o.question.id === one.question.id) === i);
  const first = tried.filter((one, i) => tried.findIndex((o) => o.question.id === one.question.id) === i);
  const ask = missed.find(({ question }) => knew?.(question).length)?.question; // one thing to ask a friend about is a talk, eight are a list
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
      label={t("How it ended")}
      title={title}
      {...poster}
      actions={
        <>
          <Slab size="l" tone={poster.tone === "ink" || !poster.tone || poster.tone === "white" ? "tomato" : poster.tone === "blue" ? "marigold" : "ink"} onClick={once(onAgain)} className="flex-auto!">{again}</Slab>
          <Slab size="l" tone={poster.tone && poster.tone !== "white" ? "white" : "ink"} onClick={once(onDone)} className="flex-auto!">{t("Done")}</Slab>
        </>
      }
    >
      <p className="text-title-3-medium">
        {note ? `${note} ` : ""}
        {tried.length ? t`You got ${first.filter((one) => one.right).length} of ${first.length} right the first time.` : none}
        {still && later ? ` ${later}` : ""}
      </p>
      {children}
      {missed.length ? (
        <ul aria-label={t("Look at these again")} className="flex flex-col gap-3">
          {missed.map(({ question }) => (
            <li key={question.id} className="flex flex-col border-t-2 border-current pt-2">
              <span className="text-title-2-bold">{question.ask}</span>
              <span className="text-headline-regular whitespace-pre-line">{question.why}</span>
              {knew && question === ask ? <span className="text-headline-semibold">{t`${list(knew(question))} got this one. Ask how.`}</span> : null}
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
