import { RiCloseLine, RiCollapseDiagonalLine, RiExpandDiagonalLine, RiSubtractLine } from "@remixicon/react";
import { type ComponentProps, type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { cx } from "@/utils/cx";
import { t } from "../say";
import { AppIcon, type AppId } from "./icons";
import { type Area, QuietButton } from "./parts";

type Box = Area & { x: number; y: number };

const LEAST: Area = { w: 320, h: 360 };
const STEP = 24; // px per arrow key
const EDGE = 14; // this close to the side of the screen, a window snaps to it

const place = ({ x, y, w, h }: Box) => ({ left: x, top: y, width: w, height: h });
const between = (low: number, n: number, high: number) => Math.max(low, Math.min(n, high));

/** The box, kept on the screen whatever size the screen has now. */
function fit(box: Box, area: Area): Box {
  const w = between(Math.min(LEAST.w, area.w), box.w, area.w);
  const h = between(Math.min(LEAST.h, area.h), box.h, area.h);
  return { w, h, x: between(0, box.x, area.w - w), y: between(0, box.y, area.h - h) };
}

type Side = "left" | "right";
/** Half the screen, with a little gap in the middle. */
const half = (side: Side, { w, h }: Area): Box => ({ x: side === "left" ? 0 : w / 2 + 4, y: 0, w: w / 2 - 4, h });

/**
 * Drag it with a mouse or finger, or press the arrow keys. `onGrab` says which box it starts from, `onPull` gets that box
 * and how far it went, and `onDrop` runs when you let go.
 */
function Handle({ fixed = false, onGrab, onPull, onDrop, onKeyDown, className, ...props }: ComponentProps<"button"> & {
  fixed?: boolean;
  onGrab: (e?: PointerEvent) => Box;
  onPull: (from: Box, x: number, y: number, e?: PointerEvent) => void;
  onDrop?: () => void;
}) {
  const start = useRef<{ x: number; y: number; box: Box; far: boolean }>(undefined);
  return (
    <button
      type="button"
      onPointerDown={(e) => {
        if (fixed || e.button) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { x: e.clientX, y: e.clientY, box: onGrab(e), far: false };
      }}
      onPointerMove={(e) => {
        const from = start.current;
        if (!from) return;
        const [x, y] = [e.clientX - from.x, e.clientY - from.y];
        from.far ||= Math.hypot(x, y) > 4; // a click is never quite still
        if (from.far) onPull(from.box, x, y, e);
      }}
      onLostPointerCapture={() => {
        if (start.current?.far) onDrop?.();
        start.current = undefined;
      }}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        if (e.defaultPrevented) return;
        const step = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] }[e.key];
        if (!step || fixed) return;
        e.preventDefault();
        onPull(onGrab(), step[0], step[1]);
      }}
      className={cx("touch-none outline-none", className)}
      {...props}
    />
  );
}

export function Window({ id, name, size, nth, area, z, front, hidden, big, full, onFront, onHide, onBig, onClose, children }: {
  id: AppId;
  name: string;
  /** How big it opens. */
  size: Area;
  /** Counts the windows, so each opens a bit lower than the last. */
  nth: number;
  /** The space there is for windows. */
  area: Area;
  z: number;
  front: boolean;
  hidden: boolean;
  /** Fills the space, by the student's choice. */
  big: boolean;
  /** Fills the space and has no title bar, on a phone. */
  full: boolean;
  onFront: () => void;
  onHide: () => void;
  onBig: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const [down] = useState((nth % 5) * 32);
  const [box, setBox] = useState<Box>(); // none until you move it. Till then it's in the middle, whatever the screen does
  const [side, setSide] = useState<Side>(); // fills this half of the screen
  const [aim, setAim] = useState<Side | "top">(); // where it goes if you let go now
  const self = useRef<HTMLElement>(null);
  const free = !big && !full;
  const loose = fit(box ?? { ...size, x: (area.w - size.w) / 2 + down, y: 16 + down }, area);
  const now = side ? half(side, area) : loose;

  /** Where the pointer is on the desktop. */
  const spot = (e: PointerEvent) => {
    const desk = self.current!.parentElement!.getBoundingClientRect();
    return { x: e.clientX - desk.left, y: e.clientY - desk.top };
  };

  // A field can be ready to type in, except on a phone, where that opens the keyboard over the app
  const first = full ? "[data-focus-first]" : "[data-focus-first], form input";
  // The front window gets the keyboard, unless something in it already has it
  useEffect(() => {
    const el = self.current;
    if (front && el && !el.contains(document.activeElement)) (el.querySelector<HTMLElement>(first) ?? el).focus();
  }, [front, first]);

  return (
    <>
      {aim && area.w ? (
        <div
          aria-hidden
          style={{ ...place(aim === "top" ? { x: 0, y: 0, ...area } : half(aim, area)), zIndex: z }}
          className="pointer-events-none absolute rounded-3xl border-2 border-accent-500 bg-accent-500/25"
        />
      ) : null}
      <section
        ref={self}
        tabIndex={-1}
        aria-label={name}
        hidden={hidden}
        data-front={front}
        onPointerDownCapture={onFront}
        onFocusCapture={onFront}
        style={free ? { ...place(now), zIndex: z } : { zIndex: z }}
        className={cx("absolute outline-none", !free && "inset-0")}
      >
        <div
          className={cx(
            "flex h-full flex-col overflow-hidden bg-background-primary-default",
            full ? "pt-3" : "card-in rounded-3xl border border-border-button-default",
            !full && (front ? "shadow-xl" : "shadow-sm"),
          )}
        >
          {full ? null : (
            <div className="flex shrink-0 items-center p-1.5">
              <Handle
                fixed={!free}
                // Pulled off the side, it gets its own size back, under the pointer
                onGrab={(e) => (side && e ? { ...loose, x: spot(e).x - loose.w / 2, y: now.y } : side ? loose : now)}
                onPull={(from, x, y, e) => {
                  setSide(undefined);
                  setBox(fit({ ...from, x: from.x + x, y: from.y + y }, area));
                  if (!e) return;
                  const at = spot(e);
                  setAim(at.x <= EDGE ? "left" : at.x >= area.w - EDGE ? "right" : at.y <= 2 ? "top" : undefined);
                }}
                onDrop={() => {
                  if (aim === "top") onBig();
                  else setSide(aim);
                  setAim(undefined);
                }}
                onKeyDown={(e) => {
                  const to = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "top", ArrowDown: "loose" }[e.key];
                  if (!e.shiftKey || !to) return;
                  e.preventDefault();
                  if (big !== (to === "top")) onBig();
                  setSide(to === "left" || to === "right" ? to : undefined);
                }}
                aria-label={t`Move ${name} with the arrow keys`}
                onDoubleClick={onBig}
                className={cx(
                  "flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-2xl px-2 focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                  free && "cursor-grab active:cursor-grabbing",
                )}
              >
                <AppIcon id={id} />
                <span className={cx("font-display truncate text-title-3-medium", front ? "text-text-primary" : "text-text-secondary")}>{name}</span>
              </Handle>
              <QuietButton icon={RiSubtractLine} label={t`Minimise ${name}`} onClick={onHide} />
              <QuietButton icon={big ? RiCollapseDiagonalLine : RiExpandDiagonalLine} label={big ? t`Make ${name} smaller` : t`Maximise ${name}`} onClick={onBig} />
              <QuietButton icon={RiCloseLine} label={t`Close ${name}`} onClick={onClose} />
            </div>
          )}
          <div className="@container min-h-0 flex-1">{children}</div>
        </div>
        {free ? (
          // Partly outside the window, to be big enough for a thumb without covering what's inside.
          // On the right in every language: a window is measured from its left.
          <Handle
            onGrab={() => now}
            onPull={(from, x, y) => {
              setSide(undefined);
              setBox(fit({ ...from, w: Math.min(from.w + x, area.w - from.x), h: Math.min(from.h + y, area.h - from.y) }, area));
            }}
            aria-label={t`Resize ${name} with the arrow keys`}
            className="group absolute -right-4 -bottom-4 size-11 cursor-nwse-resize"
          >
            <span className="absolute right-5.5 bottom-5.5 size-3 rounded-br-xl border-r-2 border-b-2 border-foreground-icon-quaternary group-hover:border-foreground-icon-secondary group-focus-visible:border-accent-600" />
          </Handle>
        ) : null}
      </section>
    </>
  );
}
