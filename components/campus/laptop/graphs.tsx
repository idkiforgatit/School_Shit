import { RiAddLine, RiFocus3Line, RiSubtractLine } from "@remixicon/react";
import { type PointerEvent, useRef, useState } from "react";
import { cx } from "@/utils/cx";
import { t } from "../say";
import { Field, QuietButton, useSize } from "./parts";
import { useSaved } from "./saved";
import { work, write } from "./sums";

const LINES = [
  { stroke: "stroke-accent-600", fill: "fill-accent-600", dot: "bg-accent-600", hint: "x^2 − 3" },
  { stroke: "stroke-chart-3-active", fill: "fill-chart-3-active", dot: "bg-chart-3-active", hint: "2x + 1" },
  { stroke: "stroke-chart-7-active", fill: "fill-chart-7-active", dot: "bg-chart-7-active", hint: "sin(x)" },
];
const START = ["x^2 − 3", "2x", ""];
const check = (stored: unknown) => (Array.isArray(stored) && stored.length === LINES.length && stored.every((s) => typeof s === "string") ? (stored as string[]) : undefined);

/** The middle of the picture, and how many pixels one step is. */
type View = { x: number; y: number; zoom: number };
const HOME: View = { x: 0, y: 0, zoom: 40 };

/** "y = 2x + 1" and "f(x) = 2x + 1" mean 2x + 1. */
const strip = (formula: string) => formula.replace(/^\s*(y|f\s*\(\s*x\s*\))\s*=/i, "").trim();
const at = (formula: string, x: number) => {
  try {
    return work(formula, x);
  } catch {
    return undefined; // no answer here, such as 1 ÷ 0
  }
};

/** 1, 2 or 5 with zeros, at least 50 pixels apart. */
function gridStep(zoom: number) {
  const least = 50 / zoom;
  const ten = 10 ** Math.floor(Math.log10(least));
  return ten * ([1, 2, 5, 10].find((n) => n * ten >= least) ?? 10);
}

export function Graphs() {
  const [formulas, change] = useSaved("graphs", START, check);
  const [view, setView] = useState(HOME);
  const [over, setOver] = useState<number>(); // where the pointer is, in x
  const paper = useRef<HTMLDivElement>(null);
  const { w, h } = useSize(paper);
  const fingers = useRef(new Map<number, { x: number; y: number }>());

  const toPx = (x: number, y: number) => [w / 2 + (x - view.x) * view.zoom, h / 2 - (y - view.y) * view.zoom] as const;
  const zoomBy = (times: number) => setView((v) => ({ ...v, zoom: Math.max(2, Math.min(v.zoom * times, 2000)) }));

  const lines = formulas.map((typed, i) => {
    const formula = strip(typed);
    if (!formula || !w) return { formula, d: "", problem: "", ...LINES[i] };
    let d = "";
    let before: number | undefined;
    for (let px = 0; px <= w; px += 1.5) {
      const y = at(formula, view.x + (px - w / 2) / view.zoom);
      if (y === undefined) {
        before = undefined;
        continue;
      }
      const py = h / 2 - (y - view.y) * view.zoom;
      // tan jumps from the top to the bottom. That is not a line: halfway it is somewhere else altogether.
      let jump = before === undefined;
      if (before !== undefined && Math.abs(py - before) > 20) {
        const middle = at(formula, view.x + (px - 0.75 - w / 2) / view.zoom);
        const half = middle === undefined ? NaN : h / 2 - (middle - view.y) * view.zoom;
        jump = !(half >= Math.min(py, before) - 2 && half <= Math.max(py, before) + 2);
      }
      d += `${jump ? "M" : "L"}${px} ${Math.max(-9999, Math.min(py, 9999)).toFixed(1)}`;
      before = py;
    }
    let problem = "";
    if (!d) {
      try {
        work(formula, 1.234);
      } catch (error) {
        problem = (error as Error).message;
      }
    }
    return { formula, d, problem, ...LINES[i] };
  });

  const step = gridStep(view.zoom);
  const marks = (middle: number, size: number) => {
    const [first, last] = [Math.ceil((middle - size / 2 / view.zoom) / step), Math.floor((middle + size / 2 / view.zoom) / step)];
    return Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => Number(((first + i) * step).toPrecision(12)));
  };
  const [originX, originY] = toPx(0, 0);
  const between = (low: number, n: number, high: number) => Math.max(low, Math.min(n, high));

  const onPointerMove = (e: PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    setOver(view.x + (e.clientX - box.left - w / 2) / view.zoom);
    const held = fingers.current;
    const last = held.get(e.pointerId);
    if (!last) return;
    const [dx, dy] = [e.clientX - last.x, e.clientY - last.y];
    const other = [...held].find(([id]) => id !== e.pointerId)?.[1];
    held.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (other) zoomBy(Math.hypot(e.clientX - other.x, e.clientY - other.y) / Math.max(1, Math.hypot(last.x - other.x, last.y - other.y)));
    else setView((v) => ({ ...v, x: v.x - dx / v.zoom, y: v.y + dy / v.zoom }));
  };
  const letGo = (e: PointerEvent) => {
    fingers.current.delete(e.pointerId);
    if (e.pointerType !== "mouse") setOver(undefined);
  };

  return (
    <div className="flex h-full flex-col @2xl:flex-row">
      <div className="flex shrink-0 flex-col gap-2 p-3 pt-0 @2xl:w-60">
        {LINES.map(({ dot, hint }, i) => (
          <div key={hint} className="flex flex-col">
            <div dir="ltr" className="flex items-center gap-2">
              <span className={cx("size-3 shrink-0 rounded-full", dot)} aria-hidden />
              <span className="font-display text-headline-medium whitespace-nowrap text-text-secondary">y =</span>
              <Field inputDir="ltr" inputClassName="text-left" aria-label={t`Line ${i + 1}, y =`} placeholder={hint} autoComplete="off" spellCheck="false" maxLength={80} className="min-w-0 flex-1" value={formulas[i]} onChange={(to) => change((all) => all.with(i, to))} />
            </div>
            {lines[i].problem ? <p role="status" className="ps-14 pt-1 text-body-regular text-text-error-primary">{lines[i].problem}</p> : null}
          </div>
        ))}
        <p className="hidden text-body-regular text-text-secondary @2xl:block">{t("Drag to move, scroll to zoom. sin, cos and tan are in radians.")}</p>
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden border-t border-separator-border @2xl:border-s">
        <div
          ref={paper}
          dir="ltr"
          data-focus-first
          tabIndex={0}
          role="application"
          aria-label={t("Graph. Move with the arrow keys, zoom with plus and minus.")}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          }}
          onPointerMove={onPointerMove}
          onPointerUp={letGo}
          onPointerCancel={letGo}
          onPointerLeave={() => setOver(undefined)}
          onWheel={(e) => zoomBy(Math.exp(-e.deltaY / 500))}
          onKeyDown={(e) => {
            const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
            if (way) setView((v) => ({ ...v, x: v.x + (way[0] * 40) / v.zoom, y: v.y + (way[1] * 40) / v.zoom }));
            else if (e.key === "+" || e.key === "=") zoomBy(1.25);
            else if (e.key === "-") zoomBy(0.8);
            else return;
            e.preventDefault();
          }}
          className="absolute inset-0 cursor-grab touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring focus-visible:ring-inset active:cursor-grabbing"
        >
          <svg width={w} height={h} aria-hidden className="block text-caption-1-medium">
            <path d={marks(view.x, w).map((x) => `M${toPx(x, 0)[0]} 0V${h}`).join("") + marks(view.y, h).map((y) => `M0 ${toPx(0, y)[1]}H${w}`).join("")} className="stroke-separator-border" />
            <path d={`M${originX} 0V${h}M0 ${originY}H${w}`} strokeWidth={2} className="stroke-foreground-icon-tertiary" />
            {marks(view.x, w).map((x) => (x ? <text key={x} x={toPx(x, 0)[0]} y={between(14, originY + 16, h - 6)} textAnchor="middle" className="fill-text-secondary">{write(x)}</text> : null))}
            {marks(view.y, h).map((y) => (y ? <text key={y} x={between(30, originX - 6, w - 4)} y={toPx(0, y)[1] + 4} textAnchor="end" className="fill-text-secondary">{write(y)}</text> : null))}
            {lines.map(({ d, stroke }, i) => (d ? <path key={i} d={d} fill="none" strokeWidth={3} strokeLinejoin="round" className={stroke} /> : null))}
            {over === undefined ? null : lines.map(({ d, formula, fill }, i) => {
              const y = d ? at(formula, over) : undefined;
              return y === undefined ? null : <circle key={i} cx={toPx(over, 0)[0]} cy={toPx(0, y)[1]} r={5} className={fill} />;
            })}
          </svg>
        </div>
        {over === undefined ? null : (
          <dl dir="ltr" className="pointer-events-none absolute start-2 top-2 rounded-2xl bg-background-primary-default px-3 py-2 text-body-medium text-text-primary tabular-nums shadow-sm">
            <div>x = {write(Number(over.toPrecision(3)))}</div>
            {lines.map(({ d, formula, dot }, i) => {
              const y = d ? at(formula, over) : undefined;
              return y === undefined ? null : <div key={i} className="flex items-center gap-1.5"><span className={cx("size-2 rounded-full", dot)} />y = {write(Number(y.toPrecision(3)))}</div>;
            })}
          </dl>
        )}
        <div dir="ltr" className="absolute end-2 bottom-2 flex rounded-2xl bg-background-primary-default shadow-sm">
          <QuietButton icon={RiSubtractLine} label={t("Zoom out")} onClick={() => zoomBy(0.8)} />
          <QuietButton icon={RiFocus3Line} label={t("Back to the middle")} onClick={() => setView(HOME)} />
          <QuietButton icon={RiAddLine} label={t("Zoom in")} onClick={() => zoomBy(1.25)} />
        </div>
      </div>
    </div>
  );
}
