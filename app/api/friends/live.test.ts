import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
import type { AddressInfo, Socket } from "node:net";
import { test } from "node:test";
import type { Item, News } from "../../../components/campus/board/items";
import type { Said } from "../../../components/campus/meet";
// The app leaves out the ".ts" that Node needs, and "@" is the project
const root = new URL("../../../", import.meta.url).href;
registerHooks({ resolve: (name: string, context: unknown, next: (name: string, context: unknown) => unknown) => next(name.startsWith("@/") ? `${root}${name.slice(2)}.ts` : name === "next/dist/compiled/ws" ? `${name}/index.js` : /^\.\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) });
const { createFriends } = await import(`${root}components/campus/friends.ts`);
const { OUTFITS } = await import(`${root}components/campus/people.ts`);
const { goLive } = await import("./live.ts" as string);
const { rooms } = await import("./rooms.ts" as string);
const { open } = await import("./lines.ts" as string);
const { whoIs } = await import("./who.ts" as string);
const { refuse } = await import("./code.ts" as string);
goLive();

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
async function until(is: () => unknown, ms = 4000) {
  for (const end = performance.now() + ms; performance.now() < end; await wait(2)) if (is()) return;
  assert.fail(`never: ${is}`);
}

/** A server, and somebody in a browser. `lets` is whether the network lets a line through. */
async function start(lets = true) {
  const open = new Set<Socket>();
  let asks = 0;
  const server: Server = createServer(async (request, reply) => {
    let text = "";
    for await (const part of request) text += part;
    asks++;
    const got = rooms.hello(new URL(request.url!, "http://x").searchParams.get("room"), JSON.parse(text), Date.now());
    reply.writeHead(typeof got === "number" ? got : 200).end(JSON.stringify(got));
  });
  if (lets) server.on("connection", (socket) => void open.add(socket));
  else server.on("upgrade", (_, socket) => socket.end("HTTP/1.1 502 Bad Gateway\r\n\r\n"));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const real = globalThis.fetch;
  Object.defineProperty(globalThis, "location", { value: { origin }, configurable: true });
  Object.defineProperty(globalThis, "navigator", { value: { sendBeacon: () => true }, configurable: true });
  globalThis.fetch = ((url: string, options: RequestInit) => real(new URL(url, origin), options)) as typeof fetch;
  const room = randomUUID();
  const all: { leave: () => void }[] = [];
  return {
    server, origin, room,
    get asks() { return asks; },
    cut: () => open.forEach((socket) => socket.destroy()),
    join(name: string) {
      const said: (Said & { got: number })[] = [];
      const board = new Map<string, Item>();
      const friends = createFriends(room, { name, look: OUTFITS[0], shy: false }, { guests() {}, line() {}, board({ put, off, all }: News) {
        if (all) board.clear();
        for (const item of put) board.set(item.id, item);
        for (const id of off) board.delete(id);
      }, said: (s: Said) => void said.push({ ...s, got: performance.now() }) });
      all.push(friends);
      return Object.assign(friends, { heard: said, board });
    },
    async stop() {
      all.forEach((f) => f.leave());
      globalThis.fetch = real;
      open.forEach((socket) => socket.destroy());
      await new Promise((done) => server.close(done));
    },
  };
}

test("over an open line friends hear each other at once, and nobody asks any more", async () => {
  const net = await start();
  const [a, b] = [net.join("A"), net.join("B")];
  await until(() => a.ping !== undefined && b.ping !== undefined && a.guests.length && b.guests.length);
  await wait(150);
  const before = net.asks;
  const took: number[] = [];
  for (let i = 0; i < 20; i++) {
    const at = performance.now();
    a.say({ kind: "shout", n: [i] });
    await until(() => b.heard.length > i);
    took.push(b.heard[i].got - at);
    await wait(15);
  }
  took.sort((x, y) => x - y);
  if (process.env.SHOW) console.log("a word takes", took[10].toFixed(1), "ms, at worst", took[19].toFixed(1), "| ping", a.ping.toFixed(1));
  assert.ok(took[10] < 25, `a word takes ${took[10]} ms`);
  assert.equal(net.asks, before, "nobody asks");
  a.mine.x = 7;
  await until(() => b.last(b.guests[0].id)?.x === 7, 300);
  await net.stop();
});

test("when the line breaks nothing gets lost or comes twice, and it comes back", async () => {
  const net = await start();
  const [a, b] = [net.join("A"), net.join("B")];
  await until(() => a.ping !== undefined && b.ping !== undefined);
  for (let i = 0; i < 30; i++) {
    if (i % 10 === 5) net.cut();
    a.say({ kind: "shout", n: [i] });
    await wait(20);
  }
  await until(() => b.heard.length >= 30 && a.heard.length >= 30);
  await wait(200);
  for (const one of [a, b]) assert.deepEqual(one.heard.map((s: Said) => s.n![0]).sort((x: number, y: number) => x - y), Array.from({ length: 30 }, (_, i) => i));
  assert.deepEqual(a.heard.map((s: Said) => s.seq), b.heard.map((s: Said) => s.seq), "both in the same order");
  await until(() => a.ping !== undefined && b.ping !== undefined, 12_000);
  assert.ok(b.guests.length === 1);
  await net.stop();
});

test("where a network doesn't let the line through, it works by asking", async () => {
  const net = await start(false);
  const [a, b] = [net.join("A"), net.join("B")];
  await until(() => a.guests.length && b.guests.length);
  a.say({ kind: "shout", n: [1] });
  await until(() => b.heard.length === 1 && a.heard.length === 1);
  assert.equal(a.ping, undefined);
  await net.stop();
});

test("what somebody draws is on everybody's whiteboard, also for who comes later or was away for a moment", async () => {
  const net = await start();
  const [a, b] = [net.join("A"), net.join("B")];
  await until(() => a.ping !== undefined && b.ping !== undefined && a.guests.length && b.guests.length);
  const item = (id: string, x = 0): Item => ({ id, kind: "pen", ink: "#26303d", size: 1, points: [x, 0, 9, 9] });
  const at = performance.now();
  a.draw("one", item("one"));
  await until(() => b.board.has("one"), 300);
  if (process.env.SHOW) console.log("a line takes", (performance.now() - at).toFixed(1), "ms");
  b.draw("one", item("one", 5));
  b.draw("two", item("two"));
  a.draw("bad", { ...item("bad"), ink: "url(x)" } as Item);
  await until(() => a.board.get("one")?.points[0] === 5 && a.board.has("two"), 300);
  net.cut();
  for (let i = 0; i < 40; i++) a.draw(`n${i}`, { ...item(`n${i}`), points: Array.from({ length: 2000 }, (_, k) => k) }); // more than fits in one go
  a.draw("two");
  await until(() => b.board.size === 41 && !b.board.has("two"));
  const c = net.join("C");
  await until(() => c.board.size === 41);
  assert.ok(!c.board.has("bad") && c.board.get("one")!.points[0] === 5);
  await net.stop();
});

test("an address is found behind the tunnel too, and a home with long ones counts as one", () => {
  const from = (headers: Record<string, string>, socket?: string) => whoIs((name: string) => headers[name], socket);
  assert.equal(from({ "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "1.1.1.1" }, "127.0.0.1"), "203.0.113.7");
  assert.equal(from({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }), "203.0.113.7");
  assert.equal(from({}, "::ffff:192.168.1.5"), "192.168.1.5");
  assert.equal(from({}), undefined);
  assert.equal(from({ "cf-connecting-ip": "2001:db8:1:2:aaaa::1" }), from({ "cf-connecting-ip": "2001:db8:1:2:3:4:5:6" }));
  assert.equal(from({ "cf-connecting-ip": "2001:db8::5" }), "2001:db8:0:0");
});

test("another site can't open a line with your browser, and nonsense closes it", async () => {
  const net = await start();
  const a = net.join("A");
  await until(() => a.ping !== undefined);
  const knock = (headers: Record<string, string>, room: string = net.room) =>
    new Promise<string>((done) => {
      const line = new WebSocket(`${net.origin.replace("http", "ws")}/api/friends/live?room=${room}`, { headers } as never);
      line.onopen = () => line.send("{nonsense");
      line.onclose = () => done(line.protocol === "" && opened ? "open" : "shut");
      let opened = false;
      line.addEventListener("open", () => (opened = true));
      line.onerror = () => {};
    });
  assert.equal(await knock({ origin: "https://evil.example" }), "shut");
  assert.equal(await knock({ origin: net.origin }), "open");
  assert.equal(await knock({}, "not-a-room"), "shut");
  await net.stop();
});

test("whoever hasn't got what was sent long ago misses voices until they have, and nobody else does", async () => {
  const room = randomUUID();
  const join = () => {
    const [ears, key]: [Record<string, (data: unknown, binary: boolean) => void>, string] = [{}, randomUUID()];
    const one = { bufferedAmount: 0, got: 0, voices: 0, send: (data: string | Uint8Array) => { one.got += data.length; if (typeof data !== "string") one.voices++; }, close() {}, terminate() {}, on: (event: string, then: (data: unknown, binary: boolean) => void) => void (ears[event] = then) };
    open(room, one);
    const say = (more = {}) => ears.message(JSON.stringify({ key, state: [0, 0, 0, 0, 0, 0, 0, 32768], seen: 0, version: 0, profile: { name: "x", look: {} }, ...more }), false);
    say();
    return { one, say, talk: () => ears.message(new Uint8Array(123), true), end: () => ears.close(undefined, false) };
  };
  const [a, b, c] = [join(), join(), join()];
  for (let i = 0; i < 40; i++) a.talk();
  assert.deepEqual([b.one.voices, c.one.voices], [40, 40]);
  for (let i = 0; i < 2; i++) for (const p of [b, c]) p.say({ ping: 1, got: p === b ? 0 : p.one.got });
  a.talk();
  assert.deepEqual([b.one.voices, c.one.voices], [40, 41], "b is behind");
  for (let i = 0; i < 2; i++) b.say({ ping: 1, got: b.one.got });
  a.talk();
  assert.equal(b.one.voices, 41);
  for (const p of [a, b, c]) p.end();
});

test("voices go through the line to who may hear them, at once", async () => {
  const net = await start();
  const [a, b, c] = [net.join("A"), net.join("B"), net.join("C")];
  const heard: Record<string, number[][]> = { a: [], b: [], c: [] };
  for (const [name, one] of Object.entries({ a, b, c })) {
    one.onVoice = (data: ArrayBuffer) => heard[name].push([...new Uint8Array(data)]);
    Object.assign(one.mine, { x: name === "c" ? 300 : 0, doing: 32768 });
  }
  await until(() => [a, b, c].every((one) => one.live && one.guests.length === 2));
  await until(() => a.last(b.you)?.doing && b.last(a.you)?.doing);
  await wait(150);
  a.speak(new Uint8Array(123).fill(7));
  a.speak(new Uint8Array(20)); // not a voice
  await until(() => heard.b.length === 1, 300);
  assert.deepEqual([heard.b[0].length, heard.b[0][0], heard.b[0][1]], [124, a.you, 7]);
  assert.equal(heard.a.length + heard.c.length, 0);

  a.say({ kind: "ring", n: [c.you] });
  await until(() => c.heard.some((s: Said) => s.kind === "ring") && a.group);
  c.say({ kind: "join", of: a.group });
  await until(() => c.group === a.group && b.guests.filter((g: { group: number }) => g.group === a.group).length === 2);
  a.speak(new Uint8Array(123).fill(8));
  b.speak(new Uint8Array(123).fill(9));
  await until(() => heard.c.length === 1, 300);
  await wait(50);
  assert.equal(heard.b.length, 1, "who isn't in the group hears no more");
  assert.equal(heard.a.length, 0);

  // A line of its own for voices, as public/sound/line.js opens it: nobody hears anything twice, and without it they come over the other one again
  const own: number[][] = [];
  const line = new WebSocket(`${net.origin.replace("http", "ws")}/api/friends/live?room=${net.room}`);
  line.binaryType = "arraybuffer";
  let ready = false;
  line.onmessage = ({ data }) => void (typeof data === "string" ? (ready = true) : own.push([...new Uint8Array(data)]));
  await until(() => line.readyState === 1);
  line.send(JSON.stringify({ voice: c.key }));
  await until(() => ready);
  a.speak(new Uint8Array(123).fill(5));
  await until(() => own.length === 1, 300);
  line.send(new Uint8Array(123).fill(6));
  await until(() => heard.a.length === 1, 300);
  assert.deepEqual([own[0][0], own[0][1], heard.a[0][0], heard.a[0][1], heard.c.length], [a.you, 5, c.you, 6, 1]);
  line.close();
  await wait(100);
  a.speak(new Uint8Array(123).fill(4));
  await until(() => heard.c.length === 2, 300);

  // When the group is over nobody else hears what was meant for it
  let over = 0;
  for (const one of [a, c]) one.onAlone = () => {
    over++;
    one.speak(new Uint8Array(123).fill(3)); // on its way before you know
  };
  const before = heard.b.length;
  c.leave();
  rooms.leave(net.room, c.key); // the goodbye goes another way, which isn't here
  await until(() => over === 1);
  await until(() => a.group === 0);
  await wait(50);
  assert.equal(heard.b.length, before);
  a.speak(new Uint8Array(123).fill(2));
  await until(() => heard.b.length === before + 1, 300);
  // The same when the server forgot you, but not when you leave it yourself
  a.say({ kind: "ring", n: [b.you] });
  await until(() => a.group);
  b.onAlone = () => void over++;
  b.say({ kind: "join", of: a.group });
  await until(() => b.group === a.group && a.guests[0].group === a.group);
  b.say({ kind: "quit" });
  await until(() => over === 2 && !a.group && !b.group);
  await wait(50);
  assert.equal(over, 2, "only the one who was left");
  await net.stop();
});

/** A line without a network. */
function wire() {
  const on: Record<string, (data: Uint8Array | string, binary: boolean) => void> = {};
  const line = { bufferedAmount: 0, gone: false, heard: [] as string[], send: (data: string | Uint8Array) => void line.heard.push(String(data)), close: () => line.terminate(), terminate: () => void (line.gone ||= true), on: (event: string, then: (typeof on)[string]) => void (on[event] = then), say: (what: object | string) => on.message?.(typeof what === "string" ? what : JSON.stringify(what), false) };
  return line;
}
const hello = (more: object = {}) => ({ key: randomUUID(), state: Array(12).fill(0), seen: 0, version: 0, profile: { name: "A" }, ...more });

test("without the school code nobody gets in, not even by trying many", () => {
  process.env.SCHOOL_CODE = "Blue Hamster 7";
  try {
    const [room, now] = [randomUUID(), Date.now()];
    assert.equal(rooms.hear(room, hello(), now, "1.1.1.1"), 401);
    assert.equal(rooms.hear(room, hello({ code: "blue hamster" }), now, "1.1.1.1"), 401);
    const me = hello({ code: " blue hamster 7" });
    assert.equal(rooms.hear(room, me, now, "1.1.1.1"), undefined);
    assert.equal(rooms.hear(room, { ...me, code: undefined, profile: undefined }, now, "1.1.1.1"), undefined, "their key is enough from then on");
    const shut = wire();
    open(room, shut, "1.1.1.1");
    shut.say(hello({ code: "no" }));
    assert.ok(shut.gone && !shut.heard.length);
    for (let i = 0; i < 40; i++) refuse(`guess ${i}`, "2.2.2.2", now);
    assert.equal(refuse("Blue Hamster 7", "2.2.2.2", now), 429);
    assert.equal(refuse("Blue Hamster 7", "3.3.3.3", now), undefined);
    assert.equal(refuse("Blue Hamster 7", "2.2.2.2", now + 700_000), undefined);
  } finally {
    delete process.env.SCHOOL_CODE;
  }
});

test("one address can't take all lines, and whoever floods a room or never says a name is thrown out", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const [idle, named, loud] = [Array.from({ length: 300 }, wire), wire(), wire()];
  for (const line of idle) open(randomUUID(), line, "9.9.9.9");
  assert.equal(idle.filter((line) => !line.gone).length, 200);
  for (const line of [named, loud]) open(randomUUID(), line, "8.8.8.8");
  named.say(hello());
  loud.say(hello());
  for (let i = 0; i < 200; i++) loud.say("x".repeat(39_000)); // it isn't even read any more after a while
  for (let s = 0; s < 20; s++) {
    for (const line of [...idle, named]) if (!line.gone) line.say("");
    t.mock.timers.tick(1000);
    if (!s) assert.ok(loud.gone);
  }
  assert.equal(idle.filter((line) => !line.gone).length, 0);
  assert.ok(!named.gone);
  const next = wire();
  open(randomUUID(), next, "9.9.9.9");
  assert.ok(!next.gone, "they are counted out again");
  t.mock.timers.tick(20_000);
});
