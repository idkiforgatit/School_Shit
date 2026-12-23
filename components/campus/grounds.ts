// Everything round the building: the yard, the front lawn, the street and the town.
import * as T from "three";
import { bigTree, lawn, type Patch, planting, tree } from "./foliage";
import { add, ball, block, box, COLOR, drawn, footprint, group, merge, rod, seeded, stringLights, type Vec3, wedge } from "./kit";
import { DOOR_TREES, FENCE_Z, HALL, HOUSE, OUTER, PICNIC, SWINGS, TREE, WORLD } from "./plan";
import type { Paints } from "./shell";
import type { Solid, Spot2 } from "./walk";

const { cream, teal, coral, yellow, wood, oak, dark, purple, blue } = COLOR;
const GRASS = "grass #5f8339";
const PAVING = ["#d3bf9f", "#c8b390", "#dccbad"].map((c) => `stone ${c}`);
const POST = "dull #3a2f38"; // painted iron
const ROAD = "asphalt #6f6b72";
const ROAD_Z = -34; // the road behind the yard
const STREET_Z = 22.4;

/** Somebody, and how far they swing if they sit on a swing, in radians. */
export type Swinger = Spot2 & { sway?: number };

/** Something tall outside that disappears while it is between the camera and you. */
export type Tall = { thing: T.Object3D; box: T.Box3 };

export function buildGrounds(room: T.Object3D, paints: Paints, solids: Solid[], font: string, few: boolean) {
  // The yard and the front, two meshes with shadows
  const back = group(room, [0, 0, 0]);
  const front = group(room, [0, 0, 0]);
  const flat = group(room, [0, 0, 0]); // what lies on the ground and needs none
  const lamps = group(room, [0, 0, 0]); // bulbs of the lamps outside
  const garden = planting(room, true);
  const { bush, flowers } = garden;
  const bare: Patch[] = []; // where no grass grows
  const tall: Tall[] = [];
  const pools: [x: number, z: number, radius: number][] = []; // lamplight on the ground
  const solid = (thing: T.Object3D) => solids.push(footprint(thing));
  const random = seeded(77);

  function hide(thing: T.Object3D) {
    merge(thing, paints.outside);
    tall.push({ thing, box: new T.Box3().setFromObject(thing) });
  }
  function lampPost(to: T.Object3D, x: number, z: number, side: number) {
    const l = group(to, [x, 0, z]);
    rod(l, 0.09, 0.3, POST, [0, 0.15, 0], 0.07);
    rod(l, 0.045, 3.7, POST, [0, 1.95, 0], 0.035);
    rod(l, 0.028, 0.8, POST, [0, 3.8, side * 0.36]).rotation.x = Math.PI / 2;
    rod(l, 0.2, 0.16, POST, [0, 3.76, side * 0.72], 0.08);
    rod(lamps, 0.15, 0.09, "#ffffff", [x, 3.65, z + side * 0.72], 0.17, 6);
    pools.push([x, z + side * 0.72, 3.4]);
  }
  /** Slabs with small gaps between them. */
  function pave(x0: number, x1: number, z0: number, z1: number, size = 0.8) {
    const [across, along] = [Math.round((x1 - x0) / size), Math.round((z1 - z0) / size)];
    const [w, d] = [(x1 - x0) / across, (z1 - z0) / along];
    bare.push([x0, x1, z0, z1]);
    block(flat, [x1 - x0, 0.02, z1 - z0], "soil #8d7a5e", [(x0 + x1) / 2, -0.004, (z0 + z1) / 2]);
    for (let i = 0; i < across; i++)
      for (let k = 0; k < along; k++)
        add(flat, new T.PlaneGeometry(w - 0.022, d - 0.022).rotateX(-Math.PI / 2), PAVING[Math.floor(random() * 3)], [x0 + (i + 0.5) * w, 0.016, z0 + (k + 0.5) * d]);
  }
  function fence([ax, az]: [number, number], [bx, bz]: [number, number], color: string) {
    const long = Math.hypot(bx - ax, bz - az);
    const f = group(az + bz < 0 ? back : front, [(ax + bx) / 2, 0, (az + bz) / 2], Math.atan2(az - bz, bx - ax));
    for (const y of [0.32, 0.74]) box(f, [long, 0.07, 0.04], color, [0, y, 0], 0);
    const count = Math.round(long / 0.3);
    for (let i = 0; i <= count; i++) {
      const post = i % 8 === 0;
      const at: Vec3 = [(i / count - 0.5) * long, post ? 0.56 : 0.5, post ? 0 : 0.035];
      if (post) box(f, [0.12, 1.12, 0.12], color, at, 0.012);
      else block(f, [0.13, 0.86, 0.03], color, at);
    }
  }
  const grass = (from: number, to: number, back: number, front: number) => block(flat, [to - from, 0.05, front - back], GRASS, [(from + to) / 2, -0.031, (back + front) / 2]);
  const [w0, w1, n0, n1] = [HOUSE.x0 - OUTER, HOUSE.x1 + OUTER, HOUSE.z0 - OUTER, HOUSE.z1 + OUTER];
  bare.push([w0, w1, n0, n1]);
  grass(-32, 46, -44, n0);
  grass(-32, 46, n1, 36);
  grass(-32, w0, n0, n1);
  grass(w1, 46, n0, n1);

  /* ---------- the yard ---------- */
  pave(-7.6, 12, -8.2, HOUSE.z0); // on under the wall, for when that is hidden
  hopscotch(room, 3.1, -11.3, font);
  pave(8.2, 9.8, -14.6, -8.2);

  // The big tree, with a bench all round it
  const trunk = group(back, [TREE.x, 0, TREE.z]);
  const crown = group(room, [TREE.x, 0, TREE.z]);
  bigTree(trunk, crown);
  tall.push({ thing: crown, box: new T.Box3().setFromObject(crown) });
  rod(trunk, 1.5, 0.05, "soil #5b4230", [0, -0.015, 0]);
  bare.push([TREE.x - 1.35, TREE.x + 1.35, TREE.z - 1.35, TREE.z + 1.35]);
  for (let i = 0; i < 8; i++) {
    const side = group(trunk, [0, 0, 0], (i * Math.PI) / 4);
    for (const r of [0.88, 1.08, 1.28]) box(side, [r * 0.83, 0.05, 0.18], oak, [0, 0.4, r], 0);
    box(side, [0.08, 0.38, 0.4], wood, [0, 0.19, 1.08], 0);
  }
  solids.push({ x0: TREE.x - 1.25, x1: TREE.x + 1.25, z0: TREE.z - 1.25, z1: TREE.z + 1.25 });

  // Tables to study at, under string lights
  for (const [i, { x, z }] of PICNIC.entries()) {
    const t = group(back, [x, 0, z]);
    for (const at of [-0.28, 0, 0.28]) box(t, [2, 0.05, 0.26], oak, [0, 0.72, at], 0);
    for (const s of [-1, 1]) {
      box(t, [2, 0.05, 0.3], oak, [0, 0.43, s * 0.7], 0);
      box(t, [0.08, 0.08, 1.6], wood, [s * 0.75, 0.38, 0], 0);
      for (const q of [-1, 1]) box(t, [0.08, 0.78, 0.08], wood, [s * 0.75, 0.35, q * 0.3], 0).rotation.x = -q * 0.4;
    }
    box(t, [0.3, 0.05, 0.22], i ? teal : purple, [0.6, 0.77, 0.12], 0).rotation.y = 0.3;
    box(t, [0.28, 0.04, 0.2], i ? yellow : coral, [0.6, 0.815, 0.12], 0).rotation.y = -0.1;
    box(t, [0.4, 0.01, 0.28], "paper #fdf4df", [-0.3, 0.75, -0.18], 0).rotation.y = 0.15;
    rod(t, 0.04, 0.17, `gloss ${blue}`, [-0.75, 0.83, 0.16]);
    rod(t, 0.022, 0.04, "dull #cfd6dd", [-0.75, 0.93, 0.16]);
    solid(t);
  }
  pools.push([4, -17.8, 6.5]);
  const poles: Vec3[] = [[-1.1, 3.5, -21], [8, 3.5, -20.4], [8, 3.5, -14.6], [0, 3.5, -15.2]];
  for (const [x, y, z] of poles) {
    rod(back, 0.06, y, wood, [x, y / 2, z], 0.045, 6);
    rod(back, 0.2, 0.24, `stone ${coral}`, [x, 0.12, z], 0.22);
    solids.push({ x0: x - 0.2, x1: x + 0.2, z0: z - 0.2, z1: z + 0.2 });
  }
  const wires = group(room, [0, 0, 0]);
  for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2]]) {
    const [from, to] = [new T.Vector3(...poles[a]), new T.Vector3(...poles[b])];
    const count = Math.round(from.distanceTo(to) / 0.6);
    const spot = (i: number) => from.clone().lerp(to, i / count).setY(3.5 - Math.sin((i / count) * Math.PI) * 0.55);
    stringLights(wires, Array.from({ length: count + 1 }, (_, i) => spot(i)), "#ffffff", 0.045);
  }

  court(flat, back, solids, pools);
  bare.push([9.9, 20.5, -24.4, -14.8], [-12.5, -7.9, -21.4, -17.8]);
  const swings = swingSet(room, back, paints, solids);

  /* ---------- the front ---------- */
  const { x0, x1, z0 } = WORLD;
  pave(HALL.x - 1.2, HALL.x + 1.2, HOUSE.z1 + OUTER, FENCE_Z + 0.2);
  for (const s of [-1, 1]) {
    const edge = HALL.x + s * 1.55;
    block(flat, [0.62, 0.06, 8.5], "soil #5b4230", [edge, -0.01, 11.4]);
    bare.push([edge - 0.31, edge + 0.31, 7.2, 15.6]);
    flowers(edge, 0, 11.4, 34, 0.34, 8.2);
    for (const z of [8.6, 11.4, 14.2]) {
      rod(front, 0.04, 0.62, POST, [edge, 0.31, z]);
      rod(front, 0.13, 0.05, POST, [edge, 0.79, z], 0.05);
      rod(lamps, 0.075, 0.14, "#ffffff", [edge, 0.69, z], 0.075, 6);
      pools.push([edge, z, 1.7]);
    }
    solids.push({ x0: edge - 0.2, x1: edge + 0.2, z0: 7, z1: 15.4 });
    // The clipped trees that stand by the door, drawn by entrance() in shell.ts
    const tree = HALL.x + s * DOOR_TREES.x;
    solids.push({ x0: tree - 0.48, x1: tree + 0.48, z0: HOUSE.z1 + DOOR_TREES.z - 0.48, z1: HOUSE.z1 + DOOR_TREES.z + 0.48 });
    // Gateposts with lanterns
    const post = group(front, [edge, 0, FENCE_Z]);
    box(post, [0.44, 1.25, 0.44], "brick #b9664f", [0, 0.62, 0], 0);
    box(post, [0.56, 0.1, 0.56], "stone #efe2cc", [0, 1.3, 0]);
    box(post, [0.26, 0.05, 0.26], POST, [0, 1.38, 0], 0);
    box(post, [0.3, 0.06, 0.3], POST, [0, 1.68, 0], 0);
    rod(post, 0.13, 0.12, POST, [0, 1.76, 0], 0.02, 4);
    box(lamps, [0.19, 0.26, 0.19], "#ffffff", [edge, 1.53, FENCE_Z], 0);
    pools.push([edge, FENCE_Z, 2.6]);
    solid(post);
  }
  pools.push([HALL.x, 7.2, 3]);
  // Beds under the windows
  for (const [from, to] of [[HOUSE.x0, HALL.x - 3.6], [HALL.x + 3.6, HOUSE.x1]]) {
    const [x, w] = [(from + to) / 2, to - from];
    box(flat, [w, 0.16, 0.66], "stone #cdb898", [x, 0.0, HOUSE.z1 + OUTER + 0.34], 0.015);
    block(flat, [w - 0.12, 0.1, 0.54], "soil #5b4230", [x, 0.045, HOUSE.z1 + OUTER + 0.33]);
    bare.push([from - 0.1, to + 0.1, HOUSE.z1, HOUSE.z1 + OUTER + 0.7]);
    for (let at = from + 0.5; at < to; at += 1.05) bush(at, HOUSE.z1 + OUTER + 0.28, 0.72, 0.46, 0.55);
    flowers(x, 0.09, HOUSE.z1 + OUTER + 0.5, Math.round(w * 2), w - 0.3, 0.12);
    solids.push({ x0: from, x1: to, z0: HOUSE.z1, z1: HOUSE.z1 + OUTER + 0.62 });
  }
  bikes(front, 4.6, 8.9, solid);

  fence([x0, z0], [x1, z0], oak);
  for (const x of [x0, x1]) fence([x, z0], [x, FENCE_Z], oak);
  for (const [from, to] of [[x0, HALL.x - 1.77], [HALL.x + 1.77, x1]]) {
    fence([from, FENCE_Z], [to, FENCE_Z], cream);
    solids.push({ x0: from, x1: to, z0: FENCE_Z - 0.08, z1: FENCE_Z + 0.08 });
  }
  pave(-60, 74, FENCE_Z + 0.2, 18.3, 1.05);

  for (const [x, z, size] of [[1.9, 10.6, 1.25], [16.4, 10.2, 1.3], [-9.8, 9, 1.5], [24.4, 8, 1.45], [-10.6, -8.8, 1.3], [24.2, -9.5, 1.5], [-10.9, -23.4, 1.2], [23.6, -20.5, 1.6]]) {
    const thing = tree(z < 0 ? back : front, room, x, z, size, x * 31 + z);
    tall.push({ thing, box: new T.Box3().setFromObject(thing) });
    solids.push({ x0: x - 0.25, x1: x + 0.25, z0: z - 0.25, z1: z + 0.25 });
  }
  for (let i = 0; i < 26; i++) {
    const x = x0 + 1 + (i / 25) * (x1 - x0 - 2);
    if (x < 9.6 || x > 20.6) bush(x, z0 + 0.6, 1.2, 0.8 + random() * 0.2, 0.7 + random() * 0.35);
  }

  /* ---------- the street ---------- */
  block(flat, [220, 0.05, 6.8], ROAD, [7, -0.012, STREET_Z]);
  for (const z of [18.45, STREET_Z + 3.6]) box(flat, [220, 0.12, 0.24], "stone #d9cdb6", [7, 0.02, z], 0.02);
  for (let x = -90; x < 104; x += 3.4) if (Math.abs(x - HALL.x) > 3) block(flat, [1.5, 0.02, 0.12], "asphalt #f3e6d0", [x, 0.009, STREET_Z]);
  for (let i = 0; i < 7; i++) block(flat, [0.42, 0.02, 5.6], "asphalt #f7eedb", [HALL.x - 2.4 + i * 0.8, 0.01, STREET_Z]);
  for (const x of [-22, -8, 25, 39]) lampPost(front, x, STREET_Z + 4, -1);
  for (const x of [-1.5, 19.5]) lampPost(front, x, 18.05, 1);
  hide(bus(room, 25, 20.4));

  const town = buildTown(room, paints, { lampPost, random });
  garden.done();
  const blades = lawn(room, bare, GRASS.slice(6), few);
  merge(wires, paints.lamps).castShadow = false;
  for (const half of [back, front]) merge(half, paints.outside);
  const ground = merge(flat, paints.outside);
  ground.castShadow = false;
  ground.userData.ground = true; // nothing that casts darkness, for light.ts
  merge(lamps, paints.lamps).castShadow = false;

  // Pools of lamplight
  const glow = drawn(64, 64, (g) => {
    const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, "#ffffff");
    fade.addColorStop(0.5, "#6a6a6a");
    fade.addColorStop(1, "#000000");
    g.fillStyle = fade;
    g.fillRect(0, 0, 64, 64);
  });
  const light = new T.MeshBasicMaterial({ map: glow, color: "#000000", blending: T.AdditiveBlending, depthWrite: false, fog: false });
  const spots = new T.InstancedMesh(new T.CircleGeometry(1, 20).rotateX(-Math.PI / 2), light, pools.length);
  for (const [i, [x, z, r]] of pools.entries()) spots.setMatrixAt(i, new T.Matrix4().makeScale(r, 1, r).setPosition(x, 0.045, z));
  room.add(spots);

  return {
    tall,
    grass: blades.material,
    blades: blades.mesh,
    dispose: blades.dispose,
    /** How dark it is, 0 to 1. */
    setDark(k: number) {
      light.color.set("#a8662c").multiplyScalar(k);
      spots.visible = k > 0.02;
    },
    tick(seconds: number, people: Swinger[]) {
      swings.tick(seconds, people);
      town.tick(seconds);
      blades.follow(people[0]);
    },
  };
}

/** Numbered squares painted on the ground, leading out into the yard. */
function hopscotch(to: T.Object3D, x: number, z: number, font: string) {
  const [red, green, gold, violet, chalk] = ["#e2654f", "#2f7f86", "#e0a02f", "#6a55a8", "#fdf4df"];
  const picture = drawn(256, 768, (g) => {
    g.lineWidth = 6;
    g.strokeStyle = chalk;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `700 62px ${font}`;
    const top = (row: number) => 678 - row * 88;
    for (const [i, [cx, row, color]] of ([[128, 0, red], [128, 1, green], [128, 2, gold], [82, 3, violet], [174, 3, red], [128, 4, green], [82, 5, gold], [174, 5, violet]] as const).entries()) {
      g.fillStyle = color;
      g.fillRect(cx - 42, top(row), 84, 84);
      g.strokeRect(cx - 42, top(row), 84, 84);
      g.fillStyle = chalk;
      g.fillText(String(i + 1), cx, top(row) + 46);
    }
    g.fillStyle = red;
    g.beginPath();
    g.arc(128, 236, 86, Math.PI, 0);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = chalk;
    g.fillText("9", 128, 200);
  });
  const paint = new T.MeshStandardMaterial({ map: picture, transparent: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 });
  add(to, new T.PlaneGeometry(1.7, 5.1).rotateX(-Math.PI / 2), paint, [x, 0.02, z]).castShadow = false;
}

/** Half a basketball court, the hoop facing the building. */
function court(flat: T.Object3D, near: T.Object3D, solids: Solid[], pools: [number, number, number][]) {
  const f = group(flat, [15.2, 0, -24.3]);
  const c = group(near, [15.2, 0, -24.3]);
  const line = "asphalt #fdf4df";
  block(f, [10.4, 0.03, 9.4], "asphalt #3d868c", [0, 0, 4.7]);
  block(f, [3.4, 0.032, 4.3], "asphalt #cf6a54", [0, 0.002, 2.2]);
  for (const s of [-1, 1]) {
    block(f, [0.07, 0.034, 9.3], line, [s * 5.1, 0.004, 4.7]);
    block(f, [0.07, 0.034, 4.3], line, [s * 1.7, 0.004, 2.2]);
  }
  for (const [w, z] of [[10.27, 0.05], [10.27, 9.35], [3.47, 4.35]]) block(f, [w, 0.034, 0.07], line, [0, 0.004, z]);
  const arc = (radius: number, z: number, from: number) =>
    add(f, new T.RingGeometry(radius - 0.035, radius + 0.035, 40, 1, from, Math.PI).rotateX(-Math.PI / 2), line, [0, 0.022, z]);
  arc(4.3, 1.1, Math.PI);
  arc(1.1, 4.35, Math.PI);
  arc(1.1, 9.35, 0);

  rod(c, 0.09, 3.1, POST, [0, 1.55, -0.45], 0.08);
  box(c, [0.1, 0.1, 0.9], POST, [0, 2.95, -0.05], 0.01);
  box(c, [1.7, 1.1, 0.06], "gloss #f7f1e4", [0, 3.05, 0.4], 0.02);
  for (const y of [3.18, 2.76]) box(c, [0.62, 0.05, 0.02], coral, [0, y, 0.44], 0);
  for (const s of [-1, 1]) box(c, [0.05, 0.46, 0.02], coral, [s * 0.29, 2.97, 0.44], 0);
  add(c, new T.TorusGeometry(0.24, 0.018, 8, 28), `gloss ${coral}`, [0, 2.7, 0.7]).rotation.x = Math.PI / 2;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const cord = rod(c, 0.008, 0.4, "fabric #fdf4df", [Math.sin(a) * 0.19, 2.5, 0.7 + Math.cos(a) * 0.19], 0.008, 3);
    cord.rotation.set(Math.cos(a) * 0.25, 0, -Math.sin(a) * 0.25);
  }
  solids.push({ x0: 15, x1: 15.4, z0: -25, z1: -24.5 });
  pools.push([15.2, -21, 4.6]);
}

/** A frame with two swings that sway a little, until somebody sits on one. */
function swingSet(room: T.Object3D, near: T.Object3D, paints: Paints, solids: Solid[]) {
  const { z } = SWINGS[0];
  const x = (SWINGS[0].x + SWINGS[1].x) / 2;
  const top = 2.5;
  const long = top - 0.4;
  const f = group(near, [x, 0, z]);
  block(f, [4.4, 0.06, 3.4], "soil #c9a878", [0, -0.012, 0]);
  const teal = `gloss ${COLOR.teal}`;
  rod(f, 0.06, 3.7, teal, [0, top, 0]).rotation.z = Math.PI / 2;
  for (const s of [-1, 1])
    for (const q of [-1, 1]) {
      rod(f, 0.05, 2.66, teal, [s * 1.75, top / 2, q * 0.45]).rotation.x = -q * 0.35;
      solids.push({ x0: x + s * 1.75 - 0.08, x1: x + s * 1.75 + 0.08, z0: z + q * 0.9 - 0.08, z1: z + q * 0.9 + 0.08 });
    }
  const swings = SWINGS.map((at) => {
    const swing = group(room, [at.x, top, at.z]);
    for (const s of [-1, 1]) rod(swing, 0.012, long, "dull #cfd3d6", [s * 0.24, -long / 2, 0], 0.012, 5);
    box(swing, [0.56, 0.04, 0.26], `gloss ${coral}`, [0, -long, 0.02], 0.018);
    merge(swing, paints.outside);
    solids.push({ x0: at.x - 0.28, x1: at.x + 0.28, z0: at.z - 0.13, z1: at.z + 0.13 });
    return { swing, at, sway: 0 };
  });
  return {
    tick(seconds: number, people: Swinger[]) {
      for (const [i, s] of swings.entries()) {
        const rider = people.find((p) => Math.hypot(p.x - s.at.x, p.z - s.at.z) < 0.6);
        s.sway += (Number(!rider) - s.sway) * 0.08;
        s.swing.rotation.x = rider ? (rider.sway ?? 0) : Math.sin(seconds * 1.7 + i * 2.1) * 0.16 * s.sway;
      }
    },
  };
}

function bikes(to: T.Object3D, x: number, z: number, solid: (thing: T.Object3D) => void) {
  const rack = group(to, [x, 0, z], 0.12);
  for (const at of [-0.75, 0, 0.75]) add(rack, new T.TorusGeometry(0.32, 0.022, 8, 20, Math.PI), "dull #a5aeb6", [at, 0.3, 0]).rotation.y = Math.PI / 2;
  for (const [at, color] of [[-0.6, coral], [0.6, teal]] as const) {
    const b = group(rack, [at, 0, 0.1], Math.PI / 2);
    for (const s of [-0.5, 0.5]) {
      add(b, new T.TorusGeometry(0.29, 0.02, 6, 22), "leather #2b2629", [s, 0.31, 0]);
      add(b, new T.TorusGeometry(0.268, 0.008, 3, 22), "metal #d5dade", [s, 0.31, 0]);
      rod(b, 0.03, 0.07, "metal #d5dade", [s, 0.31, 0]).rotation.x = Math.PI / 2;
      for (let i = 0; i < 6; i++) rod(b, 0.003, 0.53, "metal #d5dade", [s, 0.31, 0], 0.003, 3).rotation.z = (i * Math.PI) / 6;
    }
    for (const [ax, ay, bx, by] of [[-0.5, 0.31, -0.05, 0.33], [-0.5, 0.31, -0.17, 0.72], [-0.05, 0.33, -0.2, 0.8], [-0.05, 0.33, 0.36, 0.74], [-0.17, 0.72, 0.36, 0.74], [0.5, 0.31, 0.33, 0.92]])
      rod(b, 0.022, Math.hypot(bx - ax, by - ay), `gloss ${color}`, [(ax + bx) / 2, (ay + by) / 2, 0]).rotation.z = Math.atan2(ax - bx, by - ay);
    box(b, [0.24, 0.05, 0.12], "leather #2b2629", [-0.21, 0.82, 0], 0.02);
    rod(b, 0.014, 0.46, "metal #d5dade", [0.32, 0.93, 0]).rotation.x = Math.PI / 2;
  }
  solid(rack);
}

function bus(to: T.Object3D, x: number, z: number) {
  const b = group(to, [x, 0, z]);
  const body = "gloss #eaa21f";
  const glass = "glass #3d5565";
  box(b, [6.2, 1.9, 2.2], body, [0, 1.55, 0], 0.16);
  box(b, [1.4, 1.05, 2], body, [-3.6, 1.1, 0], 0.16);
  box(b, [5.9, 0.14, 2], "gloss #fdf4df", [0, 2.53, 0], 0.05);
  box(b, [7.6, 0.16, 2.26], "dull #3a2f38", [-0.55, 0.62, 0], 0.03);
  box(b, [6.24, 0.08, 2.24], dark, [0, 1.4, 0], 0);
  box(b, [0.05, 0.7, 1.8], glass, [-3.12, 2, 0], 0);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) box(b, [0.78, 0.62, 0.05], glass, [-2.45 + i * 0.98, 1.9, s * 1.085]);
    for (const at of [-3.3, 1.9]) {
      rod(b, 0.46, 0.3, "leather #2b2629", [at, 0.46, s * 0.98]).rotation.x = Math.PI / 2;
      rod(b, 0.24, 0.32, "dull #d5dade", [at, 0.46, s * 0.98]).rotation.x = Math.PI / 2;
    }
    rod(b, 0.12, 0.06, "gloss #fdf4df", [-4.3, 1.1, s * 0.7]).rotation.z = Math.PI / 2;
  }
  return b;
}

type Tools = {
  lampPost: (to: T.Object3D, x: number, z: number, side: number) => void;
  random: () => number;
};

/** Houses, trees and hills all round, and a road where a car passes now and then. Too far away for shadows. */
function buildTown(room: T.Object3D, paints: Paints, { lampPost, random }: Tools) {
  // North, east, south and west apart, so that what is behind the camera isn't drawn
  const parts = Array.from({ length: 4 }, () => group(room, [0, 0, 0]));
  const woods = parts.map((p) => planting(p, false));
  const side = (x: number, z: number) => (Math.abs(x - 7) > Math.abs(z) ? (x > 7 ? 1 : 3) : z < 0 ? 0 : 2);
  const part = (x: number, z: number) => parts[side(x, z)];
  const lit = group(room, [0, 0, 0]);
  const pick = (from: string[]) => from[Math.floor(random() * from.length)];

  /** A house that looks towards the school. More than two floors makes it a block of flats. */
  function house(x: number, z: number, floors: number) {
    const turn = Math.round((Math.atan2(7 - x, -4 - z) / Math.PI) * 2) * (Math.PI / 2);
    const flats = floors > 2;
    const [w, d, h] = [flats ? 9 : 6 + random() * 2.5, 6, floors * 2.7 + 0.3];
    const g = group(part(x, z), [x, 0, z], turn);
    const panes = group(lit, [x, 0, z], turn);
    block(g, [w, h, d], pick(["wall #ecdcc4", "wall #dfb48e", "brick #c27a60", "wall #dcc07c", "wall #bccbbf", "brick #a9604c"]), [0, h / 2, 0]);
    if (flats) block(g, [w + 0.4, 0.4, d + 0.4], cream, [0, h, 0]);
    else {
      block(g, [w + 0.3, 0.12, d + 0.3], cream, [0, h, 0]);
      wedge(g, [w + 0.7, 2.3, d + 0.9], pick(["slate #a3594a", "slate #75505a", "slate #4a6b72", "slate #7f5a48"]), [0, h + 1.15, 0]);
      block(g, [0.7, 1.5, 0.7], "brick #a9614c", [w * 0.28, h + 1.7, -0.8]);
      block(g, [1, 2, 0.1], pick([teal, coral, purple, wood]), [-w * 0.3, 1, d / 2]);
      const [hx, hz] = [Math.cos(turn), -Math.sin(turn)]; // a hedge along the front
      if (random() < 0.6 && Math.hypot(x - 7, z + 4) < 70) woods[side(x, z)].bush(x + Math.sin(turn) * (d / 2 + 0.6) + hx * w * 0.2, z + Math.cos(turn) * (d / 2 + 0.6) + hz * w * 0.2, 1.6, 1, 0.9);
    }
    const sheet = (to: T.Object3D, wide: number, high: number, color: string, at: Vec3, turned = 0) => {
      add(to, new T.PlaneGeometry(wide, high), color, at).rotation.y = turned;
    };
    const glass = (at: Vec3, turned = 0) => (random() < 0.62 ? sheet(panes, 1.08, 1.18, "#ffffff", at, turned) : sheet(g, 1.08, 1.18, "glass #3d5565", at, turned));
    const across = flats ? 4 : 3;
    for (let f = 0; f < floors; f++)
      for (let i = 0; i < across; i++) {
        if (!f && !i && !flats) continue; // the door
        const [px, py] = [((i + 0.5) / across - 0.5) * w * 0.94, f * 2.7 + 1.6];
        sheet(g, 1.34, 1.44, cream, [px, py, d / 2 + 0.03]);
        glass([px, py, d / 2 + 0.06]);
        sheet(g, 0.08, 1.18, cream, [px, py, d / 2 + 0.09]);
      }
    for (const s of [-1, 1]) glass([s * (w / 2 + 0.03), h - 1.4, 0], (s * Math.PI) / 2);
  }

  for (let x = -92; x <= 106; x += 11.5)
    for (let z = -96; z <= 92; z += 12.5) {
      const [hx, hz] = [x + (random() - 0.5) * 3.5, z + (random() - 0.5) * 3.5];
      const kind = random();
      if (hx > -27 && hx < 41 && hz > ROAD_Z - 7.5 && hz < 34) continue; // room for the school
      if (Math.abs(hx - HALL.x) < 24 && hz > 0 && hz < 66) continue; // and the park across the street
      if (Math.abs(hz - ROAD_Z) < 7.5 || Math.abs(hz - STREET_Z) < 7.5) continue;
      const far = Math.hypot(hx - 7, hz + 4);
      if (kind < 0.62) house(hx, hz, far > 78 && random() < 0.3 ? 3 + Math.floor(random() * 3) : far > 55 && random() < 0.5 ? 2 : 1);
      else for (let i = 0; i < 3; i++) woods[side(hx, hz)][random() < 0.45 ? "pine" : "far"](part(hx, hz), hx + (random() - 0.5) * 7, hz + (random() - 0.5) * 7, 1.2 + random() * 0.9);
    }

  const park = parts[2];
  rod(park, 9, 0.04, "glass #4d8494", [HALL.x + 4, 0, 46]).scale.z = 0.6;
  rod(park, 9.6, 0.03, "stone #d9c8a4", [HALL.x + 4, 0, 46]).scale.z = 0.62;
  for (const [x, z, size] of [[-11, 37, 1.7], [-6, 48, 1.9], [-3, 60, 1.6], [28, 36, 1.8], [30, 50, 1.6], [24, 60, 2], [9, 62, 1.7], [15, 64, 1.5]]) woods[2].far(park, x, z, size);

  // A church, to have something to look for
  const church = group(parts[0], [-15, 0, -63], 0.25);
  block(church, [7, 6, 12], `wall ${cream}`, [0, 3, -4]);
  wedge(group(church, [0, 8, -4], Math.PI / 2), [12.6, 4, 8], "slate #75505a", [0, 0, 0]);
  block(church, [3.6, 11, 3.6], `wall ${cream}`, [0, 5.5, 3]);
  rod(church, 3, 7, "slate #75505a", [0, 14.5, 3], 0.05, 4).rotation.y = Math.PI / 4;
  rod(group(lit, [-15, 0, -63], 0.25), 0.9, 0.2, "#ffffff", [0, 8.6, 4.85], 0.9, 10).rotation.x = Math.PI / 2;

  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const far = 150 + (i % 3) * 26;
    const [x, z] = [Math.sin(a) * far, Math.cos(a) * far];
    ball(part(x, z), 1, ["grass #54743a", "grass #5e7f40", "grass #4b6a3a"][i % 3], [x, -3, z], [34 + random() * 22, 11 + random() * 10 + (i % 3) * 4, 30], 3).rotation.y = a;
  }

  block(parts[0], [260, 0.05, 6], ROAD, [7, -0.012, ROAD_Z]);
  for (let x = -110; x < 124; x += 4) block(parts[0], [1.6, 0.02, 0.12], "asphalt #f3e6d0", [x, 0.014, ROAD_Z]);
  for (const x of [-34, -18, -2, 14, 30, 46]) lampPost(parts[0], x, ROAD_Z + 3.6, -1);
  const plain = group(room, [0, 0, 0]);
  block(plain, [700, 0.05, 700], GRASS, [7, -0.09, 0]);
  for (const wood of woods) wood.done();
  for (const p of [...parts, plain]) merge(p, paints.outside).castShadow = false;
  merge(lit, paints.panes).castShadow = false;

  const cars = ([[coral, 6.5, -1.4, 0], [blue, -5, 1.4, 60]] as const).map(([color, speed, lane, start]) => {
    const car = group(room, [0, 0, ROAD_Z + lane], speed > 0 ? 0 : Math.PI);
    box(car, [3.6, 0.62, 1.6], `gloss ${color}`, [0, 0.62, 0], 0.16);
    box(car, [1.9, 0.58, 1.44], "glass #3d5565", [-0.2, 1.2, 0], 0.16);
    box(car, [1.7, 0.1, 1.4], `gloss ${color}`, [-0.2, 1.48, 0], 0.045);
    for (const x of [-1.1, 1.1]) for (const s of [-1, 1]) rod(car, 0.32, 0.22, "leather #2b2629", [x, 0.32, s * 0.74], 0.32, 8).rotation.x = Math.PI / 2;
    const front = group(car, [0, 0, 0]);
    for (const s of [-1, 1]) box(front, [0.08, 0.18, 0.32], "#ffffff", [1.8, 0.7, s * 0.5], 0);
    merge(front, paints.lamps).castShadow = false;
    merge(car, paints.outside).castShadow = false;
    return { car, speed, start };
  });
  return {
    tick(seconds: number) {
      for (const { car, speed, start } of cars) car.position.x = T.MathUtils.euclideanModulo(start + 20 + speed * seconds, 220) - 103;
    },
  };
}
