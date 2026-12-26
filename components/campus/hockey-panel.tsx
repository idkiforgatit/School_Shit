"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import { cx } from "@/utils/cx";
import { DUO, type News, POINTS } from "./hockey";
import type { Match } from "./match";
import { FRIENDS, RIVAL } from "./people";
import type { Question } from "./questions";
import { Ended, Explained, type Quiz, Sheet, type Tried, useQuiz } from "./quiz-panel";
import { t } from "./say";
import { Answer, Face, useKey } from "./ui";
import { useCover, useFaces } from "./use-room";
import { Against, Countdown, type Rival, useMatch } from "./use-match";
import type { Together } from "./use-friends";
import type { Me } from "./wardrobe";
import type { World } from "./world";

type WorldRef = RefObject<World | null>;
type State = { score: [number, number]; asking?: { question: Question; by: number }; read?: { question: Question; hint: string }; say: string; tried: Tried[]; /** What your friend got right, by id. */ knew: string[]; over: boolean;
  /** Your friend is gone. */
  left?: boolean;
  /** A friend, when it is one you play against. */
  rival?: Rival;
  /** What you answered them, and what was wrong with it. */
  picked?: number;
  slip?: string;
};

/** The rival. */
const nameOf = (rival?: Rival) => rival?.name ?? t(FRIENDS[RIVAL].name);
const fresh = (): State => ({ score: [0, 0], say: t("First hit is yours"), tried: [], knew: [], over: false });

/** Air hockey: choosing what it asks, playing, and what to look at again. */
export function HockeyPanel({ world, faces, together, me }: { world: WorldRef; faces: [you?: string, rival?: string]; together: Together; me: Me }) {
  const quiz = useQuiz("hockey", 0.25);
  const [state, setState] = useState<State>();
  const { say, tried } = state ?? {};
  useEffect(() => {
    if (!say) return;
    const timer = setTimeout(() => setState((s) => s && { ...s, say: "" }), 2200);
    return () => clearTimeout(timer);
  }, [say, tried]);

  const duo = useMatch("hockey", { world, together, quiz, me, onStart: start });
  const theirs = useFaces([state?.rival?.look ?? FRIENDS[RIVAL].look])[0];

  function start(match?: Match, next?: () => Question, rival?: Rival) {
    const round = quiz.round((tried) => setState((s) => s && { ...s, tried: [...s.tried, tried] }));
    const name = nameOf(rival);
    setState({ ...fresh(), rival, ...(match && { say: match.side ? t`First hit is for ${name}` : t("First hit is yours") }) });
    world.current?.hockey(next ?? round.next, quiz.skill, (news: News) => {
      if (news.kind === "hit") return;
      if (news.kind === "goal") round.asked();
      if (news.kind === "right" || news.kind === "wrong") round.tried(news.question, news.kind === "right");
      if (news.kind === "missed" && !news.who) round.tried(news.question, false);
      if (news.kind === "settled") round.tried(news.question, news.who ? undefined : news.who === 0 && !news.hint);
      if (news.kind === "over" && !match) round.over(news.won);
      const score = world.current?.rink?.game.score;
      const knew = news.kind === "settled" && news.who && !news.hint ? [news.question.id] : [];
      setState((s) => s && { ...s, ...told(news, s, name), knew: [...s.knew, ...knew], score: score ? [...score] : s.score, over: s.over || news.kind === "over" || news.kind === "left" });
    }, match);
  }
  const alone = () => {
    duo.forget();
    start();
  };
  const answer = (i: number) => {
    if (!state?.asking || state.picked !== undefined) return;
    if (state.rival) setState({ ...state, picked: i });
    world.current?.rink?.answer(i);
  };

  if (state && (!state.over || state.read)) return <Playing world={world} state={state} faces={[faces[0], theirs]} now={together.now} onAnswer={answer} onRead={() => setState({ ...state, read: undefined })} />;
  if (duo.waiting) return duo.waiting;
  if (!state) return <Choose world={world} quiz={quiz} duo={duo} onGo={alone} />;
  return <Result world={world} state={state} later={quiz.later} other={duo.other} note={duo.note} onAgain={duo.other ? duo.join : state.rival && !state.left ? duo.challenge : alone} />;
}

/** What happened, in a few words. */
function told(news: News, { slip, rival }: State, name: string): Partial<State> {
  if (news.kind === "goal") return { asking: news, say: "", picked: undefined, slip: undefined };
  if (news.kind === "left") return { asking: undefined, read: undefined, left: true, say: "" };
  if (news.kind === "serve") return { read: undefined };
  if (news.kind === "over" && rival) return { read: undefined };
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
  if (news.kind === "right") return { asking: undefined, say: news.by ? t("Right! That goal doesn't count.") : t("Right! Your goal counts.") };
  if (news.kind === "wrong") return { asking: undefined, read: news, say: "" };
  return {};
}

function Choose({ world, quiz, duo, onGo }: { world: WorldRef; quiz: Quiz; duo: ReturnType<typeof useMatch>; onGo: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  useKey("KeyE", (down) => down && (duo.other ? duo.join() : duo.friends ? duo.challenge() : onGo()));
  return (
    <Sheet ref={panel} label={t("Air hockey")} title={t("Air hockey")} tone="sky" shape="rink" quiz={quiz} actions={<Against duo={duo} tone="tomato" alone={t`Play ${nameOf()}`} onGo={onGo} />}>
      <p className="text-title-3-medium">{duo.friends ? t`A question after every goal. Who is right first decides if it counts. First to ${DUO}.` : t`A question after every goal. Right, and yours counts or ${nameOf()}'s doesn't. First to ${POINTS}.`}</p>
      <p role="status" className="text-title-3-semibold empty:hidden">{duo.note}</p>
    </Sheet>
  );
}

function Playing({ world, state, faces, now, onAnswer: answer, onRead }: { world: WorldRef; state: State; faces: [you?: string, rival?: string]; now: () => number; onAnswer: (i: number) => void; onRead: () => void }) {
  const { score, asking, read, say, rival, picked, slip } = state;
  const name = nameOf(rival);
  useEffect(() => world.current?.cover(0, 0, 0), [world]);
  const goOn = () => {
    if (!read || rival) return;
    world.current?.rink?.game.leave();
    onRead();
  };
  useKey("Digit1", (down) => down && answer(0));
  useKey("Digit2", (down) => down && answer(1));
  useKey("Digit3", (down) => down && answer(2));
  useKey("KeyE", (down) => down && goOn());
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
      {rival ? <Countdown start={rival.start} now={now} /> : null}
      {asking ? (
        <section aria-label={t("Question")} className="card-in hud paper paper-sky absolute inset-x-0 bottom-0 mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 pt-5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div role="alert" className="flex flex-col gap-1 text-center">
            <p className="text-title-3-semibold">{slip ?? (rival ? (asking.by ? t`${name} scored. Be right first and it doesn't count.` : t("You scored! Be right first and it counts.")) : asking.by ? t`${name} scored. Get this right and it doesn't count.` : t("You scored! Get this right and it counts."))}</p>
            <p className={cx("text-balance", asking.question.ask.length > 34 ? "text-title-1-bold" : "text-display-3-bold landscape:max-lg:text-title-1-bold")}>{asking.question.ask}</p>
          </div>
          <div className="grid grid-cols-3">
            {asking.question.options.map(({ text }, i) => (
              <Answer key={asking.question.id + i} n={i + 1} aria-pressed={picked === i} state={picked === i ? (slip ? "out" : "mine") : undefined} onClick={() => answer(i)}>{text}</Answer>
            ))}
          </div>
        </section>
      ) : read ? (
        <Explained question={read.question} words={read.hint} onGo={rival ? undefined : goOn} />
      ) : null}
    </>
  );
}

function Result({ world, state, later, other, note, onAgain }: { world: WorldRef; state: State; later: string; other?: string; note: string; onAgain: () => void }) {
  const { score: [you, rival], tried, knew, left } = state;
  const name = nameOf(state.rival);
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  return (
    <Ended
      ref={panel}
      tone="sky"
      title={left ? t`${name} left` : you > rival ? t("You win") : t`${name} wins`}
      note={`${t`${Math.max(you, rival)} to ${Math.min(you, rival)}.`}${note ? ` ${note}` : ""}`}
      again={other ? t`Join ${other}` : left ? t`Play ${nameOf()}` : undefined}
      none={t("Nobody asked you anything.")}
      tried={tried}
      later={later}
      knew={({ id }) => (knew.includes(id) ? [name] : [])}
      onDone={() => world.current?.stop()}
      onAgain={onAgain}
    />
  );
}
