"use client";
// What you learned and the test you are in, kept in this browser.
import { LEARNED, TEST, useSaved } from "./laptop/saved";
import { dueMistakes, type Learned, NOTHING, readLearned, readTest, type Test, today } from "./learn";
import { useClasses } from "./use-classes";

export const useLearned = () => useSaved<Learned>(LEARNED, NOTHING, readLearned);
/** The last one, also when it is handed in. */
export const useTest = () => useSaved<Test | null>(TEST, null, readTest);

/** The units of the classes in this room that are back, the longest first, and how many mistakes are. */
export function useDue() {
  const [learned] = useLearned();
  const { classes } = useClasses();
  const day = today();
  const units = Object.keys(learned.units).sort((a, b) => learned.units[a].due - learned.units[b].due).flatMap((key) => {
    const place = learned.units[key].due <= day && classes.find((c) => c.materials.some((m) => key.startsWith(`${m.id}/`)));
    return place ? [{ key, place }] : [];
  });
  return { units, mistakes: dueMistakes(learned, day).length };
}
