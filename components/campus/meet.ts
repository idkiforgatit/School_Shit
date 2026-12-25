// How friends in one room find each other: what they send, and what the server keeps for a moment. No 3D and no browser in here.
// Nothing is stored: a room lives in memory while somebody is in it.

/** Only the server says "gone", when somebody has left. */
export type Kind = "pile" | "race" | "boss" | "in" | "no" | "spot" | "go" | "done" | "vote" | "shout" | "turn" | "class" | "set" | "planes" | "hockey" | "act" | "gone";
export const KINDS: readonly Kind[] = ["pile", "race", "boss", "in", "no", "spot", "go", "done", "vote", "shout", "turn", "class", "set", "planes", "hockey", "act"];
/** What somebody tells everybody once. `of` is the call it answers. */
export type Word = { kind: Kind; of?: number; n?: number[]; text?: string };
export type Said = Word & { seq: number; by: number; at: number };
/** `shy`: no קטלה on me. */
export type Profile<L> = { name: string; look: L; shy: boolean };
export type Guest<L> = Profile<L> & { id: number };

/** What a client sends: `state` is how it was `at` that time of the server, `seen` is the last word it has heard, `version` the guest list it has. */
export type Hello = { key: string; at?: number; state: number[]; seen: number; version: number; profile?: unknown; words?: unknown };
export type Reply<L> = {
  you: number;
  now: number;
  /** The last word in this room. */
  seq: number;
  version: number;
  /** Only when the list has changed: who is new or looks different. Who isn't in `states` has left. */
  guests?: Guest<L>[];
  /** Who, how many ms ago that was, and their state. */
  states: [id: number, ago: number, state: number[]][];
  said: Said[];
};

export const ROOM = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export const FULL = 24; // people in a room
const AWAY = 9_000; // ms without a word from you
const FRESH = 30_000; // how long a word is passed on
const ROOMS = 500;
const TEXT = 9_000; // letters: the questions of a race, an exam or a game for two

type Member<L> = Guest<L> & { at: number; state: number[]; /** When they were in that state. */ when: number; /** The guest list they changed last in. */ version: number };
type Room<L> = { members: Map<string, Member<L>>; said: Said[]; seq: number; version: number; last: number };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const isNumbers = (v: unknown, most: number, high = 1e5): v is number[] => Array.isArray(v) && v.length <= most && v.every((x) => typeof x === "number" && Math.abs(x) < high);
const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
/** A name as others see it: one short line. */
export const cleanName = (v: unknown) => (typeof v === "string" ? v.normalize("NFKC").replace(/[\p{C}\p{Z}]+/gu, " ").trim().slice(0, 14).trim() : "");

function readWord(v: unknown): Word | undefined {
  if (!isRecord(v) || !KINDS.includes(v.kind as Kind)) return;
  if (v.of !== undefined && !isCount(v.of)) return;
  if (v.n !== undefined && !isNumbers(v.n, 6)) return;
  const long = ["race", "boss", "planes", "hockey"].includes(v.kind as Kind); // what is `set` has at most a short name, like that of a video
  if (v.text !== undefined && (typeof v.text !== "string" || (long ? v.text.length > TEXT : v.kind !== "set" || !/^[\w-]{0,16}$/.test(v.text)))) return;
  return { kind: v.kind as Kind, of: v.of as number, n: v.n as number[], text: v.text as string };
}

/** `readLook` makes something harmless of what a client says it looks like. */
export function createRooms<L>(readLook: (from: unknown) => L) {
  const rooms = new Map<string, Room<L>>();

  function remove(room: Room<L>, key: string, now: number) {
    const gone = room.members.get(key);
    if (!gone) return;
    room.members.delete(key);
    room.version++;
    room.said.push({ kind: "gone", seq: ++room.seq, by: gone.id, at: now }); // before somebody new gets their number
  }

  function sweep(now: number) {
    for (const [id, room] of rooms) {
      for (const [key, m] of room.members) if (now - m.at > AWAY) remove(room, key, now);
      if (!room.members.size && now - room.last > FRESH) rooms.delete(id);
    }
  }

  /** What is new for somebody in a room. With `known` only who has moved since then: when they last heard of whom. */
  function tell(room: Room<L>, me: Member<L>, seen: number, version: number, now: number, known?: Map<number, number>): Reply<L> {
    const others = Array.from(room.members.values()).filter((m) => m !== me);
    const states = version === room.version && known ? others.filter((m) => m.at > (known.get(m.id) ?? 0)) : others;
    for (const m of states) known?.set(m.id, m.at);
    return {
      you: me.id,
      now,
      seq: room.seq,
      version: room.version,
      guests: version === room.version ? undefined : others.filter((m) => m.version > version).map(({ id, name, look, shy }) => ({ id, name, look, shy })),
      states: states.map((m) => [m.id, now - m.when, m.state]),
      said: room.said.filter((s) => s.seq > seen),
    };
  }

  const all = {
    /** Hears of every room in which something has changed, and whether somebody said something. */
    changed: undefined as ((id: string, said: boolean) => void) | undefined,
    get size() {
      return rooms.size;
    },
    /** One round: takes what a client says and gives what is new. A number is the HTTP status of a refusal. */
    hello(id: string, from: unknown, now: number): Reply<L> | number {
      const no = all.hear(id, from, now);
      if (no) return no;
      const { key, seen, version } = from as Hello;
      const room = rooms.get(id)!;
      return tell(room, room.members.get(key)!, seen, version, now);
    },
    /** What is new for somebody with an open line, if anything is. */
    news(id: string, key: string, seen: number, version: number, now: number, known: Map<number, number>): Reply<L> | undefined {
      const room = rooms.get(id);
      const me = room?.members.get(key);
      if (!room || !me) return;
      const reply = tell(room, me, seen, version, now, known);
      return reply.guests || reply.states.length || reply.said.length ? reply : undefined;
    },
    /** Takes what a client says. Gives the HTTP status of a refusal. */
    hear(id: string, from: unknown, now: number): number | undefined {
      if (!ROOM.test(id) || !isRecord(from)) return 400;
      const { key, at, state, seen, version, profile, words = [] } = from;
      if (typeof key !== "string" || !ROOM.test(key) || !isNumbers(state, 16, 1e13) || !isCount(seen) || !isCount(version) || !Array.isArray(words) || words.length > 4) return 400;
      const news = words.map(readWord);
      if (news.includes(undefined)) return 400;
      sweep(now);

      let room = rooms.get(id);
      if (!room) {
        if (!isRecord(profile)) return 409; // it slept too long: say who you are again
        if (rooms.size >= ROOMS) return 503; // ponytail: one script can take them all. Count per address when strangers find this
        // Numbers from the clock: a room that starts again never uses the ones its people have already seen
        rooms.set(id, (room = { members: new Map(), said: [], seq: now, version: now, last: now }));
      }
      let me = room.members.get(key);
      if (!me) {
        if (!isRecord(profile)) return 409;
        if (room.members.size >= FULL) return 429;
        const taken = new Set(Array.from(room.members.values(), (m) => m.id));
        let free = 1;
        while (taken.has(free)) free++;
        room.members.set(key, (me = { id: free, name: "", look: readLook(undefined), shy: false, at: now, state, when: now, version: 0 }));
      }
      if (isRecord(profile)) {
        const next = { name: cleanName(profile.name) || "Student", look: readLook(profile.look), shy: profile.shy === true };
        // Who had no connection for a moment says it again
        if (!me.version || JSON.stringify(next) !== JSON.stringify({ name: me.name, look: me.look, shy: me.shy })) Object.assign(me, next, { version: ++room.version });
      }
      Object.assign(me, { at: now, state, when: typeof at === "number" && at > now - 1000 && at < now ? Math.round(at) : now });
      room.last = now;
      room.said = room.said.filter((s) => now - s.at < FRESH).slice(-8 * FULL);
      for (const word of news) room.said.push({ ...word!, seq: ++room.seq, by: me.id, at: now });
      all.changed?.(id, news.length > 0);
    },
    /** How many are in it. */
    count: (id: string, now: number) => Array.from(rooms.get(id)?.members.values() ?? []).filter((m) => now - m.at <= AWAY).length,
    leave(id: string, key: unknown) {
      const room = rooms.get(id);
      if (room && typeof key === "string") remove(room, key, Date.now());
      all.changed?.(id, true);
    },
  };
  return all;
}
