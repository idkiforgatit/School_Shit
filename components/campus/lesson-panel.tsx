"use client";

import { RiDoorOpenLine } from "@remixicon/react";
import { type RefObject, useEffect, useRef, useState } from "react";
import { cx } from "@/utils/cx";
import { boardLines, type LessonAction, type LessonState } from "./lesson";
import { FRIENDS } from "./people";
import { t } from "./say";
import { AnswerButton, Face, HandIcon, MicButton, Quick, Slab, TalkingBars, useKey } from "./ui";
import { useCover, useFaces } from "./use-room";
import type { Voice } from "./use-voice";
import type { World } from "./world";

const HIM = ["michael" as const];
const FRIEND_WAIT = 12_000;
const readingTime = (text: string) => 1200 + text.length * 70;

/** What Michael says and how you answer, along the bottom of the picture, or beside it on a phone held sideways. */
export function LessonPanel({ world, voice, real, state, title, send, onNext, onLearn, onLeave, onExam }: {
  world: RefObject<World | null>;
  voice: Voice;
  /** How many of the others are real friends. */
  real: number;
  state: LessonState;
  /** The class it is for. */
  title?: string;
  send: (action: LessonAction) => void;
  /** There is another lesson in this class. */
  onNext?: () => void;
  /** Practise what this was about, or bring something to learn when this was only an example. */
  onLearn: () => void;
  onLeave: () => void;
  /** Or against the exam on the board. */
  onExam: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [heard, setHeard] = useState("");
  const [michael] = useFaces(HIM);

  const beat = state.beats[state.beat];
  const last = state.beat === state.beats.length - 1;
  const talking = heard !== state.say;
  const yourTurn = Boolean(beat.answers) && state.hand;
  const waiting = Boolean(beat.answers) && !state.hand && !state.friend;

  // Michael finishes the line, then moves on unless it was a question
  useEffect(() => {
    const timer = setTimeout(() => {
      setHeard(state.say);
      send("next");
    }, readingTime(state.say));
    return () => clearTimeout(timer);
  }, [state.say, send]);

  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => send("wait"), FRIEND_WAIT);
    return () => clearTimeout(timer);
  }, [waiting, send]);

  useEffect(() => {
    const here = world.current;
    // Real friends take the place of the computer's, who are not here to raise a hand then
    here?.setHands([state.hand, ...FRIENDS.map((f, i) => f.name === state.friend && i >= real)]);
    return () => here?.setHands([]);
  }, [world, state.hand, state.friend, real]);

  useEffect(() => {
    world.current?.setBoard(boardLines(state));
  }, [world, state]);

  useEffect(() => {
    const here = world.current;
    here?.setTeacher(!talking ? "quiet" : beat.board ? "pointing" : "talking");
    return () => here?.setTeacher("quiet");
  }, [world, talking, beat]);

  useCover(world, panel);
  useKey("KeyE", (down) => down && !last && send("hand"));

  return (
    <div
      ref={panel}
      className="hud paper paper-green poster absolute inset-x-0 bottom-0 flex flex-col landscape:inset-y-0 landscape:start-auto landscape:w-[min(28rem,max(42%,21rem))]"
    >
      <section aria-label={t("What Michael says")} className="flex min-h-22 flex-1 flex-col gap-3 px-5 pt-8 pb-3 landscape:ps-12 landscape:pt-4">
        {/* On a phone held sideways the answers need the room */}
        <div className={cx("flex items-center gap-3", yourTurn && "landscape:max-lg:hidden")}>
          <Face src={michael} className="size-16 lg:size-20" />
          <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
            <p className="flex items-center gap-2">
              <span className="shout shout-sm">{t("Michael")}</span>
              {talking ? <TalkingBars /> : null}
            </p>
            {title ? <p dir="auto" className="max-w-full truncate text-headline-semibold">{title}</p> : null}
          </div>
        </div>
        <div aria-live="polite">
          <p className="text-title-2-medium lg:text-title-1-medium">{state.say}</p>
          {yourTurn ? <p className="mt-1 text-body-regular">{t("Tap an answer for Michael. Only your friends hear your voice.")}</p> : null}
        </div>
        {yourTurn ? (
          <div className="mt-auto grid grid-cols-2">
            {beat.answers?.map(({ label, hint }) => (
              <AnswerButton key={state.beat + label} label={label} correct={!hint} onPick={() => send({ answer: label })} className="landscape:max-lg:min-h-12 landscape:max-lg:px-3 landscape:max-lg:py-1 landscape:max-lg:text-title-3-bold" />
            ))}
          </div>
        ) : null}
        {last && !talking ? (
          <div className="mt-auto grid grid-cols-2">
            <Slab tone="tomato" onClick={onLearn} className="col-span-2 h-16">{title ? t("Practise it") : t("Learn your own material")}</Slab>
            <Slab tone="marigold" onClick={onExam}>{t("Boss exam")}</Slab>
            <Slab onClick={onNext ?? (() => send("restart"))}>{onNext ? t("Next lesson") : t("Again")}</Slab>
          </div>
        ) : null}
        <ul aria-label={t("On the board")} aria-live="polite" className="sr-only">
          {boardLines(state).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>

      <div role="toolbar" aria-label={t("Class controls")} className="flex pb-[env(safe-area-inset-bottom)] landscape:ps-4">
        <MicButton voice={voice} className="h-18" />
        <Slab tone={state.hand ? "white" : "marigold"} aria-pressed={state.hand} disabled={last} onMouseDown={(e) => e.preventDefault()} onClick={() => send("hand")} letter="E" className="h-18 flex-1 disabled:invisible">
          <span className="flex items-center justify-center gap-2 [&_svg]:size-7">
            <HandIcon up={state.hand} />
            {state.hand ? t("Hand up") : t("Raise hand")}
          </span>
        </Slab>
        <Quick label={t("Leave class")} letter="L" tone="ink" onClick={onLeave} className="h-18">
          <RiDoorOpenLine aria-hidden />
        </Quick>
      </div>
    </div>
  );
}
