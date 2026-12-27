import assert from "node:assert/strict";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
import { test } from "node:test";
// The app leaves out the ".ts" that Node needs
registerHooks({ resolve: (name: string, context: unknown, next: (name: string, context: unknown) => unknown) => next(/^\.\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) });
const { charged, meets, NEW, readBlocker } = await import("./tv-ads");
const { BLUE, lengthOf, momentAt, NEWS, secondsOf, SHOW } = await import("./tv-show");
const { videoIn } = await import("./tv");

test("every way to write a link gives the video, and nothing else does", () => {
  const id = "e-P5IFTqB98";
  for (const link of [
    id, ` ${id} `, `https://www.youtube.com/watch?v=${id}`, `youtube.com/watch?list=x&v=${id}&t=30s`, `https://youtu.be/${id}?si=abc`, `https://m.youtube.com/watch?v=${id}`,
    `https://www.youtube.com/shorts/${id}?feature=share`, `https://www.youtube.com/live/${id}`, `https://www.youtube-nocookie.com/embed/${id}`,
  ]) assert.equal(videoIn(link), id, link);
  for (const link of ["", "Chromosomes", "photosynthesis explained", "https://example.com/watch?v=e-P5IFTqB98", "https://youtube.com.evil.com/watch?v=e-P5IFTqB98", "https://youtu.be/short", "javascript:alert(1)", `${id}"><script>`, "https://www.youtube.com/@channel"])
    assert.equal(videoIn(link), undefined, link);
});

test("a programme goes through every line in order, then the next one, and round again", () => {
  for (const all of [SHOW, BLUE, NEWS]) {
    const round = all.reduce((sum, e) => sum + lengthOf(e), 0);
    let last = momentAt(all, 0, 0);
    assert.deepEqual([last.episode, last.beat, last.facts], [all[0], -1, 0]);
    let changes = 0;
    for (let s = 0; s < round * 2; s += 0.1) {
      const now = momentAt(all, 0, s);
      assert.ok(now.into >= 0 && now.into <= now.seconds + 1e-6 && now.facts >= last.facts);
      if (now.episode !== last.episode || now.beat !== last.beat) {
        changes++;
        if (now.beat === -1) assert.equal(all.indexOf(now.episode), (all.indexOf(last.episode) + 1) % all.length);
        else assert.deepEqual([now.episode, now.beat], [last.episode, last.beat + 1]);
      }
      last = now;
    }
    assert.ok(Math.abs(changes - 2 * all.reduce((sum, e) => sum + e.beats.length + 2, 0)) <= 1);
  }
  assert.equal(momentAt(SHOW, 2, 1).episode, SHOW[2]);
  assert.ok(SHOW.every((e) => lengthOf(e) > 30 && lengthOf(e) < 75), "short episodes");
  assert.ok(SHOW.flatMap((e) => e.beats).every((b) => secondsOf(b) >= 2.4));
});

test("the blocker blocks as long as it is on and charged, and right answers charge it", () => {
  assert.deepEqual(meets(charged(NEW)), { through: false, blocker: { on: true, charge: 0 } });
  assert.equal(meets({ on: true, charge: 0 }).through, true);
  assert.deepEqual(meets({ on: false, charge: 3 }), { through: true, blocker: { on: false, charge: 3 } });
  assert.deepEqual([1, 2, 3, 4].reduce(charged, { on: true, charge: 0 }), { on: true, charge: 3 });
  for (const junk of [null, {}, { on: 1, charge: 1 }, { on: true, charge: 9 }, { on: true, charge: 0.5 }]) assert.equal(readBlocker(junk), undefined);
});
