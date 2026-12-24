"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import { Kbd } from "@/components/base/kbd/kbd";
import { cx } from "@/utils/cx";
import { type News, POINTS } from "./hockey";
import { FRIENDS, RIVAL } from "./people";
import type { Question } from "./questions";
import { Ended, Explained, type Quiz, Sheet, Topics, type Tried, useQuiz } from "./quiz-panel";
import { Face, TouchButton, useKey } from "./ui";
import { useCover } from "./use-room";
import type { World } from "./world";

type WorldRef = RefObject<World | null>;
type State = { score: [number, number]; asking?: { question: Question; by: number }; read?: { question: Question; hint: string }; say: string; tried: Tried[]; over: boolean };

const NAME = FRIENDS[RIVAL].name;
const FRESH: State = { score: [0, 0], say: "First hit is yours", tried: [], over: false };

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
    setState(FRESH);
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
  if (news.kind === "right") return { asking: undefined, say: news.by ? "Right! That goal doesn't count." : "Right! Your goal counts." };
  if (news.kind === "wrong") return { asking: undefined, read: news, say: "" };
  return {};
}

function Choose({ world, quiz, onGo }: { world: WorldRef; quiz: Quiz; onGo: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  useKey("KeyE", (down) => down && onGo());
  return (
    <Sheet ref={panel} label="Air hockey" actions={<TouchButton onClick={onGo} className="h-14 text-title-3-semibold">Play</TouchButton>}>
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-title-1-semibold text-text-primary">Air hockey against {NAME}</h2>
        <p className="text-headline-regular text-text-secondary">
          After every goal there is a question. Yours only counts if you get it right, and a right answer takes {NAME}&apos;s goal away. First to {POINTS} wins.
        </p>
      </div>
      <Topics quiz={quiz} />
      <p className="text-body-regular text-text-tertiary">{NAME} is played by the computer.</p>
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
        aria-label="The table. Move your mallet with the mouse, a finger or W, A, S and D."
        className="absolute inset-0 touch-none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          aim(e.clientX, e.clientY, e.pointerType === "touch");
        }}
        onPointerMove={(e) => aim(e.clientX, e.clientY, e.pointerType === "touch")}
      />
      <div className="dark hud on-scene font-display pointer-events-none absolute inset-x-4 top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)] flex flex-col items-center gap-1 text-center lg:top-4 landscape:top-3">
        <p className="flex items-center gap-3 text-display-3-bold tabular-nums">
          <Face src={faces[0]} className="size-8" />
          <span className="sr-only">You</span>
          <span>{score[0]}</span>
          <span className="sr-only">{NAME}</span>
          <span>{score[1]}</span>
          <Face src={faces[1]} className="size-8" />
        </p>
        <p role="status" className="max-w-xl text-title-2-semibold text-balance">{say}</p>
      </div>
      {asking ? (
        <section aria-label="Question" className="dark hud font-display absolute inset-x-0 bottom-0 mx-auto flex w-full max-w-2xl flex-col gap-3 rounded-t-3xl bg-background-primary-default px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div role="alert" className="flex flex-col gap-1 text-center text-text-primary">
            <p className="text-title-3-semibold">{asking.by ? `${NAME} scored. Get this right and it doesn't count.` : "You scored! Get this right and it counts."}</p>
            <p className={cx("text-balance", asking.question.ask.length > 34 ? "text-title-1-bold" : "text-display-3-bold landscape:max-lg:text-title-1-bold")}>{asking.question.ask}</p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {asking.question.options.map(({ text }, i) => (
              <TouchButton key={asking.question.id + i} variant="secondary" onClick={() => answer(i)} className="h-auto min-h-14 bg-background-primary-default px-2 py-2 text-title-3-semibold whitespace-normal *:shrink">
                <Kbd aria-hidden className="me-1 hidden size-6 rounded-md pointer-fine:inline-flex">{i + 1}</Kbd>
                {text}
              </TouchButton>
            ))}
          </div>
        </section>
      ) : read ? (
        <Explained sheet question={read.question} words={read.hint} onGo={goOn} />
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
      title={you > rival ? `You win, ${you} to ${rival}` : `${NAME} wins, ${rival} to ${you}`}
      none="Nobody asked you anything."
      tried={tried}
      cards={cards}
      onDone={() => world.current?.stop()}
      onAgain={onAgain}
    />
  );
}
