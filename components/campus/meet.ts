// How friends in one room find each other: what they send, and what the server keeps for a moment. No 3D and no browser in here.
// Nothing is stored: a room lives in memory while somebody is in it. Voices only pass through.
import { isItem, type Item, type News } from "./board/items";
import { type Ear, loudness } from "./near";

/** Only the server says "gone", when somebody has left. */
export type Kind = "pile" | "race" | "boss" | "in" | "no" | "spot" | "go" | "done" | "vote" | "shout" | "turn" | "class" | "set" | "planes" | "hockey" | "act" | "ring" | "join" | "quit" | "gone";
export const KINDS: readonly Kind[] = ["pile", "race", "boss", "in", "no", "spot", "go", "done", "vote", "shout", "turn", "class", "set", "planes", "hockey", "act", "ring", "join", "quit"];
/** What somebody tells everybody once. `of` is the call it answers.
 * To talk in a group: "ring" invites somebody, `n` is who, and the server adds to which group. "join" goes into the group `of`, and "quit" out of it. */
export type Word = { kind: Kind; of?: number; n?: number[]; text?: string };
export type Said = Word & { seq: number; by: number; at: number };
/** `shy`: no קטלה on me. */
export type Profile<L> = { name: string; look: L; shy: boolean };
/** Who is in the same `group` hears each other everywhere, and nobody else hears them. 0 is none. */
export type Guest<L> = Profile<L> & { id: number; group: number };

/** What a client sends: `state` is how it was `at` that time of the server, `seen` is the last word it has heard, `version` the guest list it has. */
export type Hello = { key: string; /** The school code, when you say who you are. */ code?: string; at?: number; state: number[]; seen: number; version: number; profile?: unknown; words?: unknown; /** What is new on the whiteboard, and which of it you know: 0 is nothing. */ draw?: unknown; board?: number };
export type Reply<L> = {
  you: number;
  /** The group you talk in. */
  group: number;
  now: number;
  /** The last word in this room. */
  seq: number;
  version: number;
  /** Only when the list has changed: who is new or looks different. Who isn't in `states` has left. */
  guests?: Guest<L>[];
  /** Who, how many ms ago that was, and their state. */
  states: [id: number, ago: number, state: number[]][];
  said: Said[];
  /** What others did on the whiteboard. */
  board?: News;
};

export const ROOM = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export const FULL = 24; // people in a room
const AWAY = 9_000; // ms without a word from you
const FRESH = 30_000; // how long a word is passed on
const ROOMS = 500;
const SAME = 60; // people and rooms from one address: a whole class at school shares one
const RINGS = 60_000; // how long you can say yes to a group
const INK = { items: 1500, letters: 2e6 }; // on a whiteboard: then the oldest goes
const TEXT = 9_000; // letters: the questions of a race, an exam or a game for two

type Member<L> = Guest<L> & { at: number; state: number[]; /** When they were in that state. */ when: number; /** The guest list they changed last in. */ version: number; /** Left alone in their group, see `settle`. */ shut?: boolean; /** Their address. */ who?: string };
type Room<L> = { members: Map<string, Member<L>>; said: Said[]; seq: number; version: number; last: number; /** When it began, and the address of who opened it. */ born: number; who?: string; /** Who was invited to which group, and when. */ rings: Map<string, number>; /** The whiteboard: things that were taken off stay without an item, so that everybody hears of it. */ board: Map<string, { item?: Item; long: number; by: string; v: number }>; drawn: number };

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

// Where these are in a state, see `pack` in friends.ts
export const IN_VOICE = 32768;
const inVoice = ({ state }: { state: number[] }) => Boolean((state[7] ?? 0) & IN_VOICE);
const ear = ([x = 0, z = 0, , , , , , , race = 0]: number[]): Ear => ({ x, z, race });

/** `readLook` makes something harmless of what a client says it looks like. `refuse` gives the HTTP status when somebody new may not come in: after that their key is enough. */
export function createRooms<L>(readLook: (from: unknown) => L, refuse?: (code: unknown, who?: string) => number | undefined) {
  const rooms = new Map<string, Room<L>>();

  /** After somebody came into a group or left it. Whoever is left there alone is heard by nobody until they are out of it too: what they say was only for the group. */
  function settle(room: Room<L>, group: number) {
    const there = Array.from(room.members.values()).filter((m) => group && m.group === group);
    for (const m of there) m.shut = there.length < 2;
  }

  function remove(room: Room<L>, key: string, now: number) {
    const gone = room.members.get(key);
    if (!gone) return;
    room.members.delete(key);
    settle(room, gone.group);
    room.version++;
    room.said.push({ kind: "gone", seq: ++room.seq, by: gone.id, at: now }); // before somebody new gets their number
  }

  /** Whether there is no more for this address. */
  function greedy(who?: string) {
    let count = 0;
    if (who) for (const room of rooms.values()) for (const one of [room, ...room.members.values()]) if (one.who === who) count++;
    return count >= SAME;
  }

  function sweep(now: number) {
    for (const [id, room] of rooms) {
      for (const [key, m] of room.members) if (now - m.at > AWAY) remove(room, key, now);
      if (!room.members.size && now - room.last > FRESH) rooms.delete(id);
    }
  }

  /** What is new for somebody in a room. With `known` only who has moved since then: when they last heard of whom. */
  function tell(room: Room<L>, me: Member<L>, key: string, { seen, version, board }: Pick<Hello, "seen" | "version" | "board">, now: number, known?: Map<number, number>): Reply<L> {
    const others = Array.from(room.members.values()).filter((m) => m !== me);
    const states = version === room.version && known ? others.filter((m) => m.at > (known.get(m.id) ?? 0)) : others;
    for (const m of states) known?.set(m.id, m.at);
    return {
      you: me.id,
      group: me.group,
      now,
      seq: room.seq,
      version: room.version,
      guests: version === room.version ? undefined : others.filter((m) => m.version > version).map(({ id, name, look, shy, group }) => ({ id, name, look, shy, group })),
      states: states.map((m) => [m.id, now - m.when, m.state]),
      said: room.said.filter((s) => s.seq > seen),
      board: board === undefined ? undefined : boardFor(room, key, board),
    };
  }

  function boardFor(room: Room<L>, key: string, before: number): News | undefined {
    if (before >= room.drawn) return;
    const known = before < room.born ? 0 : before; // that was before this room started again
    const news = Array.from(room.board).filter(([, d]) => (known ? d.v > known && d.by !== key : d.item));
    if (known && !news.length) return;
    return { v: room.drawn, put: news.flatMap(([, d]) => d.item ?? []), off: news.flatMap(([id, d]) => (d.item ? [] : id)), ...(!known && { all: room.born, fresh: !room.board.size }) };
  }
  /** Puts on the whiteboard what somebody drew, as far as it makes sense. */
  function draw(room: Room<L>, key: string, from: Record<string, unknown>) {
    const [put, off] = [from.put, from.off].map((v) => (Array.isArray(v) ? v.slice(0, 2000) : []));
    const change = (id: string, item?: Item) => room.board.set(id, { item, long: item ? JSON.stringify(item).length : 0, by: key, v: ++room.drawn });
    for (const { id, kind, ink, size, points, text, mark } of put.filter(isItem)) change(id, { id, kind, ink, size, points, text, mark });
    for (const id of off) if (room.board.get(id)?.item) change(id);
    const there = Array.from(room.board).filter(([, d]) => d.item);
    let [many, letters] = [there.length, there.reduce((sum, [, d]) => sum + d.long, 0)];
    for (const [id, d] of there) {
      if (many <= INK.items && letters <= INK.letters) break;
      [many, letters] = [many - 1, letters - d.long];
      Object.assign(d, { item: undefined, long: 0, by: "", v: ++room.drawn });
      if (id === put.at(-1)?.id) break;
    }
    if (room.board.size > 3 * INK.items) for (const [id, d] of room.board) if (!d.item && d.v < room.drawn - INK.items) room.board.delete(id);
  }

  function group(room: Room<L>, me: Member<L>, word: Word, now: number) {
    const others = Array.from(room.members.values()).filter((m) => m !== me);
    const go = (to: number) => {
      const from = me.group;
      if (from === to) return;
      Object.assign(me, { group: to, shut: false, version: ++room.version });
      settle(room, from);
    };
    if (word.kind === "ring") {
      const who = others.find((m) => m.id === word.n?.[0]);
      if (who && !me.group) go(room.version + 1);
      if (who) room.rings.set(`${me.group} ${who.id}`, now);
      word.n = who ? [who.id, me.group] : [];
    } else if (word.kind === "join") {
      const rang = room.rings.get(`${word.of} ${me.id}`) ?? -Infinity;
      if (now - rang < RINGS && others.some((m) => m.group === word.of)) {
        go(word.of!);
        settle(room, word.of!);
      }
    } else if (word.kind === "quit") go(0);
  }

  const all = {
    /** Hears of every room in which something has changed, and whether somebody said something. */
    changed: undefined as ((id: string, said: boolean) => void) | undefined,
    get size() {
      return rooms.size;
    },
    /** One round: takes what a client says and gives what is new. A number is the HTTP status of a refusal. */
    hello(id: string, from: unknown, now: number, who?: string): Reply<L> | number {
      const no = all.hear(id, from, now, who);
      if (no) return no;
      const said = from as Hello;
      const room = rooms.get(id)!;
      return tell(room, room.members.get(said.key)!, said.key, said, now);
    },
    /** What is new for somebody with an open line, if anything is. */
    news(id: string, key: string, heard: Pick<Hello, "seen" | "version" | "board">, now: number, known: Map<number, number>): Reply<L> | undefined {
      const room = rooms.get(id);
      const me = room?.members.get(key);
      if (!room || !me) return;
      const reply = tell(room, me, key, heard, now, known);
      return reply.guests || reply.states.length || reply.said.length || reply.board ? reply : undefined;
    },
    /** Takes what a client says, from the address `who`. Gives the HTTP status of a refusal. */
    hear(id: string, from: unknown, now: number, who?: string): number | undefined {
      if (!ROOM.test(id) || !isRecord(from)) return 400;
      const { key, at, state, seen, version, profile, words = [], draw: ink, board } = from;
      if (typeof key !== "string" || !ROOM.test(key) || !isNumbers(state, 16, 1e13) || !isCount(seen) || !isCount(version) || !(board === undefined || isCount(board)) || !Array.isArray(words) || words.length > 4) return 400;
      const news = words.map(readWord);
      if (news.includes(undefined)) return 400;
      sweep(now);

      let room = rooms.get(id);
      if (!room?.members.has(key)) {
        if (!isRecord(profile)) return 409; // it slept too long: say who you are again
        const no = refuse?.(from.code, who);
        if (no) return no;
      }
      if (!room) {
        if (rooms.size >= ROOMS || greedy(who)) return 503;
        // Numbers from the clock: a room that starts again never uses the ones its people have already seen
        rooms.set(id, (room = { members: new Map(), said: [], seq: now, version: now, last: now, born: now, who, rings: new Map(), board: new Map(), drawn: now }));
      }
      let me = room.members.get(key);
      if (!me) {
        if (room.members.size >= FULL) return 429;
        if (greedy(who)) return 503;
        const taken = new Set(Array.from(room.members.values(), (m) => m.id));
        let free = 1;
        while (taken.has(free)) free++;
        room.members.set(key, (me = { id: free, name: "", look: readLook(undefined), shy: false, group: 0, at: now, state, when: now, version: 0, who }));
        for (const ring of room.rings.keys()) if (ring.endsWith(` ${free}`)) room.rings.delete(ring); // that was somebody else
      }
      if (isRecord(profile)) {
        const next = { name: cleanName(profile.name) || "Student", look: readLook(profile.look), shy: profile.shy === true };
        // Who had no connection for a moment says it again
        if (!me.version || JSON.stringify(next) !== JSON.stringify({ name: me.name, look: me.look, shy: me.shy })) Object.assign(me, next, { version: ++room.version });
      }
      Object.assign(me, { at: now, state, when: typeof at === "number" && at > now - 1000 && at < now ? Math.round(at) : now });
      room.last = now;
      room.said = room.said.filter((s) => now - s.at < FRESH).slice(-8 * FULL);
      for (const word of news) group(room, me, word!, now);
      for (const word of news) room.said.push({ ...word!, seq: ++room.seq, by: me.id, at: now });
      if (isRecord(ink)) draw(room, key, ink);
      all.changed?.(id, news.length > 0);
    },
    /** Who may hear somebody now: their group, or else whoever is near them. `from` is who talks. */
    ears(id: string, key: string): { from: number; keys: string[] } {
      const room = rooms.get(id);
      const me = room?.members.get(key);
      if (!room || !me || me.shut || !inVoice(me)) return { from: 0, keys: [] };
      const people = Array.from(room.members);
      const alone = (m: Member<L>) => !m.group || !people.some(([, o]) => o !== m && o.group === m.group); // in a group of one you are just here
      const near = alone(me);
      const hears = (m: Member<L>) => m !== me && inVoice(m) && (near ? alone(m) && loudness(ear(me.state), ear(m.state)) > 0 : m.group === me.group);
      return { from: me.id, keys: people.filter(([, m]) => hears(m)).map(([key]) => key) };
    },
    /** How many of them are in voice chat. */
    voices: (id: string, now: number) => Array.from(rooms.get(id)?.members.values() ?? []).filter((m) => now - m.at <= AWAY && inVoice(m)).length,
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
