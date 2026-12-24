"use client";

import { RiHeart3Fill, RiHeart3Line, RiLightbulbFill, RiLightbulbLine } from "@remixicon/react";
import { type RefObject, useEffect, useRef, useState } from "react";
import { Kbd } from "@/components/base/kbd/kbd";
import { cx } from "@/utils/cx";
import { BigButton, Prompt, Stick } from "./controls";
import { HEARTS, type Hunt, type News } from "./hunt";
import type { Near } from "./player";
import type { Question } from "./questions";
import { Ended, Explained, place, type Quiz, Sheet, type Taken, Topics, type Tried, useQuiz, Way } from "./quiz-panel";
import { TouchButton, useKey } from "./ui";
import { useCover } from "./use-room";
import type { World } from "./world";

type WorldRef = RefObject<World | null>;
/** How the hunt stands. `out` are the options that were wrong, `read` is what you got wrong and may read about now. */
type State = { question?: Question; out: number[]; read?: { question: Question; hint?: string; more: string }; hearts: number; lit: number; say: string; tone: "good" | "plain"; hurts: number; tried: Tried[]; over?: "won" | "lost" };

const LAMPS = 6;
const FRESH: State = { out: [], hearts: HEARTS, lit: 1, say: "Blot is in here somewhere. Get into a locker.", tone: "plain", hurts: 0, tried: [] };

/** The hunt: what it asks, the dark school, and what to look at again. */
export function HuntPanel({ world }: { world: WorldRef }) {
  const quiz = useQuiz("hunt", 0.25);
  const [state, setState] = useState<State>();
  const [failed, setFailed] = useState(false);
  const [black, setBlack] = useState(false); // the moment the power goes, while the dark school gets ready

  async function start() {
    if (black) return;
    setBlack(true);
    await new Promise((ready) => setTimeout(ready, 60)); // so that the black is on the screen
    const round = quiz.round((tried) => setState((s) => s && { ...s, tried: [...s.tried, tried] }));
    setFailed(false);
    const on = await world.current
      ?.haunt(round.next, quiz.skill, (news: News) => {
        const hunt = world.current?.hunt;
        if (!hunt) return;
        if (news.kind === "ask") round.asked();
        if (news.kind === "right" || news.kind === "wrong" || news.kind === "hurt") round.tried(news.question, news.kind === "right");
        if (news.kind === "over") {
          round.over(news.won);
          // First you see how it ended
          setTimeout(() => setState((s) => s && { ...s, over: news.won ? "won" : "lost" }), news.won ? 1600 : 2600);
        }
        const { asking, hearts } = hunt;
        const lit = hunt.lit.filter(Boolean).length;
        setState((s) => s && {
          ...s, ...told(news, hunt, s), hearts, lit,
          question: asking?.question, out: asking?.out ?? [], hurts: s.hurts + Number(news.kind === "hurt"),
        });
      })
      .catch(() => setFailed(true));
    if (on) setState(FRESH);
    setTimeout(() => setBlack(false), 400);
  }

  return (
    <>
      {!state ? <Choose world={world} quiz={quiz} failed={failed} onGo={start} />
        : state.over ? <Result world={world} state={state} cards={quiz.cards} onAgain={start} />
        : <Hunted world={world} state={state} />}
      <div aria-hidden className={cx("ink-black pointer-events-none absolute inset-0", black ? "opacity-100" : "opacity-0 transition-opacity duration-700")} />
    </>
  );
}

/** What happened, in a few words. `was` is how it stood before. */
function told(news: News, { asking, light, hearts, lit }: Hunt, was: State): Partial<State> {
  const burning = lit.filter(Boolean).length;
  const again = asking && hearts < HEARTS && was.tried.findLast((t) => t.question.id === asking.question.id)?.right === false;
  switch (news.kind) {
    case "seen": return { say: "It sees you. Run!", tone: "plain" };
    case "lost": return { say: "It lost you.", tone: "plain" };
    case "ask": return { say: again ? "You missed this one before. Now it's worth a heart." : asking?.tries === 2 ? "You have two tries." : asking?.where === "locker" ? "It saw you get in. One try." : "One try.", tone: "plain", read: undefined };
    case "wrong": return { say: news.hint ?? "Too slow. Blot crossed one out for you.", tone: "plain" };
    case "hurt": return { say: "", read: { question: news.question, hint: news.hint, more: was.lit - burning > 1 ? "It ate two lamps too." : burning < was.lit ? "It ate a lamp too." : "" } };
    case "right":
      if (hearts > was.hearts) return { say: "You knew it this time. A heart is back.", tone: "good" };
      return { say: !news.light ? "Right! It runs." : light ? "It burned! Get the light." : "It burned! It drops the light where it melts.", tone: "good" };
    case "picked": return { say: "Bring it to a dark lamp.", tone: "good" };
    case "dropped": return { read: was.read && { ...was.read, more: "You dropped the light." } };
    case "lamp": return burning === LAMPS - 1 ? { say: "One lamp to go. Now it always knows where you are.", tone: "plain" } : { say: `${burning} of ${LAMPS} lamps burn.`, tone: "good" };
    default: return {};
  }
}

function Choose({ world, quiz, failed, onGo }: { world: WorldRef; quiz: Quiz; failed: boolean; onGo: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  useKey("KeyE", (down) => down && onGo());
  // Loads while you read
  useEffect(() => void Promise.all([import("./haunt"), import("./blot").then((m) => m.loadBlot())]).catch(() => {}), []);
  return (
    <Sheet ref={panel} label="The hunt" actions={<TouchButton onClick={onGo} className="h-14 text-title-3-semibold">Turn off the lights</TouchButton>}>
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-title-1-semibold text-text-primary">Blot eats the lights</h2>
        <p className="text-headline-regular text-text-secondary">
          It is made of wrong answers, so a right one burns it: it spits out a light and runs. Carry the light to a dark lamp. In a locker you get the most time to think.
        </p>
      </div>
      <Topics quiz={quiz} />
      <p role="status" className="text-body-regular text-text-tertiary">{failed ? "Blot didn't load. Check your connection and try again." : "It's better with sound on. You hear where it is."}</p>
    </Sheet>
  );
}

/* ---------- in the dark ---------- */

function Hunted({ world, state }: { world: WorldRef; state: State }) {
  const { question, out, read, hearts, lit, say, tone, hurts } = state;
  const [reading, setReading] = useState(false);
  const [near, setNear] = useState<Near>();
  const [goal, setGoal] = useState("");
  const [walked, setWalked] = useState(false);
  const label = useRef<HTMLElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLDivElement>(null);
  const eyes = useRef<HTMLDivElement>(null);
  const time = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    world.current?.cover(0, 0, 0);
    world.current?.on({ near: setNear, walk: () => setWalked(true) });
  }, [world]);

  useEffect(
    () =>
      world.current?.onLabels(() => {
        const here = world.current;
        if (!here?.hunt) return;
        const next = here.goal();
        setGoal(next?.label ?? ""); // React skips it when nothing changed
        const taken: Taken = [];
        const under = top.current ? top.current.offsetTop + top.current.offsetHeight + 8 : 0;
        if (eyes.current) place(eyes.current, here.threat(), taken, false, under);
        if (mark.current) place(mark.current, next?.on, taken, false, under);
        if (label.current && near) {
          const { x, y } = here.project(near.at);
          label.current.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`;
        }
        const { asking, blot } = here.hunt;
        setReading(blot.mode === "bite");
        if (time.current && asking) time.current.style.scale = `${Math.max(0, asking.left / asking.of)} 1`;
      }),
    [world, near],
  );

  const act = (down: boolean) => (reading ? down && world.current?.hunt?.leave() : world.current?.act(down));
  useKey("KeyE", act);
  const answer = (i: number) => world.current?.hunt?.answer(i);
  useKey("Digit1", (down) => down && answer(0));
  useKey("Digit2", (down) => down && answer(1));
  useKey("Digit3", (down) => down && answer(2));

  // In a locker it says whether Blot is there, once you know how your answer went
  const words = near?.hint && (tone !== "good" || near.hint[0].startsWith("It is")) ? near.hint[0] : say;

  return (
    <>
      {question || reading ? null : <Stick hint={!walked} onSteer={(x, y) => world.current?.steer(x, y)} />}
      {hurts ? <Ink key={hurts} /> : null}

      <div ref={mark} className={cx("on-scene font-display group pointer-events-none invisible absolute top-0 left-0 text-headline-semibold whitespace-nowrap", near?.act && !near.hint && "opacity-0")}>
        <span className={cx("dark hud flex items-center gap-1", goal !== "Locker" && "text-accent-500")}>
          {goal}
          <Way />
        </span>
      </div>
      <div ref={eyes} aria-hidden className="pointer-events-none invisible absolute top-0 left-0">
        <Eyes />
      </div>
      {near && !near.hint ? (
        near.act ? (
          <Prompt ref={(element) => void (label.current = element)} label={near.label} onPress={act} className="absolute top-0 left-0" />
        ) : (
          <p ref={(element) => void (label.current = element)} className="on-scene font-display pointer-events-none absolute top-0 left-0 text-title-3-semibold whitespace-nowrap pointer-coarse:sr-only">{near.label}</p>
        )
      ) : null}

      <div ref={top} className="dark hud on-scene font-display pointer-events-none absolute inset-x-4 top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)] flex flex-col items-center gap-2 text-center lg:top-4 landscape:top-3">
        <div className="flex items-center gap-5">
          <Count label={`${hearts} of ${HEARTS} hearts`} full={hearts} of={HEARTS} on={RiHeart3Fill} off={RiHeart3Line} />
          <Count label={`${lit} of ${LAMPS} lamps burn`} full={lit} of={LAMPS} on={RiLightbulbFill} off={RiLightbulbLine} yellow />
        </div>
        <p role="status" className={cx("max-w-xl text-title-2-semibold text-balance", tone === "good" && "text-accent-500")}>{question || reading ? "" : words}</p>
      </div>

      {question ? (
        <section aria-label="Blot asks" className="dark hud font-display absolute inset-x-0 bottom-0 mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div role="alert" className="on-scene flex flex-col items-center gap-1 text-center">
            <p className={cx("text-balance", question.ask.length > 34 ? "text-title-1-bold" : "text-display-3-bold landscape:max-lg:text-title-1-bold")}>{question.ask}</p>
            {say ? <p className="max-w-xl text-title-3-semibold text-balance">{say}</p> : null}
            <p className="sr-only">{question.options.map(({ text }, i) => `${i + 1}: ${text}`).join(", ")}</p>
          </div>
          <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-background-tertiary-default">
            <span ref={time} className="block h-full origin-left rounded-full bg-accent-500 rtl:origin-right" />
          </div>
          <div className="grid gap-2 sm:grid-cols-3 landscape:grid-cols-3">
            {question.options.map(({ text }, i) => (
              <TouchButton
                key={question.id + i}
                variant="secondary"
                disabled={out.includes(i)}
                onClick={() => answer(i)}
                className={cx("h-auto min-h-14 bg-background-primary-default py-2 text-title-3-semibold whitespace-normal *:shrink", out.includes(i) && "line-through")}
              >
                <Kbd aria-hidden className="me-1 hidden size-6 rounded-md pointer-fine:inline-flex">{i + 1}</Kbd>
                {text}
              </TouchButton>
            ))}
          </div>
        </section>
      ) : reading && read ? (
        <Explained question={read.question} words={[read.hint ?? "Too slow.", read.more].filter(Boolean).join(" ")} onGo={hearts ? () => act(true) : undefined} />
      ) : (
        <>
          <div className="dark hud on-scene font-display pointer-events-none absolute inset-x-4 bottom-6 flex items-center justify-center gap-3 text-headline-medium pointer-coarse:hidden">
            {near?.hint ? <Prompt label={near.label} onPress={act} className="pointer-events-auto" /> : walked ? null : "W A S D walk, Shift runs. Blot hears you run."}
          </div>
          <div className="dark hud font-display pointer-events-none absolute end-0 bottom-0 hidden pe-[max(1rem,env(safe-area-inset-right))] pb-[max(1rem,env(safe-area-inset-bottom))] select-none pointer-coarse:block">
            <BigButton label={near?.act && near.label} idle={near?.label ?? "Hide"} onPress={act} className={cx("pointer-events-auto", !near && "invisible")} />
          </div>
        </>
      )}
    </>
  );
}

function Count({ label, full, of, on: On, off: Off, yellow }: { label: string; full: number; of: number; on: typeof RiHeart3Fill; off: typeof RiHeart3Fill; yellow?: boolean }) {
  return (
    <span className="flex gap-0.5">
      <span className="sr-only">{label}</span>
      {Array.from({ length: of }, (_, i) => {
        const Icon = i < full ? On : Off;
        return <Icon key={i} aria-hidden className={cx("size-6", yellow && i < full && "text-accent-500", i >= full && "opacity-60")} />;
      })}
    </span>
  );
}

/** The two eyes of Blot, torn from an exercise book like the real ones. */
function Eyes() {
  return (
    <svg viewBox="0 0 64 34" className="ink-eyes h-9">
      <path d="M4 18C3 8 11 3 18 5S30 14 27 22 16 32 11 29 5 25 4 18Z" />
      <path d="M35 16C35 5 45 1 52 4S63 15 60 24 47 34 41 29 35 23 35 16Z" />
      <circle cx="17" cy="18" r="3.6" />
      <circle cx="48" cy="17" r="3.2" />
    </svg>
  );
}

/** Ink on the picture after it got you. It runs off by itself. */
function Ink() {
  return (
    <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="ink pointer-events-none absolute inset-0 size-full">
      <path d="M0 0H100V18C94 20 95 34 90 33S88 17 82 16 77 27 73 26 70 11 62 11 55 22 50 21 47 8 39 9 33 30 28 29 26 14 19 15 12 41 7 40 5 21 0 22Z" />
      <path d="M0 100V84C6 82 8 92 14 91S22 80 28 84 34 95 42 94 60 88 66 92 78 80 85 82 94 74 100 78V100Z" />
      <circle cx="22" cy="55" r="3.4" />
      <circle cx="80" cy="47" r="4.6" />
      <circle cx="87" cy="55" r="1.7" />
      <circle cx="64" cy="66" r="2.2" />
    </svg>
  );
}

function Result({ world, state, cards, onAgain }: { world: WorldRef; state: State; cards: boolean; onAgain: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  return (
    <Ended
      ref={panel}
      title={state.over === "won" ? "The lights are back on" : `Blot got you with ${state.lit} of ${LAMPS} lamps burning`}
      none="It never got an answer out of you."
      tried={state.tried}
      cards={cards}
      onDone={() => world.current?.stop()}
      onAgain={onAgain}
    />
  );
}
