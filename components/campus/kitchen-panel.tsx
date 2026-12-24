"use client";
// What is on screen while you cook: what to bake, a question for each thing that goes into the bowl, and taking it out in time.

import { type RefObject, useEffect, useRef, useState } from "react";
import { cx } from "@/utils/cx";
import { pictures } from "./food";
import type { Question } from "./questions";
import { Explained, type Quiz, Sheet, useQuiz } from "./quiz-panel";
import { done, FLAWS, RECIPES } from "./recipes";
import { t } from "./say";
import { Answer, Slab, useKey } from "./ui";
import { useCover } from "./use-room";
import type { World } from "./world";

type WorldRef = RefObject<World | null>;
type Round = ReturnType<Quiz["round"]>;
type Bowl = { what: number; flaws: number; answered: number; question?: Question; /** Yours was wrong. */ read?: boolean; round: Round };

const STATUS = { raw: () => t("Still dough"), golden: () => t("Golden, take it out"), burnt: () => t("It burns") };

export function KitchenPanel({ world }: { world: WorldRef }) {
  const quiz = useQuiz("kitchen", 0.5);
  const [bowl, setBowl] = useState<Bowl>();
  const [oven, setOven] = useState<ReturnType<World["kitchen"]["oven"]>>([]);
  const [more, setMore] = useState(false); // there is something in the oven, but you want to bake another
  const kitchen = world.current?.kitchen;

  useEffect(() => {
    const kitchen = world.current?.kitchen;
    const look = () => setOven(kitchen?.oven() ?? []);
    look();
    const timer = setInterval(look, 250);
    return () => {
      clearInterval(timer);
      kitchen?.mix();
      kitchen?.look("counter");
    };
  }, [world]);

  const baking = oven.some(({ what }) => what);
  const ready = bowl?.answered === FLAWS.length && !bowl.read;
  const watching = ready || (baking && !more && !bowl);
  useEffect(() => kitchen?.look(watching ? "oven" : "counter"), [kitchen, watching]);
  // It goes in as soon as there is room
  useEffect(() => {
    if (!ready || !bowl || !oven.some(({ what }) => !what) || !kitchen?.put(bowl.what, bowl.flaws)) return;
    kitchen.mix();
    bowl.round.over(!bowl.flaws);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the oven is outside of React
    setOven(kitchen.oven());
    setBowl(undefined);
    setMore(false);
  }, [ready, bowl, oven, kitchen]);

  function start(what: number) {
    const round = quiz.round(() => {});
    kitchen?.mix(0);
    setBowl({ what, flaws: 0, answered: 0, question: round.next(), round });
  }
  function answer(i: number) {
    if (!bowl?.question || bowl.read) return;
    const option = bowl.question.options[i];
    if (!option) return;
    const right = option.hint === undefined;
    bowl.round.tried(bowl.question, right);
    const flaw = right ? 0 : FLAWS[bowl.answered].bit;
    const answered = bowl.answered + 1;
    kitchen?.mix(answered, flaw);
    setBowl({ ...bowl, answered, flaws: bowl.flaws | flaw, read: !right, question: right ? next(bowl.round, answered) : bowl.question });
  }
  const next = (round: Round, answered: number) => {
    if (answered === FLAWS.length) return undefined;
    round.asked();
    return round.next();
  };

  const goOn = () => void (bowl?.read && setBowl({ ...bowl, read: false, question: next(bowl.round, bowl.answered) }));
  useKey("KeyE", (down) => down && goOn());

  if (bowl?.read && bowl.question) return <Explained question={bowl.question} words={t(FLAWS[bowl.answered - 1].says)} onGo={goOn} />;
  if (bowl?.question) return <Asking bowl={bowl} question={bowl.question} onPick={answer} world={world} />;
  if (watching)
    return (
      <Watching
        world={world}
        oven={oven}
        full={ready}
        onTake={(i) => {
          if (!kitchen?.take(i)) return;
          setOven(kitchen.oven());
          if (!ready) world.current?.stop(); // it is in your hand now
        }}
        onMore={() => setMore(true)}
      />
    );
  return <Menu world={world} quiz={quiz} onPick={start} />;
}

function Menu({ world, quiz, onPick }: { world: WorldRef; quiz: Quiz; onPick: (what: number) => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState<string[]>([]);
  useCover(world, panel);
  useEffect(() => {
    let here = true;
    void world.current?.kitchen.ready.then(pictures).then((all) => here && setShown(all));
    return () => void (here = false);
  }, [world]);
  const tile = (name: string, picture: string | undefined, act: () => void, large = false) => (
    <li key={name} className={large ? "col-span-2 row-span-2" : undefined}>
      <button
        type="button"
        onClick={act}
        className="group flex h-full w-full cursor-pointer flex-col items-center justify-end gap-2 pb-2 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
      >
        <span aria-hidden className="aspect-square w-full bg-contain bg-center bg-no-repeat transition-transform duration-150 group-hover:-translate-y-1 motion-reduce:transition-none" style={{ backgroundImage: picture && `url(${picture})` }} />
        <span className={cx("shout text-center", large ? "shout-sm" : "shout-xs")}>{name}</span>
      </button>
    </li>
  );
  return (
    <Sheet ref={panel} label={t("Cook")} title={t("Cook")} tone="marigold" small quiz={quiz}>
      <ul className="grid grid-cols-3 gap-x-2 gap-y-3 sm:grid-cols-4">
        {tile(t("The burger"), shown[RECIPES.length], () => {
          world.current?.stop();
          world.current?.kitchen.toBurger();
        }, true)}
        {RECIPES.map(({ prop, name }, i) => tile(t(name), shown[i], () => onPick(RECIPES.findIndex((r) => r.prop === prop) + 1)))}
      </ul>
    </Sheet>
  );
}

function Asking({ world, bowl, question, onPick }: { world: WorldRef; bowl: Bowl; question: Question; onPick: (i: number) => void }) {
  const panel = useRef<HTMLElement>(null);
  useCover(world, panel);
  useKey("Digit1", (down) => down && onPick(0));
  useKey("Digit2", (down) => down && onPick(1));
  useKey("Digit3", (down) => down && onPick(2));
  return (
    <section ref={panel} aria-label={t("Question")} className="hud paper paper-marigold absolute inset-x-0 bottom-0 mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 pt-5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div key={question.id + bowl.answered} role="alert" className="card-in flex flex-col gap-1 text-center">
        <p className="text-title-3-semibold">{t`${t(RECIPES[bowl.what - 1].name)}, ${bowl.answered + 1} of ${FLAWS.length}`}</p>
        <p className={cx("text-balance", question.ask.length > 34 ? "text-title-1-bold" : "text-display-3-bold landscape:max-lg:text-title-1-bold")}>{question.ask}</p>
      </div>
      <div className="grid grid-cols-3">
        {question.options.map(({ text }, i) => (
          <Answer key={question.id + bowl.answered + i} n={i + 1} onClick={() => onPick(i)}>{text}</Answer>
        ))}
      </div>
    </section>
  );
}

/** You look into the oven. How it is doing you have to see for yourself. */
function Watching({ world, oven, full, onTake, onMore }: { world: WorldRef; oven: ReturnType<World["kitchen"]["oven"]>; full: boolean; onTake: (i: number) => void; onMore: () => void }) {
  const panel = useRef<HTMLElement>(null);
  useCover(world, panel);
  const inside = oven.flatMap(({ what, seconds }, i) => (what ? [{ what, i, how: done(seconds) }] : []));
  const take = (n: number) => inside[n] && onTake(inside[n].i);
  useKey("KeyE", (down) => down && take(0));
  useKey("Digit1", (down) => down && take(0));
  useKey("Digit2", (down) => down && take(1));
  return (
    <section ref={panel} aria-label={t("The oven")} className="hud absolute inset-x-0 bottom-0 mx-auto flex w-full max-w-3xl flex-col gap-2 pb-[env(safe-area-inset-bottom)]">
      <p role="status" className="sr-only">{inside.map(({ what, how }) => `${t(RECIPES[what - 1].name)}: ${STATUS[how]()}`).join(". ")}</p>
      {full && inside.length > 1 ? <p className="on-scene text-center text-title-3-semibold">{t("The oven is full. Take one out first.")}</p> : null}
      <div className="flex [&>*]:min-w-0 [&>*]:flex-1">
        {inside.map(({ what, i }, n) => (
          <Slab key={i} size="l" tone="tomato" letter={inside.length > 1 ? `${n + 1}` : "E"} onClick={() => onTake(i)}>
            {inside.length > 1 ? t`Take ${t(RECIPES[what - 1].name)}` : t("Take it out")}
          </Slab>
        ))}
        {inside.length === 1 && !full ? <Slab size="l" onClick={onMore}>{t("Bake more")}</Slab> : null}
      </div>
    </section>
  );
}
