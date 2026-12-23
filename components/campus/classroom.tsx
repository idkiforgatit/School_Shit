"use client";

import { RiDoorOpenLine, RiHand, RiMicOffLine, RiRobot2Line } from "@remixicon/react";
import { useEffect, useReducer, useRef, useState } from "react";
import { BEATS, boardLines, lesson, START } from "./lesson";
import { FRIENDS, type RoomProps } from "./people";
import { AnswerButton, Dock, DockButton, HandIcon, MicButton, RoomMessage, TalkingBars, TouchButton, VoiceBar } from "./ui";
import { useFaces, useRoom } from "./use-room";

const loadClassRoom = () => import("./class-room").then((m) => m.createClassRoom);

const FRIEND_WAIT = 12_000;
const readingTime = (text: string) => 1200 + text.length * 70;

export function Classroom({ look, voice, onLeave }: RoomProps & { onLeave: () => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const { room, status } = useRoom(stage, loadClassRoom);
  const face = useFaces();
  const [state, send] = useReducer(lesson, START);
  const [heard, setHeard] = useState("");

  const beat = BEATS[state.beat];
  const last = state.beat === BEATS.length - 1;
  const loading = status === "loading";
  const talking = !loading && heard !== state.say;
  const yourTurn = Boolean(beat.answers) && state.hand;
  const waiting = !loading && Boolean(beat.answers) && !state.hand && !state.friend;

  // Ada finishes her line, then moves on by herself unless she asked something
  useEffect(() => {
    if (loading) return;
    const timer = setTimeout(() => {
      setHeard(state.say);
      send("next");
    }, readingTime(state.say));
    return () => clearTimeout(timer);
  }, [loading, state.say]);

  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => send("wait"), FRIEND_WAIT);
    return () => clearTimeout(timer);
  }, [waiting]);

  useEffect(() => {
    room.current?.setBoard(boardLines(state.beat));
  }, [room, status, state.beat]);

  useEffect(() => {
    room.current?.setAda(!talking ? "quiet" : beat.board ? "pointing" : "talking");
  }, [room, status, talking, beat]);

  const students = [
    { name: "You", look, hand: state.hand, muted: voice.muted, talking: voice.talking },
    ...FRIENDS.map((f, i) => ({
      ...f,
      name: voice.peers[i]?.name ?? f.name,
      hand: !voice.peers[i] && state.friend === f.name,
      muted: voice.peers[i]?.muted ?? true,
      talking: voice.peers[i]?.talking ?? false,
    })),
  ];

  return (
    <div className="flex h-full flex-col overflow-y-auto landscape:grid landscape:grid-cols-[minmax(0,1fr)_24rem] landscape:grid-rows-[auto_minmax(0,1fr)]">
      <header className="dark flex shrink-0 items-center gap-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <h1 className="font-display text-title-2-semibold text-text-primary">Math with Ada</h1>
        <span className="flex items-center gap-1 text-body-regular text-text-primary">
          <RiRobot2Line className="size-4" aria-hidden /> AI teacher
        </span>
      </header>

      <div ref={stage} className="font-display relative min-h-48 flex-1 landscape:min-h-0">
        <RoomMessage status={status} loading="Opening the classroom…" />
        <ul aria-label="On the board" aria-live="polite" className="sr-only">
          {boardLines(state.beat).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>

      <div className="mx-auto flex w-full max-w-md shrink-0 flex-col gap-3 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] landscape:col-start-2 landscape:row-span-2 landscape:row-start-1 landscape:justify-center-safe landscape:overflow-y-auto landscape:pt-4">
        <section
          aria-label="What Ada says"
          className="flex min-h-36 shrink-0 flex-col gap-1 rounded-3xl bg-background-primary-default p-4 landscape:max-h-72 landscape:grow"
        >
          <p className="flex items-center gap-1.5 text-body-2-medium text-text-secondary">
            Ada {talking ? <TalkingBars /> : null}
          </p>
          <div aria-live="polite">
            <p className="text-title-3-medium text-text-primary">{state.say}</p>
            {yourTurn ? (
              <p className="mt-1 text-body-2-regular text-text-secondary">
                Tap an answer for Ada. Your voice is only shared with the group.
              </p>
            ) : null}
          </div>
          {yourTurn ? (
            <div className="mt-auto grid grid-cols-2 gap-2 pt-2">
              {beat.answers?.map(({ label, hint }) => (
                <AnswerButton
                  key={state.beat + label}
                  label={label}
                  correct={!hint}
                  onPick={() => send({ answer: label })}
                />
              ))}
            </div>
          ) : null}
          {last && !talking ? (
            <div className="mt-auto grid grid-cols-2 gap-2 pt-2">
              <TouchButton variant="secondary" onClick={() => send("restart")}>
                Start again
              </TouchButton>
              <TouchButton onClick={onLeave}>Back to lounge</TouchButton>
            </div>
          ) : null}
        </section>

        <ul aria-label="Students" className="grid shrink-0 grid-cols-4 gap-2 lg:landscape:grid-cols-2">
          {students.map((student) => (
            <li
              key={student.name}
              className="relative aspect-square overflow-hidden rounded-2xl bg-background-secondary-default bg-cover"
              style={{ backgroundImage: face(student.look) && `url(${face(student.look)})` }}
            >
              {student.hand ? (
                <span className="absolute end-1 top-1 rounded-full bg-accent-600 p-1 text-text-white">
                  <RiHand className="size-4" role="img" aria-label="hand up" />
                </span>
              ) : null}
              <span className="absolute inset-x-0 bottom-0 font-display flex h-6 items-center justify-between bg-background-primary-default px-2 text-body-2-medium text-text-primary">
                {student.name}
                {student.muted ? <RiMicOffLine className="size-3.5" role="img" aria-label="muted" /> : null}
                {student.talking ? <TalkingBars /> : null}
              </span>
            </li>
          ))}
        </ul>

        <VoiceBar voice={voice} />
        <Dock label="Class controls">
          <MicButton
            muted={voice.muted}
            talking={voice.talking}
            disabled={voice.status !== "connected" || voice.busy}
            onToggle={voice.toggle}
          />
          <DockButton
            icon={<HandIcon up={state.hand} />}
            label={state.hand ? "Hand up" : "Raise hand"}
            tone={state.hand ? "on" : "accent"}
            aria-pressed={state.hand}
            disabled={last}
            onClick={() => send("hand")}
          />
          <DockButton icon={<RiDoorOpenLine aria-hidden />} label="Leave" onClick={onLeave} />
        </Dock>
      </div>
    </div>
  );
}
