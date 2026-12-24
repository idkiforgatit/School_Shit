"use client";

import { RiCheckLine, RiHand, RiLink, RiLogoutBoxRLine, RiMicOffLine, RiPhoneLine, RiVolumeUpLine } from "@remixicon/react";
import { type ComponentProps, type ReactNode, type Ref, useEffect, useRef, useState } from "react";
import { Kbd } from "@/components/base/kbd/kbd";
import { Button, type ButtonProps, type IconOnlyAccessibleName } from "@/components/base/buttons/button";
import { DirectionProvider } from "@/components/foundations/direction/direction";
import { cx } from "@/utils/cx";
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
      if ((e.target as Element | null)?.closest?.(code === "Space" ? "input, textarea, select, button, a" : "input, textarea, select")) return;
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

/** BoardUI's button at thumb size: 48px, with the corner scaled up to match. */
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

/** One round button straight on the picture. `letter` is its key, shown where there is a keyboard. */
export function RoundButton({ label, letter, off = false, className, children, onClick, ...props }: ComponentProps<"button"> & {
  label: string;
  letter: string;
  /** Switched off, like a muted mic. */
  off?: boolean;
  onClick: () => void;
}) {
  useKey(`Key${letter}`, (down) => down && onClick());
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      onMouseDown={(e) => e.preventDefault()} // a click must not take the space bar away from jumping
      className={cx(
        "relative grid size-13 shrink-0 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring disabled:cursor-not-allowed disabled:text-text-tertiary",
        off
          ? "bg-background-tertiary-error text-foreground-icon-error"
          : "bg-background-primary-default text-text-primary hover:bg-background-primary-hover active:bg-background-tertiary-default",
        className,
      )}
      {...props}
    >
      <span className="grid size-7 place-items-center [&>svg]:size-6">{children}</span>
      <Kbd aria-hidden className="absolute -end-1 -bottom-1 hidden size-5 rounded-md pointer-fine:inline-flex">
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
      // 24px corner = the buttons' 16px + 8px padding, so the curves run parallel
      className="flex w-full max-w-md gap-1.5 rounded-3xl bg-background-primary-default p-2"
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
  /** `accent` is the one main action. `on` is a switched-on state. */
  tone?: "default" | "accent" | "on";
};

export function DockButton({ icon, label, tone = "default", className, ...props }: DockButtonProps) {
  return (
    <button
      type="button"
      className={cx(
        // Colours snap: fading them leaves the label white on white while the blue is already gone
        "button-press-motion [--button-transition-ms:0ms] font-display flex min-h-15 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-body-2-medium whitespace-nowrap outline-none select-none",
        "focus-visible:ring-2 focus-visible:ring-border-focus-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed",
        tone === "default" &&
          "text-text-primary hover:bg-background-secondary-hover active:bg-background-tertiary-hover disabled:text-text-tertiary",
        tone === "accent" &&
          "grow-[1.4] bg-button-primary text-text-white shadow-xs disabled:text-button-primary-disabled-foreground disabled:shadow-none",
        tone === "on" && "grow-[1.4] bg-button-ghost-background text-button-ghost-foreground hover:bg-button-ghost-hover",
        className,
      )}
      {...props}
    >
      <span className="grid size-7 place-items-center [&>svg]:size-6">{icon}</span>
      {label}
    </button>
  );
}

/** The current voice channel follows your position on the floor plan. */
export function VoiceBar({ voice }: { voice: Voice }) {
  const [copy, setCopy] = useState("");
  useEffect(() => {
    if (!copy) return;
    const timer = setTimeout(() => setCopy(""), 3000);
    return () => clearTimeout(timer);
  }, [copy]);

  async function invite() {
    try {
      await navigator.clipboard.writeText(location.origin + location.pathname + location.hash);
      setCopy("Invite link copied");
    } catch {
      setCopy("Copy the address bar link");
    }
  }

  const online = voice.status === "connected";
  const active = online || voice.status === "connecting" || voice.status === "reconnecting";
  const room = voice.area && { yard: "Yard", hall: "Hall", lounge: "Lounge", class: "Class", basement: "Basement" }[voice.area];
  const label = {
    connecting: "Joining voice",
    connected: `${voice.peers.length + 1} in voice`,
    reconnecting: "Reconnecting",
    offline: "Voice unavailable",
    unconfigured: "Voice server is off",
    left: "Voice off",
  }[voice.status];

  return (
    <DirectionProvider locale="en" role="group" aria-label="Room voice chat" className="font-display flex max-w-full flex-wrap items-center justify-end gap-1 rounded-2xl bg-background-primary-default p-1.5 text-text-primary">
      <span role="status" aria-atomic="true" className="flex flex-auto flex-col px-1.5">
        <span className="text-body-2-semibold">{room}</span>
        <span className="text-caption-1-semibold text-text-secondary">{label}</span>
      </span>
      {online ? (
        <Button
          variant="secondary"
          iconOnly
          leadingIcon={copy === "Invite link copied" ? RiCheckLine : RiLink}
          aria-label="Invite"
          title="Copy invite link. Meet in the same room to talk."
          onClick={invite}
          className="rounded-full border-0 bg-background-tertiary-default"
        />
      ) : null}
      <Button
        variant={active ? "secondary" : "primary"}
        iconOnly={active}
        leadingIcon={active ? RiLogoutBoxRLine : RiPhoneLine}
        aria-label={active ? "Leave voice" : "Join voice"}
        title={active ? "Leave voice" : "Join voice"}
        onClick={active ? voice.leave : voice.join}
        className={cx("font-display rounded-full border-0", active && "bg-background-tertiary-error text-foreground-icon-error")}
      >
        {active ? null : "Join"}
      </Button>
      {online && voice.blocked ? (
        <Button size="small" leadingIcon={RiVolumeUpLine} className="font-display w-full rounded-full" onClick={voice.listen}>Enable sound</Button>
      ) : null}
      {voice.notice || copy ? <span role="status" className="basis-full px-1.5 text-caption-1-semibold text-text-secondary">{voice.notice || copy}</span> : null}
    </DirectionProvider>
  );
}

/** Fills while you talk, and draws a line through itself when you mute. Can't be used while voice is not connected. */
export function MicButton({ voice, className }: { voice: Pick<Voice, "muted" | "talking" | "status" | "busy" | "toggle">; className?: string }) {
  const { muted, talking } = voice;
  const disabled = voice.status !== "connected" || voice.busy;
  const off = muted && voice.status === "connected";
  return (
    <RoundButton label={muted ? "Unmute" : "Mute"} letter="M" off={off} disabled={disabled} onClick={() => void voice.toggle()} className={off ? undefined : className}>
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
    </RoundButton>
  );
}

/** Waves once each time `waves` goes up, and stays lifted while `up`. */
export function HandIcon({ waves = 0, up = false }: { waves?: number; up?: boolean }) {
  return (
    <span key={waves} className={cx("hand", waves > 0 && "hand-wave")} data-up={up}>
      <RiHand className="size-6" aria-hidden />
    </span>
  );
}

/** A character's face, as a round picture. */
export function Face({ src, className }: { src?: string; className?: string }) {
  return (
    <span
      key={src}
      aria-hidden
      className={cx("face block size-7 rounded-full bg-background-tertiary-default bg-cover", className)}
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

  return (
    <TouchButton
      variant="secondary"
      disabled={picked}
      onClick={() => setPicked(true)}
      leadingIcon={picked && correct ? RiCheckLine : undefined}
      className={cx(
        "px-2",
        picked &&
          correct &&
          "answer-right disabled:border-transparent disabled:bg-state-success-base disabled:text-state-success-text",
      )}
    >
      {label}
    </TouchButton>
  );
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
        "on-scene font-display pointer-events-none absolute top-0 left-0 flex h-6 items-center gap-1.5 text-headline-semibold whitespace-nowrap will-change-transform",
        className,
      )}
    >
      {name}
      {muted ? <RiMicOffLine className="size-3.5" aria-label="muted" /> : null}
      {talking && !muted ? <TalkingBars /> : null}
    </div>
  );
}

export function TalkingBars() {
  return (
    <span role="img" aria-label="talking" className="talking-bars">
      <i />
      <i />
      <i />
    </span>
  );
}
