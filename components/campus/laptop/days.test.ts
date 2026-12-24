import assert from "node:assert/strict";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
import { test } from "node:test";
// The app leaves out the ".ts" that Node needs
registerHooks({ resolve: (name: string, context: unknown, next: (name: string, context: unknown) => unknown) => next(/^\.\.?\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) });
const { dateOn, dayIn, groupOf } = await import("./days");

test("homework lands in the right group", () => {
  const today = dayIn("2026-12-30");
  const groups = { "2026-12-29": "Late", "2026-12-30": "Today", "2026-12-31": "Tomorrow", "2027-01-01": "Next 7 days", "2027-01-06": "Next 7 days", "2027-01-07": "Later", "": "No date", nonsense: "No date" };
  for (const [due, group] of Object.entries(groups)) assert.equal(groupOf(due, today), group, due);
  assert.equal(dateOn(today + 2), "2027-01-01");
});
