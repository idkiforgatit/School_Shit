// The lines of ./lines.ts, on a computer of your own. Next.js has no route for that, but leaves such a request to us.
// ./route.ts stays for networks that don't let a line through.
import { subscribe } from "node:diagnostics_channel";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { constants, setPriority } from "node:os";
import type { Duplex } from "node:stream";
// ponytail: the ws that Next.js brings along. Install ws itself if an update of Next.js takes this away; until then everybody would just ask again
// @ts-expect-error it has no types there
import ws from "next/dist/compiled/ws";
import { ROOM } from "@/components/campus/meet";
import { gently } from "./gently";
import { LONGEST, open, ours, type Socket, together } from "./lines";
import { whoIs } from "./who";

const sockets = new ws.WebSocketServer({ noServer: true, maxPayload: LONGEST, perMessageDeflate: false });

/** Takes the lines that come in at a server. */
export function answer(server: Server) {
  server.on("upgrade", (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    const url = new URL(request.url ?? "", "http://here");
    if (url.pathname !== "/api/friends/live") return;
    const { origin, host, "x-forwarded-host": forwarded } = request.headers;
    const id = url.searchParams.get("room") ?? "";
    if (!ours(origin, [host, forwarded?.toString()]) || !ROOM.test(id)) return void socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
    sockets.handleUpgrade(request, socket, head, (line: Socket) => open(id, line, whoIs((name) => request.headers[name]?.toString(), request.socket.remoteAddress)));
  });
}

export function goLive() {
  // It needs very little, but at once: with something else busy on this computer friends would wait half a second for each other
  try {
    if (process.env.NODE_ENV === "production") setPriority(constants.priority.PRIORITY_ABOVE_NORMAL);
  } catch {} // not allowed here
  // Next.js doesn't hand out its server, but Node tells which one gets a request: the page itself always comes first
  const known = new WeakSet<Server>();
  subscribe("http.server.request.start", (message) => {
    const { server, request, response } = message as { server: Server; request: IncomingMessage; response: ServerResponse };
    if (together()) gently(request, response);
    if (known.has(server)) return;
    known.add(server);
    answer(server);
  });
}
