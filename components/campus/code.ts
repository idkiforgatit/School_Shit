// The school code, as this device knows it. Only the server can tell whether it is the right one: app/api/friends/code.ts
const KEEP = "studyland-code";
let known: string | undefined; // also where the browser keeps nothing

export function schoolCode() {
  try {
    known ??= localStorage.getItem(KEEP) ?? "";
  } catch {} // storage is blocked
  return known ?? "";
}

export function keepCode(code: string) {
  known = code;
  try {
    if (code) localStorage.setItem(KEEP, code);
    else localStorage.removeItem(KEEP);
  } catch {}
}

/** What the server wants to hear with every question. A header only takes plain letters. */
export const withCode = (code = schoolCode()) => ({ "x-school-code": encodeURIComponent(code) });
