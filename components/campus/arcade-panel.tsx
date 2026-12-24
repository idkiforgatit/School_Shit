"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import { Mines } from "./laptop/mines";
import { Snake } from "./laptop/snake";
import { Twos } from "./laptop/twos";
import { later, t } from "./say";
import { Slab } from "./ui";
import { useCover } from "./use-room";
import type { World } from "./world";

const GAMES = [[later("Snake"), Snake], ["2048", Twos], [later("Mines"), Mines]] as const;

/** The machines in the basement run the games of the laptop, on a bigger screen and with the same best scores. */
export function ArcadePanel({ world }: { world: RefObject<World | null> }) {
  const [on, setOn] = useState(1); // you stand in front of 2048
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  const [name, Game] = GAMES[on];
  useEffect(() => panel.current?.querySelector<HTMLElement>("[data-focus-first]")?.focus({ preventScroll: true }), [on]); // the keys play at once
  return (
    <section
      ref={panel}
      aria-label={t("Arcade")}
      className="hud paper paper-ink poster absolute inset-x-0 bottom-0 flex h-[min(84dvh,44rem)] flex-col gap-2 pt-7 pb-[max(0.5rem,env(safe-area-inset-bottom))] landscape:start-auto landscape:h-dvh landscape:w-[72%] landscape:max-w-3xl landscape:ps-12 landscape:pt-2"
    >
      <div role="group" aria-label={t("Machine")} className="flex px-3">
        {GAMES.map(([title], i) => (
          <Slab key={title} size="s" tone={on === i ? "marigold" : "white"} aria-pressed={on === i} onClick={() => setOn(i)}>{t(title)}</Slab>
        ))}
      </div>
      <div className="recess-os dark @container min-h-0 flex-1">
        <Game key={name} />
      </div>
    </section>
  );
}
