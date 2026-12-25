"use client";
// The paper of the study page (learn-panel.tsx, add-page.tsx): one sheet at a time, with what it is at the top and what you can do at the bottom.

import { RiArrowLeftLine, RiCheckLine, RiCloseLine } from "@remixicon/react";
import { type ComponentProps, type ReactNode, useEffect, useRef } from "react";
import { ScrollFade, useScrollFade } from "@/components/foundations/scroll-fade/scroll-fade";
import { cx } from "@/utils/cx";
import { t } from "./say";
import { MicButton, Slab } from "./ui";
import type { Voice } from "./use-voice";

/** What every page has at the top. */
export type Frame = { /** Not in the lobby. */ voice?: Voice; onBack?: () => void; onClose: () => void };

/** What doesn't fit scrolls, its `actions` always show. */
export function Page({ frame: { voice, onBack, onClose }, title, top, actions, over, onFiles, children }: { frame: Frame; /** Files are held over it. */ over?: boolean; /** What happens then. */ onFiles?: Pick<ComponentProps<"div">, "onDragOver" | "onDragLeave" | "onDrop">; title: string; /** Beside the title. */ top?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  const fade = useScrollFade();
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => head.current?.focus({ preventScroll: true }), [title]); // a screen reader reads it then
  return (
    <div {...onFiles} className={cx("paper flex w-full max-w-4xl flex-col ps-[env(safe-area-inset-left)] pe-[env(safe-area-inset-right)] pt-[env(safe-area-inset-top)] lg:my-6", over ? "paper-marigold" : "paper-white")}>
      <header className="flex shrink-0 items-center gap-1 ps-2 pe-3 pt-2 max-sm:flex-wrap lg:px-6 lg:pt-5">
        {onBack ? <Slab size="s" aria-label={t("Back")} onClick={onBack}><RiArrowLeftLine aria-hidden className="size-6 rtl:-scale-x-100" /></Slab> : null}
        <h2 ref={head} tabIndex={-1} className="shout shout-sm min-w-0 flex-1 truncate px-3 outline-none">{title}</h2>
        {top ? <div className="max-sm:order-last max-sm:basis-full max-sm:px-3 max-sm:pt-2">{top}</div> : null}
        {voice ? <MicButton voice={voice} className="h-11 min-w-12 px-2 pointer-fine:pe-6" /> : null}
        <Slab size="s" aria-label={voice ? t("Back to the school") : t("Back")} onClick={onClose}><RiCloseLine aria-hidden className="size-6" /></Slab>
      </header>
      <div className="relative min-h-0 flex-1">
        <div onScroll={fade.onScroll} className="flex h-full flex-col gap-5 overflow-y-auto overscroll-contain px-5 pt-3 pb-4 *:shrink-0 lg:px-10 lg:py-6">{children}</div>
        <ScrollFade progress={fade.progress} />
      </div>
      {actions ? <div className="flex shrink-0 gap-1 px-3 pt-1 pb-[max(0.75rem,env(safe-area-inset-bottom))] *:min-w-0 *:flex-auto sm:justify-end sm:*:min-w-44 sm:*:flex-none lg:px-10 lg:pb-8">{actions}</div> : null}
    </div>
  );
}

/** A line in a table of contents. */
export function Entry({ name, note, done, onPick }: { name: string; note?: ReactNode; done?: boolean; onPick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onPick} className="flex min-h-12 w-full cursor-pointer items-center gap-2 text-start outline-none hover:bg-background-primary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring">
        {done ? <RiCheckLine aria-hidden className="size-5 shrink-0 text-state-success-text" /> : null}
        <span className="text-title-3-semibold">{name}</span>
        <span aria-hidden className="min-w-3 flex-1 border-b-2 border-dotted border-border-button-default" />
        {note ? <span className="shrink-0 text-body-medium text-text-secondary">{note}</span> : null}
      </button>
    </li>
  );
}
