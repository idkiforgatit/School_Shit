// Paper planes that glide over the yard: they start from the ramp (grounds.ts), go round a few times and come down in the long grass.
import * as T from "three";
import { RAMP } from "./plan";
import { scatter } from "./props";
import type { Stage } from "./stage";

const SIZE = 0.42; // of the big ones on the ramp, which are 1.9 m long
const SPEED = 5.4; // metres a second
const REST = 2.6; // seconds on the ramp before one goes
const EVERY = 10; // seconds between two starts
const SPOTS = 320; // of each way that are worked out before
const TAIL = 26; // pieces of the line behind a plane

/** Colour, the middle and the half-axes of the oval it flies, how often, how high, by how much that changes, and where it comes down. They stay clear of the trees, the hoop and the roof. */
const PLANES: [color: string, x: number, z: number, wide: number, deep: number, rounds: number, high: number, wave: number, x1: number][] = [
  ["#ffcf3d", 7.4, -15.3, 5.4, 5.9, 4, 4.7, 0.5, 2.3],
  ["#ff8a66", 11.2, -16, 7.4, 6.9, 3, 5.9, 0.7, 4.2],
  ["#ffffff", 8.6, -14.8, 5.9, 5.6, 4, 5.3, 0.6, 3],
  ["#86c1ff", 9.6, -15.6, 6.4, 6.4, 3, 6.4, 0.5, 5],
];

type Way = { spots: Float32Array; long: number };

/** The whole flight as a line: from the ramp round its oval, clockwise, and down between the flowers at the fence. */
function plot([, x, z, wide, deep, rounds, high, wave, x1]: (typeof PLANES)[number], lead: number): Way {
  const lean = (RAMP.high - RAMP.low) / RAMP.deep;
  const board = (along: number) => new T.Vector3(RAMP.x, RAMP.low + (along + RAMP.deep / 2) * lean, RAMP.z - along); // on the ramp, from its middle
  const points = [board(0.3), board(1), board(1.72), new T.Vector3(RAMP.x, 2.3, RAMP.z - 3.7)];
  const steps = 10; // in a round
  for (let i = 2; i <= rounds * steps; i++) {
    const a = (i / steps) * Math.PI * 2; // 0 is in the west, flying north
    const up = Math.min(1, (i - 1) / 5); // over the lights between the poles at once
    points.push(new T.Vector3(x - Math.cos(a) * wide, T.MathUtils.lerp(4.2, high + Math.sin(a * 1.3 + lead) * wave, up), z - Math.sin(a) * deep));
  }
  const west = x - wide;
  points.push(new T.Vector3((west + x1) / 2, 4, -18.2), new T.Vector3(x1, 1.7, -21.4), new T.Vector3(x1, 0.3, -23.5), new T.Vector3(x1, 0.12, -24.5));
  const line = new T.CatmullRomCurve3(points, false, "centripetal");
  line.arcLengthDivisions = 1200;
  const long = line.getLength();
  const spots = new Float32Array(line.getSpacedPoints(SPOTS - 1).flatMap(({ x, y, z }) => [x, y, z]));
  return { spots, long };
}

/** How far along its way a plane is, `t` seconds after its start: it picks up speed on the ramp and slides to a stop in the grass. */
function gone(t: number, long: number) {
  const [start, stop] = [SPEED / 4.6, 2.2];
  const cruise = (long - SPEED * (start + stop) * 0.5) / SPEED;
  if (t < start) return (SPEED * t * t) / start / 2;
  if (t < start + cruise) return SPEED * (t - start / 2);
  const left = Math.max(0, stop - (t - start - cruise));
  return long - (SPEED * left * left) / stop / 2;
}

export function createPlanes({ room, calm }: Stage) {
  const all = new T.Group();
  all.userData.moves = true;
  room.add(all);
  // A material of their own in the light of the place you are in, because they glow a little at night
  const light = new T.MeshStandardMaterial();
  const [many] = scatter(all, "yard/plane-plain", light, PLANES.map(([tint]) => ({ at: [0, 0, 0], tint })));
  const paint = many?.material as T.MeshStandardMaterial | undefined;
  if (many) {
    many.frustumCulled = false;
    many.onBeforeRender = (_, scene) => void (many.count = (scene as T.Scene).overrideMaterial ? 0 : PLANES.length); // or the fight would take them for roofs (flight.ts)
  }
  if (paint) {
    paint.emissive.set("#ffe0ac");
    paint.userData.surfaced = false; // they never stand still, so they have no place in the coarse shadow of the town (outdoors.ts)
  }
  const ways = PLANES.map((plane, i) => plot(plane, i * 1.9));
  const cycle = PLANES.length * EVERY;
  const tails = ribbons(PLANES.map(([color]) => color));
  tails.mesh.visible = !calm;
  all.add(tails.mesh);

  const spot = new T.Matrix4();
  const [at, ahead, later] = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  const size = new T.Vector3();
  const turn = new T.Euler(0, 0, 0, "YXZ");
  const turned = new T.Quaternion();

  /** A point of a way, `far` metres along it. */
  function read({ spots, long }: Way, far: number, to: T.Vector3) {
    const k = T.MathUtils.clamp(far / long, 0, 1) * (SPOTS - 1);
    const i = Math.min(SPOTS - 2, Math.floor(k));
    for (let c = 0; c < 3; c++) to.setComponent(c, T.MathUtils.lerp(spots[i * 3 + c], spots[i * 3 + 3 + c], k - i));
    return to;
  }

  function pose(i: number, time: number, seconds: number) {
    const way = ways[i];
    const t = time - REST;
    const far = t > 0 ? gone(t, way.long) : 0;
    read(way, far, at);
    // Which way it goes, and how much that turns: it leans into the turn
    const near = Math.min(far, way.long - 1.2);
    read(way, near, later);
    read(way, near + 0.6, ahead).sub(later);
    const yaw = Math.atan2(-ahead.x, -ahead.z);
    const pitch = Math.atan2(ahead.y, Math.hypot(ahead.x, ahead.z));
    read(way, near + 1.2, ahead).sub(later);
    const bend = Math.atan2(-ahead.x, -ahead.z) - yaw;
    const landed = 1 - T.MathUtils.smoothstep(way.long - far, 0.2, 3);
    const flying = T.MathUtils.smoothstep(far, 1.6, 4) * (1 - landed);
    const bank = T.MathUtils.clamp(Math.atan2(Math.sin(bend), Math.cos(bend)) * 5.2, -0.85, 0.85); // to the left if positive
    const flutter = Math.sin(seconds * 7 + i * 2) * 0.05;
    turn.set(pitch, yaw, (bank + flutter) * flying + 0.4 * landed); // in the grass it lies on one wing
    // Somebody puts it on the ramp, and later picks it up out of the grass
    const shown = Math.min(1, time * 3, (cycle - time) * 3);
    many!.setMatrixAt(i, spot.compose(at, turned.setFromEuler(turn), size.setScalar(SIZE * Math.max(0.001, shown))));
    return yaw;
  }

  return {
    /** Call every frame. `dark` is how dark it is outside, 0 to 1. */
    tick(seconds: number, delta: number, dark: number) {
      if (!many || !paint || !all.visible) return;
      paint.emissiveIntensity = 0.2 * dark;
      for (let i = 0; i < PLANES.length; i++) {
        // Without motion one is on the ramp and the others lie where they came down
        const time = calm ? (i ? cycle - 1 : 1) : (seconds + i * EVERY + 14) % cycle;
        const yaw = pose(i, time, seconds);
        tails.add(i, at, yaw, delta);
      }
      many.instanceMatrix.needsUpdate = true;
      tails.done();
    },
    /** They are gone while you fight up there. */
    show: (on: boolean) => void (all.visible = on),
  };
}

/** The lines that planes leave in the air, all in one mesh. */
function ribbons(colors: string[]) {
  const each = TAIL * 6; // two points for every piece
  const at = new Float32Array(colors.length * each);
  const shade = new Float32Array(colors.length * TAIL * 8);
  const index: number[] = [];
  for (const [n, color] of colors.entries()) {
    const { r, g, b } = new T.Color(color).lerp(new T.Color("#fffaf0"), 0.6);
    for (let i = 0; i < TAIL * 2; i++) shade.set([r, g, b, 0.6 * (1 - Math.floor(i / 2) / (TAIL - 1)) ** 1.4], (n * TAIL * 2 + i) * 4);
    for (let i = 0; i < TAIL - 1; i++) index.push(...[0, 1, 2, 2, 1, 3].map((k) => (n * TAIL + i) * 2 + k));
  }
  const shape = new T.BufferGeometry();
  const position = new T.BufferAttribute(at, 3).setUsage(T.DynamicDrawUsage);
  shape.setAttribute("position", position);
  shape.setAttribute("color", new T.BufferAttribute(shade, 4));
  shape.setIndex(index);
  const mesh = new T.Mesh(shape, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true }));
  mesh.frustumCulled = false;
  let since = 0;
  return {
    mesh,
    /** Where plane `n` is now. */
    add(n: number, { x, y, z }: T.Vector3, yaw: number, delta: number) {
      if (!n) since = since > 0.055 ? delta : since + delta;
      const from = n * each;
      if (since > 0.055) at.copyWithin(from + 6, from, from + each - 6);
      const sx = Math.cos(yaw) * 0.035;
      const sz = -Math.sin(yaw) * 0.035;
      const px = x + Math.sin(yaw) * 0.4;
      const pz = z + Math.cos(yaw) * 0.4;
      const jumped = Math.hypot(px - at[from], pz - at[from + 2]) > 2; // back on the ramp, or you looked away: nothing is behind it yet
      at[from] = px - sx;
      at[from + 1] = at[from + 4] = y + 0.14;
      at[from + 2] = pz - sz;
      at[from + 3] = px + sx;
      at[from + 5] = pz + sz;
      if (jumped) for (let i = 6; i < each; i += 6) at.copyWithin(from + i, from, from + 6);
    },
    done: () => void (position.needsUpdate = true),
  };
}
