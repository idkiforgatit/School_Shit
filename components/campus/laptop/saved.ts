import { useSyncExternalStore } from "react";

/** Everything the laptop remembers, kept in this browser under one prefix. */

const PREFIX = "recess-os:";
/** Your name and looks, see use-friends.ts. */
export const ME = "me";
/** How you want the game, see settings.tsx. */
export const SETTINGS = "settings";
/** How far you are with learning, and the test you are in, see ../use-learned.ts. */
export const LEARNED = "learned";
export const TEST = "test";
/** Whether you have found the secret cat, see ../secret.ts. */
export const FOUND = "found";
const KEPT = [ME, SETTINGS, LEARNED, TEST, FOUND];
const known = new Map<string, unknown>(); // also keeps work alive while the laptop is on, if the browser won't save
const listeners = new Set<() => void>();
const refused = new Set<string>(); // what it won't save now

const tell = () => listeners.forEach((listener) => listener());

/** Another tab saved something, or cleared it all. */
function reload(e: StorageEvent) {
  if (e.key === null) known.clear();
  else known.delete(e.key.slice(PREFIX.length));
  tell();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  addEventListener("storage", reload); // the same function twice counts once
  return () => {
    listeners.delete(listener);
  };
}

/**
 * State that is still there next time. `check` gets whatever was stored, which could be broken or
 * from an older version, and gives back something usable, or undefined to start fresh.
 */
export function useSaved<T>(name: string, start: T, check: (stored: unknown) => T | undefined) {
  const read = () => {
    if (!known.has(name)) {
      let value: T | undefined;
      try {
        const text = localStorage.getItem(PREFIX + name);
        if (text !== null) value = check(JSON.parse(text));
      } catch {
        // Storage is blocked or the text is broken: start fresh
      }
      known.set(name, value ?? start);
    }
    return known.get(name) as T;
  };
  const change = (to: (now: T) => T) => {
    const value = to(read());
    known.set(name, value);
    try {
      localStorage.setItem(PREFIX + name, JSON.stringify(value));
      refused.delete(name);
    } catch {
      refused.add(name);
    }
    tell();
  };
  return [useSyncExternalStore(subscribe, read, () => start), change] as const;
}

/** True while the browser refuses to save: it's full, or storage is blocked. */
export const useSaveRefused = () => useSyncExternalStore(subscribe, () => refused.size > 0, () => false);

/** Forgets everything but who you are, your settings and what you learned: those aren't the laptop's. */
export function clearSaved() {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX) && !KEPT.includes(key.slice(PREFIX.length))) localStorage.removeItem(key);
  } catch {
    // Blocked storage has nothing to clear
  }
  for (const name of [...known.keys()]) if (!KEPT.includes(name)) known.delete(name);
  refused.clear();
  tell();
}

/** Not crypto.randomUUID: that is missing when a phone opens the site over plain http. */
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
