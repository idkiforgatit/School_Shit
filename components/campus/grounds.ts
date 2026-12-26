// The yard with its garden, and the front lawn. What stands there are props (art/props/yard.json, garden.py), what grows there is from foliage.ts.
import * as T from "three";
import { type Cell, lawn, planting, you } from "./foliage";
import { add, block, box, drawn, footprint, group, merge, rod, seeded, stringLights, type Vec3 } from "./kit";
import { DOOR_TREES, FENCE_Z, HALL, HOLES, type Hole, HOUSE, LAUNCH, OUTER, PICNIC, RAMP, STREET, SWINGS, TALL, TREE, WORLD } from "./plan";
import { prop } from "./props";
import type { Paints } from "./shell";
import { pieceOf } from "./still";
import { finishOf, surfaced } from "./surface";
import { buildTown, GRASS } from "./town";
import type { Solid, Spot2 } from "./walk";

const POST = "dull #3a3634"; // painted iron
const SLABS = ["#b8a68a", "#a8957a", "#c4b294", "#b2957a", "#9d8f7a"].map((c) => `stone ${c}`);
const BOARDS = ["#82766a", "#8b7d6d", "#776c60", "#8f8374", "#7f7058"].map((c) => `wood ${c}`);
const { x0: WEST, x1: EAST, z0: NORTH } = WORLD;
const [WIDE, DEEP] = [EAST - WEST, WORLD.z1 - NORTH];
const WALL = HOUSE.z0 - OUTER; // of the house, towards the yard
const TERRACE = -8.9; // where it ends

/** Somebody, and how far they swing if they sit on a swing, in radians. */
export type Swinger = Spot2 & { sway?: number };

type Way = [x: number, z: number][];
/** Where everybody walks: how wide, how worn from 0 to 1, and along which points. */
const WAYS: [wide: number, worn: number, way: Way][] = [
  [0.62, 0.8, [[9, -8.6], [9.5, -10.8], [9.3, -13.6], [8.6, -15.6], [7.2, -16.4]]],
  [0.55, 0.75, [[9.5, -10.2], [10.9, -12.4], [12.6, -14.6]]],
  [0.6, 0.85, [[3.3, -8.7], [4.2, -9.5], [LAUNCH.x, LAUNCH.z]]],
  [0.5, 0.7, [[8.7, -8.9], [7.2, -9.5], [LAUNCH.x + 0.4, LAUNCH.z]]],
  [0.66, 0.85, [[3.1, -8.6], [2.2, -11], [-0.4, -13], [-2.6, -13.4]]],
  [0.55, 0.75, [[1.6, -11.8], [2.4, -14.4], [3.4, -16.4]]],
  [0.55, 0.7, [[-5.8, -15.4], [-7.8, -17.4], [-9.6, -18.4]]],
  [0.5, 0.65, [[-5.9, -13.4], [-7.6, -12.6]]],
  [0.45, 0.55, [[-7, -7.4], [-9.6, -6.8], [-10.8, -4], [-10.9, 4], [-9, 7.6], [-3, 8.4], [2, 8], [6.8, 8.6], [8.1, 8.5]]],
  [0.55, 0.7, [[0.6, 8.2], [-0.3, 9.9], [-1.9, 11.5]]], // to the stairs of the old station
  [0.45, 0.55, [[23.2, -7.4], [23.8, -4], [24, 4], [22.6, 7], [17, 7.6], [11.4, 8.4], [9.9, 8.5]]],
];
/** Beds of the kitchen garden, and the path of gravel through it. */
const BEDS: Way = [[18.3, -12.7], [21.5, -12.6], [18.4, -10.3], [21.4, -10.35]];
export const COURT = { x0: 10, x1: 20.4, z0: -24.3, z1: -14.9 };

/** A picture of the WORLD from above: how lush the grass is in red, bare earth in green, gravel in blue. */
function drawMap(random: () => number) {
  const dots = 16; // in a metre
  const map = drawn(Math.round(WIDE * dots), Math.round(DEEP * dots), (g) => {
    g.scale(dots, dots);
    g.translate(-WEST, -NORTH);
    const dab = (x: number, z: number, radius: number, color: string, k: number) => {
      const fade = g.createRadialGradient(x, z, 0, x, z, radius);
      for (const [at, much] of [[0, 1], [0.45, 0.8], [1, 0]]) fade.addColorStop(at, `rgb(${color} / ${Math.min(1, k * much)})`);
      g.fillStyle = fade;
      g.fillRect(x - radius, z - radius, radius * 2, radius * 2);
    };
    const [LONG, SHORT, EARTH, GRAVEL] = ["255 0 0", "70 0 0", "0 255 0", "0 0 255"];
    /** Many dabs in a patch, so that no edge is even. */
    const patch = (x: number, z: number, wide: number, deep: number, color: string, k: number) => {
      for (let i = 0; i < 6 + wide * deep * 5; i++) {
        const [a, r] = [random() * 6.28, Math.sqrt(random())];
        dab(x + (Math.cos(a) * r * wide) / 2, z + (Math.sin(a) * r * deep) / 2, 0.25 + random() * 0.5, color, k * (0.5 + random() * 0.5));
      }
    };
    g.fillStyle = "rgb(125 0 0)";
    g.fillRect(WEST, NORTH, WIDE, DEEP);
    for (let i = 0; i < 240; i++) dab(WEST + random() * WIDE, NORTH + random() * DEEP, 0.6 + random() * 2.2, random() < 0.5 ? SHORT : LONG, 0.35);
    // Nobody mows along the fences
    for (let i = 0; i < 300; i++) {
      const t = random();
      for (const [x, z] of [[WEST + t * WIDE, NORTH + 0.3], [WEST + 0.2, NORTH + t * DEEP], [EAST - 0.2, NORTH + t * DEEP], [WEST + t * WIDE, FENCE_Z - 0.3]]) dab(x, z, 0.4 + random() * 0.7, LONG, 0.5);
    }
    for (const [wide, worn, way] of WAYS) {
      const line = new T.CatmullRomCurve3(way.map(([x, z]) => new T.Vector3(x, 0, z)));
      const steps = Math.round(line.getLength() / 0.16);
      for (let i = 0; i <= steps; i++) {
        const { x, z } = line.getPointAt(i / steps);
        const side = () => (random() - 0.5) * wide * 0.7;
        dab(x + side(), z + side(), wide, SHORT, 0.25);
      }
      for (let i = 0; i <= steps * 2; i++) {
        const { x, z } = line.getPointAt(i / steps / 2);
        const side = () => (random() - 0.5) * wide * 0.8;
        dab(x + side(), z + side(), (0.25 + random() * 0.45) * wide, EARTH, worn * (0.3 + random() * 0.6));
      }
    }
    patch(TREE.x, TREE.z, 3.9, 3.7, EARTH, 0.6);
    for (const { x, z } of SWINGS) patch(x, z, 1, 2.6, EARTH, 0.9);
    for (const { x, z } of PICNIC) for (const s of [-1, 1]) patch(x, z + s * 0.85, 2, 0.6, EARTH, 0.6);
    patch(-9.6, -12.6, 2.6, 2.4, EARTH, 0.6);
    patch(15.2, -14.4, 5, 0.8, EARTH, 0.6);
    patch(LAUNCH.x, LAUNCH.z + 0.4, 3.2, 2, EARTH, 0.7);
    patch(RAMP.x, RAMP.z, 4.2, 4, EARTH, 0.6);
    for (const [x, z, wide, deep] of [[-2.4, 0.2, 0.7, 3.6], [0, -2.4, 3.6, 0.8], [3.4, 0.2, 0.7, 2.6]]) patch(RAMP.x + x, RAMP.z + z, wide, deep, EARTH, 0.45); // all want to see it from close by
    // Gravel round the terrace, through the kitchen garden and under the windows
    for (let x = -7.4; x < 14.5; x += 0.3) dab(x, TERRACE - 0.1 + (random() - 0.5) * 0.4, 0.55 + random() * 0.35, GRAVEL, 0.8);
    patch(15.6, -8.2, 5, 1.8, GRAVEL, 0.9);
    patch(21, -8.4, 7, 1.7, GRAVEL, 0.9);
    patch(20, -11.5, 7.6, 1.3, GRAVEL, 0.9);
    patch(23.4, -10.8, 1.4, 5.4, GRAVEL, 0.9);
    patch(16.6, -10.8, 1, 4.4, GRAVEL, 0.8);
    patch(STREET.x - STREET.long / 2, STREET.z, 4.4, 2.8, GRAVEL, 0.9);
    g.fillStyle = `rgb(${GRAVEL})`;
    g.fillRect(STREET.x - STREET.long, STREET.z - STREET.wide / 2, STREET.long, STREET.wide);
    g.fillRect(HOUSE.x0 - 0.3, TERRACE + 0.4, 21, WALL - TERRACE);
    g.fillRect(HOUSE.x0 - OUTER, WALL, HOUSE.x1 - HOUSE.x0 + OUTER * 2, -WALL * 2);
    g.fillRect(HALL.x - 1.25, HOUSE.z1, 2.5, 20);
    g.fillRect(WEST, FENCE_Z + 0.05, WIDE, 9);
    // Paint has gone from the court where feet are: under the hoop, at the free throw line and where they come in
    g.clearRect(COURT.x0, COURT.z0, COURT.x1 - COURT.x0, COURT.z1 - COURT.z0);
    for (let i = 0; i < 70; i++) dab(COURT.x0 + 1 + random() * 8.4, COURT.z0 + 1 + random() * 7.4, 0.7 + random() * 1.4, "0 0 255", 0.3); // blue on tar is paint that has kept its colour
    for (const [x, z, wide, deep, k] of [[15.2, -22.7, 2, 1.2, 0.2], [15.2, -19.9, 1.9, 0.5, 0.24], [15, -15.2, 6, 0.4, 0.22], [12.4, -18.2, 1.6, 1, 0.1], [18.3, -19, 1.2, 1.6, 0.09]]) patch(x, z, wide, deep, EARTH, k);
    for (let i = 0; i < 170; i++) dab(COURT.x0 + random() * 10.4, COURT.z0 + random() * 9.4, 0.03 + random() ** 3 * 0.08, EARTH, 0.7);
  });
  map.colorSpace = T.NoColorSpace;
  map.flipY = false;
  return map;
}

/** The material of the ground: earth and gravel come through the grass where the map says so, and asphalt through old paint. Its light is that of `like`. */
function groundPaint(map: T.Texture, like: T.MeshStandardMaterial) {
  const paint = surfaced();
  const base = paint.onBeforeCompile;
  const layer = (kind: string) => finishOf(kind).layer.toFixed(1);
  const rgb = (color: string) => `vec3(${new T.Color(color).toArray().map((c) => c.toFixed(3))})`;
  paint.customProgramCacheKey = () => "ground";
  paint.onBeforeCompile = (shader, renderer) => {
    base.call(paint, shader, renderer);
    shader.uniforms.ground = { value: map };
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D ground;").replace("#include <color_fragment>", `
      #include <color_fragment>
      vec2 onMap = (vWorld.xz - vec2(${WEST.toFixed(1)}, ${NORTH.toFixed(1)})) / vec2(${WIDE.toFixed(2)}, ${DEEP.toFixed(2)});
      vec3 here = texture2D(ground, onMap).rgb;
      here = max(abs(onMap.x - 0.5), abs(onMap.y - 0.5)) < 0.5 ? here : vec3(0.5 + (abs(vWorld.z + 6.0) < 23.0 && abs(vWorld.x - 7.0) < 30.0 ? 0.24 * sign(sin(vWorld.x * 5.2)) : 0.0), 0.0, 0.0); // the neighbours mow in stripes
      bool grass = abs(vSurface.z - ${layer("grass")}) < 0.5, tar = abs(vSurface.z - ${layer("asphalt")}) < 0.5, stony = here.b > here.g;
      vec3 other = vec3(vWorld.xz / 1.3, tar ? ${layer("asphalt")} : stony ? ${layer("gravel")} : ${layer("soil")});
      vec3 below = texture(surfaceColor, other).rgb;
      if (!tar && !stony) below *= mix(1.12, 0.84, smoothstep(0.55, 1.0, here.g)); // trodden darker in the middle
      if (tar) diffuseColor.rgb *= 0.9 + 0.26 * here.b; // paint fades unevenly
      below *= below * 4.0 * patchy * (tar ? ${rgb("#706c68")} : stony ? ${rgb("#a3967f")} : ${rgb("#97836a")});
      // The edge runs between the blades and stones
      float gone = smoothstep(0.34, 0.7, max(here.g, here.b) + (grain.g - 0.5) * 1.1 + (patchy.g - 1.0) * 0.2);
      if (tar) gone = smoothstep(0.3, 0.6, here.g + (grain.g - 0.5) * 0.8);
      if (grass) diffuseColor.rgb *= mix(vec3(1.28, 1.1, 0.95), vec3(0.8, 0.9, 0.78), smoothstep(0.2, 0.85, here.r));
      else gone *= tar ? 0.85 : step(here.b, here.g) * 0.5;
      diffuseColor.rgb = mix(diffuseColor.rgb, below, gone);
      shape = mix(shape, texture(surfaceShape, other).rgb, gone);`);
  };
  for (const key of ["envMap", "envMapIntensity"] as const) Object.defineProperty(paint, key, { get: () => like[key], set() {} });
  return paint;
}

type Slice = { box: T.Box3; end: number };
/** Puts the triangles of a mesh in the order of their direction from the house. Those of one direction end at `end` in the index. */
function slices(mesh: T.Mesh): Slice[] {
  if (mesh instanceof T.InstancedMesh) {
    mesh.computeBoundingBox();
    return [{ box: mesh.boundingBox!, end: Infinity }];
  }
  const { index, attributes: { position } } = mesh.geometry;
  const { from = 0, all = 0 } = pieceOf(mesh) ?? {};
  const corners = all ? index!.array.slice(from, from + all) : (index?.array ?? Uint32Array.from({ length: position.count }, (_, i) => i));
  const found = Array.from({ length: 24 }, () => ({ box: new T.Box3(), corners: [] as number[] }));
  const at = new T.Vector3();
  for (let i = 0; i < corners.length; i += 3) {
    const turn = Math.atan2(position.getZ(corners[i]), position.getX(corners[i]) - HALL.x) / Math.PI + 1; // 0 to 2, from the west by the north
    const slice = found[Math.min(23, Math.floor(turn * 12))];
    for (let k = i; k < i + 3; k++) {
      slice.corners.push(corners[k]);
      slice.box.expandByPoint(at.fromBufferAttribute(position, corners[k]));
    }
  }
  const sorted = found.flatMap((slice) => slice.corners);
  if (all) {
    (index as T.BufferAttribute).set(sorted, from);
    index!.addUpdateRange(from, all); // light.ts has drawn it before
    index!.needsUpdate = true;
  } else mesh.geometry.setIndex(sorted);
  let end = from;
  return found.filter((slice) => slice.corners.length).map(({ box, corners }) => ({ box, end: (end += corners.length) }));
}

/** A switch for the triangles that reach into `box`. They are part of large meshes, so they are emptied in their index. */
function cutOut(all: T.Object3D[], box: T.Box3) {
  const at = new T.Vector3();
  const parts = all.flatMap((mesh) => {
    if (!(mesh instanceof T.Mesh) || !mesh.geometry.index) return [];
    const { index, attributes: { position } } = mesh.geometry as T.BufferGeometry & { index: T.BufferAttribute };
    const { from = 0, all = index.count } = pieceOf(mesh) ?? {};
    const found: number[] = [];
    for (let i = from; i < from + all; i += 3)
      if ([i, i + 1, i + 2].some((k) => box.containsPoint(at.fromBufferAttribute(position, index.getX(k))))) found.push(i, i + 1, i + 2);
    return found.length ? [{ index, found, corners: found.map((i) => index.getX(i)) }] : [];
  });
  let shown = true;
  return (show: boolean) => {
    if (show === shown) return;
    shown = show;
    for (const { index, found, corners } of parts) {
      for (const [k, i] of found.entries()) index.setX(i, show ? corners[k] : 0);
      index.addUpdateRange(found[0], found.at(-1)! - found[0] + 1);
      index.needsUpdate = true;
    }
  };
}

/** Leaves out what the camera doesn't see of `all`. While you are indoors that is everything but what is behind a window or beside the house. Without a camera all of it shows. */
function onlySeen(all: T.Mesh[]) {
  const meshes = all.map((mesh) => ({ mesh, shape: undefined as T.BufferGeometry | undefined, parts: [] as Slice[] }));
  type Axis = "x" | "z";
  const opening = (axis: Axis, wall: number, { x, width, low, high }: Hole) => {
    const corners = [[-1, low], [1, low], [1, high], [-1, high]].map(([s, y]) => {
      const along = x + (s * width) / 2;
      return axis === "z" ? new T.Vector3(along, y, wall) : new T.Vector3(wall, y, along);
    });
    return { axis, wall, corners, middle: corners[0].clone().lerp(corners[2], 0.5), box: new T.Box3().setFromPoints(corners), planes: corners.map(() => new T.Plane()) };
  };
  const { x0, x1, z0, z1 } = HOUSE;
  const outer = ([["z", z0, HOLES.north], ["z", z1, HOLES.south], ["x", x0, HOLES.west], ["x", x1, HOLES.east]] as [Axis, number, Hole[]][]).flatMap(([axis, wall, holes]) => holes.map((hole) => opening(axis, wall, hole)));
  const inner = [opening("x", HALL.x0, HOLES.lounge[0]), opening("x", HALL.x1, HOLES.class[0])];
  const whole = { low: 0, high: TALL };
  const walls = [
    ...[z0, z1].map((z) => opening("z", z, { ...whole, x: (x0 + x1) / 2, width: x1 - x0, kind: "window" })),
    ...[x0, x1].map((x) => opening("x", x, { ...whole, x: 0, width: z1 - z0, kind: "window" })),
  ];
  const [view, m, box, eye, corner] = [new T.Frustum(), new T.Matrix4(), new T.Box3(), new T.Vector3(), new T.Vector3()];
  /** Whether any of `target` is on the good side of all planes. */
  const shows = (planes: T.Plane[], target: T.Box3) => planes.every((plane) => {
    const { x, y, z } = plane.normal; // the corner of the box that is furthest on that side
    return plane.distanceToPoint(corner.set(x > 0 ? target.max.x : target.min.x, y > 0 ? target.max.y : target.min.y, z > 0 ? target.max.z : target.min.z)) > 0;
  });
  /** The walls between you and the camera are not drawn (building.ts), nor one that the camera is in. */
  const within = ({ axis, wall }: { axis: Axis; wall: number }) => Math.abs(eye[axis] - wall) < 0.4;
  const gone = (at: { axis: Axis; wall: number }) => within(at) || eye[at.axis] < at.wall !== you.value[at.axis] < at.wall;
  return (camera?: T.Camera) => {
    const ways: T.Plane[][] = []; // one sees what is on the good side of all planes of any of these
    let indoors = false;
    if (camera) {
      camera.updateMatrixWorld();
      const { x, z } = you.value;
      eye.setFromMatrixPosition(camera.matrixWorld);
      indoors = x > x0 && x < x1 && z > z0 && z < z1 && eye.y < TALL && !walls.some(within);
      view.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    }
    if (indoors) {
      for (const { corners, middle, planes } of [...outer, ...inner, ...walls])
        for (const [i, plane] of planes.entries()) {
          plane.setFromCoplanarPoints(eye, corners[i], corners[(i + 1) % 4]);
          if (plane.distanceToPoint(middle) < 0) plane.negate();
        }
      for (const hole of outer) {
        if (gone(hole) || !view.intersectsBox(hole.box)) continue;
        const doors = inner.filter((door) => !gone(door) && eye.x < door.wall !== hole.middle.x < door.wall);
        if (doors.every((door) => shows(door.planes, hole.box))) ways.push([hole, ...doors].flatMap(({ planes }) => planes));
      }
      // From behind a wall that is gone one also sees past the house: over, under and beside it, unless that is the next wall that is gone
      for (const wall of walls.filter(gone)) for (const plane of wall.planes) ways.push([plane.clone().negate()]);
    }
    for (const one of meshes) {
      const { mesh } = one;
      if (one.shape !== mesh.geometry) one.parts = slices(mesh); // under.ts cuts stairwells into the ground
      one.shape = mesh.geometry;
      const { parts } = one;
      const all = !camera || mesh.castShadow; // its shadow may be in sight
      const piece = pieceOf(mesh);
      const seen = (part: Slice) => {
        if (all) return true;
        const at = piece ? part.box : box.copy(part.box).applyMatrix4(mesh.matrixWorld); // pieces stand in the world itself
        return view.intersectsBox(at) && (!indoors || ways.some((way) => shows(way, at)));
      };
      const first = parts.findIndex(seen);
      mesh.visible = first >= 0;
      if (first < 0) continue;
      const start = first ? parts[first - 1].end : (piece?.from ?? 0);
      const count = parts.findLast(seen)!.end - start;
      if (piece) Object.assign(piece, { start, count });
      else mesh.geometry.setDrawRange(start, count);
    }
  };
}

export function buildGrounds(room: T.Object3D, paints: Paints, solids: Solid[], _font: string, few: boolean) {
  const others = new Set(room.children);
  // The yard and the front, each in two halves, so that what is out of sight, or out of reach of the shadows, isn't drawn
  const plots = Array.from({ length: 4 }, () => group(room, [0, 0, 0]));
  const plot = (x: number, z: number) => plots[(z < 0 ? 0 : 2) + (x < 8 ? 0 : 1)];
  const front = plots[2];
  const flat = group(room, [0, 0, 0]); // what lies on the ground and needs none
  const lamps = group(room, [0, 0, 0]); // bulbs of the lamps outside
  const garden = planting(room, true);
  const tall: T.Box3[] = [];
  const pools: [x: number, z: number, radius: number][] = []; // lamplight on the ground
  const random = seeded(77);
  const pick = <X,>(from: readonly X[]) => from[Math.floor(random() * from.length)];
  const near = (by: number) => (random() - 0.5) * 2 * by;
  const map = drawMap(seeded(5));

  /** Puts a prop on the ground; `stand` also makes it something to walk round. */
  const put = (name: string, x: number, z: number, turn = 0, scale: number | Vec3 = 1, y = 0) => prop(plot(x, z), `yard/${name}`, [x, y, z], turn, scale);
  const stand = (...at: Parameters<typeof put>) => {
    const thing = put(...at);
    solids.push(footprint(thing));
    return thing;
  };
  function hide(thing: T.Object3D) {
    merge(thing, paints.outside);
    tall.push(new T.Box3().setFromObject(thing));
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
  /** Old slabs of all sizes in rows along x. A few of the last ones, at `z0`, are gone. */
  function slabs(x0: number, x1: number, z0: number, z1: number) {
    for (let z = z1; z > z0 + 0.2; ) {
      const d = Math.min(z - z0, 0.46 + random() * 0.26);
      for (let x = x0; x < x1 - 0.1; ) {
        const left = x1 - x;
        const w = left < 0.9 ? left : Math.min(left - 0.4, 0.42 + random() * 0.6);
        if (z - d > z0 + 0.25 || random() > 0.3)
          add(flat, new T.PlaneGeometry(w - 0.03, d - 0.03).rotateX(-Math.PI / 2).rotateY(near(0.012)), pick(SLABS), [x + w / 2, 0.01 + random() * 0.006, z - d / 2]);
        x += w;
      }
      z -= d;
    }
  }
  /** Weathered boards, none of them quite like the next. */
  function fence([ax, az]: [number, number], [bx, bz]: [number, number]) {
    const long = Math.hypot(bx - ax, bz - az);
    const f = group(plot((ax + bx) / 2, (az + bz) / 2), [(ax + bx) / 2, 0, (az + bz) / 2], Math.atan2(az - bz, bx - ax));
    for (const y of [0.35, 1.05]) block(f, [long, 0.09, 0.04], BOARDS[2], [0, y, 0]);
    for (let x = -long / 2 + 0.08, i = 0; x < long / 2; x += 0.158, i++) {
      if (i % 15 === 0) block(f, [0.11, 1.42, 0.11], BOARDS[4], [x, 0.7, -0.06]);
      if (random() < 0.012) continue; // one is missing
      const high = 1.22 + random() * 0.09;
      block(f, [0.146, high, 0.022], pick(BOARDS), [x, high / 2 + 0.03, 0.032]).rotation.z = near(random() < 0.06 ? 0.05 : 0.008);
    }
  }
  /** A low brick wall with iron railings. */
  function railings(from: number, to: number) {
    const [long, middle] = [to - from, (from + to) / 2];
    const front = plot(middle, FENCE_Z);
    block(front, [long, 0.46, 0.23], "brick #96604f", [middle, 0.23, FENCE_Z]);
    box(front, [long, 0.07, 0.31], "stone #a89e8c", [middle, 0.49, FENCE_Z]);
    for (const y of [0.62, 1.12]) block(front, [long, 0.03, 0.035], POST, [middle, y, FENCE_Z]);
    const piers = Math.round(long / 3.4);
    for (let i = 0; i <= piers; i++) {
      const x = from + 0.17 + ((long - 0.34) * i) / piers;
      block(front, [0.34, 1.16, 0.34], "brick #96604f", [x, 0.58, FENCE_Z]);
      box(front, [0.42, 0.08, 0.42], "stone #a89e8c", [x, 1.2, FENCE_Z]);
      if (i < piers) for (let k = 1; k < 25; k++) block(front, [0.018, 0.7, 0.018], POST, [x + (k / 25) * ((long - 0.34) / piers), 0.86, FENCE_Z]);
    }
    solids.push({ x0: from, x1: to, z0: FENCE_Z - 0.16, z1: FENCE_Z + 0.16 });
  }
  /** Plants all over a rectangle, thicker towards its middle. */
  const strew = (cells: Cell[], count: number, x: number, z: number, wide: number, deep: number, size: number) => {
    for (let i = 0; i < count; i++) garden.stand(pick(cells), x + ((near(1) + near(1)) * wide) / 4, 0, z + ((near(1) + near(1)) * deep) / 4, size * (0.75 + random() * 0.5));
  };
  const grass = (from: number, to: number, back: number, front: number) => block(flat, [to - from, 0.05, front - back], GRASS, [(from + to) / 2, -0.031, (back + front) / 2]);
  const [w0, w1, n1] = [HOUSE.x0 - OUTER, HOUSE.x1 + OUTER, HOUSE.z1 + OUTER];
  grass(-32, 46, -44, WALL);
  grass(-32, 46, n1, 36);
  grass(-32, w0, WALL, n1);
  grass(w1, 46, WALL, n1);

  /* ---------- trees ---------- */

  for (const [sort, x, z, size] of [
    ["old", TREE.x, TREE.z, 1], ["birch", -10.8, -9, 1.12], ["birch", -12.1, -10.7, 0.9], ["maple", -11.4, -23.3, 1.05], ["lime", 24, -21.4, 1.25],
    ["apple", 22.9, -15.6, 1], ["apple", 25.4, -17.9, 0.9],
    ["maple", 1.7, 10.9, 1.05], ["lime", 16.4, 10.4, 1.1], ["birch", -11.6, 6.4, 1.1], ["birch", -12, 14.4, 0.92], ["lime", 24.4, 9, 1.2],
  ] as const) {
    garden.tree(plot(x, z), x, z, size, sort);
    const [thick, reach] = sort === "old" ? [1.25, 4.6] : [0.24, 2.1 * size];
    solids.push({ x0: x - thick, x1: x + thick, z0: z - thick, z1: z + thick });
    for (let i = 0; i < reach * reach * (few ? 0.7 : 1.3); i++) garden.lie("litter", x + near(reach), 0.012, z + near(reach), 0.7 + random() * 0.5);
    if (sort !== "old") strew(["grass"], 7, x, z, 1.1, 1.1, 0.42);
  }
  garden.pine(plot(25.6, -24), 25.6, -24, 1.35, 0.38); // one can walk under it

  /* ---------- the yard ---------- */

  slabs(HOUSE.x0, 13, TERRACE, WALL);
  prop(flat, "yard/hopscotch", [-3.7, 0.02, -7.7], Math.PI / 2);
  prop(flat, "yard/chalk-sum", [6.1, 0.02, -7.6], 0.06);
  stand("park-bench", -6.4, WALL - 0.42, Math.PI);
  stand("park-bench", 11.7, WALL - 0.42, Math.PI);
  stand("bin", 10.45, WALL - 0.36, 0.4);
  for (const [name, x, z, cell, size] of [["pot-tall", 1.7, WALL - 0.38, "lavender", 0.6], ["pot", 4.5, WALL - 0.4, "daisies", 0.5], ["pot", 7.5, WALL - 0.36, "poppies", 0.5], ["pot-tall", 1.15, WALL - 0.8, "daisies", 0.5]] as const) {
    stand(name, x, z, random() * 6);
    garden.stand(cell, x, name === "pot" ? 0.24 : 0.42, z, size);
  }

  // The big tree: a bench round it, and a tyre on a rope
  put("tree-bench", TREE.x, TREE.z);
  put("tyre", -1.75, -15.9, 0.5, 1, 0.42);
  rod(plot(-1.75, -15.9), 0.014, 3.6, "fabric #a08a62", [-1.75, 2.75, -15.9], 0.014, 5);
  solids.push({ x0: -2.05, x1: -1.45, z0: -16.1, z1: -15.7 });
  strew(["grass"], 12, TREE.x + 0.3, TREE.z + 0.4, 1.6, 1.2, 0.35);

  // Logs and stumps to sit on
  stand("log-bench", -11, -13.2, 1.45);
  stand("log-bench", -9.3, -14.3, 0.2);
  for (const [x, z, size] of [[-8.3, -11.7, 1], [-9.7, -11, 0.85]]) stand("stump", x, z, random() * 6, size);
  stand("boulders", -12.1, -15.6, 1.8, 0.8);
  for (const [x, z] of [[-11.2, -15.2], [-12.3, -14.2], [16.9, -14.2], [-7.9, -9.6], [14.4, -9.2]]) stand("stone-a", x, z, random() * 6, 1.2 + random());

  // Tables to study at, under string lights
  for (const [i, { x, z }] of PICNIC.entries()) {
    stand("picnic-table", x, z);
    put(i ? "table-lunch" : "table-game", x, z, i ? Math.PI : 0, 1, 0.755 - (i ? 0 : 0.345)); // a prop stands on its lowest point: here a sleeve
  }
  pools.push([4, -17.8, 6.5]);
  const poles: Vec3[] = [[-1.1, 3.43, -21], [8, 3.43, -20.4], [8.3, 3.43, -14.6], [0, 3.43, -15.2]];
  for (const [x, , z] of poles) stand("light-pole", x, z, Math.atan2(x - 3.8, z + 17.8) + Math.PI / 2);
  const wires = group(room, [0, 0, 0]);
  for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2]]) {
    const [from, to] = [new T.Vector3(...poles[a]), new T.Vector3(...poles[b])];
    const count = Math.round(from.distanceTo(to) / 0.6);
    const spot = (i: number) => from.clone().lerp(to, i / count).setY(3.43 - Math.sin((i / count) * Math.PI) * 0.55);
    stringLights(wires, Array.from({ length: count + 1 }, (_, i) => spot(i)), "#f0d3a0", 0.03);
  }

  const beams = takeOff(put, solids, wires, plots[0]);
  pools.push([LAUNCH.x, LAUNCH.z + 0.5, 2.6]);

  // The kitchen garden
  for (const [i, [x, z]] of BEDS.entries()) {
    stand("raised-bed", x, z, near(0.02));
    for (const s of [-0.27, 0.27])
      for (let k = 0; k < 6; k++) {
        const [px, pz] = [x + (k - 2.5) * 0.37 + near(0.03), z + s + near(0.03)];
        if (i === 0) garden.stand("beans", px, 0.28, pz, 0.62, "#ffffff", 1.75);
        if (i === 1) garden.rosette(px, 0.3, pz, 0.36 + random() * 0.1, "#eaf2e2");
        if (i === 2) garden.rosette(px, 0.3, pz, 0.22 + random() * 0.08, s < 0 ? "#f2f6a8" : "#a5626e");
        if (i === 3 && k < 5) garden.stand(s < 0 ? "lavender" : "poppies", px, 0.28, pz, 0.45);
      }
  }
  stand("shed", 25.55, -8, -Math.PI / 2);
  put("tools", 24.5, -7.2, -Math.PI / 2);
  stand("barrel", 24.25, -9.35);
  stand("cold-frame", 25.7, -11, -Math.PI / 2 + 0.03);
  stand("compost", 25.9, -13.4, 0.04);
  stand("wheelbarrow", 23.7, -13.2, 0.7);
  stand("watering-can", 22.95, -11.5, 2.4);
  stand("bucket", 24.1, -10.1, 0.6);
  for (const [x, z, size] of [[23.95, -6.5, 1], [23.5, -6.3, 0.8], [24.6, -6.35, 0.65]]) stand("pot", x, z, random() * 6, size);
  strew(["grass", "daisies"], 14, 20, -14.1, 9, 0.7, 0.45);

  court(flat, random);
  block(flat, [0.36, 0.036, 0.36], "dull #3f3d3b", [19.9, 0.002, -15.4]);
  for (const [wide, , way] of WAYS)
    for (let i = 0; i < 16; i++) {
      const { x, z } = new T.CatmullRomCurve3(way.map(([px, pz]) => new T.Vector3(px, 0, pz))).getPoint(random());
      add(flat, new T.IcosahedronGeometry(0.018 + random() * 0.03).scale(1, 0.5, 1.3).rotateY(random() * 3), pick(SLABS), [x + near(wide * 0.8), 0.008, z + near(wide * 0.8)]);
    }
  stand("hoop", 15.2, COURT.z0 + 0.1);
  pools.push([15.2, -21, 4.6]);
  for (let i = 0; i <= 5; i++) {
    put("fence-post", 10.4 + i * 1.93, -24.98);
    if (i) put("fence-panel", 9.435 + i * 1.93, -24.98);
  }
  stand("log-bench", 20.95, -18.6, Math.PI / 2 + 0.05);
  put("tyre", 20.9, -23.6, 0.3, 1).rotation.x = -0.25;
  solids.push({ x0: 20.6, x1: 21.2, z0: -23.85, z1: -23.5 }, { x0: 10.3, x1: 20.2, z0: -25.1, z1: -24.88 }); // and the fence behind the hoop

  // The frame of the swings, and two that sway a little until somebody sits on one
  put("swing-frame", (SWINGS[0].x + SWINGS[1].x) / 2, SWINGS[0].z);
  for (const x of [-11.95, -8.45]) solids.push({ x0: x - 0.1, x1: x + 0.1, z0: SWINGS[0].z - 1.03, z1: SWINGS[0].z + 1.03 });
  const swings = SWINGS.map((at) => {
    const swing = group(room, [at.x, 2.5, at.z]);
    prop(swing, "yard/swing", [0, 0, 0]);
    merge(swing, paints.outside);
    swing.userData.moves = true;
    solids.push({ x0: at.x - 0.28, x1: at.x + 0.28, z0: at.z - 0.13, z1: at.z + 0.13 });
    return { swing, at, sway: 0 };
  });

  // A strip of meadow at the far fence, long grass at the others
  strew(["grass", "grass", "daisies", "poppies"], few ? 60 : 110, -1.5, NORTH + 1.1, 23, 1.7, 0.62);
  strew(["grass"], 34, WEST + 0.5, -14, 0.9, 20, 0.6);
  strew(["grass"], 26, EAST - 0.5, -18, 0.9, 13, 0.6);
  for (let i = 0; i < (few ? 30 : 60); i++) {
    const [x, z] = [WEST + 1 + random() * (WIDE - 2), random() < 0.55 ? -9.6 - random() * 14 : 7.6 + random() * 8];
    if (x > COURT.x0 - 0.5 || (z > 0 && Math.abs(x - HALL.x) < 2.4)) continue;
    for (let k = 0; k < 5; k++) garden.lie("clover", x + near(0.7), 0.012, z + near(0.7), 0.22 + random() * 0.4, 1.45);
  }

  /* ---------- the front ---------- */

  slabs(HALL.x - 1.2, HALL.x + 1.2, n1, FENCE_Z + 0.2);
  for (const s of [-1, 1]) {
    const edge = HALL.x + s * 1.62;
    // In two pieces: between them you step onto the lawn
    for (const [from, to] of [[7.15, 7.8], [9.2, 15.7]]) {
      block(flat, [0.11, 0.09, to - from], "brick #96604f", [HALL.x + s * 1.27, 0, (from + to) / 2]);
      block(flat, [0.6, 0.06, to - from], "soil #59452f", [edge, -0.005, (from + to) / 2]);
      solids.push({ x0: edge - 0.2, x1: edge + 0.2, z0: from, z1: Math.min(to, 15.4) });
    }
    for (let z = 7.5; z < 15.5; z += 0.36) if (z < 7.6 || z > 9.4) garden.stand(random() < 0.86 ? "lavender" : "daisies", edge + near(0.09), 0, z + near(0.06), 0.5 + random() * 0.16);
    for (const z of s < 0 ? [9.7, 12.5] : [10.6, 14.4]) {
      for (const [to, paint] of [[front, POST], [lamps, ""]] as const) {
        const lamp = group(to, [edge, 0, z]);
        if (z === 12.5) lamp.rotation.set(0.05, 0, 0.09); // somebody backed a bicycle into it
        if (!paint) {
          rod(lamp, 0.07, 0.14, "#e8dcc4", [0, 0.69, 0], 0.07, 10);
          continue;
        }
        rod(lamp, 0.03, 0.62, paint, [0, 0.31, 0], 0.03, 8);
        rod(lamp, 0.12, 0.05, paint, [0, 0.785, 0], 0.03, 10);
        for (const y of [0.625, 0.755]) rod(lamp, 0.078, 0.014, paint, [0, y, 0], 0.078, 10);
      }
      pools.push([edge, z, 1.7]);
    }
    // The clipped trees that stand by the door, drawn by entrance() in shell.ts
    const tree = HALL.x + s * DOOR_TREES.x;
    solids.push({ x0: tree - 0.48, x1: tree + 0.48, z0: HOUSE.z1 + DOOR_TREES.z - 0.48, z1: HOUSE.z1 + DOOR_TREES.z + 0.48 });
    // Gateposts with lanterns
    const post = group(front, [HALL.x + s * 1.55, 0, FENCE_Z]);
    block(post, [0.44, 1.35, 0.44], "brick #96604f", [0, 0.67, 0]);
    box(post, [0.56, 0.1, 0.56], "stone #a89e8c", [0, 1.4, 0]);
    box(post, [0.26, 0.05, 0.26], POST, [0, 1.48, 0], 0);
    box(post, [0.3, 0.06, 0.3], POST, [0, 1.78, 0], 0);
    rod(post, 0.13, 0.12, POST, [0, 1.86, 0], 0.02, 4);
    box(lamps, [0.19, 0.26, 0.19], "#ffffff", [HALL.x + s * 1.55, 1.63, FENCE_Z], 0);
    pools.push([HALL.x + s * 1.55, FENCE_Z, 2.6]);
    solids.push(footprint(post));
  }
  pools.push([HALL.x, 7.2, 3]);
  // Beds under the windows
  for (const [from, to] of [[HOUSE.x0, HALL.x - 3.6], [HALL.x + 3.6, HOUSE.x1]]) {
    const [x, w] = [(from + to) / 2, to - from];
    block(flat, [w, 0.2, 0.86], "brick #96604f", [x, 0, n1 + 0.43]);
    block(flat, [w - 0.2, 0.2, 0.7], "soil #59452f", [x, 0.012, n1 + 0.4]);
    for (let at = from + 0.5; at < to; at += 0.95) garden.bush(at + near(0.1), n1 + 0.3, 0.66 + random() * 0.2, 0.44, 0.42 + random() * 0.22);
    garden.flowers(x, 0.1, n1 + 0.64, Math.round(w * 2.6), w - 0.4, 0.12, ["lavender", "daisies", "poppies", "lavender"], 0.42);
    solids.push({ x0: from, x1: to, z0: HOUSE.z1, z1: n1 + 0.75 });
  }
  // Bicycles, one of them against the wall
  stand("bike-stand", 4.6, 8.9);
  for (const [name, x, z, turn] of [["bicycle", 3.55, 8.95, 1.5], ["bicycle-red", 4.75, 8.8, -1.62]] as const) stand(name, x, z, turn);
  const leans = stand("bicycle-red", 13.4, FENCE_Z - 0.42, Math.PI);
  leans.rotation.set(0.13, Math.PI, 0);
  stand("noticeboard", 12.3, 13.4, -0.45);
  stand("park-bench", 5.3, 12.6, Math.PI / 2 - 0.1);
  stand("park-bench", 13.6, 9.3, -Math.PI / 2 - 0.2);
  stand("bin", 5.2, 14.2, 1);
  for (const [x, long] of [[-3, 19], [18.8, 14]]) strew(["grass"], long, x, FENCE_Z - 0.45, long, 0.4, 0.42);
  for (const x of [WEST + 0.6, EAST - 0.6]) strew(["grass", "grass", "grass", "daisies"], 44, x, 4, 1, 26, 0.55);
  for (const [x, z, wide] of [[14.4, 15.4, 2.2], [20.6, 15.3, 3], [25.4, 14.6, 1.6], [0.6, 15.4, 2.4], [-5.2, 15.3, 3], [-11.4, 14.4, 1.8], [25.9, 1.6, 1.4]]) garden.bush(x, z, wide, 0.9 + random() * 0.3, 0.75 + random() * 0.35);
  // Along the sides of the house: what is waiting to be used, and ferns in the shade
  stand("barrel", w1 + 0.55, 4.7, 1);
  for (const [x, z, size] of [[w1 + 0.4, 3.7, 1], [w1 + 0.45, -3.9, 0.9]]) stand("pot-tall", x, z, random() * 6, size);
  for (const z of [-4.6, 3.6, 4.7]) garden.bush(w0 - 0.4, z, 0.7, 0.6, 0.6);
  for (const [z, wide, high] of [[0.9, 1.6, 2.5], [2.3, 2.2, 1.5]]) garden.climb(w0, z, -1, wide, high);
  for (let i = 0; i < 9; i++) garden.rosette(w1 + 0.4 + random() * 0.3, 0, -3 + i * 0.72, 0.5 + random() * 0.25, "#a9c48a");
  stand("stump", 21.2, 12.8, 2, 0.9);
  stand("log-bench", 22.6, 12.2, -0.5);

  fence([WEST, NORTH], [8, NORTH]);
  fence([8, NORTH], [EAST, NORTH]);
  for (const x of [WEST, EAST]) {
    fence([x, NORTH], [x, -5]);
    fence([x, -5], [x, FENCE_Z]);
  }
  railings(WEST, HALL.x - 1.77);
  railings(HALL.x + 1.77, EAST);
  block(flat, [134, 0.04, 2], "paving #a89f90", [7, -0.006, FENCE_Z + 1.1]);

  const town = buildTown(room, paints, { flat, front, lampPost, hide, random });
  garden.done();
  const blades = lawn(room, map, GRASS.slice(6), few);
  merge(wires, paints.lamps).castShadow = false;
  const casters = plots.map((part) => {
    merge(part, paints.outside);
    const meshes = part.children.filter((node) => node.castShadow);
    for (const mesh of meshes) mesh.userData.still = true;
    return { meshes, box: new T.Box3().setFromObject(part) };
  });
  merge(flat, groundPaint(map, paints.outside));
  for (const mesh of flat.children) {
    mesh.castShadow = false;
    mesh.userData.ground = true; // nothing that casts darkness, for light.ts
  }
  merge(lamps, paints.lamps).castShadow = false;

  const mine: T.Mesh[] = [];
  for (const thing of room.children)
    if (!others.has(thing) && thing !== blades)
      thing.traverse((node) => {
        if (node instanceof T.Mesh) mine.push(node);
      });
  // The gate of the ramp gets out of the way too. It is only cut out of the large meshes, so it costs no draw calls
  const see = onlySeen(mine);
  let gate: ReturnType<typeof cutOut> | undefined;
  room.userData.onlySeen = (camera?: T.Camera) => { // outdoors.ts calls it, which has the camera
    see(camera);
    gate ??= cutOut([...plots[0].children, ...wires.children], GATE); // only now, because `see` has sorted the triangles
    if (!camera) gate(true); // the coarse shadow has all of it
  };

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
  const shine = [...pools.map(([x, z, r]) => new T.Matrix4().makeScale(r, 1, r).setPosition(x, 0.045, z)), ...beams];
  const spots = new T.InstancedMesh(new T.CircleGeometry(1, 20).rotateX(-Math.PI / 2), light, shine.length);
  for (const [i, spot] of shine.entries()) spots.setMatrixAt(i, spot);
  room.add(spots);

  const sight = new T.Line3();
  const between = new T.Vector3();
  return {
    /** What the camera stays in front of. */
    tall,
    /** Hides the gate of the ramp while the camera is close to it, or it is between the camera and you: you walk through it, so it can't hold the camera back. */
    gate(camera: T.Vector3 | undefined, { x, z }: Spot2) {
      const long = camera ? sight.set(camera, between.set(x, 1, z)).distance() : 0;
      const on = !camera || (GATE.distanceToPoint(camera) >= 3 && !Array.from({ length: Math.ceil(long / 0.3) }, (_, i) => sight.at((i * 0.3) / long, between)).some((at) => GATE.containsPoint(at)));
      gate?.(on);
      spots.count = shine.length - (on ? 0 : 4); // the light on its board
    },
    grass: blades.material as T.MeshStandardMaterial,
    blades,
    dispose: () => map.dispose(),
    /** How dark it is, 0 to 1. */
    setDark(k: number) {
      light.color.set("#80603c").multiplyScalar(k);
      spots.visible = k > 0.02;
    },
    tick(seconds: number, people: Swinger[]) {
      for (const [i, s] of swings.entries()) {
        const rider = people.find((p) => Math.hypot(p.x - s.at.x, p.z - s.at.z) < 0.6);
        s.sway += (Number(!rider) - s.sway) * 0.08;
        s.swing.rotation.x = rider ? (rider.sway ?? 0) : Math.sin(seconds * 1.7 + i * 2.1) * 0.16 * s.sway;
      }
      town.tick(seconds);
      you.value.set(people[0].x, 1.1, people[0].z);
      // The wide shadow map has all of them; the sharp one, drawn every frame, only needs what is near you when you are out there
      const indoors = you.value.x > HOUSE.x0 && you.value.x < HOUSE.x1 && Math.abs(you.value.z) < HOUSE.z1;
      for (const { meshes, box } of casters) {
        const casts = !indoors && box.distanceToPoint(you.value) < 8;
        for (const mesh of meshes) mesh.castShadow = casts;
      }
    },
  };
}

const GATE_Z = RAMP.z + RAMP.deep / 2 + 0.09; // over the lower end of the ramp
/** The gate from a metre up: a triangle of its posts always reaches into that, and nothing of the ramp does. */
const GATE = new T.Box3(new T.Vector3(RAMP.x - 2.3, 1, GATE_Z - 0.3), new T.Vector3(RAMP.x + 2.3, 3.6, GATE_Z + 0.3));

/** The ramp where paper planes take off, with the big ones on it. Returns where lamplight falls on it. */
function takeOff(put: (name: string, x: number, z: number, turn?: number, scale?: number | Vec3, y?: number) => T.Mesh, solids: Solid[], wires: T.Object3D, yard: T.Object3D) {
  const { x, z, low, high, deep } = RAMP;
  const lean = Math.atan2(high - low, deep);
  const random = seeded(29);
  const near = (by: number) => (random() - 0.5) * 2 * by;
  put("platform", LAUNCH.x, LAUNCH.z, Math.PI);
  put("launch-ramp", x, z);
  put("launch-gate", x, GATE_Z, 0, 1, -0.03);
  /** Pallets on top of each other, none of them quite straight. */
  const pile = (px: number, pz: number, count: number, turn = 0) => {
    for (let i = 0; i < count; i++) put("pallet", px + near(0.02), pz + near(0.02), turn + near(0.03) + (i % 2) * Math.PI, 1, i * 0.144);
  };
  for (const s of [-1, 1]) {
    pile(x + s * 0.95, z - 1.32, 6);
    pile(x + s * 0.95, z - 0.2, 3);
  }
  // Theirs is the yellow one, and yours the one that is left: they lie in their stands, noses a little up
  for (const [name, s] of [["plane-yellow", -1], ["plane-blue", 1]] as const) {
    const [along, up] = [2.09 - s * 0.09, 0.046];
    put(name, x + s * 1.2, z + deep / 2 - along * Math.cos(lean) + up * Math.sin(lean), 0, 1, low + along * Math.sin(lean) + up * Math.cos(lean)).rotation.x = lean + 0.044;
  }
  // A third one is still being painted, on two pallets beside the ramp
  const bench = { x: x + 2.42, z: z + 0.55 };
  pile(bench.x, bench.z, 2, Math.PI / 2);
  put("plane-plain", bench.x, bench.z - 0.1, 0, 1, 0.3).rotation.set(0.3, Math.PI - 0.35, 0.05, "YXZ");
  put("paint-pots", bench.x + 0.2, bench.z + 0.5, 0.4, 1, 0.288);
  put("plane-crate", bench.x - 0.1, bench.z + 1.05, 0.2);
  for (const [px, pz, turn] of [[-3.1, 0.6, 0.6], [-2.6, -2.4, 2.4], [0.8, -3.2, 4], [1.6, 2.4, 1.2]]) put("paper-plane", x + px, z + pz, turn, 1.2, 0.03);
  const [mast, blows] = [{ x: x + 1.95, z: z - 1.72 }, 2.9];
  put("windsock", mast.x + 0.625 * 1.25 * Math.cos(blows), mast.z - 0.625 * 1.25 * Math.sin(blows), blows, 1.25);
  solids.push({ x0: x - 2.02, x1: x + 2.02, z0: z - 1.8, z1: GATE_Z + 0.08 }, { x0: x + 2, x1: bench.x + 1.1, z0: bench.z - 1.02, z1: bench.z + 1.3 });

  // Bulbs over the board and along the ramp, like on a runway, and flags on lines to the poles of the tables
  const v = (px: number, py: number, pz: number) => new T.Vector3(px, py, pz);
  const row = (count: number, spot: (t: number) => T.Vector3, size: number) => stringLights(wires, Array.from({ length: count + 1 }, (_, i) => spot(i / count)), "#f0d3a0", size);
  row(11, (t) => v(x - 2 + t * 4, 3.12, GATE_Z + 0.07), 0.04);
  for (const s of [-1, 1]) {
    row(6, (t) => v(x + s * 1.79, low + 0.12 + t * (high - low), z + deep / 2 - t * deep), 0.034);
    const [from, to] = [v(x + s * 2, 3.2, GATE_Z), s < 0 ? v(0, 3.43, -15.2) : v(8.3, 3.43, -14.6)];
    const line = (t: number) => from.clone().lerp(to, t).add(v(0, -Math.sin(t * Math.PI) * 0.4, 0));
    const count = Math.round(from.distanceTo(to) / 0.34);
    row(Math.round(count * 0.6), line, 0.03);
    for (let i = 0; i < count; i++) {
      const [a, b] = [line((i + 0.12) / count), line((i + 0.88) / count)];
      const tip = a.clone().lerp(b, 0.5).add(v(near(0.05), -0.3, 0.05 + near(0.05)));
      add(yard, new T.BufferGeometry().setFromPoints([a, tip, b, b, tip, a]), `fabric ${["#c4553a", "#efe3c8", "#4c8fb0", "#dca032"][i % 4]}`, [0, 0, 0]);
    }
  }
  const onRamp = new T.Matrix4().makeRotationX(lean).scale(v(1.75, 1, 1.8)).setPosition(x, (low + high) / 2 + 0.03, z);
  const onBoard = [1, -1].flatMap((s) => [-0.68, 0.68].map((px) => new T.Matrix4().makeRotationX((s * Math.PI) / 2).scale(v(0.95, 1, 0.52)).setPosition(x + px, 2.7, GATE_Z + s * 0.075)));
  return [onRamp, ...onBoard];
}

/** Half a basketball court, the hoop facing the building: old paint on asphalt, with cracks where grass comes through. */
function court(flat: T.Object3D, random: () => number) {
  const f = group(flat, [15.2, 0, COURT.z0]);
  const line = "asphalt #cfc8b8";
  block(f, [10.4, 0.03, 9.4], "asphalt #4d7273", [0, 0, 4.7]);
  block(f, [3.4, 0.032, 4.3], "asphalt #a5644f", [0, 0.002, 2.2]);
  for (const s of [-1, 1]) {
    block(f, [0.06, 0.034, 9.3], line, [s * 5.1, 0.004, 4.7]);
    block(f, [0.06, 0.034, 4.3], line, [s * 1.7, 0.004, 2.2]);
  }
  for (const [w, z] of [[10.27, 0.05], [10.27, 9.35], [3.47, 4.35]]) block(f, [w, 0.034, 0.06], line, [0, 0.004, z]);
  const arc = (radius: number, z: number, from: number) =>
    add(f, new T.RingGeometry(radius - 0.03, radius + 0.03, 40, 1, from, Math.PI).rotateX(-Math.PI / 2), line, [0, 0.022, z]);
  arc(4.3, 1.1, Math.PI);
  arc(1.1, 4.35, Math.PI);
  arc(1.1, 9.35, 0);
  for (const [x, z, way, long] of [[-5.1, 6.8, 0.25, 4.6], [-2.4, 7.4, -0.9, 2.2], [5.1, 2.4, 2.8, 3.4], [2.6, 9.3, -1.9, 2.8], [-4.2, 0.2, 1.3, 2.4]]) {
    let [px, pz, a] = [x, z, way];
    for (let gone = 0; gone < long; ) {
      const step = 0.16 + random() * 0.3;
      a += (random() - 0.5) * 0.9 + (way - a) * 0.4;
      const [dx, dz] = [Math.cos(a) * step, Math.sin(a) * step];
      add(f, new T.PlaneGeometry(step * 1.08, 0.008 + 0.016 * (1 - gone / long)).rotateX(-Math.PI / 2).rotateY(-a), "asphalt #2f2d2c", [px + dx / 2, 0.0245, pz + dz / 2]);
      [px, pz, gone] = [px + dx, pz + dz, gone + step];
    }
  }
}
