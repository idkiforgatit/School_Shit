import assert from "node:assert/strict";
import { test } from "node:test";
import type { Said, Word } from "./meet";
import type { Shared } from "./shared";
// @ts-expect-error Node needs the .ts extension, which tsconfig doesn't allow in imports
import { createShared } from "./shared.ts";

/** A room: everybody hears every word, in the same order, one after the other. */
function meet() {
  let [clock, seq] = [1000, 0];
  const people: { id: number; mine: Shared }[] = [];
  const waiting: Said[] = [];
  const deliver = () => {
    for (let said = waiting.shift(); said; said = waiting.shift()) for (const { mine } of people) mine.hear(said);
  };
  return {
    deliver,
    wait: (ms: number) => void (clock += ms),
    join(id: number) {
      const mine: Shared = createShared();
      mine.connect({ now: () => clock, say: (word: Word) => void waiting.push({ ...word, seq: ++seq, by: id, at: clock }) });
      people.push({ id, mine });
      for (const p of people) p.mine.welcome(people.map((o) => o.id).filter((o) => o !== p.id), p.id);
      deliver();
      return mine;
    },
    leave(id: number) {
      people.splice(people.findIndex((p) => p.id === id), 1);
      for (const p of people) p.mine.welcome(people.map((o) => o.id).filter((o) => o !== p.id), p.id);
      deliver();
    },
  };
}

test("a number that belongs to nothing is not kept", () => {
  const mine: Shared = createShared();
  for (const key of [-1, 0.5, 1e6, NaN]) mine.hear({ n: [key, 0, 1], by: 1, at: 1 });
  assert.ok([-1, 0.5, 1e6, NaN].every((key) => mine.get(key) === undefined));
});

test("everybody sees the same, also who comes in later, and only the first time is news", () => {
  const room = meet();
  const [a, b] = [room.join(1), room.join(2)];
  const heard: [number[], boolean][] = [];
  b.on(0, (state, news) => heard.push([state.n, news]));
  a.set(0, [3, 7], "abc");
  room.deliver();
  assert.deepEqual(heard, [[[3, 7], true]]);
  room.wait(60_000);
  const c = room.join(3);
  assert.deepEqual([c.get(0)?.n, c.get(0)?.text, c.get(0)?.at], [[3, 7], "abc", 1000], "since the same moment");
  assert.equal(heard.length, 1, "who knew it doesn't hear it again");
  const late: boolean[] = [];
  c.on(0, (_, news) => late.push(news));
  assert.deepEqual(late, [false]);
});

test("it stays when who changed it has left, and old news never wins", () => {
  const room = meet();
  const [a, b] = [room.join(1), room.join(2)];
  a.set(5, [1]);
  room.deliver();
  room.leave(1);
  room.wait(5000);
  const c = room.join(4);
  assert.deepEqual(c.get(5)?.n, [1]);
  // B changes it at the same time as somebody comes in who gets told how it was
  c.set(5, [2]);
  room.wait(10);
  b.hear({ n: [5, 4, 1], by: 2, at: 6010 });
  c.hear({ n: [5, 4, 1], by: 2, at: 6010 });
  room.deliver();
  assert.deepEqual([b.get(5)?.n, c.get(5)?.n], [[2], [2]]);
});

test("without a connection it works for you alone", () => {
  const alone: Shared = createShared();
  alone.set(9, [1]);
  assert.deepEqual(alone.get(9)?.n, [1]);
});

test("nonsense from somebody else doesn't stop the rest", () => {
  const here: Shared = createShared();
  const { error } = console;
  console.error = () => {};
  let heard = 0;
  here.on(5, () => {
    throw new Error("no such thing");
  });
  here.on(5, () => void heard++);
  here.hear({ n: [5, 0, 99], by: 2, at: 0 });
  console.error = error;
  assert.equal(heard, 1);
});
