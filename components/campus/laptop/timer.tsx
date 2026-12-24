import { RiPauseFill, RiPlayFill, RiRestartLine } from "@remixicon/react";
import { useEffect, useEffectEvent, useState } from "react";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { cx } from "@/utils/cx";
import { t } from "../say";
import { TouchButton } from "../ui";
import { chime } from "./audio";
import { useNow } from "./parts";
import { isRecord, useSaved } from "./saved";

/** Times are in milliseconds. `ends` is when a running timer is done, `since` when a running stopwatch was started. */
type Times = { minutes: number; left: number; ends?: number; gone: number; since?: number };

const MINUTE = 60_000;
const LENGTHS = [5, 15, 25, 45];
const fresh = (minutes: number) => ({ minutes, left: minutes * MINUTE, ends: undefined });
const START: Times = { ...fresh(25), gone: 0 };

const check = (stored: unknown): Times | undefined => {
  if (!isRecord(stored)) return undefined;
  const { minutes, left, ends, gone, since } = stored;
  const good = (n: unknown): n is number => typeof n === "number" && n >= 0;
  if (!good(minutes) || !good(left) || !good(gone)) return undefined;
  return { minutes, left, gone, ends: good(ends) ? ends : undefined, since: good(since) ? since : undefined };
};

export function useFocusTimer() {
  const [times, change] = useSaved("timer", START, check);
  const now = useNow(!!times.ends || !!times.since);
  return {
    ...times,
    leftNow: times.ends ? Math.max(0, times.ends - now) : times.left,
    goneNow: times.gone + (times.since ? Math.max(0, now - times.since) : 0),
    change,
    begin: (minutes: number) => change((old) => ({ ...old, ...fresh(minutes), ends: Date.now() + minutes * MINUTE })),
  };
}

const two = (n: number) => String(n).padStart(2, "0");
export function clock(ms: number) {
  const seconds = Math.floor(ms / 1000);
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return h ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
}
/** A second counts until it is over, so 25:00 shows first and 00:00 only at the end. */
export const countdown = (ms: number) => clock(Math.ceil(ms / 1000) * 1000);

export function Timer() {
  const [what, setWhat] = useState<"timer" | "stopwatch">("timer");
  return (
    <div className="flex h-full flex-col items-center gap-3 p-3 pt-0">
      <SegmentedControl aria-label={t("What to use")} selectedKeys={[what]} onSelectionChange={([key]) => setWhat(key as "timer" | "stopwatch")} className="shrink-0">
        <SegmentedControlItem id="timer" className="min-h-11 px-4">{t("Timer")}</SegmentedControlItem>
        <SegmentedControlItem id="stopwatch" className="min-h-11 px-4">{t("Stopwatch")}</SegmentedControlItem>
      </SegmentedControl>
      {what === "timer" ? <Countdown /> : <Stopwatch />}
    </div>
  );
}

function Countdown() {
  const { minutes, leftNow, ends, change, begin } = useFocusTimer();
  const full = leftNow === minutes * MINUTE;
  return (
    <>
      <div className="relative min-h-0 w-full flex-1">
        <svg viewBox="0 0 100 100" role="timer" aria-label={countdown(leftNow)} className="absolute inset-0 size-full">
          <g transform="rotate(-90 50 50)" fill="none" strokeWidth={6}>
            <circle cx={50} cy={50} r={45} className="stroke-background-tertiary-default" />
            <circle cx={50} cy={50} r={45} strokeLinecap="round" pathLength={1} strokeDasharray={`${leftNow / (minutes * MINUTE)} 2`} className={cx("stroke-accent-600", !leftNow && "hidden")} />
          </g>
          {/* Part of the drawing, so it grows with the ring */}
          <text x={50} y={56} textAnchor="middle" fontSize={18} fontWeight={500} className="font-display fill-text-primary tabular-nums">
            {countdown(leftNow)}
          </text>
        </svg>
      </div>
      <div role="group" aria-label={t("Minutes")} className="flex shrink-0 gap-2">
        {LENGTHS.map((n) => (
          <TouchButton key={n} variant={n === minutes ? "ghost" : "secondary"} aria-pressed={n === minutes} aria-label={t`${n} minutes`} className="h-11 min-w-12" onClick={() => change((old) => ({ ...old, ...fresh(n) }))}>
            {n}
          </TouchButton>
        ))}
      </div>
      <div className="flex w-full max-w-80 shrink-0 gap-2">
        <TouchButton variant="secondary" disabled={full && !ends} leadingIcon={RiRestartLine} className="flex-1" onClick={() => change((old) => ({ ...old, ...fresh(minutes) }))}>
          {t("Reset")}
        </TouchButton>
        {ends ? (
          <TouchButton className="flex-1" leadingIcon={RiPauseFill} onClick={() => change((old) => ({ ...old, left: Math.max(0, (old.ends ?? 0) - Date.now()), ends: undefined }))}>
            {t("Pause")}
          </TouchButton>
        ) : (
          <TouchButton className="flex-1" leadingIcon={RiPlayFill} onClick={() => (leftNow ? change((old) => ({ ...old, ends: Date.now() + old.left })) : begin(minutes))}>
            {full || !leftNow ? t("Start") : t("Go on")}
          </TouchButton>
        )}
      </div>
    </>
  );
}

function Stopwatch() {
  const { goneNow, since, change } = useFocusTimer();
  return (
    <>
      <p role="timer" className="font-display grid min-h-0 flex-1 place-items-center text-display-1-medium text-text-primary tabular-nums">
        {clock(goneNow)}
      </p>
      <div className="flex w-full max-w-80 shrink-0 gap-2">
        <TouchButton variant="secondary" disabled={!goneNow} leadingIcon={RiRestartLine} className="flex-1" onClick={() => change((old) => ({ ...old, gone: 0, since: undefined }))}>
          {t("Reset")}
        </TouchButton>
        <TouchButton
          className="flex-1"
          leadingIcon={since ? RiPauseFill : RiPlayFill}
          onClick={() => change((old) => (old.since ? { ...old, gone: old.gone + Date.now() - old.since, since: undefined } : { ...old, since: Date.now() }))}
        >
          {since ? t("Stop") : goneNow ? t("Go on") : t("Start")}
        </TouchButton>
      </div>
    </>
  );
}

/** Watches the timer whatever app is open, and says when the time is up. */
export function Bell() {
  const { minutes, ends, change, begin } = useFocusTimer();
  const [rang, setRang] = useState(0); // how long the timer was

  const ring = useEffectEvent((ended: number) => {
    change((old) => ({ ...old, ...fresh(old.minutes) })); // ready for the next round
    const late = Date.now() - ended; // the laptop was off, or the phone asleep
    if (late > 180 * MINUTE) return;
    setRang(minutes);
    if (late < MINUTE) chime();
  });
  useEffect(() => {
    if (!ends) return;
    const alarm = setTimeout(ring, ends - Date.now(), ends);
    return () => clearTimeout(alarm);
  }, [ends]);

  if (!rang) return null;
  const rest = rang > 5;
  return (
    // It doesn't take the keyboard: you may be in the middle of a sentence
    <div role="alert" className="card-in absolute inset-x-3 top-18 z-20 mx-auto flex max-w-88 flex-col gap-3 rounded-3xl border border-border-button-default bg-background-primary-default p-4 shadow-xl">
      <div>
        <p className="font-display text-title-2-medium text-text-primary">{t("Time's up")}</p>
        <p className="text-body-regular text-text-secondary">{rest ? t`You worked for ${rang} minutes. Stand up, look out of a window.` : t("Break's over. Ready to go again?")}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <TouchButton variant="secondary" onClick={() => setRang(0)}>{t("Close")}</TouchButton>
        <TouchButton onClick={() => {
          setRang(0);
          begin(rest ? 5 : 25);
        }}>
          {rest ? t("5 min break") : t("Focus 25 min")}
        </TouchButton>
      </div>
    </div>
  );
}
