import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
// @ts-expect-error newer than its types here
import { registerHooks } from "node:module";
import type { AddressInfo, Socket } from "node:net";
import { test } from "node:test";
import type { Said } from "../../../components/campus/meet";
// The app leaves out the ".ts" that Node needs, and "@" is the project
const root = new URL("../../../", import.meta.url).href;
registerHooks({ resolve: (name: string, context: unknown, next: (name: string, context: unknown) => unknown) => next(name.startsWith("@/") ? `${root}${name.slice(2)}.ts` : name === "next/dist/compiled/ws" ? `${name}/index.js` : /^\.\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context) });
const { createFriends } = await import(`${root}components/campus/friends.ts`);
const { OUTFITS } = await import(`${root}components/campus/people.ts`);
const { goLive } = await import("./live.ts" as string);
const { rooms } = await import("./rooms.ts" as string);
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
      const friends = createFriends(room, { name, look: OUTFITS[0], shy: false }, { guests() {}, line() {}, said: (s: Said) => void said.push({ ...s, got: performance.now() }) });
      all.push(friends);
      return Object.assign(friends, { heard: said });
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
  a.speak(new Uint8Array(243).fill(7));
  a.speak(new Uint8Array(20)); // not a voice
  await until(() => heard.b.length === 1, 300);
  assert.deepEqual([heard.b[0].length, heard.b[0][0], heard.b[0][1]], [244, a.you, 7]);
  assert.equal(heard.a.length + heard.c.length, 0);

  a.say({ kind: "ring", n: [c.you] });
  await until(() => c.heard.some((s: Said) => s.kind === "ring") && a.group);
  c.say({ kind: "join", of: a.group });
  await until(() => c.group === a.group && b.guests.filter((g: { group: number }) => g.group === a.group).length === 2);
  a.speak(new Uint8Array(243).fill(8));
  b.speak(new Uint8Array(243).fill(9));
  await until(() => heard.c.length === 1, 300);
  await wait(50);
  assert.equal(heard.b.length, 1, "who isn't in the group hears no more");
  assert.equal(heard.a.length, 0);
  await net.stop();
});
