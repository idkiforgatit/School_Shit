// Your end of a room with friends (see meet.ts for the other end). Tells them where you are many times a second, and hears where they are:
// over an open line, or by asking again and again where a network doesn't let that through.
import { EMOTES } from "./emotes";
import type { Pose } from "./kit";
import type { Guest, Profile, Reply, Said, Word } from "./meet";
import type { Look } from "./people";

export type Friend = Guest<Look>;
export type Friends = ReturnType<typeof createFriends>;
/** "off" is no connection: then you play with the computer's friends. */
export type Line = "joining" | "on" | "full" | "off";

/** Sent by their number, so new ones go at the end. */
const POSES: Pose[] = ["Stand", "Sofa", "Beanbag", "Desk", "Walk", "Run", "Jump", "Dive", "Pile", "PileBack", "Under", "Cheer", "Cart", "Point", ...EMOTES];
/** Bits of what somebody is up to. `away` is not to be seen, on a ride for example. */
export const DOING = { hand: 1, wave: 2, talking: 4, muted: 8, busy: 16, away: 32 } as const;
/** Above those is what they have in their hand, a number below 64 (see kitchen.ts), and how many bites are gone, below 8. */
export const carry = (what: number, bites: number) => what * 64 + bites * 4096;
export const carried = (doing: number) => ({ what: (doing >> 6) & 63, bites: (doing >> 12) & 7 });

/** Where somebody is and what they do. `race` is the race they ride in: how far along it, on which track and how fast. */
export type Moment = { x: number; z: number; turn: number; y: number; sway: number; speed: number; pose: Pose; doing: number; race: number; far: number; side: number; fast: number; /** In a game for two instead of those: your plane or mallet, see match.ts. */ more: number[] };
const short = (v: number) => Math.round(v * 100) / 100;
const pack = (m: Moment) => [m.x, m.z, m.turn, m.y, m.sway, m.speed, POSES.indexOf(m.pose), m.doing, ...(m.race ? [m.race, ...(m.more.length ? m.more : [m.far, m.side, m.fast])] : [])].map(short);
function unpack(s: number[]): Moment {
  const [x = 0, z = 0, turn = 0, y = 0, sway = 0, speed = 0, pose = 0, doing = 0, race = 0, far = 0, side = 1, fast = 0] = s;
  return { x, z, turn, y, sway, speed, pose: POSES[pose] ?? "Stand", doing, race, far, side, fast, more: s.slice(9) };
}

const QUICK = 90; // ms between two rounds with friends here
const SLOW = 1200; // and alone
const DUO = 45; // and in a game for two
const LINE = { slow: 1200, quick: 50, duo: 30, dead: 4000 }; // the same over an open line, and when it must be broken
/** The more people there are, the less often each of them asks: all together they never make more than a hundred rounds a second. */
export const pace = (people: number) => (people < 2 ? SLOW : Math.max(QUICK, people * 10));
/** The last few moments of somebody, and how far in the past you see them, so that they move smoothly: now, and where that is going. In ms. */
type Heard = { line: { at: number; moment: Moment }[]; behind: number; wanted: number; looked: number };

export function createFriends(room: string, profile: Profile<Look>, tell: { guests: (guests: Friend[]) => void; said: (said: Said) => void; line: (line: Line) => void }) {
  const key = crypto.randomUUID();
  const from = `/api/friends?room=${encodeURIComponent(room)}`;
  const heard = new Map<number, Heard>();
  let guests: Friend[] = [];
  let [you, seen, version, line]: [number, number, number, Line] = [0, 0, 0, "joining"];
  let news: Profile<Look> | undefined = profile; // what the others don't know yet
  let words: Word[] = [];
  let ahead: number | undefined; // the server's clock minus ours
  let timer: ReturnType<typeof setTimeout> | undefined;
  let busy = false;
  let over = false;
  let failed = 0;
  // The open line
  let socket: WebSocket | undefined;
  let [trying, retry, tries] = [false, 0, 0];
  const unheard: Word[] = []; // what you said on it and haven't heard back
  let [asked, unanswered, ping]: [number, number | undefined, number | undefined] = [0, undefined, undefined];

  const now = () => performance.now() + (ahead ?? 0);
  function setLine(next: Line) {
    if (next !== line) tell.line((line = next));
  }

  const hello = (saying: Word[], telling?: Profile<Look>) => ({ key, at: ahead && Math.round(now()), state: pack(friends.mine), seen, version, profile: telling, words: saying.length ? saying : undefined });

  /** Opens a line. Until it is there, and when it breaks, we ask. */
  function connect() {
    if (socket || trying || performance.now() < retry || typeof location === "undefined") return;
    trying = true;
    const next = new WebSocket(`${location.origin.replace(/^http/, "ws")}/api/friends/live?room=${encodeURIComponent(room)}`);
    const drop = () => {
      next.onopen = next.onmessage = next.onclose = null;
      next.close();
      const was = socket === next;
      if (was) socket = undefined;
      trying = false;
      retry = performance.now() + Math.min(60_000, 1000 * 2 ** tries++);
      unanswered = ping = undefined;
      news = profile;
      if (was) void round();
    };
    next.onclose = drop;
    next.onopen = () => {
      if (over) return next.close();
      clearTimeout(timer);
      socket = next;
      send(drop);
    };
    next.onmessage = ({ data }) => {
      if (over) return;
      const got: Partial<Reply<Look>> & { pong?: number; again?: boolean } = JSON.parse(data);
      if (got.pong !== undefined) {
        tries = 0;
        unanswered = undefined;
        const took = performance.now() - got.pong;
        ping = ping === undefined ? took : ping + (took - ping) * 0.2;
        return clock(got.now!, got.pong);
      }
      if (got.again) {
        news = profile; // it has forgotten us
        version = 0;
        return send(drop);
      }
      take(got as Reply<Look>);
    };
  }

  let again = () => {};
  function send(drop: () => void) {
    clearTimeout(timer);
    if (over || !socket) return;
    again = () => send(drop);
    const at = performance.now();
    if (unanswered && at - unanswered > LINE.dead) return drop(); // another network, or none: it can take minutes to say so by itself
    // On a slow line only the newest place counts: it waits until the last ones are through
    if (socket.bufferedAmount < 1000 || words.length || news) {
      const [saying, telling] = [words.splice(0, 4), news];
      unheard.push(...saying);
      news = undefined;
      const asks = at - asked > 1000;
      if (asks) {
        asked = at;
        unanswered ??= at;
      }
      socket.send(JSON.stringify({ ...hello(saying, telling), ping: asks ? at : undefined }));
    }
    const people = guests.length + 1;
    timer = setTimeout(again, words.length ? 0 : friends.quick ? LINE.duo : people < 2 ? LINE.slow : Math.max(LINE.quick, people * 5));
  }

  async function round() {
    clearTimeout(timer);
    if (busy || over || socket) return;
    busy = true;
    const [sent, saying, telling] = [performance.now(), unheard.length ? [] : words.splice(0, 4), news];
    news = undefined;
    try {
      const answer = await fetch(from, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(hello(saying, telling)),
        signal: AbortSignal.timeout(8000),
      });
      if (over) return;
      if (!answer.ok) {
        words = [...saying, ...words];
        news = profile;
        if (answer.status !== 409) throw new Error(answer.status === 429 ? "full" : "off");
      } else {
        const reply: Reply<Look> = await answer.json();
        clock(reply.now, sent);
        if (reply.version >= version || !socket) take(reply); // or the line has told us something newer already
        words = [...unheard.splice(0), ...words]; // got lost with the line
        failed = 0;
        setLine("on");
        connect();
      }
    } catch (error) {
      if (over) return;
      news ??= telling ?? profile;
      failed++;
      if (failed > 2 || line === "joining") {
        setLine(error instanceof Error && error.message === "full" ? "full" : "off");
        version = 0; // so you hear about all of them again
        if (guests.length) tell.guests((guests = []));
        alone(saying);
      } else words = [...saying, ...words];
    } finally {
      busy = false;
      if (!over && !socket) timer = setTimeout(round, failed ? Math.min(10_000, 500 * 2 ** failed) : words.length ? 0 : Math.max(20, (friends.quick ? DUO : pace(guests.length + 1)) - (performance.now() - sent)));
    }
  }

  /** The server's time, in an answer to what was sent then. */
  function clock(time: number, sent: number) {
    const got = performance.now();
    // The quicker the answer, the better it tells the time
    const guess = time - (sent + got) / 2;
    // A phone's clock can stand still while it sleeps: what can't be the delay is a jump
    const jumped = ahead !== undefined && Math.abs(guess - ahead) > (got - sent) / 2 + 100;
    ahead = ahead === undefined || jumped ? guess : ahead + (guess - ahead) * Math.min(0.3, 12 / Math.max(12, got - sent));
  }

  function take(reply: Reply<Look>) {
    const got = performance.now();
    you = reply.you;
    version = reply.version;
    if (reply.guests) {
      const [here, news] = [new Set(reply.states.map(([id]) => id)), new Set(reply.guests.map((g) => g.id))];
      guests = [...guests.filter((g) => here.has(g.id) && !news.has(g.id)), ...reply.guests].sort((a, b) => a.id - b.id);
      for (const id of heard.keys()) if (!here.has(id)) heard.delete(id);
      tell.guests(guests);
    }
    for (const [id, ago, state] of reply.states) {
      const at = reply.now - ago;
      const friend = heard.get(id) ?? { line: [], behind: 0, wanted: 0, looked: got };
      heard.set(id, friend);
      const last = friend.line.at(-1);
      if (last && last.at >= at) continue;
      friend.line.push({ at, moment: unpack(state) });
      if (friend.line.length > 12) friend.line.shift();
      // Late enough that the next one is nearly always there already
      const wanted = Math.max(60, Math.min(700, now() - at + Math.min(400, last ? at - last.at : pace(guests.length + 1)) + (socket ? 15 : 40)));
      friend.wanted += (wanted - friend.wanted) * (wanted > friend.wanted ? 1 : 0.07);
      friend.behind ||= wanted;
    }
    seen = Math.min(seen, reply.seq); // the room is a new one
    for (const said of reply.said)
      if (said.seq > seen) {
        seen = said.seq;
        if (said.by === you) unheard.shift();
        tell.said(said);
      }
  }

  let count = 1e9; // numbers for what you say while there is nobody to number it
  /** Without a connection you hear yourself, so everything works with the computer's friends. */
  function alone(saying: Word[]) {
    for (const word of saying) tell.said({ ...word, seq: ++count, by: you, at: now() });
  }

  const friends = {
    /** Where you are. Keep it up to date. */
    mine: unpack([]),
    /** Tell it as often as you can: somebody plays against you. */
    quick: false,
    get you() {
      return you;
    },
    get guests() {
      return guests;
    },
    /** The server's time in ms: the same for everybody. */
    now,
    say(word: Word) {
      if (line === "off" || line === "full") return alone([word]);
      words.push(word);
      if (socket) again();
      else if (!busy) void round();
    },
    /** How long a message takes there and back, in ms. Only over an open line. */
    get ping() {
      return ping;
    },
    introduce(next: Profile<Look>) {
      profile = news = next;
    },
    /** Where a friend is, a moment ago. */
    see(id: number): Moment | undefined {
      const friend = heard.get(id);
      if (!friend) return;
      const { line, looked, behind, wanted } = friend;
      friend.looked = performance.now();
      // Time never stands still for them: it only goes a bit slower or faster until it is right
      const since = friend.looked - looked;
      friend.behind = behind + Math.max(-0.1 * since, Math.min(0.25 * since, wanted - behind));
      const at = now() - friend.behind;
      const i = line.findLastIndex((s) => s.at <= at);
      const [a, b] = [line[Math.max(0, i)], line[i + 1]];
      if (i < 0 || !b || Math.hypot(b.moment.x - a.moment.x, b.moment.z - a.moment.z) > 5) return a.moment;
      const k = (at - a.at) / (b.at - a.at);
      const mix = (key: "x" | "z" | "y" | "sway" | "speed") => a.moment[key] + (b.moment[key] - a.moment[key]) * k;
      const round = Math.atan2(Math.sin(b.moment.turn - a.moment.turn), Math.cos(b.moment.turn - a.moment.turn));
      return { ...(k < 0.5 ? a : b).moment, x: mix("x"), z: mix("z"), y: mix("y"), sway: mix("sway"), speed: mix("speed"), turn: a.moment.turn + round * k };
    },
    /** The last that was heard of a friend, and how long ago in seconds: to guess where they are now. */
    last(id: number) {
      const last = heard.get(id)?.line.at(-1);
      return last && { ...last.moment, ago: Math.max(0, now() - last.at) / 1000 };
    },
    leave() {
      if (over) return;
      over = true;
      clearTimeout(timer);
      navigator.sendBeacon(from, JSON.stringify({ bye: key }));
      socket?.close();
    },
  };
  void round();
  return friends;
}
