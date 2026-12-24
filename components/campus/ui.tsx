"use client";

import { RiCheckLine, RiHand, RiMicOffLine } from "@remixicon/react";
import { type ComponentProps, type ReactNode, type Ref, useEffect, useRef, useState } from "react";
import { Kbd } from "@/components/base/kbd/kbd";
import { Button, type ButtonProps, type IconOnlyAccessibleName } from "@/components/base/buttons/button";
import { cx } from "@/utils/cx";
import { t } from "./say";
import type { Voice } from "./use-voice";

/** Calls back when a key goes down, and up again. Not while you type, or when the key is for a button you tabbed to. */
export function useKey(code: string, press: (down: boolean) => void) {
  const latest = useRef(press);
  useEffect(() => {
    latest.current = press;
  });
  useEffect(() => {
    let held = false;
    const onDown = (e: KeyboardEvent) => {
      if (e.code !== code || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as Element | null)?.closest?.(code === "Space" || code === "Enter" ? "input, textarea, select, button, a" : "input, textarea, select")) return;
      e.preventDefault();
      held = true;
      latest.current(true);
    };
    const onUp = (e: Event) => {
      if (!held || (e instanceof KeyboardEvent && e.code !== code)) return;
      held = false;
      latest.current(false);
    };
    addEventListener("keydown", onDown);
    addEventListener("keyup", onUp);
    addEventListener("blur", onUp);
    return () => {
      removeEventListener("keydown", onDown);
      removeEventListener("keyup", onUp);
      removeEventListener("blur", onUp);
    };
  }, [code]);
}

/** BoardUI's button at thumb size, for the laptop: 48px, with the corner scaled up to match. */
export function TouchButton({
  className,
  ...props
}: (ButtonProps & { iconOnly?: false }) | (ButtonProps & { iconOnly: true } & IconOnlyAccessibleName)) {
  return (
    <Button
      {...(props as ButtonProps & IconOnlyAccessibleName)}
      className={cx("font-display h-12 rounded-2xl px-4 text-headline-medium", props.iconOnly && "w-12 px-0", className)}
    />
  );
}

/** The colours of the paper. What each is for is in campus.css. */
export type Tone = "white" | "ink" | "tomato" | "marigold" | "pink" | "sky" | "blue" | "green";
/** BoardUI's button without its own box: `paper` in campus.css draws that. */
const BARE = "paper bg-transparent shadow-none hover:bg-transparent active:bg-transparent disabled:bg-transparent aria-disabled:bg-transparent text-text-primary disabled:text-text-primary aria-disabled:text-text-primary [&>span]:min-w-0 [&>span]:shrink";
const SLAB = {
  s: ["h-11 px-3", "shout-xs"],
  m: ["h-14 px-4", "shout-sm"],
  l: ["h-[clamp(4rem,21dvh,6.5rem)] px-5", "shout-md"],
} as const;

/** A button: a piece of coloured paper with big letters. `letter` is its key, shown where there is a keyboard. */
export function Slab({ tone = "white", size = "m", letter, trailingIcon, children, className, ...props }: Omit<ButtonProps, "size" | "variant" | "iconOnly" | "leadingIcon"> & {
  tone?: Tone;
  size?: keyof typeof SLAB;
  letter?: string;
}) {
  const [box, type] = SLAB[size];
  const long = typeof children === "string" && children.length > 15; // names can be anything
  return (
    <Button variant="ghost" trailingIcon={trailingIcon} className={cx(BARE, `paper-${tone}`, box, className)} {...props}>
      {letter ? <Kbd aria-hidden className="me-2 hidden size-6 shrink-0 rounded-sm pointer-fine:inline-flex">{letter}</Kbd> : null}
      <span className={cx("shout truncate", size === "l" && long ? "shout-sm" : type)}>{children}</span>
    </Button>
  );
}

/** One of the answers. In letters for reading, because you have to think about it. `n` is its key. */
export function Answer({ n, state, children, className, ...props }: Omit<ButtonProps, "variant" | "size" | "iconOnly"> & {
  n?: number;
  /** Yours, the right one, or no longer in it. */
  state?: "mine" | "right" | "out";
}) {
  return (
    <Button
      variant="ghost"
      leadingIcon={state === "right" ? RiCheckLine : undefined}
      data-right={state === "right" || undefined}
      className={cx(BARE, state === "mine" ? "paper-marigold" : state === "right" ? "paper-green" : "paper-white", "h-auto min-h-14 px-4 py-2 text-title-1-bold whitespace-normal max-sm:text-title-2-bold", state === "out" && "line-through", className)}
      {...props}
    >
      {n === undefined ? null : <Kbd aria-hidden className="me-2 hidden size-6 shrink-0 rounded-sm no-underline pointer-fine:inline-flex">{n}</Kbd>}
      {children}
    </Button>
  );
}

/** A small button straight on the picture that also has a key of its own. */
export function Quick({ label, letter, tone = "white", className, children, onClick, ...props }: ComponentProps<"button"> & {
  label: string;
  letter: string;
  tone?: Tone;
  onClick: () => void;
}) {
  useKey(`Key${letter}`, (down) => down && onClick());
  return (
    <button
      type="button"
      aria-label={label}
      aria-keyshortcuts={letter}
      title={label}
      onClick={onClick}
      onMouseDown={(e) => e.preventDefault()} // a click must not take the space bar away from jumping
      className={cx(`paper paper-${tone}`, "grid h-14 min-w-16 shrink-0 cursor-pointer place-items-center px-4 pointer-fine:pe-7 disabled:cursor-not-allowed [&_svg]:size-7", className)}
      {...props}
    >
      {children}
      <Kbd aria-hidden className="absolute end-1 bottom-1 hidden size-4.5 rounded-sm pointer-fine:inline-flex">
        {letter}
      </Kbd>
    </button>
  );
}

/** A bar of tools at the bottom, for the board. */
export function Dock({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      role="toolbar"
      aria-label={label}
      className="paper paper-white flex w-full max-w-md gap-1 p-2"
    >
      {children}
    </div>
  );
}

/** Where a dock goes: the bottom of the screen, clear of a phone's home bar. */
export const atBottom =
  "pointer-events-none absolute inset-x-0 bottom-0 mx-auto flex w-full flex-col items-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] *:pointer-events-auto";

type DockButtonProps = Omit<ComponentProps<"button">, "children"> & {
  icon: ReactNode;
  label: ReactNode;
  /** `on` is a switched-on state. */
  tone?: "default" | "on";
};

export function DockButton({ icon, label, tone = "default", className, ...props }: DockButtonProps) {
  return (
    <button
      type="button"
      className={cx(
        "flex min-h-15 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 px-1 text-body-2-medium whitespace-nowrap outline-none select-none",
        "focus-visible:ring-2 focus-visible:ring-border-focus-ring disabled:cursor-not-allowed",
        tone === "default" && "text-text-primary hover:bg-background-secondary-hover active:bg-background-tertiary-hover disabled:text-text-tertiary",
        tone === "on" && "bg-(--ink) text-text-white",
        className,
      )}
      {...props}
    >
      <span className="grid size-7 place-items-center [&>svg]:size-6">{icon}</span>
      {label}
    </button>
  );
}

/** Who is in the call of the place where you are, and how to join and leave. It goes with you when you walk to another. */
export function VoiceBar({ voice }: { voice: Voice }) {
  const { status, area } = voice;
  const place = area && { yard: t("Yard"), hall: t("Hallway"), lounge: t("Lounge"), class: t("Class"), basement: t("Basement") }[area];
  const active = status === "connected" || status === "connecting" || status === "reconnecting";
  const label = {
    connecting: t("Joining voice"),
    connected: `${place ? `${place}: ` : ""}${voice.peers.length ? t`${voice.peers.length + 1} in voice` : t("Only you in voice")}`,
    reconnecting: t("Reconnecting"),
    offline: t("Voice unavailable"),
    unconfigured: t("Voice server is off"),
    left: "",
  }[status];

  return (
    <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1">
      <span role="status" className="on-scene px-2 text-body-medium empty:hidden">{voice.notice || label}</span>
      {active && voice.blocked ? <Slab size="s" tone="tomato" onClick={voice.listen}>{t("Sound on")}</Slab> : null}
      {status === "unconfigured" ? null : <Slab size="s" onClick={active ? voice.leave : voice.join}>{active ? t("Leave voice") : t("Join voice")}</Slab>}
    </div>
  );
}

/** Fills while you talk, and draws a line through itself when you mute. Only there once you have joined voice. */
export function MicButton({ voice, className }: { voice: Pick<Voice, "muted" | "talking" | "status" | "busy" | "toggle">; className?: string }) {
  if (voice.status === "unconfigured" || voice.status === "left") return null;
  const { muted, talking } = voice;
  const disabled = voice.status !== "connected" || voice.busy;
  const off = muted && voice.status === "connected";
  return (
    <Quick label={muted ? t("Unmute") : t("Mute")} letter="M" tone={off ? "tomato" : "white"} disabled={disabled} onClick={() => void voice.toggle()} className={className}>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        className="mic"
        data-muted={muted}
        data-talking={talking && !muted}
        aria-hidden
      >
        <rect x="8" y="2" width="8" height="13" rx="4" />
        <rect className="mic-level" x="10.25" y="4.25" width="3.5" height="8.5" rx="1.75" fill="currentColor" stroke="none" />
        <path d="M4.5 11a7.5 7.5 0 0 0 15 0M12 18.5V22" />
        <path className="mic-slash mic-slash-gap" d="M3.5 3.5l17 17" strokeWidth={6} />
        <path className="mic-slash" d="M3.5 3.5l17 17" />
      </svg>
    </Quick>
  );
}

/** Waves once each time `waves` goes up, and stays lifted while `up`. */
export function HandIcon({ waves = 0, up = false }: { waves?: number; up?: boolean }) {
  return (
    <span key={waves} className={cx("hand", waves > 0 && "hand-wave")} data-up={up}>
      <RiHand aria-hidden />
    </span>
  );
}

/** A character's face, cut out of a picture. */
export function Face({ src, className }: { src?: string; className?: string }) {
  return (
    <span
      key={src}
      aria-hidden
      className={cx("face block size-7 shrink-0 bg-background-tertiary-default bg-cover", className)}
      style={{ backgroundImage: src && `url(${src})` }}
    />
  );
}

/** Right: turns green, then moves on. Wrong: steps back quietly, so trying never feels like failing. */
export function AnswerButton({ label, correct, onPick }: { label: string; correct: boolean; onPick: () => void }) {
  const [picked, setPicked] = useState(false);
  useEffect(() => {
    if (!picked) return;
    const timer = setTimeout(onPick, correct ? 700 : 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per pick, whatever re-renders meanwhile
  }, [picked]);
  return <Answer state={picked && correct ? "right" : undefined} disabled={picked} onClick={() => setPicked(true)}>{label}</Answer>;
}

/** A name over someone's head. Position it by setting `style.transform` through `ref`. */
export function NameTag({
  name,
  talking = false,
  muted = false,
  className,
  ref,
}: {
  name: string;
  talking?: boolean;
  muted?: boolean;
  className?: string;
  ref?: Ref<HTMLDivElement>;
}) {
  return (
    <div
      ref={ref}
      className={cx(
        "on-scene pointer-events-none absolute top-0 left-0 flex h-6 items-center gap-1.5 text-headline-semibold whitespace-nowrap will-change-transform",
        className,
      )}
    >
      {name}
      {muted ? <RiMicOffLine className="size-3.5" aria-label={t("muted")} /> : null}
      {talking && !muted ? <TalkingBars /> : null}
    </div>
  );
}

export function TalkingBars() {
  return (
    <span role="img" aria-label={t("talking")} className="talking-bars">
      <i />
      <i />
      <i />
    </span>
  );
}
