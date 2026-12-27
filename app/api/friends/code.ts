// The school code. Whoever doesn't know it gets nothing from this server, not even how many are here.
// It is in SCHOOL_CODE. Without one everybody may come in: fine on your own computer, but cloudflare/worker.ts stays shut then.
import { createHash, timingSafeEqual } from "node:crypto";
import { whoIs } from "./who";

const LETTERS = 7; // a shorter one is guessed too soon
const WRONG = 30; // wrong ones from one address in ten minutes: a class at school shares one
const WHILE = 600_000; // ms

// ponytail: in the memory of this one server, where Next.js can count for each route by itself
const wrong = new Map<string, number>();
let since = 0;
const ours = () => process.env.SCHOOL_CODE?.trim() ?? "";
/** Phones like to start with a capital letter. */
const hash = (code: string) => createHash("sha256").update(code.normalize("NFKC").trim().toLowerCase()).digest();

/** Whether there is a code that isn't guessed at once. */
export const hasCode = () => ours().length >= LETTERS;

/** Nothing for the right code, or the HTTP status of a refusal. `who` is the address it comes from. */
export function refuse(code: unknown, who = "", now = Date.now()): number | undefined {
  if (!ours()) return;
  if (now - since > WHILE) {
    since = now;
    wrong.clear();
  }
  if (typeof code !== "string" || !code) return 401; // hasn't been asked for it yet
  const count = wrong.get(who) ?? 0;
  if (count >= WRONG) return 429; // also the right one, or it would still show which one that is
  if (code.length <= 100 && timingSafeEqual(hash(code), hash(ours()))) return;
  wrong.set(who, count + 1);
  return 401;
}

/** The same for a request, which has it in a header. */
export function refused(request: Request) {
  let code = "";
  try {
    code = decodeURIComponent(request.headers.get("x-school-code") ?? "");
  } catch {} // made up by somebody
  const no = refuse(code, whoIs((name) => request.headers.get(name)));
  return no ? new Response(null, { status: no }) : undefined;
}
