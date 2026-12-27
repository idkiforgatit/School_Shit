"use client";

import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { renderPortraits, Sitter } from "./portraits";

/** `offline` tries again by itself, `failed` is a device that can't. */
export type RoomStatus = "loading" | "offline" | "ready" | "failed";

/**
 * Loads a 3D room on demand and builds it inside `host`, then frees it on unmount.
 * `load` must be a constant outside the component:
 *   const loadLounge = () => import("./world").then((m) => m.loadWorld());
 */
export function useRoom<R extends { ready: Promise<void>; dispose: () => void }>(
  host: RefObject<HTMLElement | null>,
  load: () => Promise<(host: HTMLElement) => R>,
) {
  const room = useRef<R | null>(null);
  const [status, setStatus] = useState<RoomStatus>("loading");

  useEffect(() => {
    let gone = false;
    const download = (): ReturnType<typeof load> => load().catch(async (error) => {
      if (gone) throw error;
      console.error(error);
      setStatus("offline");
      await new Promise((again) => setTimeout(again, 3000));
      return download();
    });
    download()
      .then(async (create) => {
        if (gone || !host.current) return;
        room.current = create(host.current);
        await room.current.ready;
        if (!gone) setStatus("ready");
      })
      .catch((error) => {
        console.error(error);
        if (!gone) setStatus("failed");
      });
    return () => {
      gone = true;
      room.current?.dispose();
      room.current = null;
    };
  }, [host, load]);

  return { room, status };
}

/** Keeps what matters in the part of the picture that `panel` doesn't cover. */
export function useCover(
  world: RefObject<{ cover: (top: number, side: number, bottom: number) => void } | null>,
  panel: RefObject<HTMLElement | null>,
) {
  useLayoutEffect(() => {
    const here = world.current;
    const element = panel.current;
    if (!here || !element) return;
    const watch = new ResizeObserver(() => {
      const beside = element.offsetHeight === element.offsetParent?.clientHeight;
      // 64 is the row at the top. In Hebrew a poster is on the left
      if (beside) here.cover(64, element.offsetLeft ? element.offsetWidth : -element.offsetWidth, 0);
      else here.cover(0, 0, element.offsetHeight);
    });
    watch.observe(element);
    return () => {
      watch.disconnect();
      here.cover(0, 0, 0);
    };
  }, [world, panel]);
}

type Part = NonNullable<Parameters<typeof renderPortraits>[1]>;
const drawn = new Map<string, string>(); // for as long as the page is open
let drawing: Promise<unknown> = Promise.resolve(); // one set at a time

/** Pictures of what people look like, in the same order. While a new one is being drawn you get the last one for that place, or nothing yet. */
export function useFaces(looks: Sitter[], part: Part = "face") {
  const keys = looks.map((look) => part + JSON.stringify(look));
  const [shown, setShown] = useState<(string | undefined)[]>([]);
  const wanted = keys.join("|");
  useEffect(() => {
    let gone = false;
    const show = () => void (!gone && setShown((last) => keys.map((key, i) => drawn.get(key) ?? last[i])));
    const missing = () => looks.filter((_, i) => !drawn.has(keys[i]));
    if (!missing().length) show();
    else
      drawing = drawing
        .then(async () => {
          const next = gone ? [] : missing();
          if (!next.length) return;
          if (drawn.size > 400) drawn.clear();
          const urls = await import("./portraits").then((m) => m.renderPortraits(next, part));
          for (const [i, look] of next.entries()) drawn.set(part + JSON.stringify(look), urls[i]);
        })
        .then(show)
        .catch((error) => console.error(error));
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `wanted` says it all
  }, [wanted]);
  return shown;
}
