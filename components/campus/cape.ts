// A cape. No clip moves it: the shoulders hold its upper rows, and the rest is a cloth that hangs, swings behind you and lies down with you.
// Everything is as seen from the person, in the space of their bones (see bend() in person.ts).
import * as T from "three";
import type { Part } from "./person";
import { join, reach } from "./worn";

const ACROSS = 15;
const DOWN = 13;
const HELD = 4; // rows from the neck to the shoulder blades
const COUNT = ACROSS * DOWN;
const FIRST = HELD * ACROSS; // the first corner that hangs free
const STEP = 1 / 60;
const THICK = 0.006;
const GAP = 0.016; // to the cloth it lies on
const ROUNDS = 4;
const GRAVITY = 14; // as strong as in walker.ts, or it would stay up there when you come down from a jump
const DRAG = 0.86; // how much the air holds it back: 45 degrees when you run
const LIFT = 0.25; // the part of that for up and down

/** Where the held rows go on somebody without clothes: in the middle of the back, halfway, and at the edge, which starts at the clasp and goes over the shoulder. */
const YOKE = [
  [[0, 1.405, -0.09], [0.084, 1.392, -0.035], [0.046, 1.362, 0.082]],
  [[0, 1.37, -0.106], [0.1, 1.374, -0.052], [0.086, 1.38, 0.045]],
  [[0, 1.322, -0.12], [0.104, 1.335, -0.09], [0.126, 1.36, -0.03]],
  [[0, 1.265, -0.13], [0.1, 1.275, -0.12], [0.152, 1.29, -0.088]],
];
/** Which top it lies on. Under a hood it lies on what is under the hood too. */
const UNDER: Record<string, string[]> = { tee: ["tee", "teeCollar"], hoodie: ["sweater"], sweater: ["sweater", "sweaterCollar"], jersey: ["jersey", "jerseySleeves"], jacket: ["jacket", "jacketSleeves", "jacketCollar"], overalls: ["teeUnder", "teeCollar", "bib"] };
/** Arms and legs, from where to where and how thick with something on. */
const LIMBS = ["L", "R"].flatMap((s) => [["thigh", "shin", 0.092], ["shin", "foot", 0.07], ["upperArm", "foreArm", 0.062], ["foreArm", "hand", 0.05]].map(([a, b, r]) => [a + s, b + s, r] as [string, string, number]));

// What keeps corners together: rows and columns, a little across, and a little to the next but one so that the folds stay
const ties: [a: number, b: number, much: number][] = [];
for (let r = HELD - 1; r < DOWN; r++)
  for (let c = 0; c < ACROSS; c++) {
    const i = r * ACROSS + c;
    if (r) ties.push([i - ACROSS, i, 1]);
    if (r < HELD) continue;
    if (c) ties.push([i - 1, i, 0.8], [i - ACROSS - 1, i, 0.25], [i - ACROSS, i - 1, 0.25]);
    if (c > 1) ties.push([i - 2, i, 0.12]);
    ties.push([i - 2 * ACROSS, i, 0.08]);
  }
const TIED = ties.length;
const [FROM, TO] = [0, 1].map((k) => Uint16Array.from(ties, (tie) => tie[k] * 3));
const MUCH = Float32Array.from(ties, (tie) => tie[2]);

const INDEX = (() => {
  const index: number[] = [];
  const quad = (a: number, b: number, c: number, d: number) => index.push(a, b, c, a, c, d);
  for (let r = 0; r < DOWN - 1; r++)
    for (let c = 0; c < ACROSS - 1; c++) {
      const i = r * ACROSS + c;
      quad(i, i + 1, i + ACROSS + 1, i + ACROSS); // the outside
      quad(COUNT + i, COUNT + i + ACROSS, COUNT + i + ACROSS + 1, COUNT + i + 1); // the lining
    }
  for (let r = 0; r < DOWN - 1; r++) {
    const [i, j] = [r * ACROSS, r * ACROSS + ACROSS - 1];
    quad(i, i + ACROSS, COUNT + i + ACROSS, COUNT + i);
    quad(j, COUNT + j, COUNT + j + ACROSS, j + ACROSS);
  }
  for (let i = COUNT - ACROSS; i < COUNT - 1; i++) quad(i, i + 1, COUNT + i + 1, COUNT + i);
  return Uint16Array.from(index);
})();

type Laid = { rest: Float32Array; hang: Uint8Array; much: Float32Array; whole: Part[] };
const LAID = new Map<string, Laid>(); // by top

/** Its shape when nothing moves, with the held rows on a top. They bend with the corner of the top that is nearest. */
function laid(parts: Record<string, Part>, wear: string): Laid {
  const [rest, hang, much] = [new Float32Array(COUNT * 3), new Uint8Array(FIRST * 4), new Float32Array(FIRST * 4)];
  const [p, q, m, way] = [new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3()];
  const upper = (name: string): Part => {
    const { position, index } = parts[name];
    return { ...parts[name], index: index.filter((_, i) => position[index[i - (i % 3)] * 3 + 1] > 1.2) };
  };
  const whole = UNDER[wear].map((name) => parts[name]);
  const top = UNDER[wear].map(upper);
  const over = wear === "hoodie" ? [upper("hoodie")] : [];
  /** How far a point is under the cloth, along `way`. On the shoulders of a hoodie it is over the hoodie, but not over its hood. */
  const under = (at: T.Vector3) => {
    q.set(at.x * 0.8, Math.min(at.y - 0.05, 1.3), at.z * 0.3 - 0.008);
    const far = way.copy(at).sub(q).length();
    const skin = reach(top, q, way.normalize());
    const hood = over.length ? reach(over, q, way) : 0;
    return (hood < skin + 0.028 ? Math.max(skin, hood) : skin) + GAP - far;
  };
  for (let i = 0; i < COUNT; i++) {
    const [r, c] = [Math.floor(i / ACROSS), i % ACROSS];
    const u = (c / (ACROSS - 1)) * 2 - 1;
    const s = Math.abs(u);
    if (r < HELD) {
      const [a, b, d] = YOKE[r];
      const v = [0, 1, 2].map((k) => a[k] * (1 - s) * (1 - 2 * s) + b[k] * 4 * s * (1 - s) + d[k] * s * (2 * s - 1));
      p.set(Math.sign(u) * v[0], v[1], v[2]);
      const deep = under(p);
      p.addScaledVector(way, Math.max(-0.02, Math.min(0.045, deep)));
      let near = Infinity;
      for (const part of over.length ? over : top)
        for (let v = 0; v < part.count; v++) {
          const d = (part.position[v * 3] - p.x) ** 2 + (part.position[v * 3 + 1] - p.y) ** 2 + (part.position[v * 3 + 2] - p.z) ** 2;
          if (d >= near) continue;
          near = d;
          for (let k = 0; k < 4; k++) [hang[i * 4 + k], much[i * 4 + k]] = [part.bones[v * 4 + k], part.weights[v * 4 + k]];
        }
    } else {
      const k = (r - HELD) / (DOWN - 1 - HELD);
      p.set(u * (0.19 + 0.085 * k), 1.205 - 0.69 * k, -0.142 - 0.06 * k + 0.05 * s * s + (0.004 + 0.026 * k) * Math.cos(3 * Math.PI * u));
    }
    p.toArray(rest, i * 3);
  }
  // Between its corners it is straight and a shoulder is round, so the corners go up until the middles are free too, and stay in a smooth line
  for (let round = 0; round < 10; round++) {
    for (let i = 0; i < FIRST; i++)
      for (const j of [i + 1, i + ACROSS, i + ACROSS + 1]) {
        if (j >= FIRST || (j !== i + ACROSS && i % ACROSS === ACROSS - 1)) continue;
        const deep = Math.min(0.01, under(p.fromArray(rest, i * 3).lerp(m.fromArray(rest, j * 3), 0.5)) - 0.004);
        if (deep > 0) for (const k of [i, j]) p.fromArray(rest, k * 3).addScaledVector(way, deep / 2).toArray(rest, k * 3);
      }
    if (round < 9)
      for (let i = 1; i < FIRST - 1; i++) {
        const next = i % ACROSS && (i + 1) % ACROSS ? 1 : ACROSS; // along the row, and at both sides down the edge
        if (i >= next && i + next < FIRST) p.fromArray(rest, (i - next) * 3).lerp(m.fromArray(rest, (i + next) * 3), 0.5).lerp(m.fromArray(rest, i * 3), 0.5).toArray(rest, i * 3);
      }
  }
  return { rest, hang, much, whole };
}

/** `joints` are where the bones are when nothing moves. */
export function createCape(names: string[], bones: T.Bone[], joints: T.Vector3[], group: T.Object3D, frame: T.Object3D, calm: boolean) {
  const find = (name: string) => names.indexOf(name);
  const [chest, hips] = ["chest", "hips"].map(find);
  const limbs = LIMBS.map(([a, b, r]) => ({ a: find(a), b: find(b), r, ends: new Float32Array(6) }));
  const [rest, at, was] = Array.from({ length: 3 }, () => new Float32Array(COUNT * 3));
  let { hang, much, whole }: Omit<Laid, "rest"> = { hang: new Uint8Array(0), much: new Float32Array(0), whole: [] };
  const [from, to] = [new Float32Array(FIRST * 3), new Float32Array(FIRST * 3)]; // the held rows, before this picture and in it
  const long = new Float32Array(TIED);
  const drop = new Float32Array(DOWN); // how far each row can get from the shoulders
  const [before, now, change] = [new T.Matrix4(), new T.Matrix4(), new T.Matrix4()];
  const [p, q] = [new T.Vector3(), new T.Vector3()];
  const back = new T.Vector3(0, 0, -1);
  let [wide, depth, seatDepth, low] = [0.2, 0.13, 0.14, 0.76];
  let [time, owed, last] = [0, 0, STEP]; // `owed` is what no step has been made for yet, `last` how long the last one was
  let fresh = true;
  let worn = "";

  /** Lays it on a top. `shape` is how a broad or slim chest is made. */
  function fit(parts: Record<string, Part>, wear: string, skirt: boolean, shape: T.Matrix4) {
    const key = [wear, skirt, shape.elements[0]].join();
    if (key === worn) return;
    worn = key;
    if (!LAID.has(wear)) LAID.set(wear, laid(parts, wear));
    ({ hang, much, whole } = LAID.get(wear)!);
    for (let i = 0; i < COUNT; i++) p.fromArray(LAID.get(wear)!.rest, i * 3).applyMatrix4(shape).toArray(rest, i * 3);
    for (let t = 0; t < TIED; t++) long[t] = p.fromArray(rest, FROM[t]).distanceTo(q.fromArray(rest, TO[t]));
    for (let r = HELD; r < DOWN; r++) drop[r] = (drop[r - 1] + p.fromArray(rest, r * ACROSS * 3).distanceTo(q.fromArray(rest, (r - 1) * ACROSS * 3))) * 1.01;
    const deep = shape.elements[10];
    depth = (Math.max(0.105, reach(whole, new T.Vector3(0, 1.17, 0), back)) + 0.012) * deep;
    seatDepth = (Math.max(0.125, reach(whole, new T.Vector3(0, 0.98, 0), back)) + (skirt ? 0.03 : 0.014)) * deep;
    low = skirt ? 0.64 : 0.76;
    wide = 0.2 * shape.elements[0];
  }

  /** The rows that the shoulders carry. */
  function carry() {
    for (let i = 0; i < FIRST; i++) {
      p.set(0, 0, 0);
      for (let k = i * 4; k < i * 4 + 4; k++) if (much[k]) p.addScaledVector(q.set(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]).sub(joints[hang[k]]).applyMatrix4(bones[hang[k]].matrixWorld), much[k]);
      at[i * 3] = p.x;
      at[i * 3 + 1] = p.y;
      at[i * 3 + 2] = p.z;
    }
  }

  /** Lays it straight down the back, however they stand or lie. */
  function lay() {
    for (let i = FIRST * 3; i < COUNT * 3; i += 3) p.fromArray(rest, i).sub(joints[chest]).applyMatrix4(bones[chest].matrixWorld).toArray(at, i);
    was.set(at);
  }

  // From here on it is written out long: this runs for every corner, many times a frame

  /** Nothing of it gets in front of the back: `deep` behind the middle of a bone, between two heights. */
  function behind(bone: number, from: number, to: number, deep: number) {
    const m = bones[bone].matrixWorld.elements;
    const o = joints[bone];
    for (let i = FIRST * 3; i < COUNT * 3; i += 3) {
      const x = at[i] - m[12], y = at[i + 1] - m[13], z = at[i + 2] - m[14];
      const more = x * m[8] + y * m[9] + z * m[10] + o.z + deep;
      if (more <= 0) continue;
      const up = x * m[4] + y * m[5] + z * m[6] + o.y;
      if (up < from || up > to) continue;
      const side = ((x * m[0] + y * m[1] + z * m[2] + o.x) / wide) ** 2;
      if (side >= 1) continue;
      const push = more - deep * (1 - Math.sqrt(1 - side * side)); // the back is round
      if (push <= 0) continue;
      at[i] -= m[8] * push;
      at[i + 1] -= m[9] * push;
      at[i + 2] -= m[10] * push;
    }
  }

  function collide() {
    for (let l = 0; l < limbs.length; l++) {
      const { ends, r } = limbs[l];
      const x = ends[0], y = ends[1], z = ends[2];
      const bx = ends[3] - x, by = ends[4] - y, bz = ends[5] - z;
      const long = bx * bx + by * by + bz * bz;
      for (let i = FIRST * 3; i < COUNT * 3; i += 3) {
        const ax = at[i] - x, ay = at[i + 1] - y, az = at[i + 2] - z;
        const k = Math.max(0, Math.min(1, (ax * bx + ay * by + az * bz) / long));
        const dx = ax - bx * k, dy = ay - by * k, dz = az - bz * k;
        const far = dx * dx + dy * dy + dz * dz;
        if (far >= r * r || far < 1e-8) continue;
        const push = r / Math.sqrt(far) - 1;
        at[i] += dx * push;
        at[i + 1] += dy * push;
        at[i + 2] += dz * push;
      }
    }
    behind(hips, low, 1.1, seatDepth);
    behind(chest, 1.04, 1.4, depth);
    for (let i = FIRST * 3; i < COUNT * 3; i += 3) {
      if (at[i + 1] >= 0.012) continue;
      at[i + 1] = 0.012;
      was[i] += (at[i] - was[i]) * 0.5; // the floor holds it
      was[i + 2] += (at[i + 2] - was[i + 2]) * 0.5;
    }
  }

  /** `calmer` is how much of its speed is left after a sixtieth of a second. */
  function step(dt: number, down: T.Vector3, wind: number, calmer: number) {
    const keep = calmer ** (dt / STEP);
    const same = dt / last; // what it moved in the last step is for as long as that took
    last = dt;
    time += dt;
    for (let i = FIRST * 3; i < COUNT * 3; i += 3) {
      const vx = (at[i] - was[i]) * same, vy = (at[i + 1] - was[i + 1]) * same, vz = (at[i + 2] - was[i + 2]) * same;
      const ax = vx / dt, ay = vy / dt, az = vz / dt + wind;
      const speed = Math.min(12, Math.sqrt(ax * ax + ay * ay + az * az));
      const hold = DRAG * speed;
      const flap = calm ? 0 : 0.5 * speed * Math.sin(time * 11 - i * 0.045);
      was[i] = at[i];
      was[i + 1] = at[i + 1];
      was[i + 2] = at[i + 2];
      at[i] += vx * keep + (down.x - hold * ax + flap * 0.4) * dt * dt;
      at[i + 1] += vy * keep + (down.y - hold * LIFT * ay) * dt * dt;
      at[i + 2] += vz * keep + (down.z - hold * az + flap) * dt * dt;
    }
    for (let round = 0; round < ROUNDS; round++) {
      for (let t = 0; t < TIED; t++) {
        const i = FROM[t], j = TO[t];
        const dx = at[j] - at[i], dy = at[j + 1] - at[i + 1], dz = at[j + 2] - at[i + 2];
        const far = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (far < 1e-6) continue;
        const free = i >= FIRST * 3;
        const pull = ((far - long[t]) / far) * MUCH[t] * (free ? 0.5 : 1);
        if (free) {
          at[i] += dx * pull;
          at[i + 1] += dy * pull;
          at[i + 2] += dz * pull;
        }
        at[j] -= dx * pull;
        at[j + 1] -= dy * pull;
        at[j + 2] -= dz * pull;
      }
      // However hard it is pulled, it doesn't get longer
      for (let r = HELD; r < DOWN; r++)
        for (let c = 0; c < ACROSS; c++) {
          const i = (r * ACROSS + c) * 3, top = (FIRST - ACROSS + c) * 3;
          const dx = at[i] - at[top], dy = at[i + 1] - at[top + 1], dz = at[i + 2] - at[top + 2];
          const far = dx * dx + dy * dy + dz * dz;
          if (far <= drop[r] * drop[r]) continue;
          const k = drop[r] / Math.sqrt(far);
          at[i] = at[top] + dx * k;
          at[i + 1] = at[top + 1] + dy * k;
          at[i + 2] = at[top + 2] + dz * k;
        }
    }
    collide();
  }

  const down = new T.Vector3();
  return {
    fit,
    /** Call when the bones are where they belong. `wind` is how fast air comes from the front, in metres a second. */
    tick(delta: number, wind: number, moved: boolean) {
      group.updateMatrix();
      frame.updateMatrix();
      now.multiplyMatrices(group.matrix, frame.matrix);
      const e = now.elements;
      const size = e[4] ** 2 + e[5] ** 2 + e[6] ** 2;
      down.set(e[1], e[5], e[9]).multiplyScalar(-GRAVITY / size);
      // Where it was in the room, so that it stays behind when you walk off. Not when you were put somewhere else, or if things should keep still
      const jump = Math.hypot(e[12] - before.elements[12], e[14] - before.elements[14]);
      if (!fresh && !calm && jump < 0.3 + delta * 8) {
        const m = change.copy(now).invert().multiply(before).elements;
        for (const list of [at, was])
          for (let i = 0; i < COUNT * 3; i += 3) {
            const x = list[i], y = list[i + 1], z = list[i + 2];
            list[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
            list[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
            list[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
          }
      }
      before.copy(now);
      for (const { a, b, ends } of limbs) {
        p.setFromMatrixPosition(bones[a].matrixWorld).toArray(ends, 0);
        p.setFromMatrixPosition(bones[b].matrixWorld).toArray(ends, 3);
      }
      for (let i = 0; i < FIRST * 3; i++) from[i] = at[i];
      carry();
      if (fresh || (calm && moved)) {
        lay();
        for (let i = 0; i < 90; i++) step(STEP, down, wind, 0.9);
      } else {
        owed += delta; // on a fast screen a frame is too short for a step of its own
        const steps = Math.min(4, Math.ceil(owed / STEP - 0.3));
        for (let i = 0; i < FIRST * 3; i++) to[i] = at[i];
        for (let s = 1; s <= steps; s++) {
          for (let i = 0; i < FIRST * 3; i++) at[i] = from[i] + ((to[i] - from[i]) * s) / steps; // bit by bit, or a slow picture is a jerk
          step(Math.min(owed / steps, STEP * 1.5), down, wind, 0.985);
        }
        if (steps > 0) owed = 0;
      }
      fresh = false;
    },
    /** Puts it where the picture is made from, after the `from`th corner. */
    write(position: T.TypedArray, normal: T.TypedArray, from: number) {
      for (let r = 0; r < DOWN; r++)
        for (let c = 0; c < ACROSS; c++) {
          const i = r * ACROSS + c;
          const l = (c ? i - 1 : i) * 3, m = (c < ACROSS - 1 ? i + 1 : i) * 3, u = (r ? i - ACROSS : i) * 3, d = (r < DOWN - 1 ? i + ACROSS : i) * 3;
          const ax = at[m] - at[l], ay = at[m + 1] - at[l + 1], az = at[m + 2] - at[l + 2];
          const bx = at[d] - at[u], by = at[d + 1] - at[u + 1], bz = at[d + 2] - at[u + 2];
          const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
          const k = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
          const [outside, inside] = [from + i, from + COUNT + i];
          position[outside * 3] = at[i * 3];
          position[outside * 3 + 1] = at[i * 3 + 1];
          position[outside * 3 + 2] = at[i * 3 + 2];
          position[inside * 3] = at[i * 3] - x * k * THICK;
          position[inside * 3 + 1] = at[i * 3 + 1] - y * k * THICK;
          position[inside * 3 + 2] = at[i * 3 + 2] - z * k * THICK;
          normal[outside * 4] = -(normal[inside * 4] = -x * k * 127);
          normal[outside * 4 + 1] = -(normal[inside * 4 + 1] = -y * k * 127);
          normal[outside * 4 + 2] = -(normal[inside * 4 + 2] = -z * k * 127);
        }
    },
    count: COUNT * 2,
    /** Its shape at rest, as a part that hangs on the bone `still`, which never moves; and what holds it at the neck. */
    parts(slots: string[], still: number): [cape: Part, clasp: Part] {
      const paint = new Uint8Array(COUNT * 8);
      for (let i = 0; i < COUNT * 2; i++) paint.set([slots.indexOf(i < COUNT ? "extra" : "extraDark"), slots.indexOf("extraDark"), 0, 255], i * 4);
      const weights = new Float32Array(COUNT * 8);
      for (let i = 0; i < COUNT * 2; i++) weights[i * 4] = 1;
      const position = new Float32Array(COUNT * 6);
      position.set(rest);
      position.set(rest, COUNT * 3);
      // Beyond the edge of the sheet there is thread but no relief: metres, over how large the sheet is
      const uv = Float32Array.from({ length: COUNT * 4 }, (_, i) => (i % 2 ? 1 + (Math.floor((i >> 1) % COUNT / ACROSS) * 0.07) / 5.12 : 1 + (((i >> 1) % ACROSS) * 0.036) / 4.551));
      const cape = { count: COUNT * 2, position, normal: new Float32Array(COUNT * 6), uv, paint, bones: new Uint8Array(COUNT * 8).fill(still), weights, index: INDEX };
      const ends = [0, ACROSS - 1].map((c) => new T.Vector3().fromArray(rest, c * 3));
      const middle = ends[0].clone().lerp(ends[1], 0.5).add(new T.Vector3(0, -0.012, 0.022));
      const clasp = join(slots, chest, [
        ...ends.map((end): [T.BufferGeometry, string] => [new T.SphereGeometry(0.015, 10, 6).scale(1, 1, 0.55).translate(end.x, end.y, end.z + 0.006), "gold"]),
        [new T.TubeGeometry(new T.QuadraticBezierCurve3(ends[0], middle.lerp(ends[0].clone().lerp(ends[1], 0.5), -0.6), ends[1]), 8, 0.0045, 5), "gold"],
      ]);
      return [cape, clasp];
    },
  };
}
