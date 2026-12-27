// Your end of a room with friends (see meet.ts for the other end). Tells them where you are many times a second, and hears where they are:
// over an open line, or by asking again and again where a network doesn't let that through.
import type { Item, News } from "./board/items";
import { EMOTES } from "./emotes";
import { schoolCode } from "./code";
import { lineTo, SERVER } from "./file";
import type { Pose } from "./kit";
import { type Guest, IN_VOICE, type Profile, type Reply, type Said, type Word } from "./meet";
import type { Look } from "./people";

export type Friend = Guest<Look>;
export type Friends = ReturnType<typeof createFriends>;
/** "off" is no connection: then you are on your own. */
export type Line = "joining" | "on" | "full" | "off";

/** Sent by their number, so new ones go at the end. */
const POSES: Pose[] = ["Stand", "Sofa", "Beanbag", "Desk", "Walk", "Run", "Jump", "Dive", "Pile", "PileBack", "Under", "Cheer", "Cart", "Point", ...EMOTES];
/** Bits of what somebody is up to. `away` is not to be seen, on a ride for example. */
export const DOING = { hand: 1, wave: 2, talking: 4, muted: 8, busy: 16, away: 32, voice: IN_VOICE } as const;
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
const LINE = { slow: 1200, still: 500, quick: 25, duo: 20, sudden: 16, awake: 45, dead: 4000 }; // the same over an open line, while you stand still, for what nobody could guess, to keep Wi-Fi from dozing, and when it must be broken
const linePace = (people: number) => Math.max(LINE.quick, people * 4);
/** The more people there are, the less often each of them asks: all together they never make more than a hundred rounds a second. */
export const pace = (people: number) => (people < 2 ? SLOW : Math.max(QUICK, people * 10));
/** The last few moments of somebody, and how far in the past you see them, so that they move smoothly: now, and where that is going. In ms. */
type Heard = { line: { at: number; moment: Moment }[]; behind: number; wanted: number; looked: number; /** How far they must have got since: x, z and turn. */ lead: [number, number, number]; /** Where you saw them last. */ shown?: { x: number; z: number } };
const ON_FOOT: Pose[] = ["Stand", "Walk", "Run", "Jump"]; // where they will be is easy to guess
const GUESS = 250; // ms, no further ahead than that
function between(a: Heard["line"][0], b: Heard["line"][0], at: number): Moment {
  const k = (at - a.at) / (b.at - a.at);
  const mix = (key: "x" | "z" | "y" | "sway" | "speed") => a.moment[key] + (b.moment[key] - a.moment[key]) * k;
  return { ...(k < 0.5 ? a : b).moment, x: mix("x"), z: mix("z"), y: mix("y"), sway: mix("sway"), speed: mix("speed"), turn: a.moment.turn + angle(a.moment.turn, b.moment.turn) * k };
}
const angle = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function createFriends(room: string, profile: Profile<Look>, tell: { guests: (guests: Friend[]) => void; said: (said: Said) => void; line: (line: Line) => void; board?: (news: News) => void }) {
  const key = crypto.randomUUID();
  const from = `${SERVER}/api/friends?room=${encodeURIComponent(room)}`;
  const heard = new Map<number, Heard>();
  let guests: Friend[] = [];
  let [you, group, seen, version, line]: [number, number, number, number, Line] = [0, 0, 0, 0, "joining"];
  let news: Profile<Look> | undefined = profile; // what the others don't know yet
  let words: Word[] = [];
  const draws = new Map<string, Item | undefined>(); // what is new on the whiteboard, and what is gone
  let sure = new Map<string, { item?: Item; at: number }>(); // what we said of it lately, in case it gets lost
  let board = 0; // which of it we know
  let [within, quit] = [0, 0]; // the group you talk in with others, and the one you left yourself
  let ahead: number | undefined; // the server's clock minus ours
  let timer: ReturnType<typeof setTimeout> | undefined;
  let busy = false;
  let over = false;
  let failed = 0;
  // The open line
  let socket: WebSocket | undefined;
  let [trying, retry, tries] = [false, 0, 0];
  let got = 0; // how much has come over it: the server hears that every second, and leaves out voices when a slow network can't keep up
  const unheard: Word[] = []; // what you said on it and haven't heard back
  let [asked, unanswered, ping]: [number, number | undefined, number | undefined] = [0, undefined, undefined];

  const now = () => performance.now() + (ahead ?? 0);
  function setLine(next: Line) {
    if (next !== line) tell.line((line = next));
  }

  /** Some of what is new on the whiteboard: not so much at once that voices have to wait. */
  function ink() {
    const [now, put, off] = [performance.now(), [] as Item[], [] as string[]];
    let much = 0;
    for (const [id, item] of draws) {
      much += item ? item.points.length * 5 + (item.text?.length ?? 0) * 3 + 120 : 20; // letters, about
      if (much > 20_000 && put.length + off.length) break;
      draws.delete(id);
      sure.delete(id); // the newest goes last
      sure.set(id, { item, at: now });
      if (item) put.push(item);
      else off.push(id);
    }
    return put.length || off.length ? { put, off } : undefined;
  }
  /** The last things we said may not have come through: once more. */
  function redo() {
    for (const [id, { item, at }] of sure) if (performance.now() - at < 9000 && !draws.has(id)) draws.set(id, item);
    sure = new Map();
  }

  const hello = (saying: Word[], telling?: Profile<Look>) => ({ key, board, draw: ink(), at: ahead && Math.round(now()), state: pack(friends.mine), seen, version, profile: telling, code: telling && schoolCode(), words: saying.length ? saying : undefined });

  /** Opens a line. Until it is there, and when it breaks, we ask. */
  function connect() {
    if (socket || trying || performance.now() < retry || typeof location === "undefined") return;
    trying = true;
    const next = new WebSocket(lineTo(room));
    const drop = () => {
      next.onopen = next.onmessage = next.onclose = null;
      next.close();
      const was = socket === next;
      if (was) socket = undefined;
      trying = false;
      retry = performance.now() + Math.min(60_000, 1000 * 2 ** tries++);
      unanswered = ping = undefined;
      redo();
      news = profile;
      if (was) void round();
    };
    next.binaryType = "arraybuffer";
    next.onclose = drop;
    next.onopen = () => {
      if (over) return next.close();
      clearTimeout(timer);
      got = 0;
      socket = next;
      send(drop);
    };
    next.onmessage = ({ data }) => {
      if (over) return;
      got += data instanceof ArrayBuffer ? data.byteLength : data.length;
      if (data instanceof ArrayBuffer) return friends.onVoice?.(data);
      const reply: Partial<Reply<Look>> & { pong?: number; again?: boolean } = JSON.parse(data);
      if (reply.pong !== undefined) {
        tries = 0;
        unanswered = undefined;
        const took = performance.now() - reply.pong;
        ping = ping === undefined ? took : ping + (took - ping) * 0.2;
        return clock(reply.now!, reply.pong);
      }
      if (reply.again) {
        news = profile; // it has forgotten us
        version = board = 0;
        return send(drop);
      }
      take(reply as Reply<Look>);
    };
  }

  let again = () => {};
  let [told, toldAt, sentAt, stirred] = ["", 0, 0, 0]; // where you were the last time, when that was and when you sent anything, and when a friend last moved
  let toldMoment = unpack([]);
  function send(drop: () => void) {
    clearTimeout(timer);
    if (over || !socket) return;
    again = () => send(drop);
    const at = performance.now();
    if (unanswered && at - unanswered > LINE.dead) return drop(); // another network, or none: it can take minutes to say so by itself
    // On a slow line only the newest place counts: it waits until the last ones are through
    const state = String(pack(friends.mine));
    const same = state === told && at - toldAt < LINE.still;
    const people = guests.length + 1;
    const every = friends.quick ? LINE.duo : people < 2 ? LINE.slow : linePace(people);
    const { mine } = friends;
    // Your friends see you go on the way you went: a start, a stop and a turn can't wait
    const sudden = people > 1 && (mine.pose !== toldMoment.pose || Math.abs(mine.speed - toldMoment.speed) > 0.4 || Math.abs(angle(mine.turn, toldMoment.turn)) > 0.3);
    for (const [id, { at: then }] of sure) {
      if (at - then < 9000) break; // the oldest come first
      sure.delete(id);
    }
    if (words.length || news || (draws.size && socket.bufferedAmount < 1000) || (!same && socket.bufferedAmount < 1000 && at - toldAt >= (sudden ? LINE.sudden : every - 2))) {
      [told, toldAt, sentAt, toldMoment] = [state, at, at, { ...mine }];
      const [saying, telling] = [words.splice(0, 4), news];
      unheard.push(...saying);
      news = undefined;
      const asks = at - asked > 1000;
      if (asks) {
        asked = at;
        unanswered ??= at;
      }
      socket.send(JSON.stringify({ ...hello(saying, telling), ping: asks ? at : undefined, got: asks ? got : undefined }));
    } else if (at - sentAt > LINE.awake && at - stirred < 2000) {
      sentAt = at;
      socket.send("");
    }
    timer = setTimeout(again, words.length ? 0 : people < 2 ? every : Math.max(1, Math.min(8, toldAt + every - at)));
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
      if (answer.status === 401) return location.reload(); // there is a new school code, and the lobby asks for it
      if (!answer.ok) {
        if (answer.status !== 409) throw new Error(answer.status === 429 ? "full" : answer.status === 400 ? "refused" : "off");
        words = [...saying, ...words];
        news = profile;
        redo();
        board = 0;
      } else {
        const reply: Reply<Look> = await answer.json();
        clock(reply.now, sent);
        if (reply.version >= version || !socket) take(reply); // or the line has told us something newer already
        if (!socket) words = [...unheard.splice(0), ...words]; // got lost with the line
        sure.clear();
        failed = 0;
        setLine("on");
        connect();
      }
    } catch (error) {
      if (over) return;
      news ??= telling ?? profile;
      const why = error instanceof Error ? error.message : "";
      if (why === "refused") sure.clear(); // it would be refused again, and nothing else would ever get through
      else redo();
      failed++;
      if (failed > 2 || line === "joining") {
        setLine(why === "full" ? "full" : "off");
        version = board = 0; // so you hear about all of them again
        if (guests.length) tell.guests((guests = []));
        alone(saying);
      } else if (why !== "refused") words = [...saying, ...words];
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
    const moved = group !== reply.group;
    group = reply.group;
    if (reply.guests) {
      const [here, news] = [new Set(reply.states.map(([id]) => id)), new Set(reply.guests.map((g) => g.id))];
      guests = [...guests.filter((g) => here.has(g.id) && !news.has(g.id)), ...reply.guests].sort((a, b) => a.id - b.id);
      for (const id of heard.keys()) if (!here.has(id)) heard.delete(id);
      tell.guests(guests);
    } else if (moved) tell.guests(guests);
    // Your group is over and you didn't leave it: what you say now was only for them
    const party = group && guests.some((g) => g.group === group) ? group : 0;
    const alone = within && !party && within !== quit;
    within = party;
    if (group !== quit) quit = 0;
    if (alone) {
      friends.onAlone?.();
      // Nobody hears you until you are out of it too, and that waits for the last of your voice: it goes another way, and could come after this
      setTimeout(() => group && !within && !over && friends.say({ kind: "quit" }), 400);
    }
    for (const [id, ago, state] of reply.states) {
      const at = reply.now - ago;
      const friend = heard.get(id) ?? { line: [], behind: 0, wanted: 0, looked: got, lead: [0, 0, 0] };
      heard.set(id, friend);
      const last = friend.line.at(-1);
      if (last && last.at >= at) continue;
      const [every, moment] = [linePace(guests.length + 1), unpack(state)];
      if (moment.speed) stirred = got;
      // They stood still, which nobody tells again and again, and have just started to move
      const rested = socket && last && at - last.at > 2.5 * every && !last.moment.speed;
      if (rested) friend.line.push({ at: at - every, moment: { ...last.moment, ...(Math.hypot(moment.x - last.moment.x, moment.z - last.moment.z) > 1 && { x: moment.x, z: moment.z }) } });
      friend.line.push({ at, moment });
      if (friend.line.length > 12) friend.line.shift();
      // Late enough that the next one is nearly always there already
      const wanted = Math.max(30, Math.min(700, now() - at + Math.min(400, rested ? every : last ? at - last.at : pace(guests.length + 1)) + (socket ? 5 : 40)));
      friend.wanted += (wanted - friend.wanted) * (wanted > friend.wanted ? 1 : 0.07);
      friend.behind ||= wanted;
    }
    if (reply.board) {
      const { put, off, ...rest } = reply.board;
      board = rest.v;
      for (const id of [...put.map((item) => item.id), ...off]) sure.delete(id); // somebody changed it after you
      // What we haven't told yet is newer
      tell.board?.({ ...rest, put: [...put.filter(({ id }) => !draws.has(id)), ...(rest.all ? [...draws.values()].filter((item) => item !== undefined) : [])], off: off.filter((id) => !draws.has(id)) });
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
  /** Without a connection you hear yourself, so what you can do alone still works. */
  function alone(saying: Word[]) {
    for (const word of saying) tell.said({ ...word, seq: ++count, by: you, at: now() });
  }

  /** Moves what we know of somebody, which is a bit old, on to where they must be by now. When they do something else, it eases over to that. */
  function guess(friend: Heard, seen: Moment, since: number): Moment {
    const [before, last] = friend.line.slice(-2);
    const { moment } = last ?? before;
    let to = [0, 0, 0];
    const onFoot = ON_FOOT.includes(moment.pose) && ON_FOOT.includes(seen.pose) && !moment.race;
    if (onFoot && last) {
      const [took, on] = [last.at - before.at, Math.max(0, Math.min(GUESS, now() - last.at))];
      // The way they really went, as somebody can walk against a wall, but never faster than they walk: news that comes in a heap has odd times
      const went = [moment.x - before.moment.x, moment.z - before.moment.z];
      const k = Math.min(on / took, (moment.speed * on) / 1000 / Math.max(0.001, Math.hypot(went[0], went[1])));
      const way = before.moment.speed && took < 200 ? [went[0] * k, went[1] * k] : [Math.sin(moment.turn) * moment.speed * (on / 1000), Math.cos(moment.turn) * moment.speed * (on / 1000)];
      to = [moment.x + way[0] - seen.x, moment.z + way[1] - seen.z, angle(seen.turn, moment.turn)];
      if (Math.hypot(to[0], to[1]) > 5) to = friend.lead = [0, 0, 0]; // went somewhere else at once
    }
    const ease = 1 - Math.exp(-since / 45);
    friend.lead = friend.lead.map((v, i) => v + (to[i] - v) * ease) as Heard["lead"];
    const [x, z, turn] = friend.lead;
    if (!onFoot && Math.abs(x) + Math.abs(z) + Math.abs(turn) < 0.01) return seen;
    const next = { ...seen, ...(onFoot && { pose: moment.pose, speed: moment.speed, doing: moment.doing }), x: seen.x + x, z: seen.z + z, turn: seen.turn + turn };
    // A guess that went too far waits for them: nobody slides backwards while they walk
    const [ex, ez] = [Math.sin(moment.turn), Math.cos(moment.turn)];
    const back = onFoot && moment.speed && friend.shown ? (next.x - friend.shown.x) * ex + (next.z - friend.shown.z) * ez : 0;
    if (back < 0 && back > -2) [next.x, next.z] = [next.x - back * ex, next.z - back * ez];
    friend.shown = next;
    return next;
  }

  const friends = {
    /** Where you are. Keep it up to date. */
    mine: unpack([]),
    /** Tell it as often as you can: somebody plays against you. */
    quick: false,
    /** Yours alone: whoever has it is you. */
    key,
    get you() {
      return you;
    },
    /** The group you talk in, 0 is none. */
    get group() {
      return group;
    },
    /** Whether the line is open. Voices need it. */
    get live() {
      return Boolean(socket);
    },
    /** Hears voices: who it is, in the first byte, and then the packet. */
    onVoice: undefined as ((data: ArrayBuffer) => void) | undefined,
    /** The others in your group are gone. Switch the microphone off: from now on anybody near you could hear it. */
    onAlone: undefined as (() => void) | undefined,
    /** Sends a packet of your voice, unless the line can't keep up. */
    speak(packet: Uint8Array<ArrayBuffer>) {
      // Without a version the server doesn't know you yet, and you don't know whether your group is still there
      if (socket && version && guests.length && socket.bufferedAmount < 1500) socket.send(packet);
    },
    get guests() {
      return guests;
    },
    /** The server's time in ms: the same for everybody. */
    now,
    say(word: Word) {
      if (word.kind === "quit") quit = group;
      if (line === "off" || line === "full") return alone([word]);
      words.push(word);
      if (socket) again();
      else if (!busy) void round();
    },
    /** How long a message takes there and back, in ms. Only over an open line. */
    get ping() {
      return ping;
    },
    room,
    /** What is new on the whiteboard, or without an item what is gone. */
    draw(id: string, item?: Item) {
      draws.delete(id); // the newest goes last
      draws.set(id, item);
      if (socket && guests.length) again();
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
      const far = b && Math.hypot(b.moment.x - a.moment.x, b.moment.z - a.moment.z) > 5;
      return guess(friend, i < 0 || !b || far ? a.moment : between(a, b, at), since);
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
