// Studyland on Cloudflare: the pages come from Firebase, the 3D files from Cloudflare Pages (see pages/), and this does what app/api does on a computer.
// ponytail: one object for the whole school, as every room has to be in one memory. One takes about a thousand messages a second or more: give each room its own when that gets tight
import { DurableObject } from "cloudflare:workers";
import { DELETE, GET, POST } from "@/app/api/classes/route";
import { all, disk } from "@/app/api/classes/kept";
import { startAgain } from "@/app/api/classes/teacher";
import { hasCode } from "@/app/api/friends/code";
import { hangUp, open, ours, type Socket } from "@/app/api/friends/lines";
import { POST as hello } from "@/app/api/friends/route";
import { whoIs } from "@/app/api/friends/who";
import { GET as rooms } from "@/app/api/rooms/route";
import { ROOM } from "@/components/campus/meet";

const PIECE = 500_000; // letters: one value holds at most 2 MB, and a Hebrew letter takes two bytes

const no = (status: number) => new Response(null, { status });

export class School extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Cloudflare can start this again and leave the memory of the last one: what was going on in there is over
    hangUp();
    startAgain();
    Object.assign(all, { files: new Map(), busy: new Set(), coming: 0, writing: Promise.resolve() });
    const { kv } = ctx.storage;
    disk.read = async (name) => {
      const pieces = kv.get<number>(name);
      return pieces === undefined ? undefined : Array.from({ length: pieces }, (_, i) => kv.get<string>(`${name} ${i}`)).join("");
    };
    disk.write = async (name, text) => {
      const pieces = Math.ceil(text.length / PIECE);
      for (let i = pieces, old = kv.get<number>(name) ?? 0; i < old; i++) kv.delete(`${name} ${i}`);
      for (let i = 0; i < pieces; i++) kv.put(`${name} ${i}`, text.slice(i * PIECE, (i + 1) * PIECE));
      kv.put(name, pieces); // all of it or nothing is kept: there is no waiting in between
    };
  }

  async fetch(request: Request): Promise<Response> {
    if (!hasCode()) return no(503); // this is on the internet: without a school code it stays shut
    const { pathname, searchParams, host } = new URL(request.url);
    const answers: Record<string, ((request: Request) => Promise<Response>) | undefined> =
      { "/api/classes": { GET, POST, DELETE }, "/api/friends": { POST: hello }, "/api/rooms": { GET: rooms } }[pathname] ?? {};
    if (pathname !== "/api/friends/live") return (await answers[request.method]?.(request)) ?? no(404);

    if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") return no(426);
    const id = searchParams.get("room") ?? "";
    if (!ours(request.headers.get("origin"), [host, new URL(this.env.PAGES).host]) || !ROOM.test(id)) return no(403);
    const { 0: theirs, 1: line } = new WebSocketPair();
    line.accept();
    line.binaryType = "arraybuffer";
    const close = () => {
      try {
        line.close();
      } catch {} // it is already
    };
    const socket: Socket = {
      bufferedAmount: 0, // Cloudflare doesn't tell
      send(data) {
        try {
          line.send(data);
        } catch {} // it has just gone, and its "close" is on the way
      },
      close,
      terminate: close,
      on: (event, then) =>
        line.addEventListener(event, (e: Event) => {
          const data = (e as MessageEvent).data as string | ArrayBuffer | undefined;
          then(typeof data === "object" ? new Uint8Array(data) : (data ?? ""), typeof data === "object");
        }),
    };
    open(id, socket, whoIs((name) => request.headers.get(name)));
    return new Response(null, { status: 101, webSocket: theirs });
  }
}

async function answer(request: Request, env: Env) {
  // One address can't keep the school busy. A class at school shares one, and where lines are blocked each of them asks ten times a second
  if (!(await env.CROWD.limit({ key: whoIs((name) => request.headers.get(name)) ?? "" })).success) return no(429);
  return env.SCHOOL.getByName("school").fetch(request);
}

export default {
  async fetch(request, env) {
    if (request.headers.get("origin") !== env.PAGES || request.headers.has("upgrade")) return answer(request, env);
    // The pages have another address than this. A browser asks first whether they may, and then wants to read it in every answer
    const may = { "Access-Control-Allow-Origin": env.PAGES, "Access-Control-Allow-Methods": "GET, POST, DELETE", "Access-Control-Allow-Headers": "content-type, x-study-room, x-school-code", "Access-Control-Max-Age": "86400", Vary: "Origin" };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: may });
    const asked = new Request(request);
    asked.headers.set("sec-fetch-site", "same-origin"); // app/api turns every other site away
    const said = await answer(asked, env);
    const reply = new Response(said.body, said);
    for (const [name, value] of Object.entries(may)) reply.headers.set(name, value);
    return reply;
  },
} satisfies ExportedHandler<Env>;
