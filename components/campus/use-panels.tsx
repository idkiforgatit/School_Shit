"use client";

import { RiArrowLeftSLine, RiArrowRightSLine } from "@remixicon/react";
import dynamic from "next/dynamic";
import { type PointerEvent, type RefObject, useEffect, useRef, useState } from "react";
import { cx } from "@/utils/cx";
import { BoardPanel } from "./board/panel";
import { BossPanel } from "./boss-panel";
import { DuelPanel } from "./duel-panel";
import { HockeyPanel } from "./hockey-panel";
import { HuntPanel } from "./hunt-panel";
import { strike } from "./piano-sound";
import { RidePanel } from "./ride-panel";
import { t } from "./say";
import { isBlack, type Kind, NOTES } from "./things";
import { atBottom, MicButton, Slab, TouchButton } from "./ui";
import type { Together } from "./use-friends";
import { useCover } from "./use-room";
import type { Voice } from "./use-voice";
import { type Me, Wardrobe } from "./wardrobe";
import type { World } from "./world";

type WorldRef = RefObject<World | null>;

/** What is on screen while you use a thing. */
export function UsePanel({ kind, world, me, change, faces, together }: {
  kind: Kind;
  world: WorldRef;
  me: Me;
  change: (to: (me: Me) => Me) => void;
  /** Yours, and your rival's. */
  faces: [you?: string, rival?: string];
  together: Together;
}) {
  if (kind === "board") return <BoardPanel world={world} />;
  if (kind === "piano") return <PianoPanel world={world} />;
  if (kind === "lockers") return <Wardrobe world={world} me={me} change={change} />;
  if (kind === "hunt") return <HuntPanel world={world} />;
  if (kind === "planes") return <DuelPanel world={world} faces={faces} together={together} me={me} />;
  if (kind === "rails") return <RidePanel world={world} together={together} me={me} />;
  if (kind === "boss") return <BossPanel world={world} together={together} me={me} />;
  if (kind === "hockey") return <HockeyPanel world={world} faces={faces} together={together} me={me} />;
  if (kind === "arcade") return <ArcadePanel world={world} />;
  if (kind === "tv") return <TvPanel world={world} />;
  if (kind === "kitchen") return <KitchenPanel world={world} />;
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
    <div className="flex">
      <Slab onClick={() => world.current?.stop()} className="ps-5">{t("Done")}</Slab>
      <MicButton voice={voice} />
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
        "flex items-end justify-center pb-2 text-body-2-medium",
        black
          ? "absolute top-0 end-0 z-10 h-3/5 w-3/5 translate-x-1/2 bg-(--ink) text-(--white)"
          : "h-full bg-(--white) text-(--ink)",
        note === 13 && !high && "max-sm:hidden", // belongs to the other octave
        down.includes(note) && "bg-(--marigold) text-(--ink)",
      )}
    >
      <span className="hidden pointer-fine:inline">{PLAY[note]?.letter}</span>
    </span>
  );

  return (
    <div ref={panel} dir="ltr" className={atBottom}>
      <div className="hud paper paper-ink flex w-full max-w-3xl items-stretch gap-1.5 p-3">
        <TouchButton
          variant="secondary"
          iconOnly
          leadingIcon={high ? RiArrowLeftSLine : RiArrowRightSLine}
          aria-label={high ? t("Lower notes") : t("Higher notes")}
          onClick={() => setHigh(!high)}
          className="h-auto w-10 shrink-0 rounded-none border-0 bg-(--marigold) text-(--ink) shadow-none sm:hidden"
        />
        <div
          role="application"
          aria-label={t("Piano keys. Play with the keys A to L, and W, E, T, Y, U, O and P for the black ones.")}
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
const TvPanel = dynamic(() => import("./tv-panel").then((m) => m.TvPanel), { ssr: false });
const KitchenPanel = dynamic(() => import("./kitchen-panel").then((m) => m.KitchenPanel), { ssr: false });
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
