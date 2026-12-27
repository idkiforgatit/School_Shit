"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import { cx } from "@/utils/cx";
import { type News, POINTS } from "./hockey";
import type { Match } from "./match";
import type { Question } from "./questions";
import { Ended, Explained, type Tried, useQuiz } from "./quiz-panel";
import { t } from "./say";
import { Answer, Face, useKey } from "./ui";
import { useCover, useFaces } from "./use-room";
import { Choose, Countdown, type Rival, useMatch } from "./use-match";
import type { Together } from "./use-friends";
import type { Me } from "./wardrobe";
import type { World } from "./world";

type WorldRef = RefObject<World | null>;
type State = { score: [number, number]; asking?: { question: Question; by: number }; read?: { question: Question; hint: string }; say: string; tried: Tried[]; /** What your friend got right, by id. */ knew: string[]; over: boolean;
  /** Your friend is gone. */
  left?: boolean;
  rival: Rival;
  /** What you answered them, and what was wrong with it. */
  picked?: number;
  slip?: string;
};

/** Air hockey: choosing what it asks, playing, and what to look at again. */
export function HockeyPanel({ world, together, me }: { world: WorldRef; together: Together; me: Me }) {
  const quiz = useQuiz("hockey", 0.25);
  const [state, setState] = useState<State>();
  const { say, tried } = state ?? {};
  useEffect(() => {
    if (!say) return;
    const timer = setTimeout(() => setState((s) => s && { ...s, say: "" }), 2200);
    return () => clearTimeout(timer);
  }, [say, tried]);

  const duo = useMatch("hockey", { world, together, quiz, me, onStart: start });
  const faces = useFaces([me.look, ...(state ? [state.rival.look] : [])]);

  function start(match: Match, next: () => Question, rival: Rival) {
    const round = quiz.round((tried) => setState((s) => s && { ...s, tried: [...s.tried, tried] }));
    const { name } = rival;
    setState({ score: [0, 0], say: match.side ? t`First hit is for ${name}` : t("First hit is yours"), tried: [], knew: [], over: false, rival });
    world.current?.hockey(next, (news: News) => {
      if (news.kind === "hit") return;
      if (news.kind === "goal") round.asked();
      if (news.kind === "missed" && !news.who) round.tried(news.question, false);
      if (news.kind === "settled") round.tried(news.question, news.who ? undefined : news.who === 0 && !news.hint);
      if (news.kind === "over") round.over(news.won);
      const score = world.current?.rink?.game.score;
      const knew = news.kind === "settled" && news.who && !news.hint ? [news.question.id] : [];
      setState((s) => s && { ...s, ...told(news, s, name), knew: [...s.knew, ...knew], score: score ? [...score] : s.score, over: s.over || news.kind === "over" || news.kind === "left" });
    }, match);
  }
  const answer = (i: number) => {
    if (!state?.asking || state.picked !== undefined) return;
    setState({ ...state, picked: i });
    world.current?.rink?.answer(i);
  };

  if (state && (!state.over || state.read)) return <Playing world={world} state={state} faces={faces} now={together.now} onAnswer={answer} />;
  if (duo.waiting) return duo.waiting;
  if (!state) {
    return (
      <Choose world={world} quiz={quiz} duo={duo} title={[t("Air hockey"), t("Air hockey")]} tone="sky" shape="rink">
        {t`A question after every goal. Who is right first decides if it counts. First to ${POINTS}.`}
      </Choose>
    );
  }
  return <Result world={world} state={state} later={quiz.later} duo={duo} />;
}

/** What happened, in a few words. */
function told(news: News, { slip }: State, name: string): Partial<State> {
  if (news.kind === "goal") return { asking: news, say: "", picked: undefined, slip: undefined };
  if (news.kind === "left") return { asking: undefined, read: undefined, left: true, say: "" };
  if (news.kind === "serve" || news.kind === "over") return { read: undefined };
  if (news.kind === "missed") return news.who ? { say: t`${name} got it wrong.` } : { slip: news.hint };
  if (news.kind === "settled") {
    const { by, who, counts, question, hint } = news;
    const wrong = who === 0 ? hint : slip;
    return {
      asking: undefined,
      read: wrong ? { question, hint: wrong } : undefined, // you can read it until the next puck
      say: who === undefined ? t("Time is up. The goal doesn't count.")
        : counts ? (by ? t`${name} got it right. The goal counts.` : t("Right! Your goal counts."))
        : hint ? (who ? t`${name} got it wrong. The goal doesn't count.` : t("Your goal doesn't count."))
        : who ? t`${name} was faster. Your goal doesn't count.` : t("Right! That goal doesn't count."),
    };
  }
  return {};
}

function Playing({ world, state, faces, now, onAnswer: answer }: { world: WorldRef; state: State; faces: (string | undefined)[]; now: () => number; onAnswer: (i: number) => void }) {
  const { score, asking, read, say, rival, picked, slip } = state;
  const { name } = rival;
  useEffect(() => world.current?.cover(0, 0, 0), [world]);
  useKey("Digit1", (down) => down && answer(0));
  useKey("Digit2", (down) => down && answer(1));
  useKey("Digit3", (down) => down && answer(2));
  // The mallet goes where your mouse is, or a bit above your finger, so you can see it
  const aim = (x: number, y: number, touch: boolean) => world.current?.rink?.aim(x, y - (touch ? 48 : 0));

  return (
    <>
      <div
        role="application"
        aria-label={t("The table. Move your mallet with the mouse, a finger or W, A, S and D.")}
        className="absolute inset-0 touch-none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          aim(e.clientX, e.clientY, e.pointerType === "touch");
        }}
        onPointerMove={(e) => aim(e.clientX, e.clientY, e.pointerType === "touch")}
      />
      <div className="hud on-scene pointer-events-none absolute inset-x-4 top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)] flex flex-col items-center gap-1 text-center lg:top-4 landscape:top-3">
        <p className="shout shout-md flex items-center gap-3">
          <Face src={faces[0]} className="size-10" />
          <span className="sr-only">{t("You")}</span>
          <span>{score[0]}</span>
          <span aria-hidden className="shout-sm">{t("to")}</span>
          <span className="sr-only">{name}</span>
          <span>{score[1]}</span>
          <Face src={faces[1]} className="size-10" />
        </p>
        <p role="status" className="max-w-xl text-title-2-semibold text-balance">{say}</p>
      </div>
      <Countdown start={rival.start} now={now} />
      {asking ? (
        <section aria-label={t("Question")} className="card-in hud paper paper-sky absolute inset-x-0 bottom-0 mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 pt-5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div role="alert" className="flex flex-col gap-1 text-center">
            <p className="text-title-3-semibold">{slip ?? (asking.by ? t`${name} scored. Be right first and it doesn't count.` : t("You scored! Be right first and it counts."))}</p>
            <p className={cx("text-balance", asking.question.ask.length > 34 ? "text-title-1-bold" : "text-display-3-bold landscape:max-lg:text-title-1-bold")}>{asking.question.ask}</p>
          </div>
          <div className="grid grid-cols-3">
            {asking.question.options.map(({ text }, i) => (
              <Answer key={asking.question.id + i} n={i + 1} aria-pressed={picked === i} state={picked === i ? (slip ? "out" : "mine") : undefined} onClick={() => answer(i)}>{text}</Answer>
            ))}
          </div>
        </section>
      ) : read ? (
        <Explained question={read.question} words={read.hint} />
      ) : null}
    </>
  );
}

function Result({ world, state, later, duo }: { world: WorldRef; state: State; later: string; duo: ReturnType<typeof useMatch> }) {
  const { score: [you, rival], tried, knew, left } = state;
  const { name } = state.rival;
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  return (
    <Ended
      ref={panel}
      tone="sky"
      title={left ? t`${name} left` : you > rival ? t("You win") : t`${name} wins`}
      note={`${t`${Math.max(you, rival)} to ${Math.min(you, rival)}.`}${duo.note ? ` ${duo.note}` : ""}`}
      again={duo.other || duo.alone || left ? duo.label : undefined}
      none={t("Nobody asked you anything.")}
      tried={tried}
      later={later}
      knew={({ id }) => (knew.includes(id) ? [name] : [])}
      onDone={() => world.current?.stop()}
      onAgain={duo.go}
    />
  );
}
