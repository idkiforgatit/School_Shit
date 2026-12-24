"use client";

import { RiDoorOpenLine } from "@remixicon/react";
import { type RefObject, useEffect, useRef, useState } from "react";
import { BEATS, boardLines, type LessonAction, type LessonState } from "./lesson";
import { FRIENDS, RIVAL } from "./people";
import { AnswerButton, HandIcon, MicButton, RoundButton, TalkingBars, TouchButton, useKey } from "./ui";
import { cx } from "@/utils/cx";
import { useCover } from "./use-room";
import type { Voice } from "./use-voice";
import type { World } from "./world";

const FRIEND_WAIT = 12_000;
const readingTime = (text: string) => 1200 + text.length * 70;

/** What Michael says and how you answer, along the bottom of the picture, or beside it on a phone held sideways. */
export function LessonPanel({ world, voice, state, send, onLeave, onFly }: {
  world: RefObject<World | null>;
  voice: Voice;
  state: LessonState;
  send: (action: LessonAction) => void;
  onLeave: () => void;
  /** Off to the paper planes, to use what you learned. */
  onFly: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [heard, setHeard] = useState("");
  const real = voice.peers.length;

  const beat = BEATS[state.beat];
  const last = state.beat === BEATS.length - 1;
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
    // A real person in that seat doesn't raise the sample friend's hand
    here?.setHands([state.hand, ...FRIENDS.map((f, i) => f.name === state.friend && i >= real)]);
    return () => here?.setHands([]);
  }, [world, state.hand, state.friend, real]);

  useEffect(() => {
    world.current?.setBoard(boardLines(state.beat));
  }, [world, state.beat]);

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
      className="dark hud absolute inset-x-0 bottom-0 mx-auto flex w-full flex-col justify-end gap-4 rounded-t-3xl bg-background-primary-default px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:max-w-2xl landscape:max-lg:start-auto landscape:max-lg:top-0 landscape:max-lg:w-84 landscape:max-lg:rounded-s-3xl landscape:max-lg:rounded-e-none"
    >
      <section aria-label="What Michael says" className="flex min-h-22 flex-col gap-0.5 landscape:max-lg:my-auto">
        <p className="font-display flex items-center gap-2 text-headline-semibold text-accent-500">
          Michael {talking ? <TalkingBars /> : null}
        </p>
        <div aria-live="polite">
          <p className="text-title-3-medium text-text-primary">{state.say}</p>
          {yourTurn ? (
            <p className="mt-1 text-body-2-regular text-text-secondary">Tap an answer for Michael. Only your friends hear your voice.</p>
          ) : null}
        </div>
        {yourTurn ? (
          <div className="mt-auto grid grid-cols-2 gap-2 pt-2">
            {beat.answers?.map(({ label, hint }) => (
              <AnswerButton key={state.beat + label} label={label} correct={!hint} onPick={() => send({ answer: label })} />
            ))}
          </div>
        ) : null}
        {last && !talking ? (
          <div className="mt-auto grid grid-cols-2 gap-2 pt-2">
            <TouchButton variant="secondary" onClick={() => send("restart")}>
              Start again
            </TouchButton>
            <TouchButton onClick={onFly}>Fly against {FRIENDS[RIVAL].name}</TouchButton>
          </div>
        ) : null}
        <ul aria-label="On the board" aria-live="polite" className="sr-only">
          {boardLines(state.beat).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>

      <div role="toolbar" aria-label="Class controls" className="flex items-center gap-3">
        <MicButton voice={voice} className="bg-background-tertiary-default" />
        <button
          type="button"
          aria-pressed={state.hand}
          disabled={last}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => send("hand")}
          className={cx(
            "font-display flex h-13 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full text-title-3-semibold outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring disabled:invisible",
            state.hand ? "bg-background-tertiary-default text-accent-500" : "bg-accent-500 text-text-white hover:bg-accent-400 active:bg-accent-700",
          )}
        >
          <HandIcon up={state.hand} />
          {state.hand ? "Hand up" : "Raise hand"}
        </button>
        <RoundButton label="Leave class" letter="L" onClick={onLeave} className="bg-background-tertiary-default">
          <RiDoorOpenLine aria-hidden />
        </RoundButton>
      </div>
    </div>
  );
}
