// קטלה: everybody runs at somebody, jumps on them, and lies there in a heap. ערמת ילדים.
// It plays the same for everyone in the room: all of it follows from who takes part, where, and the time since it began.
import type { Person, Pose } from "./kit";
import { areaAt } from "./plan";
import { sounds } from "./sounds";
import type { View } from "./stage";
import { route, type Solid, type Spot2, stroll, walk } from "./walk";
import { RUN, type Walker } from "./walker";

/** One of the kids. Nobody there means that they are not to be seen from here, but they keep their turn. */
export type Kid = { walker: Walker; person: Pick<Person, "feel">; /** Who isn't as thin as a kid: how high you lie on them. */ high?: number } | undefined;

const ROUND = 2.5; // metres from the middle to where you jump off
const NEAR = 1.75; // when there is a wall
const [READY, NEXT, STEPS, AIR, HOLD, OFF, DOWN] = [2.3, 0.5, 0.35, 0.5, 4.2, 0.28, 0.6]; // seconds
const THICK = 0.2; // metres that one kid adds
const TALLEST = 8; // kids on top of each other. With more of them, two or three jump side by side
const BESIDE = 0.45; // metres between those
const FAR = 9; // who comes from further away is there quicker
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const luck = (i: number) => (Math.sin(i * 91.7 + 4.1) * 4375.5) % 1; // -1 to 1, the same for everybody
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Where kids can jump off round a spot, in the same room, as angles with how far out they are. Spread so that the first ones come from all sides. */
export function feet(middle: Spot2, solids: Solid[]) {
  const all: { turn: number; far: number }[] = [];
  const area = areaAt(middle.x, middle.z);
  for (let i = 0; i < 12; i++) {
    const turn = (((i * 5) % 12) / 12) * Math.PI * 2;
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    let far = 0;
    for (let at = { x: middle.x, z: middle.z }; far < ROUND; far += 0.1) {
      const next = walk(at, sin * 0.1, cos * 0.1, solids);
      if (Math.hypot(next.x - middle.x - sin * (far + 0.1), next.z - middle.z - cos * (far + 0.1)) > 0.03 || areaAt(next.x, next.z) !== area) break;
      at = next;
    }
    if (far >= NEAR) all.push({ turn, far });
  }
  return all;
}

/** The spot at `far` along a line, and which way it goes there. */
function along(line: Spot2[], far: number) {
  let k = 0;
  let part = 0;
  for (; k < line.length - 1; k++) {
    part = Math.hypot(line[k + 1].x - line[k].x, line[k + 1].z - line[k].z);
    if (far <= part || k === line.length - 2) break;
    far -= part;
  }
  const [a, b] = [line[k], line[k + 1]];
  const share = clamp01(far / (part || 1));
  return { x: mix(a.x, b.x, share), z: mix(a.z, b.z, share), turn: Math.atan2(b.x - a.x, b.z - a.z) };
}
const length = (line: Spot2[]) => line.slice(1).reduce((sum, p, k) => sum + Math.hypot(p.x - line[k].x, p.z - line[k].z), 0);

/** The best spot for a heap near somebody: free all round, and as close as can be. Nothing if the whole room is full. */
export function clearing(from: Spot2, all: Solid[]): Spot2 | undefined {
  const solids = all.filter((s) => s.x0 < from.x + 11 && s.x1 > from.x - 11 && s.z0 < from.z + 11 && s.z1 > from.z - 11);
  let best: Spot2 | undefined;
  let most = -Infinity;
  for (let out = 0; out <= (best ? 3 : 7); out += 0.5)
    for (let i = 0; i < (out ? 12 : 1); i++) {
      const spot = walk(from, Math.sin((i / 6) * Math.PI) * out, Math.cos((i / 6) * Math.PI) * out, solids, 0.6);
      if (Math.hypot(spot.x - from.x, spot.z - from.z) > out + 0.7 || areaAt(spot.x, spot.z) !== areaAt(from.x, from.z) || solids.some((s) => spot.x > s.x0 - 0.55 && spot.x < s.x1 + 0.55 && spot.z > s.z0 - 0.55 && spot.z < s.z1 + 0.55)) continue;
      const ways = feet(spot, solids).length - out; // rather a bit tight than far away
      const hidden = solids.some((s) => spot.x > s.x0 - 0.7 && spot.x < s.x1 + 0.7 && s.z1 > spot.z && s.z0 < spot.z + 2.2); // behind something, for the camera
      const score = ways - (hidden ? 4 : 0);
      if (ways > 2 && score > most) [best, most] = [spot, score];
      if (most >= 11) return best;
    }
  return best;
}

/** When everything happens with `n` kids jumping, in seconds. More than eight take no longer than eight. */
export function times(n: number) {
  const quick = Math.min(1, (TALLEST - 1) / (n - 1 || 1));
  const jump = (i: number) => READY + i * NEXT * quick; // starts the last steps
  const land = (i: number) => jump(i) + STEPS + AIR;
  const up = (i: number) => land(n - 1) + HOLD + (n - 1 - i) * OFF * quick; // the top one gets up first
  const free = up(0) + DOWN;
  return { jump, land, up, free, end: free + 1.5 };
}

/** `kids` jump in this order. `out`: `target` got away, and they jump on the floor. */
export function createPile({ middle, kids, target, out, solids, calm }: { middle: Spot2; kids: Kid[]; target: Kid; out: boolean; solids: Solid[]; calm: boolean }) {
  const all = feet(middle, solids);
  const behind = all.filter(({ turn }) => Math.cos(turn) < 0.6); // the others would stand in the picture
  const ways = behind.length > 1 ? behind : all;
  if (!ways.length) ways.push({ turn: 0, far: 0 });
  const plan = times(kids.length);
  const at = (turn: number, far: number) => ({ x: middle.x + Math.sin(turn) * far, z: middle.z + Math.cos(turn) * far });
  const row = Math.ceil(kids.length / TALLEST); // how many jump side by side
  const layers = Math.ceil(kids.length / row);
  const actors = kids.map((kid, i) => {
    const layer = Math.floor(i / row);
    const way = ways[layer % ways.length];
    const twice = Math.floor(layer / ways.length);
    const facing = way.turn + twice * 0.18;
    const aside = ((i % row) - (Math.min(row, kids.length - layer * row) - 1) / 2) * BESIDE;
    const near = row > 1 && Math.round((way.turn / Math.PI) * 6) % 2 ? 0.7 : 0; // every other row, or they would stand in the next one
    const foot = stroll(stroll(middle, facing, Math.max(0, way.far - twice * 0.4 - near), solids), facing + (Math.sign(aside) * Math.PI) / 2, Math.abs(aside), solids);
    let line = kid ? [{ x: kid.walker.at.x, z: kid.walker.at.z }, ...(route(kid.walker.at, foot, solids) ?? []), foot] : [];
    // Only the end of a long way
    for (let long = 0, k = line.length - 1; k > 0; k--) {
      const part = Math.hypot(line[k].x - line[k - 1].x, line[k].z - line[k - 1].z);
      if (long + part > FAR) {
        const rest = (FAR - long) / part;
        line = [{ x: mix(line[k].x, line[k - 1].x, rest), z: mix(line[k].z, line[k - 1].z, rest) }, ...line.slice(k)];
        break;
      }
      long += part;
    }
    return {
      kid, foot, line, long: length(line),
      turn: facing + Math.PI, // looks at the middle
      // On the heap: a bit to one side, higher the later you come
      x: middle.x + luck(i) * 0.14 + Math.cos(facing) * aside, z: middle.z + luck(i + 50) * 0.14 - Math.sin(facing) * aside, y: (out ? 0 : (target?.high ?? THICK * 1.15)) + layer * THICK,
      back: i % 3 === 2,
    };
  });
  const from = target && { x: target.walker.at.x, z: target.walker.at.z };
  const flee = from && [from, ...(route(from, middle, solids) ?? []), middle];
  if (flee && length(flee) > FAR) flee.splice(0, flee.length, middle, middle); // one of the computer's friends, who was elsewhere for you
  const beside = ways[ways.length > 1 ? Math.floor(ways.length / 2) : 0]; // where somebody who got away stands
  const safe = at(beside.turn + 0.3, Math.max(0.6, beside.far - 0.5));
  let last = 0;

  /** Shakes when somebody lands on it, a bit less every time. */
  const jolt = (t: number, i: number) => {
    let sum = 0;
    for (let j = i; j < kids.length; j++) {
      const since = t - plan.land(j);
      if (since > 0 && since < 0.8) sum -= Math.sin(since * 17) * Math.exp(-since * 6) * 0.07;
    }
    return calm ? 0 : sum;
  };

  function move(actor: (typeof actors)[number], i: number, t: number) {
    if (!actor.kid) return;
    const { walker, person } = actor.kid;
    const { foot, line, long, turn } = actor;
    const put = (spot: Spot2, y: number, facing: number, pose: Pose, speed = 0) => walker.put({ ...spot, y, turn: facing }, pose, speed);
    const [jump, land, up] = [plan.jump(i), plan.land(i), plan.up(i)];
    const heap = { x: actor.x, z: actor.z };
    if (t < jump) {
      const arrive = Math.min(READY, Math.max(0.01, long / RUN));
      const far = clamp01(t / arrive) * long;
      if (far >= long) return void (person.feel("happy"), put(foot, 0, turn, "Cheer"));
      const { turn: way, ...spot } = along(line, far);
      return put(spot, 0, way, "Run", long / arrive);
    }
    if (t < land) {
      // A few quick steps, then through the air
      const off = { x: mix(foot.x, middle.x, 0.38), z: mix(foot.z, middle.z, 0.38) };
      const steps = (t - jump) / STEPS;
      if (steps < 1) return put({ x: mix(foot.x, off.x, steps), z: mix(foot.z, off.z, steps) }, 0, turn, "Run", RUN);
      const k = (t - jump - STEPS) / AIR;
      person.feel("wow");
      return put({ x: mix(off.x, heap.x, k), z: mix(off.z, heap.z, k) }, k * actor.y + 4 * k * (1 - k) * (0.55 + actor.y * 0.25), turn, "Dive");
    }
    if (t < up) {
      const giggle = calm ? 0 : Math.sin(t * 13 + i * 2);
      person.feel("laugh");
      return put(heap, Math.max(0, actor.y + jolt(t, i) + giggle * 0.006), turn + luck(i + 9) * 0.35 + giggle * 0.015, actor.back ? "PileBack" : "Pile");
    }
    const k = clamp01((t - up) / DOWN);
    if (k < 1) return put({ x: mix(heap.x, foot.x, k), z: mix(heap.z, foot.z, k) }, mix(actor.y, 0, k) + 4 * k * (1 - k) * 0.35, turn, "Jump");
    put(foot, 0, turn, "Cheer");
    person.feel("happy");
  }

  function moveTarget(t: number) {
    if (!target || !flee) return;
    const { walker, person } = target;
    const hit = kids.length ? plan.land(0) : Infinity;
    const facing = target.high ? 0 : (ways[0]?.turn ?? 0); // sees the first one come. A round one shows us their face
    const long = length(flee);
    const arrive = Math.min(READY - 0.3, Math.max(0.6, long / RUN)); // runs, but not far enough
    if (out && t > hit - 0.55) {
      const k = clamp01((t - hit + 0.55) / 0.5);
      person.feel(k < 1 ? "wow" : "laugh");
      const to = Math.atan2(middle.x - safe.x, middle.z - safe.z);
      return walker.put({ x: mix(middle.x, safe.x, k), z: mix(middle.z, safe.z, k), y: 4 * k * (1 - k) * 0.6, turn: to }, k < 1 ? "Jump" : t > plan.land(kids.length - 1) + 0.6 ? "Point" : "Cheer");
    }
    if (t < hit) {
      person.feel(t > READY - 0.6 ? "wow" : "plain");
      if (t >= arrive || long < 0.1) return walker.put({ ...middle, y: 0, turn: facing }, "Stand");
      return walker.put({ ...along(flee, (t / arrive) * long), y: 0 }, long > 1.5 ? "Run" : "Walk", long / arrive);
    }
    if (t < plan.free + 0.2) {
      person.feel(t < plan.land(kids.length - 1) + 0.5 ? "ouch" : "laugh");
      return walker.put({ ...middle, y: Math.max(0, jolt(t, 0) * 0.3), turn: facing }, "Under");
    }
    person.feel("happy");
    walker.put({ ...middle, y: 0, turn: facing }, "Cheer");
  }

  return {
    end: plan.end,
    /** `t` is the seconds since it began. Gives what the camera shows. */
    tick(t: number): View {
      for (const [i, actor] of actors.entries()) {
        move(actor, i, t);
        const [jump, land] = [plan.jump(i) + STEPS, plan.land(i)];
        if (last < jump && t >= jump) sounds.whoosh();
        if (last < land && t >= land) sounds.thump(i / Math.max(1, kids.length));
      }
      moveTarget(t);
      last = t;
      const high = clamp01((t - plan.land(0)) / (plan.land(kids.length - 1) - plan.land(0) + 0.01)) * layers * THICK * (t < plan.free ? 1 : 0);
      return { x: middle.x, y: 0.75 + high * 0.4 + jolt(t, 0) * 0.5, z: middle.z, width: 3.5, height: 2.9 + high * 0.7, pitch: 0.32, ease: 4 };
    },
    /** Everybody gets their own feet back. */
    leave() {
      for (const kid of [...kids, target]) {
        if (!kid) continue;
        kid.person.feel("plain");
        kid.walker.put({ ...kid.walker.at, y: 0 }, "Stand");
      }
    },
  };
}
