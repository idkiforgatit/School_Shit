// Walking into things, without any 3D: rooms are flat boxes seen from above.

export type Spot2 = { x: number; z: number };
/** The floor something stands on. */
export type Solid = { x0: number; x1: number; z0: number; z1: number };

const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

/** How far a circle at `p` is pushed out of `s`, or nothing if they don't touch. */
function pushOut({ x, z }: Spot2, s: Solid, radius: number): Spot2 | undefined {
  const dx = x - clamp(x, s.x0, s.x1);
  const dz = z - clamp(z, s.z0, s.z1);
  const gap = Math.hypot(dx, dz);
  if (gap >= radius - 1e-6) return;
  if (gap > 0) return { x: (dx / gap) * (radius - gap), z: (dz / gap) * (radius - gap) };
  // The centre is inside: leave by the nearest side
  const ways = [
    { x: s.x0 - radius - x, z: 0 },
    { x: s.x1 + radius - x, z: 0 },
    { x: 0, z: s.z0 - radius - z },
    { x: 0, z: s.z1 + radius - z },
  ];
  return ways.sort((a, b) => Math.abs(a.x + a.z) - Math.abs(b.x + b.z))[0];
}

/** Moves a circle and slides it along whatever is in the way. Stays put rather than end up inside something. */
export function walk(from: Spot2, dx: number, dz: number, solids: Solid[], radius = 0.24): Spot2 {
  const at = { x: from.x + dx, z: from.z + dz };
  for (let pass = 0; pass < 4; pass++) {
    let touched = false;
    for (const s of solids) {
      const push = pushOut(at, s, radius);
      if (!push) continue;
      at.x += push.x;
      at.z += push.z;
      touched = true;
    }
    if (!touched) return at;
  }
  return { x: from.x, z: from.z };
}

/** Walks `far` metres one way in small steps: no wall is thin enough to get through like that. */
export function stroll(from: Spot2, turn: number, far: number, solids: Solid[]): Spot2 {
  let at = from;
  for (let gone = 0; gone < far; gone += 0.2) at = walk(at, Math.sin(turn) * Math.min(0.2, far - gone), Math.cos(turn) * Math.min(0.2, far - gone), solids);
  return at;
}

/** The four walls round a floor of `width` by `depth` metres centred on 0, 0. */
export function outside(width: number, depth: number): Solid[] {
  const [x, z, far] = [width / 2, depth / 2, 5];
  return [
    { x0: -x - far, x1: -x, z0: -z - far, z1: z + far },
    { x0: x, x1: x + far, z0: -z - far, z1: z + far },
    { x0: -x - far, x1: x + far, z0: -z - far, z1: -z },
    { x0: -x - far, x1: x + far, z0: z, z1: z + far },
  ];
}

const CELL = 0.25; // metres between the spots a route is made of
const MOST = 40_000; // cells to look at: the whole school and its yard are 28,000. Past the walls there is no end to them
const FAR = 1000; // metres: nothing is further away, and `id` below has no numbers for it
const known = new WeakMap<Solid[], Map<number, boolean>>(); // which cells are free, worked out once per set of solids

/**
 * The way from one spot to another round everything, as points to walk between in straight lines, ending at `to`
 * or the nearest you can get to it. Nothing if there is no way. `solids` must not change afterwards.
 */
export function route(from: Spot2, to: Spot2, solids: Solid[], clearance = 0.3): Spot2[] | undefined {
  if (![from, to].every(({ x, z }) => Math.abs(x) < FAR && Math.abs(z) < FAR)) return; // what a friend's screen says can be anything
  const cells = known.get(solids) ?? new Map<number, boolean>();
  known.set(solids, cells);
  const id = (i: number, k: number) => (i + 5000) * 10000 + k + 5000;
  const free = (i: number, k: number) => {
    let yes = cells.get(id(i, k));
    if (yes === undefined) {
      const p = { x: i * CELL, z: k * CELL };
      cells.set(id(i, k), (yes = !solids.some((s) => pushOut(p, s, clearance))));
    }
    return yes;
  };
  /** The free cell nearest to a spot, within about a metre. */
  const nearest = ({ x, z }: Spot2) => {
    let best: [number, number] | undefined;
    let least = 1.2;
    for (let i = Math.round((x - 1) / CELL); i <= (x + 1) / CELL; i++)
      for (let k = Math.round((z - 1) / CELL); k <= (z + 1) / CELL; k++) {
        const far = Math.hypot(i * CELL - x, k * CELL - z);
        if (far < least && free(i, k)) [least, best] = [far, [i, k]];
      }
    return best;
  };
  const start = nearest(from);
  const end = nearest(to);
  if (!start || !end) return;

  // Spread out from the end in steps of 2, or 3 on the diagonal, until the start is reached: first where the whole way would be shortest
  const next = new Map<number, [number, number] | null>();
  const left = (i: number, k: number) => {
    const [a, b] = [Math.abs(i - start[0]), Math.abs(k - start[1])];
    return Math.max(a, b) + a + b;
  };
  const rings: [i: number, k: number, back: [number, number] | null, cost: number][][] = [];
  const goal = id(...start);
  const first = left(...end);
  rings[first] = [[...end, null, 0]];
  for (let whole = first, empty = 0; empty < 7 && !next.has(goal) && next.size < MOST; whole++) {
    empty = rings[whole]?.length ? 0 : empty + 1;
    for (const [i, k, back, cost] of rings[whole] ?? []) {
      if (next.size >= MOST) break; // in here too: without walls one ring can go on for ever
      if (next.has(id(i, k))) continue;
      next.set(id(i, k), back);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        if (next.has(id(i + a, k + b)) || !free(i + a, k + b)) continue;
        if (a && b && !(free(i + a, k) && free(i, k + b))) continue; // no cutting corners
        const far = cost + (a && b ? 3 : 2);
        (rings[far + left(i + a, k + b)] ??= []).push([i + a, k + b, [i, k], far]);
      }
    }
  }
  if (!next.has(goal)) return;

  const steps: [number, number][] = [];
  for (let at: [number, number] | null | undefined = start; at; at = next.get(id(...at))) steps.push(at);
  /** Whether you can walk straight from one cell to another. */
  const clear = (a: [number, number], b: [number, number]) => {
    const parts = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2));
    for (let p = 0; p <= parts; p++)
      if (!free(Math.round(a[0] + ((b[0] - a[0]) * p) / parts), Math.round(a[1] + ((b[1] - a[1]) * p) / parts))) return false;
    return true;
  };
  const points: Spot2[] = [];
  for (let i = 0; i < steps.length - 1; ) {
    let j = steps.length - 1;
    while (j > i + 1 && !clear(steps[i], steps[j])) j--;
    points.push({ x: steps[j][0] * CELL, z: steps[j][1] * CELL });
    i = j;
  }
  if (!solids.some((s) => pushOut(to, s, 0.23))) points.push(to);
  return points;
}
