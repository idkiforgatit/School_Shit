"use client";

import { type ReactNode, type Ref, type RefObject, useEffect, useRef, useState } from "react";
import { Kbd } from "@/components/base/kbd/kbd";
import { cx } from "@/utils/cx";
import type { Score } from "./play";
import type { Near } from "./player";
import { useKey } from "./ui";
import type { World } from "./world";

/** Getting around: the thumb stick, what you can do from here, and the one button for it on a phone. */
export function Controls({ world, lesson, children }: {
  world: RefObject<World | null>;
  lesson: boolean;
  /** The buttons above the big one. */
  children: ReactNode;
}) {
  const [near, setNear] = useState<Near>();
  const [walked, setWalked] = useState(false);
  const [score, setScore] = useState<Score>();
  const label = useRef<HTMLButtonElement>(null);
  const count = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    world.current?.on({ near: setNear, walk: () => setWalked(true), score: setScore });
  }, [world]);

  const act = (down: boolean) => world.current?.act(down);
  useKey("KeyE", act);
  useKey("Space", (down) => down && world.current?.jump());

  useEffect(() => {
    if (!near && !score) return;
    return world.current?.onLabels(() => {
      if (!world.current) return;
      for (const [element, spot] of [[label.current, near?.at], [count.current, world.current.hoop]] as const) {
        if (!element || !spot) continue;
        const { x, y } = world.current.project(spot);
        // Kept on screen, also when the seat itself is half out of it
        const { offsetWidth: w, offsetHeight: h, offsetParent: host } = element;
        const inside = (at: number, size: number, all = 0) => Math.max(8, Math.min(all - size - 8, at - size / 2));
        element.style.transform = `translate(${inside(x, w, host?.clientWidth)}px,${inside(y, h, host?.clientHeight)}px)`;
      }
    });
  }, [world, near, score]);

  useEffect(() => {
    if (!score) return;
    const timer = setTimeout(() => setScore(undefined), 2600);
    return () => clearTimeout(timer);
  }, [score]);

  return (
    <>
      <Stick
        hint={!lesson && !walked}
        onSteer={(x, y) => world.current?.steer(x, y)}
        onTap={(x, y) => world.current?.tap(x, y)}
      />

      {near && !near.hint ? <Prompt ref={label} label={near.label} onPress={act} className="absolute top-0 left-0" /> : null}

      <p ref={count} role="status" className={cx("on-scene font-display pointer-events-none absolute top-0 left-0 text-title-1-bold whitespace-nowrap", !score && "invisible")}>
        {score ? (score.streak > 1 ? `${score.streak} in a row` : "It's in!") : ""}
        {score && score.streak > 1 && score.streak === score.best ? ", your best" : ""}
      </p>

      <Hint>
        {near?.hint ? (
          <>
            <Prompt label={near.label} onPress={act} className="pointer-events-auto pointer-coarse:hidden" />
            <span className="pointer-coarse:hidden">{near.hint[0]}</span>
            <span className="hidden pointer-coarse:inline">{near.hint[1]}</span>
          </>
        ) : walked || lesson ? null : (
          <span className="flex items-center gap-1.5 pointer-coarse:hidden">
            {["W", "A", "S", "D"].map((key) => <Kbd key={key} className="size-6 rounded-md">{key}</Kbd>)}
            walk
            <Kbd className="ms-3 h-6 rounded-md px-2">Shift</Kbd>
            run
            <Kbd className="ms-3 h-6 rounded-md px-2">Space</Kbd>
            jump
          </span>
        )}
      </Hint>

      {lesson ? null : (
        <div className="dark hud font-display pointer-events-none absolute end-0 bottom-0 flex flex-col items-end gap-3 pe-[max(1rem,env(safe-area-inset-right))] pb-[max(1rem,env(safe-area-inset-bottom))] select-none *:pointer-events-auto">
          <div className="flex gap-3">{children}</div>
          <BigButton label={near?.label} onPress={(down) => (near ? act(down) : down && world.current?.jump())} className="hidden pointer-coarse:flex" />
        </div>
      )}
    </>
  );
}

/** The one big button on a phone: yellow with what you can do here, or else `idle`. */
export function BigButton({ label, idle = "Jump", onPress, className }: { label?: string; idle?: string; onPress: (down: boolean) => void; className?: string }) {
  return (
    <button
      type="button"
      {...pressing(onPress)}
      onContextMenu={(e) => e.preventDefault()}
      className={cx(
        "flex h-17 min-w-31 touch-none items-center justify-center rounded-full px-6 text-title-3-semibold whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring",
        label ? "bg-accent-500 text-text-white active:bg-accent-600" : "bg-background-primary-default text-text-primary active:bg-background-tertiary-default",
        className,
      )}
    >
      {label ?? idle}
    </button>
  );
}

/** What you can do here: with its key, or as a dot where the big button on a phone says the rest. */
export function Prompt({ ref, label, onPress, className }: { ref?: Ref<HTMLButtonElement>; label: string; onPress: (down: boolean) => void; className?: string }) {
  return (
    <button
      ref={ref}
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      {...pressing(onPress)}
      className={cx(
        "dark hud on-scene font-display flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-2 text-title-3-semibold whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring",
        className,
      )}
    >
      <Kbd className="hidden size-7 rounded-lg text-headline-medium pointer-fine:inline-flex">E</Kbd>
      <span className="pointer-coarse:sr-only">{label}</span>
      <span aria-hidden className="hidden size-3.5 rounded-full border-3 border-background-primary-default bg-accent-500 pointer-coarse:block" />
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
    <p className="dark hud on-scene font-display pointer-events-none absolute inset-x-4 bottom-6 flex items-center justify-center gap-2 text-headline-medium pointer-coarse:bottom-46 pointer-coarse:text-center landscape:max-lg:pointer-coarse:bottom-6">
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
  const from = useRef<{ x: number; y: number; moved: boolean }>(null);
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
        const { left, top } = e.currentTarget.getBoundingClientRect();
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = { x: e.clientX, y: e.clientY, moved: false };
        ring.current?.style.setProperty("left", `${e.clientX - left - 56}px`);
        ring.current?.style.setProperty("top", `${e.clientY - top - 56}px`);
      }}
      onPointerMove={(e) => {
        if (!from.current) return;
        const [x, y] = [e.clientX - from.current.x, e.clientY - from.current.y];
        if (!from.current.moved && Math.hypot(x, y) < 8) return;
        from.current.moved = true;
        setHeld(true);
        steer(x, y);
      }}
      onPointerUp={(e) => {
        const tapped = from.current && !from.current.moved;
        release();
        if (tapped) onTap?.(e.clientX, e.clientY);
      }}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
      className="absolute inset-y-0 left-0 hidden w-1/2 touch-none select-none pointer-coarse:block"
    >
      <span
        ref={ring}
        className={cx(
          "dark hud absolute bottom-6 left-6 grid size-28 place-items-center rounded-full border-3 border-text-primary/70 transition-opacity duration-150",
          !held && !hint && "opacity-0",
        )}
      >
        <span ref={knob} className="size-12 rounded-full bg-text-primary" />
      </span>
    </div>
  );
}
