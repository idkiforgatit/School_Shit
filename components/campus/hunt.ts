// The hunt, without any 3D. Blot has eaten the lights and looks for you. Right at the first try burns a light out of it: bring that to a dark lamp.
// In a locker it didn't see you get into you have time and two tries, else one try, and in the open little time too. Six lamps win, three hearts lose.
import type { Place } from "./kit";
import type { Question } from "./questions";
import { route, type Solid, type Spot2, walk } from "./walk";

/** lurk: looking for you. chase: it sees you. seek: it just lost or heard you. ask: it has you and waits for an answer. bite: you were wrong. flee: a right answer burned it. gone: a puddle, away. */
export type Mode = "lurk" | "chase" | "seek" | "ask" | "bite" | "flee" | "gone";
export type Asking = {
  question: Question;
  where: "locker" | "open";
  /** seconds */
  left: number;
  of: number;
  /** options that were wrong */
  out: number[];
  /** how many you have left, this one included: 2 only in a locker it didn't know you were in */
  tries: number;
};
export type News =
  | { kind: "seen" } | { kind: "lost" }
  | { kind: "ask"; question: Question }
  | { kind: "wrong"; question: Question; hint?: string } // in a locker: one more try. No hint: you were too late
  | { kind: "hurt"; question: Question; hint?: string } // no hint: you were too late. A heart is gone
  | { kind: "right"; question: Question; /** burned a light out of it */ light: boolean }
  | { kind: "picked" } | { kind: "dropped" }
  | { kind: "lamp"; lamp: number }
  | { kind: "over"; won: boolean };
export type Hunt = ReturnType<typeof createHunt>;

export const HEARTS = 3;
const RUN = 3.9; // how fast you are (walker.ts)
const DOOR = 0.98; // from the middle of a locker to where it stands, 0.75 m in front of the door
const ARM = 0.9; // how near it comes in the open
const AWAY = 7.5; // it never comes up nearer than this
const WIDE = 0.24; // half of it, like you: where you fit in, it can follow
const NOWHERE: Spot2 = { x: 1e9, z: 1e9 };

const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const far = (a: Spot2, b: Spot2) => Math.hypot(a.x - b.x, a.z - b.z);

/** Whether one of the boxes, each `grow` metres bigger, is on the straight line from a to b. */
export function between(a: Spot2, b: Spot2, boxes: Solid[], grow = 0) {
  const dx = b.x - a.x || 1e-9;
  const dz = b.z - a.z || 1e-9;
  return boxes.some((s) => {
    const [x0, x1] = [(s.x0 - grow - a.x) / dx, (s.x1 + grow - a.x) / dx];
    const [z0, z1] = [(s.z0 - grow - a.z) / dz, (s.z1 + grow - a.z) / dz];
    return Math.max(0, Math.min(x0, x1), Math.min(z0, z1)) < Math.min(1, Math.max(x0, x1), Math.max(z0, z1));
  });
}

export function createHunt(o: {
  next: () => Question;
  /** 0 to 1: how good Blot is. */
  skill: number;
  /** Everything one can walk into. */
  solids: Solid[];
  /** What one can't see through. */
  walls: Solid[];
  hides: Place[];
  /** On the floor below them. */
  lamps: Spot2[];
  /** The one that burns at the start. */
  lit: number;
  /** Where you are now. */
  start: Spot2;
  random?: () => number;
}) {
  const { skill, solids, walls, hides, random = Math.random } = o;
  /** In front of each locker, facing its door. */
  const doors = hides.map(({ x, z, turn }) => ({ x: x + Math.sin(turn) * DOOR, z: z + Math.cos(turn) * DOOR, turn: turn + Math.PI }));
  // While you are both indoors it doesn't go through the yard: that is four times less to search for a way
  const [west, east] = [Math.min(...walls.map((w) => w.x0)), Math.max(...walls.map((w) => w.x1))];
  const [north, south] = [Math.min(...walls.map((w) => w.z0)), Math.max(...walls.map((w) => w.z1))];
  const all = { x0: -99, x1: 99, z0: -99, z1: 99 };
  const indoors = [...solids, { ...all, x1: west }, { ...all, x0: east }, { ...all, z1: north }, { ...all, z0: south }];
  const outdoors = [...solids]; // its own list, because route() remembers for each list where there is room
  const within = ({ x, z }: Spot2) => x > west && x < east && z > north && z < south;
  const trail = (from: Spot2, to: Spot2) => route(from, to, within(from) && within(to) ? indoors : outdoors, WIDE);
  /** Where it can come up, all over the house. */
  const spots: Spot2[] = [];
  for (let x = west + 1.8; x < east; x += 3)
    for (let z = north + 1.2; z < south; z += 2.5) {
      const spot = walk({ x, z }, 0, 0, solids, WIDE);
      if (!between(spot, spot, solids, WIDE - 0.01)) spots.push(spot);
    }

  const blot = { ...spots[0], turn: 0, mode: "gone" as Mode, speed: 0, up: 0 };
  let me: Spot2 = { ...o.start };
  let news: News[] = [];
  let hearts = HEARTS;
  const lit = o.lamps.map((_, i) => i === o.lit);
  const mine: number[] = []; // the lamps you lit, in order
  let carrying = false;
  let light: Spot2 | undefined;
  let asking: Asking | undefined;
  let over: "won" | "lost" | undefined;

  let hidden: number | undefined;
  let last: number | undefined; // the locker where it asked you last: it watches that one
  let knows = false; // that you are in this one
  let inside = 0; // seconds you have been in it
  let search: number[] = []; // the wrong lockers it opens first

  let wait = 5; // seconds left of what it is doing now
  let clue: Spot2 = me; // where it thinks you are
  let unseen = 9; // seconds since it saw you
  let unheard = 9; // and since it heard you
  let hungry = 0; // seconds since it asked you
  let asks = 0;
  let away = 0; // how long it stays away after it fled
  let refuge: Spot2 = me; // where it flees to
  let belly = false; // it fled with the light and drops it where it melts
  let distant = false; // it comes back as far from you as it can

  let patience = 1.5; // the first question gets more time, and so does whoever was too slow
  let deaf = 0; // seconds in which another tap doesn't count
  const missed = new Set<string>();

  let path: Spot2[] = [];
  let goal = NOWHERE; // where the path leads
  let rested = 1; // seconds since it last looked for a way
  let stuck = 0;

  const loose = () => carrying || light !== undefined;
  /** Only one lamp is dark and you have the light for it: now it always knows where you are. */
  const final = () => loose() && mine.length === lit.length - 2;
  const free = (hide: number) => !over && !asking && blot.mode !== "bite" && hidden === undefined && hide !== last && hide in hides;
  const quick = () => Math.min(5, (asks ? 2.5 + 0.25 * mine.length + skill : 1.8) * (1 + Math.max(0, hungry - 20) / 50));
  const face = (turn: number, delta: number) => void (blot.turn += wrap(turn - blot.turn) * Math.min(1, delta * 8));
  const facing = (to: Spot2) => Math.atan2(to.x - blot.x, to.z - blot.z);

  /** One step towards a spot. True when it is as near as it can get. */
  function go(to: Spot2, speed: number, delta: number) {
    if (!between(blot, to, solids, WIDE)) [path, goal] = [[to], to];
    else if (far(goal, to) > (path.length ? 0.7 : 0.05)) {
      if (rested > 0.5) {
        const way = trail(blot, to);
        if (!way) stuck = 9;
        [path, goal, rested] = [way ?? [], to, 0];
      }
      if (far(goal, to) > 0.7 && !path.length) return false;
    }
    blot.speed += (speed - blot.speed) * Math.min(1, delta * 5);
    const was = { x: blot.x, z: blot.z };
    for (let step = blot.speed * delta; step > 0 && path.length; ) {
      const gap = far(blot, path[0]);
      const part = Math.min(1, step / Math.max(gap, 1e-6));
      Object.assign(blot, walk(blot, (path[0].x - blot.x) * part, (path[0].z - blot.z) * part, solids));
      if (part === 1) path.shift();
      step -= gap;
    }
    const moved = far(blot, was);
    if (moved > 1e-4) face(Math.atan2(blot.x - was.x, blot.z - was.z), delta);
    if (path.length) stuck = moved < blot.speed * delta * 0.2 ? stuck + delta : 0;
    return !path.length;
  }
  function stand(delta: number) {
    blot.speed *= Math.max(0, 1 - delta * 9);
  }

  function melt(seconds: number) {
    if (belly) light = { x: blot.x, z: blot.z };
    belly = false;
    blot.mode = "gone";
    blot.speed = stuck = 0;
    wait = seconds;
  }

  /** It stays away for so many seconds at most. */
  function soon(seconds: number) {
    if (blot.mode === "gone") wait = Math.min(wait, seconds);
    away = Math.min(away, seconds);
  }

  /** How long the way between two spots is, in metres. */
  function long(from: Spot2, to: Spot2) {
    let [sum, at] = [0, from];
    const points = trail(from, to);
    for (const p of points ?? []) [sum, at] = [sum + far(at, p), p];
    return points ? sum : Infinity;
  }
  const ways = new Map<string, number>(); // from each spot to each locker, worked out when they are needed
  function way(spot: number, hide: number) {
    const key = `${spot} ${hide}`;
    if (!ways.has(key)) ways.set(key, long(spots[spot], doors[hide]));
    return ways.get(key)!;
  }
  const roomy: boolean[] = [];
  /** Not walled in by furniture, and not a corner that one only just fits into: it may drop the light there. */
  const open = (spot: number) => (roomy[spot] ??= Boolean(route(spots[spot], doors[0], solids)));
  if (open(0)) way(0, 0); // the first searches are the slow ones: do them before the hunt is on the screen
  /** Comes up again, out of your sight, and where you still get to a locker before it does. */
  function rise() {
    const near = (s: Spot2) => far(s, me) + (between(s, me, walls) ? 6 : 0);
    const [hide] = doors.map((_, i) => i).filter((i) => free(i) && !final()).sort((a, b) => near(doors[a]) - near(doors[b]));
    const yours = hide === undefined ? 0 : long(me, doors[hide]) / RUN;
    // With the light you want to get to the dark lamp nearest to you, and it knows
    const aim = loose() ? o.lamps.filter((_, i) => !lit[i]).sort((a, b) => near(a) - near(b))[0] : me;
    const all = spots.map((s, i) => ({ s, i, k: distant ? -far(s, me) : far(s, aim) * (0.5 + random()) })).filter(({ s }) => far(s, me) > AWAY && between(s, me, walls));
    let most = -Infinity;
    const known = ways.size;
    for (const { s, i } of all.sort((a, b) => a.k - b.k)) {
      if (ways.size > known + 2) return; // looks on in the next frame: all at once would be a hitch
      if (!open(i)) continue;
      const spare = hide === undefined ? 9 : way(i, hide) / quick() - yours;
      if (spare > most) {
        most = spare;
        Object.assign(blot, s);
      }
      if (most > 2.5 - 1.5 * skill) break;
    }
    if (most === -Infinity) return; // you see all of them: not now
    blot.turn = facing(me);
    blot.mode = "lurk";
    wait = most > 1 ? 0 : 3; // else it gives you a moment
    [path, goal] = [[], NOWHERE];
    clue = me;
    unseen = 9;
  }

  function ask() {
    const question = o.next();
    const where = hidden === undefined ? "open" : "locker";
    const slips = question.options.filter(({ hint }) => hint !== undefined).length;
    const tries = where === "open" || knows || slips < 2 ? 1 : 2; // with one wrong option the second try would be a gift
    const letters = question.options.reduce((sum, { text }) => sum + text.length, question.ask.length);
    const of = ((where === "open" ? 12 - 3 * skill : 22) + letters * 0.06) * patience;
    asking = { question, where, left: of, of, out: [], tries };
    blot.mode = "ask";
    deaf = 0.5; // a thumb that was on its way to something else
    hungry = 0;
    asks++;
    if (hidden !== undefined) [last, knows] = [hidden, true];
    news.push({ kind: "ask", question });
  }

  /** A spot a step or two from you, on Blot's side if there is room, with nothing between it and `from`. */
  function landing(from: Spot2 = blot): Spot2 {
    const ahead = Math.atan2(blot.x - me.x, blot.z - me.z);
    for (const out of [1.6, 1.25, 1.95])
      for (const turn of [0, 0.5, -0.5, 1, -1, 1.7, -1.7, 2.4, -2.4, 3.1]) {
        const spot = { x: me.x + Math.sin(ahead + turn) * out, z: me.z + Math.cos(ahead + turn) * out };
        if (!between(from, spot, solids, WIDE)) return spot;
      }
    return { x: from.x, z: from.z };
  }

  function right({ question, out, where, left, of }: Asking) {
    const first = !out.length;
    const pays = first && !loose();
    if (first && (missed.delete(question.id) || question.before)) hearts = Math.min(HEARTS, hearts + 1); // what you got wrong before and know now gives you a heart back
    if (left > of / 2) patience = Math.max(1, patience * 0.8);
    asking = undefined;
    distant = first && !pays;
    if (pays && where === "locker") light = landing();
    else belly = pays;
    away = final() ? 1 : pays ? Math.max(0.3, 2.8 - 2 * skill - 0.3 * mine.length) : first ? 11 - 4 * skill : 2.5;
    news.push({ kind: "right", question, light: pays });
    flee(2.4 - skill);
  }
  function flee(seconds: number) {
    blot.mode = "flee";
    wait = seconds;
    [path, goal] = [[], NOWHERE];
    const lead = (s: Spot2) => far(s, blot) - far(s, me);
    const dark = (s: Spot2) => o.lamps.some((l, i) => !lit[i] && far(l, s) < 1.5); // there you would only have to pick the light up
    const good = spots.map((s, i) => ({ s, i })).filter(({ s }) => far(s, me) > AWAY + 1 && !dark(s)).sort((a, b) => lead(a.s) - lead(b.s));
    refuge = good.find(({ i }) => open(i))?.s ?? o.start;
  }

  /** `option` is what you said, or nothing in time. */
  function wrong({ question, tries }: Asking, option?: number) {
    missed.add(question.id);
    if (option === undefined) patience = Math.min(2.5, patience * 1.6);
    const slips = question.options.flatMap(({ hint }, i) => (hint === undefined ? [] : [i]));
    if (tries > 1) {
      // Too late: it crosses one out itself, so that thinking never costs more than guessing
      const slip = option ?? slips[Math.floor(random() * slips.length)];
      const hint = question.options[slip].hint!;
      const of = (15 + hint.length * 0.06) * patience;
      asking = { question, where: "locker", left: of, of, out: [slip], tries: 1 };
      deaf = 1.2;
      news.push({ kind: "wrong", question, hint: option === undefined ? undefined : hint });
      return;
    }
    const hint = option === undefined ? undefined : question.options[option].hint;
    news.push({ kind: "hurt", question, hint });
    hearts--;
    // It eats the lamp you lit last, a strong one two of them. A light that isn't in a lamp yet counts as one
    for (let eats = (skill > 0.6 ? 2 : 1) - Number(loose()); eats > 0; eats--) {
      const lamp = mine.pop();
      if (lamp !== undefined) lit[lamp] = false;
    }
    if (carrying) {
      carrying = false;
      light = landing();
      news.push({ kind: "dropped" });
    }
    asking = hidden = undefined;
    deaf = 1.2;
    blot.mode = "bite";
    wait = 30; // you read why until you say so, and nothing moves
    if (hearts) return;
    over = "lost";
    news.push({ kind: "over", won: false });
  }

  function sees() {
    if (hidden !== undefined) return false;
    if (final()) return true;
    const gap = far(blot, me);
    const off = Math.abs(wrap(facing(me) - blot.turn));
    return (gap < 1.8 || (gap < (8 + 2 * skill) * (carrying ? 1.5 : 1) && off < (blot.mode === "chase" ? 1.9 : 1.1))) && !between(blot, me, walls);
  }

  /** Looking for you, on its feet. */
  function prowl(delta: number, pace: number) {
    hungry += delta;
    unseen = sees() ? 0 : unseen + delta;
    if (!unseen && blot.mode !== "chase") {
      blot.mode = "chase";
      news.push({ kind: "seen" });
    }
    const slow = 1.5 + 0.1 * mine.length + 0.8 * skill + (loose() ? 0.7 : 0); // the light draws it
    if (hidden !== undefined) {
      inside += delta;
      const next = knows || !search.length || inside > 8 ? hidden : search[0];
      if (!go(doors[next], knows ? quick() : slow + 1, delta)) return;
      stand(delta);
      face(doors[next].turn, delta);
      if (next === hidden) return ask();
      if ((wait += delta) < 1.8) return;
      search.shift();
      wait = 0;
      return;
    }
    if (far(blot, me) < ARM + 0.05 && !between(blot, me, walls)) return ask();
    if (blot.mode === "chase") {
      if (unseen < 0.6) clue = me; // it guesses which way you turned
      if (unseen > 1) {
        blot.mode = "seek";
        wait = 2 + 0.6 * mine.length;
        unheard = 9; // what it heard before doesn't tell it where you are now
        news.push({ kind: "lost" });
      }
      if (go(clue, quick(), delta) && !unseen && far(blot, me) < 1.8) ask(); // you sit where it can't get any nearer
      return;
    }
    unheard += delta;
    if (far(blot, me) < (pace > 2.6 ? 8 : pace > 0.5 ? 2.5 : 0)) {
      clue = me;
      unheard = 0;
      blot.mode = "seek";
      wait = 3;
    }
    if (blot.mode === "seek") {
      if (!go(clue, slow + 0.7, delta)) return;
      stand(delta);
      blot.turn += delta * 1.8; // looks round
      if ((wait -= delta) < 0) blot.mode = "lurk";
      return;
    }
    if (wait > 0) {
      wait -= delta;
      return stand(delta);
    }
    if (go(clue, slow, delta) || far(clue, me) > 4) clue = me; // it sniffs its way to you
  }

  return {
    blot: blot as Readonly<typeof blot>,
    get hearts() {
      return hearts;
    },
    lit: lit as readonly boolean[],
    get carrying() {
      return carrying;
    },
    /** Lying on the floor. */
    get light() {
      return light;
    },
    get asking() {
      return asking;
    },
    /** The locker you are in. */
    get hidden() {
      return hidden;
    },
    /** You can't move now: it has you, in the open or while you read why you were wrong. */
    get held() {
      return asking?.where === "open" || blot.mode === "bite";
    },
    get over() {
      return over;
    },
    /** Whether you may hide in this one now: not where it asked you last, not while it has you. */
    free,
    hide(hide: number) {
      if (!free(hide)) return;
      hidden = hide;
      inside = 0;
      if (blot.mode !== "gone" && blot.mode !== "flee") wait = 0;
      else if (!loose()) soon(2); // nothing left to do but wait for it
      // It saw or heard you get in. With more lamps burning it knows anyway, and a strong one sooner
      knows = blot.mode === "chase" || (blot.mode === "seek" && unheard < 1) || mine.length > Math.min(2, 4 - 4 * skill);
      // Else it opens one or two wrong ones on its way
      const detour = (i: number) => far(blot, doors[i]) + far(doors[i], doors[hide]);
      const others = hides.map((_, i) => i).filter((i) => i !== hide).sort((a, b) => detour(a) - detour(b));
      search = others.slice(0, mine.length ? 1 : 2);
    },
    /** Out of the locker, unless it asks. While you read why you were wrong: done reading. */
    leave() {
      if (blot.mode === "bite" && deaf < 0) wait = 0;
      if (!asking) hidden = undefined;
    },
    answer(option: number) {
      if (!asking || deaf > 0 || asking.out.includes(option) || !asking.question.options[option]) return;
      if (asking.question.options[option].hint === undefined) right(asking);
      else wrong(asking, option);
    },
    /** Every frame. `you` is where you are and how fast (1.8 walking, 3.9 running). Returns what happened. */
    tick(delta: number, you: Spot2 & { pace: number }): News[] {
      me = { x: you.x, z: you.z };
      rested += delta;
      deaf -= delta;
      blot.up = clamp(blot.up + (blot.mode === "gone" ? -1.4 : 1.4) * delta, 0, 1);

      if (!over && hidden === undefined && !asking && blot.mode !== "bite") {
        if (light && far(light, me) < 0.7) {
          light = undefined;
          carrying = true;
          news.push({ kind: "picked" });
        }
        const lamp = carrying ? o.lamps.findIndex((l, i) => !lit[i] && far(l, me) < 1.5 && !between(l, me, walls)) : -1;
        if (lamp >= 0) {
          carrying = false;
          lit[lamp] = true;
          mine.push(lamp);
          news.push({ kind: "lamp", lamp });
          soon(3 - 2 * skill); // that makes it angry
          if (lit.every(Boolean)) {
            over = "won";
            news.push({ kind: "over", won: true });
            if (far(blot, me) > 5) Object.assign(blot, landing(walk(me, 0, 0, solids, WIDE))); // you get to see what is left of it
            flee(6);
          }
        }
      }

      if (blot.mode === "gone") {
        if ((wait -= delta) < 0 && !blot.up && !over) rise();
      } else if (blot.mode === "ask") {
        stand(delta);
        if (hidden === undefined) {
          face(facing(me), delta);
          const back = Math.min(ARM - far(blot, me), delta * 2);
          if (back > 0) Object.assign(blot, walk(blot, -Math.sin(facing(me)) * back, -Math.cos(facing(me)) * back, solids));
        } else face(doors[hidden].turn, delta);
        if (asking && (asking.left -= delta) < 0) wrong(asking);
      } else if (blot.mode === "bite") {
        stand(delta);
        if ((wait -= delta) < 0 && !over) melt(8);
      } else if (blot.mode === "flee") {
        if (go(refuge, 5.5, delta) || (wait -= delta) < 0) melt(away);
      } else if (stuck > 2) melt(1);
      else if (blot.up === 1) prowl(delta, you.pace);

      const told = news;
      news = [];
      return told;
    },
  };
}
