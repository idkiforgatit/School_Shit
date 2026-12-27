import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

test("a restart doesn't forget how many courses were made today, and never says from where", async () => {
  const folder = (process.env.RECESS_DATA = await mkdtemp(path.join(tmpdir(), "recess-")));
  const first = await import("./kept.ts" as string);
  const day = await first.today();
  assert.equal(day[1], 0);
  day[1] = 7;
  first.all.from.set("1.2.3.4", 7);
  await first.saveToday();
  assert.equal(await readFile(path.join(folder, "today.json"), "utf8"), JSON.stringify([new Date().toISOString().slice(0, 10), 7]));
  delete (globalThis as { recessClasses?: unknown }).recessClasses;
  const second = await import("./kept.ts?again" as string);
  assert.equal((await second.today())[1], 7);
  (await second.today())[0] = "2026-01-01";
  assert.equal((await second.today())[1], 0, "a new day");
  // What was being made when the server stopped is not lost without a word
  await second.save("room", [{ id: "c", name: "Bio", materials: [{ id: "m", title: "Cells", state: "making", made: [1, 4] }] }]);
  delete (globalThis as { recessClasses?: unknown }).recessClasses;
  const third = await import("./kept.ts?third" as string);
  const [{ materials: [cells] }] = await third.open("room");
  assert.deepEqual([cells.state, cells.failure, cells.made], ["failed", "broken", undefined]);
  await rm(folder, { recursive: true });
});
