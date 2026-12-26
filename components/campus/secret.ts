// The secret of the basement: a door in the side of its stairs, the tunnel behind it, and the cat that comes with whoever finds it.
import * as T from "three";
import { sheet, tone } from "./basement";
import { createCameraBoom, volume } from "./camera";
import { add, angleTo, ball, box, breathe, footprint, group, merge, mergeGently, type Paint, seeded, stringLights, type Vec3 } from "./kit";
import { buildCat } from "./pet";
import { FOOT, HATCH, HATCH_VIEW, SECRET } from "./plan";
import { prop } from "./props";
import { later, t } from "./say";
import { rug } from "./soft";
import { sounds } from "./sounds";
import { surfaced } from "./surface";
import type { Poke, Room, Toy } from "./toys";
import type { Solid } from "./walk";

/** Their numbers in shared.ts. */
const DOOR = 70, MEOW = 71, TAKEN = 72;
/** Seconds after somebody took the cat along until the next one is there. */
const NEXT = 6;
const { x0, x1, z0, z1 } = SECRET;
const X = (x0 + x1) / 2;
const [SPRING, TOP] = [1.95, 3.25]; // where the vault begins and ends
/** Where the cat sits and waits. */
const THRONE = { x: X + 0.5, y: 0.6, z: z1 - 1.15 };
/** The hole in the side of the stairs, for the board there. */
export const HOLE = { x: FOOT.x + 0.55, z0: HATCH.z - 0.39, z1: HATCH.z + 0.39, high: 1.72 };
/** A paw: the pad and four toes. */
const TOES = [[0, -0.012, 0.034], [-0.042, 0.03, 0.0145], [-0.015, 0.05, 0.0155], [0.015, 0.05, 0.0155], [0.042, 0.03, 0.0145]];

/** The print of a paw on the floor. */
function paw(to: T.Object3D, x: number, z: number, turn: number, paint: Paint) {
  const p = group(to, [x, 0.012, z], turn);
  for (const [px, pz, r] of TOES) add(p, new T.CircleGeometry(r, 10).rotateX(-Math.PI / 2), paint, [px, 0, pz]).castShadow = false;
}

/** The door, at its place in the basement: planks like the board it is in, with light behind the cracks. It turns by `rotation.y` of what is called "hatch". */
export function createHatch(root: T.Object3D, paint: T.Material) {
  const { x, z0: a, z1: b, high } = HOLE;
  const inside = add(root, new T.BoxGeometry(1, high + 0.1, b - a), new T.MeshBasicMaterial({ color: "#1c0f08", side: T.BackSide }), [x - 0.503, (high + 0.1) / 2 - 0.04, HATCH.z]);
  inside.castShadow = false;
  const light = add(root, new T.PlaneGeometry(b - a, high).rotateY(Math.PI / 2), new T.MeshBasicMaterial({ color: "#ffb052", toneMapped: false }), [x - 0.036, high / 2, HATCH.z]);
  light.name = "hatch-light";
  const door = group(root, [x - 0.012, 0, b]);
  door.name = "hatch";
  door.userData.moves = true;
  const wide = (b - a - 0.012) / 5;
  for (let i = 0; i < 5; i++) box(door, [0.026, high - 0.02, wide - 0.005], `planks ${["#6d4f3a", "#664935", "#735440"][i % 3]}`, [0, high / 2, -0.006 - wide * (i + 0.5)], 0.004);
  for (const y of [0.3, 1.38]) box(door, [0.02, 0.09, wide * 5 - 0.06], "planks #5a3d2c", [-0.022, y, -0.4], 0.004);
  // Somebody scratched a paw into it, low down
  const mark = group(door, [0.0145, 0.42, -0.4]);
  mark.rotation.set(0, Math.PI / 2, 0);
  for (const [px, py, r] of TOES) add(mark, new T.CircleGeometry(r, 12), "wood #c9986a", [px, py, 0]);
  merge(door, paint);
  for (const [px, pz, turn] of [[303.62, 2.2, 0.15], [303.75, 2.62, -0.1], [303.62, 3.05, 0.1], [303.73, 3.48, -0.25], [303.52, 3.9, -0.8]]) paw(root, px, pz, turn, "dull #54493d");
}

/** The tunnel at its place in the world, like the rooms of basement.ts. */
export async function createSecret(calm: boolean) {
  const root = new T.Group();
  const paint = surfaced();
  const random = seeded(7);
  const things = group(root, [0, 0, 0]);
  const walls = group(root, [0, 0, 0]);
  const half = (x1 - x0) / 2;
  /** Up the left wall, over the vault and down the right one, `u` from 0 to 1. */
  const round = (u: number): [x: number, y: number] => {
    const side = u < 0.28 ? u / 0.28 : u > 0.72 ? (1 - u) / 0.28 : 1;
    if (side < 1) return [u < 0.5 ? x0 : x1, side * SPRING];
    const a = Math.PI * (1 - (u - 0.28) / 0.44);
    return [X + Math.cos(a) * half, SPRING + Math.sin(a) * (TOP - SPRING)];
  };
  const [around, long] = [8.1, z1 - z0];
  let count = sheet(walls, "brick #b8a68c", [40, 26], (u, v) => [...round(v), z1 - u * long], [long, around]);
  // Flat, and wider than the vault so that it closes the ends all round
  for (const [z, turn] of [[z1, 1], [z0, -1]]) count += sheet(walls, "brick #a8967c", [14, 8], (u, v) => [X - (u * 2 - 1) * (half + 0.2) * turn, v * (TOP + 0.2), z], [half * 2 + 0.4, TOP + 0.2]);
  count += sheet(walls, "soil #7d6349", [10, 40], (u, v) => {
    const edge = Math.min(u, 1 - u);
    return [x0 + u * (x1 - x0), edge < 0.05 ? 0.05 : 0.004 + 0.008 * Math.sin(v * 90 + u * 30), z1 - v * long];
  }, [x1 - x0, long]);
  await breathe();
  tone(await mergeGently(walls, paint), count, ({ x, y, z }, c) => {
    const corner = Math.exp(-Math.max(0, y) / 0.3) * Math.exp(-Math.min(x - x0, x1 - x) / 0.3);
    c.multiplyScalar((1 - 0.4 * corner) * (1 - 0.45 * Math.exp(-(z - z0) / 1.5)));
  });

  // Beams that hold it up
  for (let z = z0 + 1.6; z < z1 - 2.6; z += 2.3) {
    for (const s of [-1, 1]) box(things, [0.13, SPRING + 0.42, 0.14], "planks #5c4030", [X + s * (half - 0.09), (SPRING + 0.42) / 2, z], 0.012);
    box(things, [half * 2 - 0.12, 0.15, 0.15], "planks #664836", [X, SPRING + 0.48, z], 0.012).rotation.z = (random() - 0.5) * 0.03;
  }
  // The way back: the same planks from behind
  box(things, [1.02, 1.86, 0.05], "planks #4a3325", [X, 0.93, z0 + 0.03], 0.01);
  for (let i = 0; i < 5; i++) box(things, [0.16, 1.7, 0.03], `planks ${i % 2 ? "#735440" : "#6d4f3a"}`, [X - 0.34 + i * 0.17, 0.87, z0 + 0.065], 0.005);
  for (const y of [0.35, 1.4]) box(things, [0.8, 0.09, 0.025], "planks #5a3d2c", [X, y, z0 + 0.09], 0.004);

  const solids: Solid[] = [];
  /** Something that stands there, and how far round its middle you can't walk, or all of it. */
  const stand = (name: string, x: number, z: number, turn: number, r: number | true, y = 0, size = 1, tint?: string) => {
    const { x0: a, x1: b, z0: c, z1: d } = footprint(prop(things, name, [x, y, z], turn, size, tint));
    if (r) solids.push(r === true ? { x0: a, x1: b, z0: c, z1: d } : { x0: x - r, x1: x + r, z0: z - r, z1: z + r });
  };
  stand("rails/barrel", x0 + 0.42, z0 + 3.1, 0.4, 0.3);
  stand("rails/crate", x1 - 0.42, z0 + 4.6, 0.2, true);
  stand("rails/crate-low", x1 - 0.45, z0 + 4.6, 0.7, 0, 0.46, 0.8);
  stand("basement/lantern", x1 - 0.42, z0 + 4.55, 0, 0, 0.74, 0.8);
  stand("rails/rocks", x0 + 0.3, z0 + 6.3, 1.2, true, -0.06, 0.55);
  stand("rails/bucket", x0 + 0.38, z0 + 7.7, 0.5, 0.17);
  // Its den, at the end
  rug(things, 1.28, "fabric #8e3b46", [X, 0.022, z1 - 1.55]);
  rug(things, 1.08, "fabric #d9a441", [X, 0.026, z1 - 1.55]);
  rug(things, 0.94, "fabric #2f5d62", [X, 0.03, z1 - 1.55]);
  stand("rails/crate", THRONE.x, THRONE.z, 0.06, true);
  prop(things, "lounge/cushion", [THRONE.x, 0.52, THRONE.z - 0.2], 0, [0.86, 0.9, 0.9], "#e2654f").rotation.x = Math.PI / 2;
  stand("lounge/beanbag", x0 + 0.62, z1 - 0.95, 2.2, 0.36, 0, 0.8, "#7fa7a0");
  stand("basement/crate", x1 - 0.42, z1 - 0.6, 0.3, true);
  stand("lounge/book-pile", x1 - 0.42, z1 - 0.6, 0.8, 0, 0.26);
  stand("basement/lantern", x1 - 0.5, z1 - 1.35, 0.4, 0.12);
  // Wool to chase
  for (const [x, z, r, color] of [[X + 0.72, z1 - 2.1, 0.095, "#d8556b"], [X - 0.62, z1 - 2.35, 0.075, "#4c8fd0"], [X + 0.45, z1 - 2.5, 0.06, "#efb13c"]] as const) {
    ball(things, r, `knit ${color}`, [x, r + 0.03, z]);
    for (let i = 0; i < 4; i++) add(things, new T.TorusGeometry(r, r * 0.075, 5, 20), `knit ${color}`, [x, r + 0.03, z]).rotation.set(i * 0.8, i * 1.3, 0);
  }
  let [x, side] = [X, 1];
  for (let z = z0 + 0.7; z < z1 - 2.9; z += 0.4) {
    side = -side;
    x += (random() - 0.5) * 0.18;
    paw(things, x + side * 0.07, z, (random() - 0.5) * 0.3, "dull #d9c7a4");
  }
  await breathe();
  await mergeGently(things, paint);

  // Bulbs along the vault, and its face in neon over the throne
  const bulbs = new T.MeshBasicMaterial({ color: "#ffcf8a", toneMapped: false });
  const cords = Array.from({ length: 41 }, (_, i) => new T.Vector3(X + (Math.floor(i / 5) % 2 ? 1 : -1) * 0.5 * Math.sin(((i % 5) / 5) * Math.PI), TOP - 0.2 - 0.16 * Math.sin(((i % 5) / 5) * Math.PI), z0 + 0.5 + (i / 40) * (long - 1)));
  stringLights(root, cords, bulbs, 0.03);
  const neon = new T.MeshBasicMaterial({ color: "#ff5f8f", toneMapped: false });
  const blue = new T.MeshBasicMaterial({ color: "#59d8ff", toneMapped: false });
  const line = (points: [number, number][], glow: T.Material, closed = false) => {
    const path = new T.CurvePath<T.Vector3>();
    const at = [...points, ...(closed ? [points[0]] : [])].map(([px, py]) => new T.Vector3(X - px, 2.05 + py, z1 - 0.05));
    at.slice(1).forEach((p, i) => path.add(new T.LineCurve3(at[i], p)));
    add(root, new T.TubeGeometry(path, at.length * 8, 0.011, 6), glow, [0, 0, 0]);
  };
  const chin = Array.from({ length: 17 }, (_, i) => Math.PI * (0.8 + (i / 16) * 1.4)).map((a): [number, number] => [Math.cos(a) * 0.4, Math.sin(a) * 0.3]);
  line([...chin, [0.36, 0.44], [0.16, 0.27], [-0.16, 0.27], [-0.36, 0.44]], neon, true);
  for (const s of [-1, 1]) {
    line([[s * 0.03, 0.09], [s * 0.27, 0.11], [s * 0.24, -0.03], [s * 0.1, -0.05]], blue, true);
    line([[0, -0.13], [s * 0.05, -0.18], [s * 0.11, -0.15]], neon);
    line([[s * 0.3, -0.1], [s * 0.52, -0.06]], neon);
    line([[s * 0.29, -0.15], [s * 0.5, -0.17]], neon);
  }
  line([[-0.04, 0.08], [0.04, 0.08]], blue);

  root.traverse((node) => {
    if (node instanceof T.Mesh) node.castShadow = false; // no lamp down here casts one
  });
  solids.push({ x0: x0 - 4, x1: x0 + 0.05, z0: z0 - 4, z1: z1 + 4 }, { x0: x1 - 0.05, x1: x1 + 4, z0: z0 - 4, z1: z1 + 4 }, { x0: x0 - 4, x1: x1 + 4, z0: z0 - 4, z1: z0 + 0.1 }, { x0: x0 - 4, x1: x1 + 4, z0: z1, z1: z1 + 4 });
  return {
    group: root,
    solids,
    hides: [],
    paints: [paint],
    lamps: [
      { at: [X, 2.45, z0 + 1.6] as Vec3, strength: 5, color: "#ffd6a6" }, { at: [X, 2.45, z0 + 5.4] as Vec3, strength: 6, color: "#ffd6a6" }, { at: [X, 2.45, z0 + 9] as Vec3, strength: 6, color: "#ffd6a6" },
      { at: [X, 2.1, z1 - 0.6] as Vec3, strength: 4, color: "#ff7fa6" }, { at: [X, 2.5, z1 - 2.2] as Vec3, strength: 8, color: "#ffe6c6" },
    ],
    /** You never see it from outside: the camera stays in here with you. */
    boom: createCameraBoom([volume({ x0: x0 - 4, x1: x0, z0: z0 - 9, z1: z1 + 9 }, -1, 9), volume({ x0: x1, x1: x1 + 4, z0: z0 - 9, z1: z1 + 9 }, -1, 9), volume({ x0, x1, z0: z0 - 9, z1: z0 }, -1, 9), volume({ x0, x1, z0: z1, z1: z1 + 9 }, -1, 9), volume({ x0, x1, z0, z1 }, SPRING + 0.2, 9)]),
    tick(seconds: number) {
      if (!calm) neon.color.set("#ff5f8f").multiplyScalar(Math.sin(seconds * 31) * Math.sin(seconds * 1.7) > 0.93 ? 0.5 : 1);
    },
  };
}

/**
 * What you can do about it. `sneak` takes you through the door, `got` is called when the cat comes with you, `who` gives somebody's number in the building
 * and `quiet` is while a cat should keep its mouth shut.
 */
export function createSecretToy(room: Room, { sneak, got, who, quiet }: { sneak: () => void; got: () => void; who: (id: number) => number; quiet: () => boolean }) {
  const { shared, you } = room;
  /** How loud something is for you there, 0 to 1. */
  const loud = (x: number, z: number) => Math.max(0, 1 - Math.hypot(you.at.x - x, you.at.z - z) / 9);
  const since = (key: number) => (shared.now() - (shared.get(key)?.at ?? -1e9)) / 1000;
  const cat = buildCat("ginger");
  cat.group.position.set(THRONE.x, THRONE.y, THRONE.z);
  cat.group.rotation.y = Math.PI + 0.35; // to whoever comes in
  cat.group.scale.setScalar(1.25);
  cat.group.visible = false;
  let [door, glow]: (T.Object3D | undefined)[] = [];
  let next = 0; // when a cat says something by itself
  let entering = 0; // seconds until you go in
  let found = false;
  const mine = () => room.people()[0]?.person;
  const meow = () => shared.set(MEOW);

  shared.on(DOOR, (_, fresh) => fresh && sounds.creak(loud(HATCH.x, HATCH.z)));
  shared.on(MEOW, ({ by }, fresh) => {
    const them = fresh ? room.people().find(({ i }) => i === who(by)) : undefined;
    if (!them?.person?.pet) return;
    them.person.meow();
    sounds.meow(0.5 * loud(them.at.x, them.at.z));
  });

  /** How far the next cat is on its cushion: 0 is not there, 1 sits. */
  const back = () => Math.max(0, Math.min(1, (since(TAKEN) - NEXT) / 0.6));
  shared.on(TAKEN, (_, fresh) => fresh && sounds.purr(0.8 * loud(THRONE.x, THRONE.z)));

  let looking = false; // at the door
  const open = () => {
    looking = true;
    shared.set(DOOR);
    entering = 0.9;
  };
  const knock: Poke = {
    label: later("Who is meowing?"), at: [HATCH.x - 0.6, 1.1, HATCH.z], reach: 1.25,
    act() {
      looking = true;
      if (found) return open();
      room.ask(t("A voice behind the planks: “Password?”"), (right) => {
        if (right) open();
        else if (right === false) room.note(t("“Wrong. Meow.” Try again."), [HATCH.x - 0.6, 1.2, HATCH.z]);
      });
    },
  };
  const inside: Poke = { ...knock, label: later("The secret door") };
  const take: Poke = {
    label: later("Take the cat along"), at: [THRONE.x, 1.1, THRONE.z], reach: 2.4,
    act() {
      found = true;
      shared.set(TAKEN);
      got();
      room.note(t("It lives on your head now. Under Moves it meows, and you can take it off."), [x0 + 0.3, 1.3, THRONE.z]); // not over the cat, or under the buttons of a phone
      next = 1.2;
    },
  };

  const toy = {
    /** In its den. When somebody takes it along, the next one comes. */
    cat: cat.group,
    /** Whether you have found it before: then the door knows you. */
    know: (yes: boolean) => void (found = yes),
    meow() {
      if (since(MEOW) > 0.4) meow();
    },
    pokes(): Poke[] {
      if (you.at.x < 200 || entering) return [];
      return you.at.z < 30 ? [found ? inside : knock] : mine()?.pet || back() < 1 ? [] : [take];
    },
    tick(seconds: number, delta: number) {
      next -= delta;
      if (entering && (entering = Math.max(0, entering - delta)) === 0) sneak();
      if (next <= 0 && !quiet()) {
        const near = you.at.x > 200 && !mine()?.pet && back() === 1;
        next = near ? 5 + Math.random() * 4 : 45 + Math.random() * 60;
        if (mine()?.pet) meow();
        else if (near) {
          // You hear it through the planks, and it calls you when you are in there
          const volume = you.at.z > 30 ? 0.5 * loud(THRONE.x, THRONE.z) + 0.05 : you.at.z > -30 ? 0.22 * loud(HATCH.x, HATCH.z) ** 2 : 0;
          sounds.meow(volume);
          cat.meow();
        }
      }
      if (you.at.x < 200) return;
      if (looking) room.stage.yaw = angleTo(room.stage.yaw, HATCH_VIEW, 1 - Math.exp(-delta * 5));
      if (Math.abs(Math.sin((room.stage.yaw - HATCH_VIEW) / 2)) < 0.02) looking = false;
      door ??= room.stage.room.getObjectByName("hatch");
      glow ??= room.stage.room.getObjectByName("hatch-light");
      if (door && glow) {
        const s = since(DOOR);
        const wide = T.MathUtils.smoothstep(s, 0, 0.8) - T.MathUtils.smoothstep(s, 3.2, 4.2);
        door.rotation.y = 1.75 * wide;
        glow.visible = wide < 0.02;
      }
      const here = back();
      cat.group.visible = you.at.z > 30 && here > 0;
      // Up from behind the crate
      cat.group.position.set(THRONE.x, THRONE.y - 0.5 * (1 - here) + 0.9 * here * (1 - here), THRONE.z + 0.3 * (1 - here));
      if (cat.group.visible) cat.tick(seconds, "sit", 0, room.stage.calm);
    },
  };
  return toy satisfies Toy;
}
