"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import { cx } from "@/utils/cx";
import { type News, POINTS } from "./hockey";
import { FRIENDS, RIVAL } from "./people";
import type { Question } from "./questions";
import { Ended, Explained, type Quiz, Sheet, type Tried, useQuiz } from "./quiz-panel";
import { t } from "./say";
import { Answer, Face, Slab, useKey } from "./ui";
import { useCover } from "./use-room";
import type { World } from "./world";

type WorldRef = RefObject<World | null>;
type State = { score: [number, number]; asking?: { question: Question; by: number }; read?: { question: Question; hint: string }; say: string; tried: Tried[]; over: boolean };

/** The rival. */
const NAME = () => t(FRIENDS[RIVAL].name);
const fresh = (): State => ({ score: [0, 0], say: t("First hit is yours"), tried: [], over: false });

/** Air hockey: choosing what it asks, playing, and what to look at again. */
export function HockeyPanel({ world, faces }: { world: WorldRef; faces: [you?: string, rival?: string] }) {
  const quiz = useQuiz("hockey", 0.25);
  const [state, setState] = useState<State>();
  const { say, tried } = state ?? {};
  useEffect(() => {
    if (!say) return;
    const timer = setTimeout(() => setState((s) => s && { ...s, say: "" }), 2200);
    return () => clearTimeout(timer);
  }, [say, tried]);

  function start() {
    const round = quiz.round((tried) => setState((s) => s && { ...s, tried: [...s.tried, tried] }));
    setState(fresh());
    world.current?.hockey(round.next, quiz.skill, (news: News) => {
      if (news.kind === "hit") return;
      if (news.kind === "goal") round.asked();
      if (news.kind === "right" || news.kind === "wrong") round.tried(news.question, news.kind === "right");
      if (news.kind === "over") round.over(news.won);
      const score = world.current?.rink?.game.score;
      setState((s) => s && { ...s, ...told(news), score: score ? [...score] : s.score, over: s.over || news.kind === "over" });
    });
  }

  if (!state) return <Choose world={world} quiz={quiz} onGo={start} />;
  if (state.over && !state.read) return <Result world={world} state={state} cards={quiz.cards} onAgain={start} />;
  return <Playing world={world} state={state} faces={faces} onRead={() => setState({ ...state, read: undefined })} />;
}

/** What happened, in a few words. */
function told(news: News): Partial<State> {
  if (news.kind === "goal") return { asking: news, say: "" };
  if (news.kind === "right") return { asking: undefined, say: news.by ? t("Right! That goal doesn't count.") : t("Right! Your goal counts.") };
  if (news.kind === "wrong") return { asking: undefined, read: news, say: "" };
  return {};
}

function Choose({ world, quiz, onGo }: { world: WorldRef; quiz: Quiz; onGo: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  useKey("KeyE", (down) => down && onGo());
  return (
    <Sheet ref={panel} label={t("Air hockey")} title={t("Air hockey")} tone="sky" shape="rink" quiz={quiz} actions={<Slab size="l" tone="tomato" letter="E" onClick={onGo}>{t`Play ${NAME()}`}</Slab>}>
      <p className="text-title-3-medium">{t`A question after every goal. Right, and yours counts or ${NAME()}'s doesn't. First to ${POINTS}.`}</p>
    </Sheet>
  );
}

function Playing({ world, state, faces, onRead }: { world: WorldRef; state: State; faces: [you?: string, rival?: string]; onRead: () => void }) {
  const { score, asking, read, say } = state;
  useEffect(() => world.current?.cover(0, 0, 0), [world]);
  const answer = (i: number) => asking && world.current?.rink?.answer(i);
  const goOn = () => {
    if (!read) return;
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
          <span className="sr-only">{NAME()}</span>
          <span>{score[1]}</span>
          <Face src={faces[1]} className="size-10" />
        </p>
        <p role="status" className="max-w-xl text-title-2-semibold text-balance">{say}</p>
      </div>
      {asking ? (
        <section aria-label={t("Question")} className="card-in hud paper paper-sky absolute inset-x-0 bottom-0 mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 pt-5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div role="alert" className="flex flex-col gap-1 text-center">
            <p className="text-title-3-semibold">{asking.by ? t`${NAME()} scored. Get this right and it doesn't count.` : t("You scored! Get this right and it counts.")}</p>
            <p className={cx("text-balance", asking.question.ask.length > 34 ? "text-title-1-bold" : "text-display-3-bold landscape:max-lg:text-title-1-bold")}>{asking.question.ask}</p>
          </div>
          <div className="grid grid-cols-3">
            {asking.question.options.map(({ text }, i) => (
              <Answer key={asking.question.id + i} n={i + 1} onClick={() => answer(i)}>{text}</Answer>
            ))}
          </div>
        </section>
      ) : read ? (
        <Explained question={read.question} words={read.hint} onGo={goOn} />
      ) : null}
    </>
  );
}

function Result({ world, state, cards, onAgain }: { world: WorldRef; state: State; cards: boolean; onAgain: () => void }) {
  const { score: [you, rival], tried } = state;
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  return (
    <Ended
      ref={panel}
      tone="sky"
      title={you > rival ? t("You win") : t`${NAME()} wins`}
      note={t`${Math.max(you, rival)} to ${Math.min(you, rival)}.`}
      none={t("Nobody asked you anything.")}
      tried={tried}
      cards={cards}
      onDone={() => world.current?.stop()}
      onAgain={onAgain}
    />
  );
}
