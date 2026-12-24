"use client";
// When you come in and there are classes in this room: one tap says what you learn today, and everything asks about it.

import { type RefObject, useRef } from "react";
import { Sheet } from "./quiz-panel";
import { t } from "./say";
import { Slab } from "./ui";
import { useClasses } from "./use-classes";
import { useCover } from "./use-room";
import type { World } from "./world";

export function ClassSheet({ world, onDone }: { world: RefObject<World | null>; onDone: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  const { classes, place, choose } = useClasses();
  const pick = (id?: string) => {
    if (id !== place?.id) choose({ id }); // the same class stays at the chapter you were in
    onDone();
  };
  return (
    <Sheet ref={panel} label={t("Classes")} title={t("What are you learning?")}>
      <ul className="flex flex-col items-start gap-1.5">
        {classes.map(({ id, name }) => (
          <li key={id} className="max-w-full"><Slab tone={id === place?.id ? "marigold" : "white"} aria-current={id === place?.id || undefined} onClick={() => pick(id)} className="max-w-full">{name}</Slab></li>
        ))}
        <li><Slab onClick={() => pick()}>{t("Nothing, just hanging out")}</Slab></li>
      </ul>
    </Sheet>
  );
}
