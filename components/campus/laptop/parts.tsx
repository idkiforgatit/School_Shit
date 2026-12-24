import { type ComponentProps, type ComponentType, type ReactNode, type RefObject, useEffect, useEffectEvent, useLayoutEffect, useState } from "react";
import { Button, type ButtonProps } from "@/components/base/buttons/button";
import { Input, type InputProps } from "@/components/base/input/input";
import { useDirection } from "@/components/foundations/direction/direction";
import { ScrollFade, useScrollFade } from "@/components/foundations/scroll-fade/scroll-fade";
import { cx } from "@/utils/cx";
import { type Lang, t } from "../say";
import { TouchButton } from "../ui";
import type { AppId } from "./icons";

export type Icon = ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;

/** What the laptop gives every app. */
export type AppProps = {
  /** Something another app, or the search, asks this one to show. A new object each time. */
  wanted?: { what: string };
  /** Opens an app, and in it a note, a deck or an article. */
  onOpen: (app: AppId, what?: string) => void;
  /** Not to use: apps are `memo`, and another language has to draw them again. */
  lang?: Lang;
};

export function useWanted(wanted: AppProps["wanted"], show: (what: string) => void) {
  const go = useEffectEvent(show);
  useEffect(() => {
    if (wanted) go(wanted.what);
  }, [wanted]);
}

export type Area = { w: number; h: number };

/** The size of an element, known before the first paint and kept up to date. */
export function useSize(ref: RefObject<HTMLElement | null>): Area {
  const [size, setSize] = useState<Area>({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [ref]);
  return size;
}

/** The time in milliseconds, four times a second while something is running. */
export function useNow(running: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 250);
    tick();
    return () => clearInterval(timer);
  }, [running]);
  return now;
}

/** An icon button without a box, 44px for thumbs. */
export function QuietButton({ icon, label, className, ...props }: Omit<ButtonProps, "children" | "iconOnly" | "leadingIcon"> & { icon: Icon; label: string }) {
  return (
    <Button
      variant="secondary"
      iconOnly
      leadingIcon={icon}
      aria-label={label}
      title={label}
      className={cx(
        "size-11 rounded-2xl border-transparent bg-transparent text-foreground-icon-secondary shadow-none hover:border-transparent hover:bg-background-secondary-default active:border-transparent disabled:border-transparent disabled:bg-transparent disabled:opacity-40",
        className,
      )}
      {...props}
    />
  );
}

/** What somebody wrote, cut off where it doesn't fit. It goes its own way, but starts on the side where the rest does. */
export function Own({ className, ...props }: ComponentProps<"span">) {
  return <span dir="auto" className={cx("truncate", useDirection() === "rtl" ? "text-right" : "text-left", className)} {...props} />;
}

/** BoardUI's input at thumb size, and all of it can be tapped. 16px text, or iPhones zoom in when you do. */
export function Field({ fieldClassName, inputClassName, ...props }: InputProps) {
  return (
    <Input
      // What you type goes its own way. An empty field goes the way of the page, for its hint.
      inputDir={props.type === "date" ? "ltr" : props.value ? "auto" : undefined}
      fieldClassName={cx("h-11 rounded-xl px-2.5", fieldClassName)}
      inputClassName={cx(
        "h-11 text-headline-regular",
        // Some browsers draw a white calendar on a white field
        "[&::-webkit-calendar-picker-indicator]:opacity-60 [&::-webkit-calendar-picker-indicator]:brightness-0 dark:[&::-webkit-calendar-picker-indicator]:invert",
        inputClassName,
      )}
      {...props}
    />
  );
}

/** Scrolls what doesn't fit, with a soft top edge. */
export function Scroll({ className, dir, children }: { className?: string; dir?: "ltr"; children: ReactNode }) {
  const fade = useScrollFade();
  return (
    <div className="relative min-h-0 flex-1">
      <div dir={dir} onScroll={fade.onScroll} className={cx("h-full overflow-y-auto overscroll-contain", className)}>
        {children}
      </div>
      <ScrollFade progress={fade.progress} />
    </div>
  );
}

/** Shown for ten seconds after you delete something. Give it a `key`, so each one gets its own ten. */
export function UndoBar({ text, onUndo, onGone }: { text: string; onUndo: () => void; onGone: () => void }) {
  const gone = useEffectEvent(onGone);
  useEffect(() => {
    const timer = setTimeout(() => gone(), 10_000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div role="status" className="flex items-center gap-3 border-t border-separator-border p-1.5 ps-4">
      <span className="min-w-0 flex-1 truncate text-body-medium text-text-primary">{text}</span>
      <TouchButton variant="ghost" className="h-11" onClick={onUndo}>
        {t("Undo")}
      </TouchButton>
    </div>
  );
}
