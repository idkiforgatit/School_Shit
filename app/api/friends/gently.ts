// Whoever comes in loads the whole school, 24 MB. At full speed that fills the way out of this computer, and everybody who plays freezes for half a second.
import type { IncomingMessage, ServerResponse } from "node:http";

// ponytail: one speed for all of them together, for an upload of 50 Mbit/s or more. Measure how long the lines' pings take instead if somebody hosts from a slower one
const SPEED = 4000; // bytes a millisecond
const BIG = /^\/(models|textures|sound|_next\/static)\//;

const queue: (() => number)[] = [];
let due = 0; // when the next piece may go
let running = false;

function run() {
  for (let now = performance.now(); queue.length; now = performance.now()) {
    if (due > now) return void setTimeout(run, due - now);
    due = Math.max(due, now - 20) + queue.shift()!() / SPEED;
  }
  running = false;
}

/** Call it before anything is written. The pieces of all files go out one by one, in turn. */
export function gently({ url = "" }: IncomingMessage, response: ServerResponse) {
  if (!BIG.test(url)) return;
  const [write, end] = [response.write, response.end] as unknown as ((...args: unknown[]) => unknown)[];
  const later = (go: (...args: unknown[]) => unknown, args: unknown[]) => {
    queue.push(() => {
      if (response.destroyed) return 0;
      if (go.apply(response, args) === true) response.emit("drain");
      return (args[0] as Uint8Array | undefined)?.length ?? 0;
    });
    if (!running) setImmediate(run); // not at once: `drain` has to come after the "not yet"
    running = true;
  };
  // "Not yet": whoever reads the file waits for `drain` before the next piece
  response.write = ((...args: unknown[]) => {
    later(write, args);
    return false;
  }) as typeof response.write;
  response.end = ((...args: unknown[]) => {
    later(end, args);
    return response;
  }) as typeof response.end;
}
