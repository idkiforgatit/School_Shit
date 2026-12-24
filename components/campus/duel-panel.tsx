"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import { cx } from "@/utils/cx";
import { BigButton, Prompt, Stick } from "./controls";
import { HITS, type News } from "./duel";
import { FRIENDS, RIVAL } from "./people";
import { type Question, rightAnswer } from "./questions";
import { Ended, place, type Quiz, Sheet, type Taken, Topics, type Tried, useQuiz, Way } from "./quiz-panel";
import { Face, TouchButton, useKey } from "./ui";
import { useCover } from "./use-room";
import type { World } from "./world";

type WorldRef = RefObject<World | null>;
type Faces = [you?: string, rival?: string];
/** How the fight stands. */
type State = { question?: Question; solved: boolean; hits: [number, number]; balls: [number, number]; say: string; bad: boolean; tried: Tried[]; over: boolean };

const NAME = FRIENDS[RIVAL].name;
const FRESH: State = { solved: false, hits: [0, 0], balls: [0, 0], say: "", bad: false, tried: [], over: false };

/** The paper plane fight: choosing what it asks, flying, and what to look at again. */
export function DuelPanel({ world, faces }: { world: WorldRef; faces: Faces }) {
  const quiz = useQuiz("planes", 0.25);
  const [state, setState] = useState<State>();

  function takeOff() {
    const round = quiz.round((tried) => setState((s) => s && { ...s, tried: [...s.tried, tried] }));
    setState(FRESH);
    world.current?.fly(round.next, quiz.skill, (news: News) => {
      const duel = world.current?.flight?.duel;
      if (!duel) return;
      if (news.kind === "ask") round.asked();
      if (news.kind === "pop" && !(news.by && news.hint)) round.tried(news.question, news.by ? undefined : !news.hint);
      if (news.kind === "hit" && news.over) round.over(!news.by);
      const [you, rival] = duel.planes;
      setState((s) => s && { ...s, ...told(news, you.balls > 0), hits: [you.hits, rival.hits], balls: [you.balls, rival.balls], over: s.over || (news.kind === "hit" && news.over) });
    });
  }

  if (!state) return <Choose world={world} quiz={quiz} onGo={takeOff} />;
  return (
    <>
      <Flying world={world} state={state} faces={faces} />
      {state.over ? <Result world={world} state={state} cards={quiz.cards} onAgain={takeOff} /> : null}
    </>
  );
}

/** What happened, in a few words. `armed` is whether you have a paper ball. */
function told(news: News, armed: boolean): Partial<State> {
  if (news.kind === "ask") return { question: news.question, solved: false, say: "", bad: false };
  if (news.kind === "hit") return { say: news.by ? `${NAME} hit you` : `You hit ${NAME}!`, bad: Boolean(news.by) };
  if (news.kind === "throw") return {};
  const { by, hint, question } = news;
  if (by && hint) return { say: `${NAME} popped a wrong one. You get a paper ball.`, bad: false };
  if (by) return { solved: true, say: `${NAME} was faster. ${question.why}`, bad: true };
  if (hint) return { say: hint, bad: true };
  return armed ? { solved: true, say: `Right! Now hit ${NAME}.`, bad: false } : { solved: true, say: "That was the right one. Only the first try gets you paper balls.", bad: false };
}

/* ---------- before ---------- */

function Choose({ world, quiz, onGo }: { world: WorldRef; quiz: Quiz; onGo: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  useKey("KeyE", (down) => down && onGo());
  return (
    <Sheet ref={panel} label="Paper planes" actions={<TouchButton onClick={onGo} className="h-14 text-title-3-semibold">Take off</TouchButton>}>
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-title-1-semibold text-text-primary">You against {NAME}</h2>
        <p className="text-headline-regular text-text-secondary">
          Pop the balloon with the right answer to get two paper balls, then hit {NAME} with them. A wrong balloon gives {NAME} one. {HITS} hits win.
        </p>
      </div>
      <Topics quiz={quiz} />
      <p className="text-body-regular text-text-tertiary">Cards you make on the laptop show up here too. {NAME} is played by the computer.</p>
    </Sheet>
  );
}

/* ---------- in the air ---------- */

function Flying({ world, state, faces }: { world: WorldRef; state: State; faces: Faces }) {
  const { question, solved, hits, balls, say, bad, over } = state;
  const answers = useRef<(HTMLDivElement | null)[]>([]);
  const rival = useRef<HTMLDivElement>(null);
  const [locked, setLocked] = useState(false);
  const [flown, setFlown] = useState(false); // you know how to steer by now
  useEffect(() => {
    const timer = setTimeout(() => setFlown(true), 8000);
    return () => clearTimeout(timer);
  }, []);
  const fire = (down: boolean) => down && world.current?.flight?.fire();
  useKey("KeyE", fire);
  useKey("Space", fire);
  const armed = balls[0] > 0 && !over;

  useEffect(() => {
    world.current?.cover(0, 0, 0);
    return world.current?.onLabels(() => {
      const sights = world.current?.flight?.sights();
      if (!sights) return;
      setLocked(sights.locked); // React skips it when nothing changed
      const taken: Taken = [];
      answers.current.forEach((element, i) => {
        const balloon = sights.balloons[i];
        if (element) place(element, balloon && !balloon.gone ? balloon.on : undefined, taken);
      });
      if (rival.current) place(rival.current, sights.rival, taken, true);
    });
  }, [world]);

  return (
    <>
      <Stick hint={!flown} onSteer={(x, y) => { if (x || y) setFlown(true); world.current?.steer(x, y); }} />

      {/* What stands on the balloons. A name at the edge says where to turn */}
      {question?.options.map(({ text }, i) => (
        <div
          key={question.id + i}
          ref={(element) => {
            answers.current[i] = element;
          }}
          className="on-scene font-display group pointer-events-none invisible absolute top-0 left-0 flex items-center gap-1 text-title-1-bold whitespace-nowrap data-far:text-title-2-bold data-edge:text-title-3-semibold"
        >
          {text}
          <Way />
        </div>
      ))}
      <div ref={rival} className="on-scene font-display group pointer-events-none invisible absolute top-0 left-0 flex flex-col items-center gap-1 text-headline-semibold whitespace-nowrap data-edge:flex-row">
        <span
          className={cx(
            "size-14 rounded-full border-4 transition-[border-color,scale] duration-150 group-data-edge:hidden",
            locked ? "border-accent-500" : "scale-125 border-transparent",
          )}
        />
        {NAME}
        <Way />
      </div>

      {over ? null : (
        <>
          <div className="dark hud on-scene font-display pointer-events-none absolute inset-x-4 top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)] flex flex-col items-center gap-1 text-center lg:top-4 landscape:top-3">
            <div className="flex items-center gap-4">
              <Score name="You" face={faces[0]} hits={hits[0]} />
              <Score name={NAME} face={faces[1]} hits={hits[1]} flip />
            </div>
            <p aria-live="polite" className={cx("max-w-2xl text-balance", (question?.ask.length ?? 0) > 34 ? "text-title-2-bold" : "text-display-3-bold landscape:max-lg:text-title-1-bold")}>
              {question ? question.ask : "Here we go"}
              {question && solved ? <span className="ms-5 inline-block text-accent-500">{`${/^[−\d]/.test(rightAnswer(question)) && question.ask.includes("x") ? "x = " : ""}${rightAnswer(question)}`}</span> : null}
            </p>
            <p role="status" className={cx("max-w-xl text-title-2-semibold text-balance", say && !bad && "text-accent-500")}>
              {say || (balls[1] ? `${NAME} has ${balls[1] === 1 ? "a paper ball" : "paper balls"}. Swerve!` : "")}
            </p>
          </div>

          <div className="dark hud on-scene font-display pointer-events-none absolute inset-x-4 bottom-6 flex items-center justify-center gap-3 text-headline-medium pointer-coarse:hidden">
            {armed ? <Prompt label={balls[0] === 1 ? "Throw your last ball" : "Throw"} onPress={fire} className={cx("pointer-events-auto text-title-2-semibold", locked && "text-accent-500")} /> : flown ? null : "W climbs, S dives, A and D turn"}
          </div>
          <div className="dark hud font-display pointer-events-none absolute end-0 bottom-0 hidden flex-col items-center gap-2 pe-[max(1rem,env(safe-area-inset-right))] pb-[max(1rem,env(safe-area-inset-bottom))] select-none pointer-coarse:flex">
            <Balls count={balls[0]} />
            <BigButton label={locked ? "Throw" : undefined} idle="Throw" onPress={fire} className={cx("pointer-events-auto", !armed && "invisible")} />
          </div>
        </>
      )}
    </>
  );
}

function Score({ name, face, hits, flip }: { name: string; face?: string; hits: number; flip?: boolean }) {
  return (
    <span className={cx("flex items-center gap-2", flip && "flex-row-reverse")}>
      <Face src={face} className="size-8" />
      <span className="sr-only">{`${name}: ${hits} of ${HITS} hits`}</span>
      <span aria-hidden className={cx("flex gap-1", flip && "flex-row-reverse")}>
        {Array.from({ length: HITS }, (_, i) => (
          <span key={i} className={cx("size-3 rounded-full border-2 border-text-primary", i < hits && "bg-text-primary")} />
        ))}
      </span>
    </span>
  );
}

/** The paper balls you have left. */
const Balls = ({ count }: { count: number }) => (
  <span aria-hidden className="flex h-5 gap-1.5">
    {Array.from({ length: count }, (_, i) => <span key={i} className="size-5 rounded-full border-2 border-background-primary-default bg-text-primary" />)}
  </span>
);

/* ---------- after ---------- */

function Result({ world, state, cards, onAgain }: { world: WorldRef; state: State; cards: boolean; onAgain: () => void }) {
  const { hits: [you, rival], tried } = state;
  const panel = useRef<HTMLDivElement>(null);
  return (
    <Ended
      ref={panel}
      title={you > rival ? `You win, ${you} to ${rival}` : `${NAME} wins, ${rival} to ${you}`}
      none={`${NAME} popped every balloon first.`}
      tried={tried}
      cards={cards}
      onDone={() => world.current?.stop()}
      onAgain={onAgain}
    />
  );
}
