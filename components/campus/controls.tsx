"use client";

import { type ReactNode, type Ref, type RefObject, useEffect, useRef, useState } from "react";
import { Kbd } from "@/components/base/kbd/kbd";
import { cx } from "@/utils/cx";
import type { Vec3 } from "./kit";
import type { Score } from "./play";
import type { Near } from "./player";
import { t } from "./say";
import { type Tone, useKey } from "./ui";
import type { World } from "./world";

/** Getting around: the thumb stick, what you can do from here, and the one button for it on a phone. */
export function Controls({ world, lesson, heaped, children }: {
  world: RefObject<World | null>;
  lesson: boolean;
  /** You are part of a קטלה, and can't walk. */
  heaped: boolean;
  /** The buttons above the big one. */
  children: ReactNode;
}) {
  const [near, setNear] = useState<Near>();
  const [walked, setWalked] = useState(false);
  const [score, setScore] = useState<Score>();
  const [note, setNote] = useState<{ text: string; at: Vec3 }>();
  const label = useRef<HTMLButtonElement>(null);
  const count = useRef<HTMLParagraphElement>(null);
  const words = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    world.current?.on({ near: setNear, walk: () => setWalked(true), score: setScore, note: setNote });
  }, [world]);

  const act = (down: boolean) => world.current?.act(down);
  useKey("KeyE", act);
  useKey("Space", (down) => down && world.current?.jump());

  useEffect(() => {
    if (!near && !score && !note) return;
    return world.current?.onLabels(() => {
      if (!world.current) return;
      for (const [element, spot] of [[label.current, near?.at], [count.current, world.current.hoop], [words.current, note && ([note.at[0], note.at[1] + 0.45, note.at[2]] as Vec3)]] as const) {
        if (!element || !spot) continue;
        const { x, y } = world.current.project(spot);
        // Kept on screen, also when the seat itself is half out of it
        const { offsetWidth: w, offsetHeight: h, offsetParent: host } = element;
        const inside = (at: number, size: number, all = 0) => Math.max(8, Math.min(all - size - 8, at - size / 2));
        element.style.transform = `translate(${inside(x, w, host?.clientWidth)}px,${inside(y, h, host?.clientHeight)}px)`;
      }
    });
  }, [world, near, score, note]);

  useEffect(() => {
    if (!score) return;
    const timer = setTimeout(() => setScore(undefined), 2600);
    return () => clearTimeout(timer);
  }, [score]);

  // As long as it takes to read
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(undefined), 1800 + note.text.length * 55);
    return () => clearTimeout(timer);
  }, [note]);

  return (
    <>
      <Stick
        hint={!lesson && !walked && !heaped}
        onSteer={(x, y) => world.current?.steer(x, y)}
        onTap={(x, y) => world.current?.tap(x, y)}
      />

      {near && !near.hint ? <Prompt ref={label} label={t(near.label)} onPress={act} className="absolute top-0 left-0" /> : null}

      <p ref={count} role="status" className={cx("on-scene pointer-events-none absolute top-0 left-0 whitespace-nowrap", !score && "invisible")}>
        <span className="shout shout-md">
          {score ? (score.streak > 1 ? t`${score.streak} in a row` : t("It's in!")) : ""}
          {score && score.streak > 1 && score.streak === score.best ? t(", your best") : ""}
        </span>
      </p>

      {/* What a thing in the room says or shows */}
      <p ref={words} role="status" dir="auto" className={cx("hud paper paper-white pointer-events-none absolute top-0 left-0 w-max max-w-72 px-4 py-2.5 text-headline-medium text-balance", !note && "invisible")}>{note?.text}</p>

      <Hint>
        {near?.hint ? (
          <>
            <Prompt label={t(near.label)} onPress={act} className="pointer-events-auto pointer-coarse:hidden" />
            <span className="pointer-coarse:hidden">{t(near.hint[0])}</span>
            <span className="hidden pointer-coarse:inline">{t(near.hint[1])}</span>
          </>
        ) : walked || lesson || heaped ? null : (
          <span className="flex items-center gap-1.5 pointer-coarse:hidden">
            <span dir="ltr" className="flex gap-1.5">
              {["W", "A", "S", "D"].map((key) => <Kbd key={key} className="size-6 rounded-md">{key}</Kbd>)}
            </span>
            {t("walk")}
            <Kbd className="ms-3 h-6 rounded-md px-2">Shift</Kbd>
            {t("run")}
            <Kbd className="ms-3 h-6 rounded-md px-2">Space</Kbd>
            {t("jump")}
          </span>
        )}
      </Hint>

      {/* The stick is always under your left thumb, so these are always under the right one */}
      {lesson ? null : (
        <div dir="ltr" className="hud pointer-events-none absolute end-0 bottom-3 flex flex-col items-end select-none *:pointer-events-auto">
          <div className="flex">{children}</div>
          {heaped ? null : <BigButton label={near && t(near.label)} onPress={(down) => (near ? act(down) : down && world.current?.jump())} className="hidden pointer-coarse:flex" />}
        </div>
      )}
    </>
  );
}

/** The one big button on a phone: tomato with what you can do here, or else `idle`. */
export function BigButton({ label, idle = t("Jump"), onPress, className }: { label?: string; idle?: string; onPress: (down: boolean) => void; className?: string }) {
  const text = label ?? idle;
  return (
    <button
      type="button"
      {...pressing(onPress)}
      onContextMenu={(e) => e.preventDefault()}
      className={cx(
        "big-button paper -mt-1 flex h-19 min-w-40 touch-none items-center justify-center px-7 whitespace-nowrap portrait:max-w-[54vw] portrait:px-5 portrait:whitespace-normal",
        label ? "paper-tomato" : "paper-white",
        className,
      )}
    >
      <span className={cx("shout", text.length > 9 ? "text-[min(16dvh,13vw,5rem)] portrait:text-[min(9vw,3rem)]" : "shout-md")}>{text}</span>
    </button>
  );
}

/** What you can do here: with its key, or as a dot where the big button on a phone says the rest. */
export function Prompt({ ref, label, tone = "tomato", onPress, className }: { ref?: Ref<HTMLButtonElement>; label: string; tone?: Tone; onPress: (down: boolean) => void; className?: string }) {
  return (
    <button
      ref={ref}
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      {...pressing(onPress)}
      className={cx(
        `hud paper paper-${tone}`, "flex min-h-11 cursor-pointer items-center gap-2.5 px-3 whitespace-nowrap pointer-coarse:before:hidden",
        className,
      )}
    >
      <Kbd className="hidden size-6 rounded-sm pointer-fine:inline-flex">E</Kbd>
      <span className="shout shout-xs pointer-coarse:sr-only">{label}</span>
      <span aria-hidden className="hidden size-4 rounded-full border-3 border-(--white) bg-(--tomato) pointer-coarse:block" />
    </button>
  );
}

/** A button that knows when it is held. A keyboard or a screen reader only clicks: that is down and up at once. */
const pressing = (press: (down: boolean) => void) => ({
  onPointerDown: (e: React.PointerEvent) => {
    if (e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    press(true);
  },
  onLostPointerCapture: () => press(false),
  onClick: (e: React.MouseEvent) => {
    if (e.detail) return;
    press(true);
    press(false);
  },
});

/** One line at the bottom that says how something works. */
function Hint({ children }: { children: ReactNode }) {
  return (
    <p className="hud on-scene pointer-events-none absolute inset-x-4 bottom-6 flex items-center justify-center gap-2 text-headline-medium pointer-coarse:bottom-46 pointer-coarse:text-center landscape:max-lg:pointer-coarse:bottom-6">
      {children}
    </p>
  );
}

const TRAVEL = 40; // how far the knob goes, in pixels

/**
 * The thumb stick for touch screens: it appears where your thumb lands on the left half, so it covers nothing
 * the rest of the time. A short tap goes through to the room. Keyboards have WASD, so assistive tech can skip it.
 */
export function Stick({ hint, onSteer, onTap }: {
  /** Show it at rest, for people who haven't used it yet. */
  hint: boolean;
  onSteer: (x: number, y: number) => void;
  onTap?: (x: number, y: number) => void;
}) {
  const ring = useRef<HTMLSpanElement>(null);
  const knob = useRef<HTMLSpanElement>(null);
  const from = useRef<{ id: number; x: number; y: number; moved: boolean }>(null);
  const [held, setHeld] = useState(false);
  const latest = useRef(onSteer);
  useEffect(() => {
    latest.current = onSteer;
  });
  // Taken away under your thumb, it lets go too, or you would run on
  useEffect(() => () => latest.current(0, 0), []);

  const steer = (x: number, y: number) => {
    const long = Math.max(1, Math.hypot(x, y) / TRAVEL);
    if (knob.current) knob.current.style.transform = `translate(${x / long}px,${y / long}px)`;
    onSteer(x / long / TRAVEL, -y / long / TRAVEL);
  };
  const release = () => {
    from.current = null;
    ring.current?.style.removeProperty("left");
    ring.current?.style.removeProperty("top");
    setHeld(false);
    steer(0, 0);
  };

  return (
    <div
      aria-hidden
      onPointerDown={(e) => {
        if (from.current) return; // one thumb steers, other fingers don't count
        const { left, top } = e.currentTarget.getBoundingClientRect();
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
        ring.current?.style.setProperty("left", `${e.clientX - left - 56}px`);
        ring.current?.style.setProperty("top", `${e.clientY - top - 56}px`);
      }}
      onPointerMove={(e) => {
        if (from.current?.id !== e.pointerId) return;
        const [x, y] = [e.clientX - from.current.x, e.clientY - from.current.y];
        if (!from.current.moved && Math.hypot(x, y) < 8) return;
        from.current.moved = true;
        setHeld(true);
        steer(x, y);
      }}
      onPointerUp={(e) => {
        if (from.current?.id !== e.pointerId) return;
        const tapped = !from.current.moved;
        release();
        if (tapped) onTap?.(e.clientX, e.clientY);
      }}
      onLostPointerCapture={(e) => from.current?.id === e.pointerId && release()}
      onContextMenu={(e) => e.preventDefault()}
      className="absolute inset-y-0 left-0 hidden w-1/2 touch-none select-none pointer-coarse:block"
    >
      <span
        ref={ring}
        className={cx(
          "absolute bottom-6 left-6 grid size-28 place-items-center rounded-full border-3 border-(--white)/75 transition-opacity duration-150",
          !held && !hint && "opacity-0",
        )}
      >
        <span ref={knob} className="size-12 rounded-full bg-(--white)" />
      </span>
    </div>
  );
}
