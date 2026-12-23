"use client";

import { RiCheckLine, RiLink, RiHand, RiMicOffLine } from "@remixicon/react";
import { type ComponentProps, type ReactNode, type Ref, useEffect, useState } from "react";
import { Button, type ButtonProps, type IconOnlyAccessibleName } from "@/components/base/buttons/button";
import { cx } from "@/utils/cx";
import type { RoomStatus } from "./use-room";
import type { Voice } from "./use-voice";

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

/** The floating bar of controls at the bottom of both rooms. */
export function Dock({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      role="toolbar"
      aria-label={label}
      // 24px corner = the buttons' 16px + 8px padding, so the curves run parallel
      className="flex w-full max-w-md gap-1.5 rounded-3xl bg-background-primary-default p-2 shadow-xl"
    >
      {children}
    </div>
  );
}

type DockButtonProps = Omit<ComponentProps<"button">, "children"> & {
  icon: ReactNode;
  label: string;
  /** `accent` is the one main action. `on` is a switched-on state. `off` is only for a muted mic. */
  tone?: "default" | "accent" | "on" | "off";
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
          "bg-background-secondary-default text-text-primary hover:bg-background-secondary-hover active:bg-background-tertiary-hover disabled:text-text-tertiary",
        tone === "accent" &&
          "grow-[1.4] bg-button-primary text-text-white shadow-xs disabled:text-button-primary-disabled-foreground disabled:shadow-none",
        tone === "on" && "grow-[1.4] bg-button-ghost-background text-button-ghost-foreground hover:bg-button-ghost-hover",
        tone === "off" && "bg-background-tertiary-error text-text-primary [&_svg]:text-foreground-icon-error",
        className,
      )}
      {...props}
    >
      <span className="grid size-7 place-items-center [&>svg]:size-6">{icon}</span>
      {label}
    </button>
  );
}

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
  const speaking = voice.peers.filter((p) => p.talking).map((p) => p.name);
  const label = {
    connecting: "Joining voice…",
    connected: speaking.length ? speaking.join(", ") + " speaking" : (voice.peers.length + 1) + " in voice",
    reconnecting: "Reconnecting…",
    offline: "Voice unavailable",
    unconfigured: "Voice server not configured",
    left: "Voice off",
  }[voice.status];

  return (
    <div className="mb-1.5 flex w-full max-w-md flex-wrap items-center gap-1 rounded-2xl bg-background-primary-default p-2 text-text-primary shadow-sm">
      <span role="status" className="min-w-24 flex-1 px-1 text-body-2-medium">
        {voice.notice || copy || label}
      </span>
      {online && voice.blocked ? (
        <Button size="small" onClick={voice.listen}>Enable sound</Button>
      ) : null}
      {online ? (
        <Button size="small" variant="secondary" leadingIcon={RiLink} onClick={invite}>Invite</Button>
      ) : null}
      <Button size="small" variant="ghost" onClick={active ? voice.leave : voice.join}>
        {active ? "Leave voice" : "Join voice"}
      </Button>
    </div>
  );
}

/** Fills while you talk, and draws a line through itself when you mute. */
export function MicButton({ muted, talking, onToggle, disabled }: {
  muted: boolean; talking: boolean; onToggle: () => void; disabled?: boolean;
}) {
  return (
    <DockButton
      icon={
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
      }
      label={muted ? "Unmute" : "Mute"}
      disabled={disabled}
      tone={muted ? "off" : "default"}
      aria-pressed={muted}
      onClick={onToggle}
    />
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
  you = false,
  talking = false,
  muted = false,
  className,
  ref,
}: {
  name: string;
  you?: boolean;
  talking?: boolean;
  muted?: boolean;
  className?: string;
  ref?: Ref<HTMLDivElement>;
}) {
  return (
    <div
      ref={ref}
      className={cx(
        "font-display pointer-events-none absolute top-0 left-0 flex h-6 items-center gap-1.5 rounded-full px-2.5 text-body-2-medium whitespace-nowrap shadow-sm will-change-transform",
        you ? "bg-accent-600 text-text-white" : "bg-background-primary-default text-text-primary",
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

/** Covers the room while it loads, or if the device can't show 3D. */
export function RoomMessage({ status, loading }: { status: RoomStatus; loading: string }) {
  if (status === "ready") return null;
  return (
    <p
      role="status"
      className="dark pointer-events-none absolute inset-0 grid place-content-center px-8 text-center text-body-medium text-text-primary"
    >
      {status === "loading" ? loading : "This device couldn't start the 3D room. Try another browser."}
    </p>
  );
}
