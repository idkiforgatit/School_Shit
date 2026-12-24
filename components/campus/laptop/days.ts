/** When homework is due, in words. Days are counted like `dayOf`. */
import { later } from "../say";

/** "2026-12-24", the way a date field writes it. */
export const dayIn = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;
export const dateOn = (day: number) => new Date(day * 86_400_000).toISOString().slice(0, 10);

export const GROUPS = [later("Late"), later("Today"), later("Tomorrow"), later("Next 7 days"), later("Later"), later("No date")] as const;

export function groupOf(due: string, today: number): (typeof GROUPS)[number] {
  const left = dayIn(due) - today;
  if (Number.isNaN(left)) return "No date";
  if (left < 0) return "Late";
  if (left < 2) return left ? "Tomorrow" : "Today";
  return left <= 7 ? "Next 7 days" : "Later";
}
