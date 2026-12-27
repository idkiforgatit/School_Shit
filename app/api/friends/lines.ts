// An open line (WebSocket) to everybody in a room: they hear news the moment it happens, instead of when they next ask.
// The same on every server: ./live.ts opens the lines on a computer, cloudflare/worker.ts at Cloudflare.
import { rooms } from "./rooms";

export const LONGEST = 40_000; // bytes
const MOST = 250; // messages a second from one line
const MUCH = { atOnce: 4e6, second: 1e6 }; // letters from one line. A full whiteboard is 2e6, and then it is quiet again
const LINES = 200; // from one address: a whole class at school shares one, and everybody has two
const PACKET = 123; // bytes of voice, see public/sound/voice.js
const LATE = 3_000; // bytes: who has that much waiting misses some of the voices, or they would hear them later and later
const BEHIND = 100_000; // bytes: whoever has that much waiting gets no more until it is through

/** `sent` is how much went to them, `behind` how much of it they should have got by now and haven't. What waits on the way, at Cloudflare or in a tunnel, doesn't show in `bufferedAmount`. */
export type Socket = { readonly bufferedAmount: number; sent?: number; behind?: number; send: (data: string | Uint8Array) => void; close: () => void; terminate: () => void; on: (event: "message" | "close" | "error", then: (data: Uint8Array | string, binary: boolean) => void) => void };
type Line = { socket: Socket; seen: number; version: number; board?: number; /** When they last heard of whom. */ known: Map<number, number> };
const lines = new Map<string, Map<string, Line>>(); // by room and by key
const mouths = new Map<string, Socket>(); // who has a second line, only for voices, by room and key: news never holds them up there
const waiting = new Map<string, ReturnType<typeof setTimeout>>();
const from = new Map<string, number>(); // how many lines, by address

const waits = (socket: Socket) => Math.max(socket.bufferedAmount, socket.behind ?? 0);
function tell(socket: Socket, data: string | Uint8Array) {
  socket.sent = (socket.sent ?? 0) + data.length;
  socket.send(data);
}

/** Whether friends play together right now. */
export const together = () => Array.from(lines.values()).some((here) => here.size > 1);

/** Forgets all lines: those from before a server started again are dead. */
export function hangUp() {
  for (const all of [lines, mouths, waiting, from]) all.clear();
}

/** Tells everybody in a room what is new for them. In a full room a few moments go together, but words don't wait. */
function push(id: string, said = true) {
  const here = lines.get(id);
  if (!here) return;
  const send = () => {
    clearTimeout(waiting.get(id));
    waiting.delete(id);
    for (const [key, line] of here) {
      if (waits(line.socket) > BEHIND) continue;
      const news = rooms.news(id, key, line, Date.now(), line.known);
      if (!news) continue;
      Object.assign(line, { seen: news.seq, version: news.version, board: news.board?.v ?? line.board });
      tell(line.socket, JSON.stringify(news));
    }
  };
  if (said || here.size < 7) send();
  else if (!waiting.has(id)) waiting.set(id, setTimeout(send, here.size));
}
rooms.changed = push;

/** Passes a voice on to who may hear it. */
function speak(id: string, key: string, packet: Uint8Array) {
  const { from, keys } = rooms.ears(id, key);
  if (!keys.length || packet.length !== PACKET) return;
  const out = new Uint8Array(PACKET + 1);
  out[0] = from;
  out.set(packet, 1);
  for (const to of keys) {
    const socket = mouths.get(`${id} ${to}`) ?? lines.get(id)?.get(to)?.socket;
    if (socket && waits(socket) < LATE) tell(socket, out);
  }
}

/** A new line to a room, of somebody at the address `who`. */
export function open(id: string, socket: Socket, who = "") {
  const many = (from.get(who) ?? 0) + 1;
  if (who && many > LINES) return socket.terminate();
  from.set(who, many);
  let key = "";
  let over = false;
  let [count, quiet, before, left] = [0, 0, 0, MUCH.atOnce];
  const forget = () => {
    const here = lines.get(id);
    if (here?.get(key)?.socket === socket) here.delete(key);
    if (here && !here.size) lines.delete(id);
    if (mouths.get(`${id} ${key}`) === socket) mouths.delete(`${id} ${key}`);
  };
  /** They are still in the room: they come back, or ask, or are gone after a while. Whoever is thrown out may never answer that, so it doesn't wait for it. */
  const end = () => {
    if (over) return;
    over = true;
    clearInterval(check);
    forget();
    const others = (from.get(who) ?? 1) - 1;
    if (others) from.set(who, others);
    else from.delete(who);
    socket.terminate();
  };
  const check = setInterval(() => {
    quiet = count && key ? 0 : quiet + 1; // also whoever never says who they are
    if (quiet > 15 || count > MOST || left < 0) return end();
    count = 0;
    left = Math.min(MUCH.atOnce, left + MUCH.second);
  }, 1000);
  socket.on("error", end);
  socket.on("close", end);
  socket.on("message", (data, binary) => {
    left -= data.length;
    if (over || ++count > MOST || left < 0) return;
    if (!data.length) return; // only keeps their Wi-Fi awake
    if (data.length > LONGEST) return socket.close();
    if (binary) return void (key && speak(id, key, data as Uint8Array));
    let news;
    try {
      news = JSON.parse(String(data));
    } catch {
      return socket.close();
    }
    // They say once a second how much they have got. What went out before the last time they did should be in it
    if (typeof news?.got === "number") [socket.behind, before] = [before - news.got, socket.sent ?? 0];
    if (typeof news?.voice === "string" && !key && lines.get(id)?.has(news.voice)) {
      key = news.voice;
      mouths.get(`${id} ${key}`)?.close();
      mouths.set(`${id} ${key}`, socket);
    }
    if (mouths.get(`${id} ${key}`) === socket) return tell(socket, "{}");
    const now = Date.now();
    if (typeof news?.ping === "number") tell(socket, JSON.stringify({ pong: news.ping, now }));
    const no = rooms.hear(id, news, now, who);
    if (no === 409) {
      forget();
      return tell(socket, '{"again":true}');
    }
    if (no) return socket.close();
    if (news.key === key && lines.get(id)?.get(key)?.socket === socket) return;
    forget();
    if (!lines.has(id)) lines.set(id, new Map());
    const here = lines.get(id)!;
    here.get(news.key)?.socket.close();
    here.set((key = news.key), { socket, seen: news.seen, version: news.version, board: news.board, known: new Map() });
    push(id);
  });
}

/** Whether a request may open a line: another site can't do it with your browser. */
export const ours = (origin: string | null | undefined, hosts: (string | null | undefined)[]) => !origin || (URL.canParse(origin) && hosts.includes(new URL(origin).host));
