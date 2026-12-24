"use client";

import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { FRIENDS, type Look, OUTFITS } from "./people";

export type RoomStatus = "loading" | "ready" | "failed";

/**
 * Loads a 3D room on demand and builds it inside `host`, then frees it on unmount.
 * `load` must be a constant outside the component:
 *   const loadLounge = () => import("./world").then((m) => m.loadWorld());
 */
export function useRoom<R extends { dispose: () => void }>(
  host: RefObject<HTMLElement | null>,
  load: () => Promise<(host: HTMLElement) => R>,
) {
  const room = useRef<R | null>(null);
  const [status, setStatus] = useState<RoomStatus>("loading");

  useEffect(() => {
    let gone = false;
    load()
      .then((create) => {
        if (gone || !host.current) return;
        room.current = create(host.current);
        setStatus("ready");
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
  world: RefObject<{ cover: (top: number, right: number, bottom: number) => void } | null>,
  panel: RefObject<HTMLElement | null>,
) {
  useLayoutEffect(() => {
    const here = world.current;
    const element = panel.current;
    if (!here || !element) return;
    const watch = new ResizeObserver(() => {
      const beside = element.offsetHeight === element.offsetParent?.clientHeight;
      if (beside) here.cover(64, element.offsetWidth, 0); // 64 is the row at the top
      else here.cover(0, 0, element.offsetHeight);
    });
    watch.observe(element);
    return () => {
      watch.disconnect();
      here.cover(0, 0, 0);
    };
  }, [world, panel]);
}

const LOOKS = [...OUTFITS, ...FRIENDS.map((f) => f.look)];
let pictures: Promise<string[]> | undefined; // drawn once per visit, then reused

/** Pictures of everyone's 3D face. Gives undefined until they are drawn. */
export function useFaces() {
  const [faces, setFaces] = useState<string[]>([]);
  useEffect(() => {
    let gone = false;
    pictures ??= import("./portraits").then((m) => m.renderPortraits(LOOKS));
    pictures.then(
      (urls) => {
        if (!gone) setFaces(urls);
      },
      (error) => {
        console.error(error);
        pictures = undefined;
      },
    );
    return () => {
      gone = true;
    };
  }, []);
  return (look: Look): string | undefined => faces[LOOKS.indexOf(look)];
}
