"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import { Mines } from "./laptop/mines";
import { Snake } from "./laptop/snake";
import { Twos } from "./laptop/twos";
import { TouchButton } from "./ui";
import { useCover } from "./use-room";
import type { World } from "./world";

const GAMES = [["Snake", Snake], ["2048", Twos], ["Mines", Mines]] as const;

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
      aria-label="Arcade"
      className="dark hud absolute inset-x-0 bottom-0 mx-auto flex h-[min(84dvh,44rem)] w-full max-w-xl flex-col gap-3 rounded-t-3xl bg-background-primary-default pt-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] landscape:max-lg:start-auto landscape:max-lg:h-dvh landscape:max-lg:w-[72vw] landscape:max-lg:rounded-s-3xl landscape:max-lg:rounded-e-none"
    >
      <div role="group" aria-label="Machine" className="flex gap-2 px-4">
        {GAMES.map(([title], i) => (
          <TouchButton key={title} variant="secondary" aria-pressed={on === i} onClick={() => setOn(i)} className={on === i ? "border-transparent ring-3 ring-accent-500" : undefined}>
            {title}
          </TouchButton>
        ))}
      </div>
      <div className="recess-os @container min-h-0 flex-1">
        <Game key={name} />
      </div>
    </section>
  );
}
