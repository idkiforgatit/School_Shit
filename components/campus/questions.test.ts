import assert from "node:assert/strict";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { Fact } from "./facts";
import type { Question } from "./questions";
// The app leaves out the ".ts" that Node needs
registerHooks({ resolve: (name: string, context: unknown, next: (name: string, context: unknown) => unknown) => next(/^\.\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) });
const { cardTopic, createQuiz, isHebrew, keepSums, rightAnswer, subjectOf, TOPICS } = await import("./questions");
const { rooms } = await import("./rooms");
const { askingBeats, lesson, START } = await import("./lesson");
const { speak } = await import("./say");
const english: Record<string, Fact[]> = { ...(await import("./facts")) };
const hebrew: Record<string, Fact[]> = { ...(await import("./he/facts")) };

/** Does something with the game in Hebrew. */
const inHebrew = (what: () => void) => {
  speak("he");
  try {
    what();
  } finally {
    speak("en");
  }
};
/** What is left of a line without what stands in marks. */
function bare(text: string): string {
  const less = text.replace(/[\u2066\u2068][^\u2066-\u2069]*\u2069/g, "");
  return less === text ? text : bare(less);
}

test("in Hebrew too, and what runs from left to right stands in marks", () =>
  inHebrew(() => {
    for (const topic of TOPICS) {
      assert.match(topic.name, /^[א-ת ]+$/);
      for (let level = 1; level <= 5; level++)
        for (let i = 0; i < 400; i++) {
          const q: Question = topic.make(level);
          assert.equal(new Set(q.options.map((o) => o.text)).size, 4, `${q.ask} ${q.options.map((o) => o.text)}`);
          assert.equal(q.options.filter((o) => o.hint === undefined).length, 1, q.ask);
          const hints = q.options.flatMap((o) => o.hint ?? []);
          for (const hint of hints) assert.match(bare(hint), /[א-ת]/, hint);
          for (const line of [q.ask, q.why, ...q.options.map((o) => o.text), ...hints]) {
            assert.ok(line.trim());
            assert.doesNotMatch(line, /NaN|undefined|Infinity|\+ -|\+ −|\d\.\d{3}|\{\d/, line);
            const rest = bare(line);
            assert.doesNotMatch(rest, /[\u2066-\u2069]/, line);
            if (!/[א-ת]/.test(line)) continue; // only maths
            assert.doesNotMatch(rest, /[A-Za-z−+×÷=√/²³¹⁰-⁹]/, line);
            assert.ok(isHebrew(line) && isHebrew(keepSums(line)), line);
          }
        }
    }
  }));

test("the facts in Hebrew are the same ones, each with its own answer", () => {
  for (const [name, all] of Object.entries(english)) {
    const same = hebrew[name];
    assert.equal(same.length, all.length, name);
    assert.equal(new Set(same.map(([ask]) => ask)).size, same.length, name);
    assert.equal(new Set(same.map(([, answer]) => answer.split("\n")[0])).size, same.length, name);
    same.forEach(([ask, answer], i) => {
      assert.match(ask, /^[א-ת].*\?$/);
      assert.equal(answer.includes("\n"), all[i][1].includes("\n"), ask);
      // The year, the unit and the English word are the same in both
      if (name === "YEARS") assert.equal(answer.split("\n")[0], all[i][1].split("\n")[0]);
      if (name === "UNITS") assert.equal(answer.match(/\(\u2066(.+)\u2069\)/)![1], all[i][1].match(/\((.+)\)/)![1]);
      if (name === "WORDS") assert.equal(ask.match(/\u2066(.+)\u2069/)![1], all[i][0].split(" ")[0]);
    });
  }
});

test("another language makes new questions, also of the ones you missed", () => {
  const quiz = createQuiz(TOPICS.find((t) => t.id === "facts:body")!, 1);
  for (let i = 0; i < 4; i++) quiz.answered(quiz.next(), false);
  inHebrew(() => {
    for (let i = 0; i < 6; i++) assert.ok(isHebrew(quiz.next().ask));
  });
});

const js = (text: string) => text.replaceAll("−", "-");

test("every question has four different options, one right, and a hint for each wrong one", () => {
  for (const topic of TOPICS)
    for (let level = 1; level <= 5; level++)
      for (let i = 0; i < 400; i++) {
        const q: Question = topic.make(level);
        assert.equal(new Set(q.options.map((o) => o.text)).size, 4, `${q.ask} ${q.options.map((o) => o.text)}`);
        assert.equal(q.options.filter((o) => !o.hint).length, 1, q.ask);
        assert.doesNotMatch(JSON.stringify(q), /NaN|undefined|Infinity|\+ -|\+ −|\d\.\d{3}/, q.ask);
      }
});

test("the right answer solves the equation, and the wrong ones don't", () => {
  for (let i = 0; i < 2000; i++) {
    const q: Question = TOPICS[0].make(1 + (i % 5));
    const [left, right] = js(q.ask).replaceAll("÷", "/").replace(/(\d)(x|\()/g, "$1*$2").split("=");
    for (const { text, hint } of q.options) {
      const x = Number(js(text));
      const solved = Math.abs(new Function("x", `return ${left} - (${right})`)(x)) < 1e-9;
      assert.equal(solved, !hint, `${q.ask}, x = ${text}`);
    }
  }
});

test("the right percentage is right", () => {
  for (let i = 0; i < 1000; i++) {
    const q: Question = TOPICS[1].make(1 + (i % 5));
    const [percent, whole] = q.ask.split("% of ").map(Number);
    assert.equal(Number(rightAnswer(q)), (percent * whole) / 100, q.ask);
  }
});

const topic = (id: string) => TOPICS.find((t) => t.id === `maths:${id}`)!;
/** What a sum with fractions, minuses and small raised numbers comes to. */
function worth(text: string) {
  const sum = text.replace(", as simple as it goes", "").replace(/\d+\/\d+/g, "($&)").replaceAll(" of ", " * ").replace(/√(\d+)/g, "Math.sqrt($1)")
    .replace(/([⁻]?)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g, (_, minus, small) => `**(${minus && "-"}${[...small].map((d) => "⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(d)).join("")})`)
    .replaceAll("×", "*").replaceAll("÷", "/").replaceAll("−", "-").replace(/^-(\d+)/, "(-$1)");
  return new Function(`return ${sum}`)() as number;
}

test("fractions, numbers below zero and powers: the right one comes to the same, the others don't", () => {
  for (const id of ["fractions", "negatives", "powers"])
    for (let i = 0; i < 4000; i++) {
      const q: Question = topic(id).make(1 + (i % 5));
      const right = worth(q.ask);
      for (const { text, hint } of q.options) assert.equal(Math.abs(worth(text) / right - 1) < 1e-9 || worth(text) === right, !hint, `${q.ask}: ${text}`);
      if (id === "fractions") assert.doesNotMatch(rightAnswer(q), /^(\d+)\/\1$|\/1$/, q.ask);
    }
});

test("angles add up", () => {
  const sides: Record<string, number> = { quadrilateral: 4, pentagon: 5, hexagon: 6, octagon: 8, decagon: 10 };
  for (let i = 0; i < 2000; i++) {
    const q: Question = topic("angles").make(1 + (i % 5));
    const given = (q.ask.match(/\d+/g) ?? []).map(Number).reduce((a, b) => a + b, 0);
    const answer = parseInt(rightAnswer(q));
    const shape = sides[q.ask.match(/of an? (\w+)|in an? (\w+)/)?.slice(1).find(Boolean) ?? ""];
    if (shape) assert.equal(q.ask.endsWith("One angle?") ? (180 - answer) * shape : (shape * 180 - answer), 360, q.ask); // outside they always make 360
    else assert.equal(given + answer * (q.ask.startsWith("Two sides") ? 2 : 1), 180, q.ask);
    assert.ok(q.options.every((o) => parseInt(o.text) > 0), q.ask);
  }
});

test("facts: every question has one answer of its own, short enough for a balloon", () => {
  const check = () => TOPICS.filter((o) => o.id.startsWith("facts:")).forEach((t) => {
    const seen = new Map<string, string>();
    for (let i = 0; i < 600; i++) {
      const q: Question = t.make(1);
      assert.equal(seen.get(q.ask) ?? rightAnswer(q), rightAnswer(q));
      seen.set(q.ask, rightAnswer(q));
    }
    assert.equal(new Set(seen.values()).size, seen.size, t.name);
    assert.equal(seen.size, english[t.id.slice(6).toUpperCase()].length, t.name); // none was too long
  });
  check();
  inHebrew(check);
});

test("your own cards need three different short answers", () => {
  const card = (front: string, back: string) => ({ id: front, front, back });
  assert.equal(cardTopic("d", "D", [card("a", "1"), card("b", "1"), card("c", "2")]), undefined);
  const q: Question = cardTopic("d", "D", [card("Na", "Sodium\nfrom natrium"), card("K", "Potassium"), card("Fe", "Iron")])!.make(1);
  assert.equal(q.options.length, 3);
  assert.ok(q.options.every((o) => !o.text.includes("\n")));
});

test("a question you missed comes back two questions later", () => {
  const quiz = createQuiz(TOPICS[0], 3);
  const missed = quiz.next();
  quiz.answered(missed, false);
  assert.equal(quiz.level, 2);
  const other = quiz.next();
  assert.notEqual(other.id, missed.id);
  assert.equal(other.options.length, 3); // a balloon each
  assert.ok(rightAnswer(other));
  quiz.next();
  assert.equal(quiz.next().id, missed.id);
});

test("what you missed in an earlier game is every second question, once", () => {
  const quiz = createQuiz(TOPICS[0], 3);
  const old = [1, 2].map((i): Question => ({ id: `old ${i}`, ask: `Old ${i}?`, why: "So.", options: [{ text: "yes" }, { text: "no", hint: "Not no." }, { text: "maybe", hint: "Be sure." }, { text: "never", hint: "Not never." }] }));
  quiz.missed(old);
  const got = Array.from({ length: 6 }, () => quiz.next());
  assert.deepEqual(got.map((q) => q.before ?? false), [false, true, false, true, false, false]);
  assert.deepEqual([got[1].id, got[3].id].sort(), ["old 1", "old 2"]);
  assert.equal(got[1].options.length, 3);
});

test("a sum in Hebrew stays on one line, and a long one goes on from an =", () => {
  assert.equal(keepSums("מכאן I = V / R."), "מכאן \u2066I\u00a0=\u00a0V\u00a0/\u00a0R\u2069.");
  assert.equal(keepSums("כמה זה 3 + ? = 8?"), "כמה זה \u20663\u00a0+\u00a0?\u00a0=\u00a08\u2069?");
  assert.equal(keepSums('מה זה "x + 5" כאן'), 'מה זה "\u2066x\u00a0+\u00a05\u2069" כאן');
  assert.equal(keepSums("מים - H₂O - הם נוזל"), "מים - \u2066H₂O\u2069 - הם נוזל");
  assert.equal(keepSums("לכן 1/R = 1/5 + 1/20 = 5/20 = 1/4."), "לכן \u20661/R =\u00a01/5\u00a0+\u00a01/20 =\u00a05/20 =\u00a01/4\u2069.");
});

test("every topic is asked in one room, and Michael can teach what a room is about", () => {
  assert.deepEqual(rooms.flatMap((room) => TOPICS.filter(({ id }) => room.about.some((start) => id.startsWith(start)))).map((t) => t.id).sort(), TOPICS.map((t) => t.id).sort());
  for (const room of rooms) {
    const { topic } = subjectOf(room);
    const beats = askingBeats(topic);
    let state = lesson(START, { learn: beats });
    for (let i = 0; i < 20 && state.beat < beats.length - 1; i++) {
      const right = beats[state.beat].answers?.find((a) => !a.hint);
      state = right ? lesson(lesson(state, "hand"), { answer: right.label }) : lesson(state, "next");
    }
    assert.equal(state.beat, beats.length - 1, room.name);
  }
});
