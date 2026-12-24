"use client";

import { RiArrowLeftLine, RiArrowLeftSLine, RiArrowRightSLine, RiMicLine, RiMicOffLine } from "@remixicon/react";
import dynamic from "next/dynamic";
import { type PointerEvent, type RefObject, useEffect, useRef, useState } from "react";
import { cx } from "@/utils/cx";
import { BoardPanel } from "./board/panel";
import { DuelPanel } from "./duel-panel";
import { HockeyPanel } from "./hockey-panel";
import { HuntPanel } from "./hunt-panel";
import { strike } from "./piano-sound";
import { RidePanel } from "./ride-panel";
import { isBlack, type Kind, NOTES } from "./things";
import { atBottom, Face, TouchButton } from "./ui";
import { useCover } from "./use-room";
import type { Voice } from "./use-voice";
import type { World } from "./world";

type WorldRef = RefObject<World | null>;

type Outfits = { faces: (string | undefined)[]; worn: number; wear: (outfit: number) => void; pair: [you?: string, rival?: string] };

/** What is on screen while you use a thing. */
export function UsePanel({ kind, world, outfits }: { kind: Kind; world: WorldRef; outfits: Outfits }) {
  if (kind === "board") return <BoardPanel world={world} />;
  if (kind === "piano") return <PianoPanel world={world} />;
  if (kind === "lockers") return <LockerPanel world={world} {...outfits} />;
  if (kind === "hunt") return <HuntPanel world={world} />;
  if (kind === "planes") return <DuelPanel world={world} faces={outfits.pair} />;
  if (kind === "rails") return <RidePanel world={world} />;
  if (kind === "hockey") return <HockeyPanel world={world} faces={outfits.pair} />;
  if (kind === "arcade") return <ArcadePanel world={world} />;
  return <LaptopPanel world={world} />;
}

/** Takes the place of the map while you use a thing. */
export function StopUsing({ world, voice }: { world: WorldRef; voice: Voice }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") world.current?.stop();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [world]);

  return (
    <div className="flex gap-2">
      <TouchButton variant="secondary" leadingIcon={RiArrowLeftLine} onClick={() => world.current?.stop()} className="rounded-full border-0">
        Done
      </TouchButton>
      <TouchButton
        variant="secondary"
        iconOnly
        leadingIcon={voice.muted ? RiMicOffLine : RiMicLine}
        aria-label={voice.muted ? "Unmute" : "Mute"}
        disabled={voice.status !== "connected" || voice.busy}
        onClick={voice.toggle}
        className={cx("rounded-full border-0", voice.muted && voice.status === "connected" && "bg-background-tertiary-error text-foreground-icon-error")}
      />
    </div>
  );
}

/* ---------- the lockers ---------- */

/** What you wear. You see it on yourself, in the room. */
function LockerPanel({ world, faces, worn, wear }: { world: WorldRef } & Outfits) {
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  return (
    <div ref={panel} className={cx(atBottom, "dark hud")}>
      <div role="group" aria-label="Clothes" className="flex gap-4 pb-3">
        {faces.map((src, i) => (
          <button
            key={i}
            type="button"
            aria-label={`Outfit ${i + 1}`}
            aria-pressed={worn === i}
            onClick={() => wear(i)}
            className={cx(
              "cursor-pointer rounded-full outline-4 outline-transparent focus-visible:ring-2 focus-visible:ring-border-focus-ring focus-visible:ring-offset-4",
              worn === i ? "outline-accent-500" : "hover:outline-text-primary",
            )}
          >
            <Face src={src} className="size-17" />
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------- the piano ---------- */

/** Computer keys that play, from middle C up. They lie like piano keys: the row above has the black ones. */
const PLAY = [..."AWSEDFTGYHUJKOLP"].map((letter) => ({ code: `Key${letter}`, letter }));
PLAY.push({ code: "Semicolon", letter: ";" }, { code: "Quote", letter: "'" });

function PianoPanel({ world }: { world: WorldRef }) {
  const [down, setDown] = useState<number[]>([]);
  const [high, setHigh] = useState(false); // which octave a narrow phone shows
  const held = useRef(new Map<string | number, { note: number; letGo: () => void }>()); // by finger or key
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);

  /** Finger or key `by` moves to a note, or off the keys. */
  function press(by: string | number, note?: number) {
    const before = held.current.get(by);
    if (before?.note === note) return;
    if (before) {
      before.letGo();
      held.current.delete(by);
      world.current?.press(before.note, false);
    }
    if (note !== undefined) {
      held.current.set(by, { note, letGo: strike(note) });
      world.current?.press(note, true);
    }
    setDown([...held.current.values()].map((h) => h.note));
  }
  const pressed = useRef(press);
  useEffect(() => {
    pressed.current = press;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const note = PLAY.findIndex(({ code }) => code === e.code);
      if (note < 0 || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      pressed.current(e.code, e.type === "keydown" ? note : undefined);
    };
    const all = held.current;
    const letGo = () => [...all.keys()].forEach((by) => pressed.current(by));
    addEventListener("keydown", onKey);
    addEventListener("keyup", onKey);
    addEventListener("blur", letGo);
    return () => {
      removeEventListener("keydown", onKey);
      removeEventListener("keyup", onKey);
      removeEventListener("blur", letGo);
      letGo();
    };
  }, []);

  const under = (e: PointerEvent) => {
    const key = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-note]");
    return key ? Number(key.dataset.note) : undefined;
  };
  const whites = Array.from({ length: NOTES }, (_, note) => note).filter((note) => !isBlack(note));
  const key = (note: number, black: boolean) => (
    <span
      data-note={note}
      className={cx(
        "font-display flex items-end justify-center pb-2 text-body-2-medium",
        black
          ? "dark absolute top-0 end-0 z-10 h-3/5 w-3/5 translate-x-1/2 rounded-b-lg bg-background-primary-default text-text-secondary"
          : "h-full rounded-b-xl bg-background-primary-default text-text-tertiary shadow-xs",
        note === 13 && !high && "max-sm:hidden", // belongs to the other octave
        down.includes(note) && "hud bg-accent-500 text-text-white",
      )}
    >
      <span className="hidden pointer-fine:inline">{PLAY[note]?.letter}</span>
    </span>
  );

  return (
    <div ref={panel} className={atBottom}>
      <div className="flex w-full max-w-3xl items-stretch gap-1.5 rounded-2xl bg-campus p-2">
        <TouchButton
          variant="secondary"
          iconOnly
          leadingIcon={high ? RiArrowLeftSLine : RiArrowRightSLine}
          aria-label={high ? "Lower notes" : "Higher notes"}
          onClick={() => setHigh(!high)}
          className="h-auto w-10 shrink-0 sm:hidden"
        />
        <div
          role="application"
          aria-label="Piano keys. Play with the keys A to L, and W, E, T, Y, U, O and P for the black ones."
          className="flex h-40 flex-1 touch-none gap-0.5 select-none landscape:max-lg:h-28"
          onPointerDown={(e) => {
            if (e.button) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            press(e.pointerId, under(e));
          }}
          onPointerMove={(e) => {
            if (held.current.has(e.pointerId)) press(e.pointerId, under(e) ?? held.current.get(e.pointerId)?.note);
          }}
          onLostPointerCapture={(e) => press(e.pointerId)}
          onContextMenu={(e) => e.preventDefault()}
        >
          {whites.map((note) => {
            const shown = high ? note >= 12 : note <= 12;
            return (
              <div key={note} className={cx("relative min-w-0 flex-1", !shown && "max-sm:hidden")}>
                {key(note, false)}
                {isBlack(note + 1) && note + 1 < NOTES ? key(note + 1, true) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ---------- the laptop ---------- */

const ArcadePanel = dynamic(() => import("./arcade-panel").then((m) => m.ArcadePanel), { ssr: false });
const Laptop = dynamic(() => import("./laptop/laptop").then((m) => m.Laptop), { ssr: false });

/** Fills a phone. On a bigger screen it is the lid of the laptop, with your friends still above it. */
function LaptopPanel({ world }: { world: WorldRef }) {
  return (
    <div className="laptop-on absolute inset-0 z-10">
      <div className="laptop-lid size-full overflow-hidden bg-background-primary-default">
        <Laptop onClose={() => world.current?.stop()} />
      </div>
    </div>
  );
}
