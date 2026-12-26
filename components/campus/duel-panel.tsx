"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import { cx } from "@/utils/cx";
import { BigButton, Prompt, Stick } from "./controls";
import { HITS, type News } from "./duel";
import { FRIENDS, RIVAL } from "./people";
import { findsX, own, type Question, rightAnswer } from "./questions";
import { Ended, place, type Quiz, Sheet, type Taken, type Tried, useQuiz, Way } from "./quiz-panel";
import { t } from "./say";
import { Against, Countdown, type Rival, useMatch } from "./use-match";
import type { Together } from "./use-friends";
import type { Me } from "./wardrobe";
import type { Match } from "./match";
import { Face, useKey } from "./ui";
import { useCover, useFaces } from "./use-room";
import type { World } from "./world";

type WorldRef = RefObject<World | null>;
type Faces = [you?: string, rival?: string];
/** How the fight stands. */
type State = { question?: Question; solved: boolean; hits: [number, number]; balls: [number, number]; say: string; bad: boolean; tried: Tried[]; /** What your friend got right, by id. */ knew: string[]; over: boolean; /** Your friend is gone. */ left?: boolean; /** A friend, when it is one you fly against. */ rival?: Rival };

/** The rival. */
const nameOf = (rival?: Rival) => rival?.name ?? t(FRIENDS[RIVAL].name);
const FRESH: State = { solved: false, hits: [0, 0], balls: [0, 0], say: "", bad: false, tried: [], knew: [], over: false };

/** The paper plane fight: choosing what it asks, flying, and what to look at again. */
export function DuelPanel({ world, faces, together, me }: { world: WorldRef; faces: Faces; together: Together; me: Me }) {
  const quiz = useQuiz("planes", 0.25);
  const [state, setState] = useState<State>();

  const duo = useMatch("planes", { world, together, quiz, me, onStart: takeOff });
  const theirs = useFaces([state?.rival?.look ?? FRIENDS[RIVAL].look])[0];

  function takeOff(match?: Match, next?: () => Question, rival?: Rival) {
    const round = quiz.round((tried) => setState((s) => s && { ...s, tried: [...s.tried, tried] }));
    const name = nameOf(rival);
    setState({ ...FRESH, rival });
    world.current?.fly(next ?? round.next, quiz.skill, (news: News) => {
      const duel = world.current?.flight?.duel;
      if (!duel) return;
      if (news.kind === "ask") round.asked();
      if (news.kind === "pop" && !(news.by && news.hint)) round.tried(news.question, news.by ? undefined : !news.hint);
      if (news.kind === "hit" && news.over && !match) round.over(!news.by);
      const [you, rival] = duel.planes;
      const knew = match && news.kind === "pop" && news.by && !news.hint ? [news.question.id] : [];
      setState((s) => s && { ...s, ...told(news, you.balls > 0, name), knew: [...s.knew, ...knew], hits: [you.hits, rival.hits], balls: [you.balls, rival.balls], over: s.over || news.kind === "left" || (news.kind === "hit" && news.over) });
    }, match);
  }
  const alone = () => {
    duo.forget();
    takeOff();
  };

  if (state && !state.over) return <Flying world={world} state={state} faces={[faces[0], theirs]} now={together.now} />;
  if (duo.waiting) return duo.waiting;
  if (!state) return <Choose world={world} quiz={quiz} duo={duo} onGo={alone} />;
  return (
    <>
      <Flying world={world} state={state} faces={faces} now={together.now} />
      <Result world={world} state={state} later={quiz.later} other={duo.other} note={duo.note} onAgain={duo.other ? duo.join : state.rival && !state.left ? duo.challenge : alone} />
    </>
  );
}

/** What happened, in a few words. `armed` is whether you have a paper ball. */
function told(news: News, armed: boolean, name: string): Partial<State> {
  if (news.kind === "left") return { left: true, say: "" };
  if (news.kind === "ask") return { question: news.question, solved: false, say: "", bad: false };
  if (news.kind === "hit") return { say: news.by ? t`${name} hit you` : t`You hit ${name}!`, bad: Boolean(news.by) };
  if (news.kind === "throw") return {};
  const { by, hint, question } = news;
  if (by && hint) return { say: t`${name} popped a wrong one. You get a paper ball.`, bad: false };
  if (by) return { solved: true, say: t`${name} was faster. ${own(question.why)}`, bad: true };
  if (hint) return { say: hint, bad: true };
  return armed ? { solved: true, say: t`Right! Now hit ${name}.`, bad: false } : { solved: true, say: t("That was the right one. Only the first try gets you paper balls."), bad: false };
}

/* ---------- before ---------- */

function Choose({ world, quiz, duo, onGo }: { world: WorldRef; quiz: Quiz; duo: ReturnType<typeof useMatch>; onGo: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  useKey("KeyE", (down) => down && (duo.other ? duo.join() : duo.friends ? duo.challenge() : onGo()));
  return (
    <Sheet ref={panel} label={t("Paper planes")} title={t("Fly!")} tone="blue" shape="wing" quiz={quiz} actions={<Against duo={duo} tone="marigold" alone={t("Take off")} onGo={onGo} />}>
      <p className="text-title-3-medium">
        {t("The right balloon gives you paper balls.")}
        <br />
        {duo.friends ? t`${HITS} hits win.` : t`Hit ${nameOf()} with ${HITS} and you win.`}
      </p>
      <p role="status" className="text-title-3-semibold empty:hidden">{duo.note}</p>
    </Sheet>
  );
}

/* ---------- in the air ---------- */

function Flying({ world, state, faces, now }: { world: WorldRef; state: State; faces: Faces; now: () => number }) {
  const name = nameOf(state.rival);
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
      {state.rival && !over ? <Countdown start={state.rival.start} now={now} /> : null}
      {over ? null : <Stick hint={!flown} onSteer={(x, y) => { if (x || y) setFlown(true); world.current?.steer(x, y); }} />}

      {/* What stands on the balloons. A name at the edge says where to turn */}
      {over ? null : question?.options.map(({ text }, i) => (
        <div
          key={question.id + i}
          dir="auto"
          ref={(element) => {
            answers.current[i] = element;
          }}
          className="on-scene group pointer-events-none invisible absolute top-0 left-0 flex items-center gap-1 text-title-1-bold whitespace-nowrap data-far:text-title-2-bold data-edge:text-title-3-semibold"
        >
          {text}
          <Way />
        </div>
      ))}
      <div ref={rival} className={cx(over && "hidden", "on-scene group pointer-events-none invisible absolute top-0 left-0 flex flex-col items-center gap-1 text-headline-semibold whitespace-nowrap data-edge:flex-row")}>
        <span
          className={cx(
            "size-14 rounded-full border-4 transition-[border-color,scale] duration-150 group-data-edge:hidden",
            locked ? "border-accent-500" : "scale-125 border-transparent",
          )}
        />
        <bdi>{name}</bdi>
        <Way />
      </div>

      {over ? null : (
        <>
          <div className="hud on-scene pointer-events-none absolute inset-x-4 top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)] flex flex-col items-center gap-1 text-center lg:top-4 landscape:top-3">
            <div className="flex items-center gap-4">
              <Score name={t("You")} face={faces[0]} hits={hits[0]} />
              <Score name={name} face={faces[1]} hits={hits[1]} flip />
            </div>
            <p aria-live="polite" className={cx("paper paper-white max-w-2xl px-6 py-2 text-balance", (question?.ask.length ?? 0) > 34 ? "text-title-2-bold" : "text-display-3-bold landscape:max-lg:text-display-4-bold")}>
              {question ? question.ask : t("Here we go")}
              {question && solved ? <span className="text-state-success-text">{`\u2003${question.id === question.ask && findsX(question.ask) ? "x = " : ""}${rightAnswer(question)}`}</span> : null}
            </p>
            <p role="status" className={cx("max-w-xl text-title-2-semibold text-balance", say && !bad && "text-accent-500")}>
              {say || (balls[1] ? balls[1] === 1 ? t`${name} has a paper ball. Swerve!` : t`${name} has paper balls. Swerve!` : "")}
            </p>
          </div>

          <div className="hud on-scene pointer-events-none absolute inset-x-4 bottom-6 flex items-center justify-center gap-3 text-headline-medium pointer-coarse:hidden">
            {armed ? <Prompt label={balls[0] === 1 ? t("Throw your last ball") : t("Throw")} onPress={fire} tone={locked ? "tomato" : "white"} className="pointer-events-auto" /> : flown ? null : t("W climbs, S dives, A and D turn")}
          </div>
          <div dir="ltr" className="hud pointer-events-none absolute end-0 bottom-3 hidden flex-col items-end gap-2 select-none pointer-coarse:flex">
            <Balls count={balls[0]} />
            <BigButton label={locked ? t("Throw") : undefined} idle={t("Throw")} onPress={fire} className={cx("pointer-events-auto", !armed && "invisible")} />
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
      <span className="sr-only">{t`${name}: ${hits} of ${HITS} hits`}</span>
      <span aria-hidden className={cx("flex gap-1", flip && "flex-row-reverse")}>
        {Array.from({ length: HITS }, (_, i) => (
          <span key={i} className={cx("size-3.5 rounded-full border-3 border-current", i < hits && "border-accent-500 bg-accent-500")} />
        ))}
      </span>
    </span>
  );
}

/** The paper balls you have left. */
const Balls = ({ count }: { count: number }) => (
  <span aria-hidden className="flex h-5 gap-1.5 pe-4">
    {Array.from({ length: count }, (_, i) => <span key={i} className="size-5 rounded-full border-2 border-(--ink) bg-(--white)" />)}
  </span>
);

/* ---------- after ---------- */

function Result({ world, state, later, other, note, onAgain }: { world: WorldRef; state: State; later: string; other?: string; note: string; onAgain: () => void }) {
  const { hits: [you, rival], tried, knew, left } = state;
  const name = nameOf(state.rival);
  const panel = useRef<HTMLDivElement>(null);
  return (
    <Ended
      ref={panel}
      tone="blue"
      title={left ? t`${name} left` : you > rival ? t("You win") : t`${name} wins`}
      note={`${t`${Math.max(you, rival)} to ${Math.min(you, rival)}.`}${note ? ` ${note}` : ""}`}
      none={left ? "" : t`${name} popped every balloon first.`}
      again={other ? t`Join ${other}` : left ? t`Play ${nameOf()}` : undefined}
      tried={tried}
      later={later}
      knew={({ id }) => (knew.includes(id) ? [name] : [])}
      onDone={() => world.current?.stop()}
      onAgain={onAgain}
    />
  );
}
