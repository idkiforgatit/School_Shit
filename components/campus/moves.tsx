"use client";
// Picking a move: a wave, a dance, a nap. Everybody in the room sees it.

import { RiCloseLine } from "@remixicon/react";
import type { RefObject } from "react";
import { useEffect } from "react";
import { Kbd } from "@/components/base/kbd/kbd";
import { ABOUT, EMOTES } from "./emotes";
import type { Look } from "./people";
import { later, t, tx } from "./say";
import { Card, Katla } from "./together";
import { Face, Slab, useKey } from "./ui";
import { useFaces } from "./use-room";
import type { World } from "./world";

/** The first nine have a number key. */
function Move({ name, picture, n, onPick }: { name: string; picture?: string; n: number; onPick: () => void }) {
  useKey(n < 10 ? `Digit${n}` : "", (down) => down && onPick());
  return (
    <button type="button" onClick={onPick} className="relative flex w-full cursor-pointer flex-col items-center gap-1 outline-none hover:brightness-105 focus-visible:ring-2 focus-visible:ring-border-focus-ring">
      <Face src={picture} className="size-15" />
      <span className="text-body-medium text-balance">{t(name)}</span>
      {n < 10 ? <Kbd aria-hidden className="absolute start-0 top-0 hidden size-5 rounded-sm pointer-fine:inline-flex">{n}</Kbd> : null}
    </button>
  );
}

export function MovePicker({ world, look, onCat, onWave, onKatla, onDone }: { world: RefObject<World | null>; look: Look; /** Takes your cat off, or puts it back on. Not before you have found it. */ onCat?: () => void; onWave: () => void; /** Not while there is one. */ onKatla?: () => void; onDone: () => void }) {
  const pictures = useFaces([{ look, move: "Wave" as const }, ...EMOTES.map((move) => ({ look, move }))], "body"); // you, doing it
  const worn = look.pet !== "none";
  const [cat, other] = useFaces(onCat ? [look, { ...look, pet: worn ? "none" : "ginger" }] : []); // you now, and after
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onDone();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onDone]);
  return (
    <Card mine label={t("Moves")} tone="marigold" title={t("Moves")} more={
      <span className="flex items-center gap-1">
        {onKatla ? <Slab size="s" tone="pink" letter="K" onClick={onKatla} className="px-4">{tx("{0} on a friend", <Katla key="k" />)}</Slab> : null}
        <Slab size="s" aria-label={t("Close")} onClick={onDone}><RiCloseLine aria-hidden className="size-6" /></Slab>
      </span>
    }>
      <ul className="-mx-2 grid max-h-[54dvh] grid-cols-[repeat(auto-fill,minmax(3.8rem,1fr))] gap-x-1 gap-y-2 overflow-y-auto overscroll-contain px-2">
        {/* First, or nobody finds them */}
        {worn ? (
          <li>
            <Move
              n={99}
              name={later("Meow")}
              picture={cat}
              onPick={() => {
                world.current?.secret.meow();
                onDone();
              }}
            />
          </li>
        ) : null}
        {onCat ? (
          <li>
            <Move
              n={99}
              name={worn ? later("Take the cat off") : later("Put the cat on")}
              picture={other}
              onPick={() => {
                onCat();
                onDone();
              }}
            />
          </li>
        ) : null}
        <li><Move n={1} name={later("Wave")} picture={pictures[0]} onPick={onWave} /></li>
        {EMOTES.map((move, i) => (
          <li key={move}>
            <Move
              n={i + 2}
              name={ABOUT[move].name}
              picture={pictures[i + 1]}
              onPick={() => {
                world.current?.emote(move);
                onDone();
              }}
            />
          </li>
        ))}
      </ul>
    </Card>
  );
}
