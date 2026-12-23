import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error Node needs the .ts extension, which tsconfig doesn't allow in imports
import { dateOn, dayIn, groupOf } from "./days.ts";

test("homework lands in the right group", () => {
  const today = dayIn("2026-12-30");
  const groups = { "2026-12-29": "Late", "2026-12-30": "Today", "2026-12-31": "Tomorrow", "2027-01-01": "Next 7 days", "2027-01-06": "Next 7 days", "2027-01-07": "Later", "": "No date", nonsense: "No date" };
  for (const [due, group] of Object.entries(groups)) assert.equal(groupOf(due, today), group, due);
  assert.equal(dateOn(today + 2), "2027-01-01");
});
