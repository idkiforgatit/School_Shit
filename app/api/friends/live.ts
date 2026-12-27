// An open line (WebSocket) to everybody in a room: they hear news the moment it happens, instead of when they next ask.
// Next.js has no route for that, but leaves such a request to us. ./route.ts stays for networks that don't let a line through.
import { subscribe } from "node:diagnostics_channel";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { constants, setPriority } from "node:os";
import type { Duplex } from "node:stream";
// ponytail: the ws that Next.js brings along. Install ws itself if an update of Next.js takes this away; until then everybody would just ask again
// @ts-expect-error it has no types there
import ws from "next/dist/compiled/ws";
import { ROOM } from "@/components/campus/meet";
import { gently } from "./gently";
import { rooms } from "./rooms";
import { whoIs } from "./who";

const LONGEST = 40_000; // bytes
const MOST = 250; // messages a second from one line
const PACKET = 123; // bytes of voice, see public/sound/voice.js
const LATE = 3_000; // bytes: who has that much waiting misses some of the voices, or they would hear them later and later
const BEHIND = 100_000; // bytes: whoever has that much waiting gets no more until it is through

type Socket = { readonly bufferedAmount: number; send: (data: string | Uint8Array) => void; close: () => void; terminate: () => void; on: (event: "message" | "close" | "error", then: (data: Uint8Array, binary: boolean) => void) => void };
type Line = { socket: Socket; seen: number; version: number; board?: number; /** When they last heard of whom. */ known: Map<number, number> };
const lines = new Map<string, Map<string, Line>>(); // by room and by key
const mouths = new Map<string, Socket>(); // who has a second line, only for voices, by room and key: news never holds them up there
const waiting = new Map<string, NodeJS.Timeout>();

/** Tells everybody in a room what is new for them. In a full room a few moments go together, but words don't wait. */
function push(id: string, said = true) {
  const here = lines.get(id);
  if (!here) return;
  const send = () => {
    clearTimeout(waiting.get(id));
    waiting.delete(id);
    for (const [key, line] of here) {
      if (line.socket.bufferedAmount > BEHIND) continue;
      const news = rooms.news(id, key, line, Date.now(), line.known);
      if (!news) continue;
      Object.assign(line, { seen: news.seq, version: news.version, board: news.board?.v ?? line.board });
      line.socket.send(JSON.stringify(news));
    }
  };
  if (said || here.size < 7) send();
  else if (!waiting.has(id)) waiting.set(id, setTimeout(send, here.size));
}

/** Passes a voice on to who may hear it. */
function speak(id: string, key: string, packet: Uint8Array) {
  const { from, keys } = rooms.ears(id, key);
  if (!keys.length || packet.length !== PACKET) return;
  const out = new Uint8Array(PACKET + 1);
  out[0] = from;
  out.set(packet, 1);
  for (const to of keys) {
    const socket = mouths.get(`${id} ${to}`) ?? lines.get(id)?.get(to)?.socket;
    if (socket && socket.bufferedAmount < LATE) socket.send(out);
  }
}

function open(id: string, socket: Socket, who?: string) {
  let key = "";
  let [count, quiet] = [0, 0];
  const check = setInterval(() => {
    quiet = count ? 0 : quiet + 1;
    if (quiet > 15 || count > MOST) socket.terminate();
    count = 0;
  }, 1000);
  const forget = () => {
    const here = lines.get(id);
    if (here?.get(key)?.socket === socket) here.delete(key);
    if (here && !here.size) lines.delete(id);
    if (mouths.get(`${id} ${key}`) === socket) mouths.delete(`${id} ${key}`);
  };
  socket.on("error", () => socket.terminate());
  socket.on("close", () => {
    clearInterval(check);
    forget(); // they are still in the room: they come back, or ask, or are gone after a while
  });
  socket.on("message", (data, binary) => {
    if (++count > MOST) return;
    if (!data.length) return; // only keeps their Wi-Fi awake
    if (binary) return void (key && speak(id, key, data));
    let from;
    try {
      from = JSON.parse(String(data));
    } catch {
      return socket.close();
    }
    if (typeof from?.voice === "string" && !key && lines.get(id)?.has(from.voice)) {
      key = from.voice;
      mouths.get(`${id} ${key}`)?.close();
      mouths.set(`${id} ${key}`, socket);
    }
    if (mouths.get(`${id} ${key}`) === socket) return socket.send("{}");
    const now = Date.now();
    if (typeof from?.ping === "number") socket.send(JSON.stringify({ pong: from.ping, now }));
    const no = rooms.hear(id, from, now, who);
    if (no === 409) {
      forget();
      return socket.send('{"again":true}');
    }
    if (no) return socket.close();
    if (from.key === key && lines.get(id)?.get(key)?.socket === socket) return;
    forget();
    if (!lines.has(id)) lines.set(id, new Map());
    const here = lines.get(id)!;
    here.get(from.key)?.socket.close();
    here.set((key = from.key), { socket, seen: from.seen, version: from.version, board: from.board, known: new Map() });
    push(id);
  });
}

const sockets = new ws.WebSocketServer({ noServer: true, maxPayload: LONGEST, perMessageDeflate: false });

/** Takes the lines that come in at a server. */
export function answer(server: Server) {
  server.on("upgrade", (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    const url = new URL(request.url ?? "", "http://here");
    if (url.pathname !== "/api/friends/live") return;
    const { origin, host, "x-forwarded-host": forwarded } = request.headers;
    const id = url.searchParams.get("room") ?? "";
    // Another site can't open one with your browser
    const ours = !origin || (URL.canParse(origin) && [host, forwarded].includes(new URL(origin).host));
    if (!ours || !ROOM.test(id)) return void socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
    sockets.handleUpgrade(request, socket, head, (line: Socket) => open(id, line, whoIs((name) => request.headers[name]?.toString(), request.socket.remoteAddress)));
  });
}

export function goLive() {
  rooms.changed = push;
  // It needs very little, but at once: with something else busy on this computer friends would wait half a second for each other
  try {
    if (process.env.NODE_ENV === "production") setPriority(constants.priority.PRIORITY_ABOVE_NORMAL);
  } catch {} // not allowed here
  // Next.js doesn't hand out its server, but Node tells which one gets a request: the page itself always comes first
  const known = new WeakSet<Server>();
  subscribe("http.server.request.start", (message) => {
    const { server, request, response } = message as { server: Server; request: IncomingMessage; response: ServerResponse };
    if ([...lines.values()].some((here) => here.size > 1)) gently(request, response);
    if (known.has(server)) return;
    known.add(server);
    answer(server);
  });
}
