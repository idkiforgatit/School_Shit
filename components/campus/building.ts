// The school as one 3D building with its surroundings. world.ts puts people in it.
import * as T from "three";
import { furnishClass, furnishHall, lockerRow } from "./class-furniture";
import { buildGrounds, type Swinger } from "./grounds";
import { leafPaints, wind } from "./foliage";
import { block, COLOR, footprint, group, merge } from "./kit";
import { createBeams, createRoomLight } from "./light";
import { furnishLounge } from "./lounge-furniture";
import { createSky } from "./outdoors";
import { areaAt, CLASS_X, edges, HALL, type Hole, HOLES, HOUSE, INNER, LOCKERS, OUTER, TALL, wallSolids } from "./plan";
import { createPlanes } from "./planes";
import { prop, scatter } from "./props";
import { buildCeilings, buildFloors, buildRoof, buildWall, entrance, LAMPS, mural, outfit, type Paints, PILLARS, type Stretch, type Wall } from "./shell";
import type { Stage, View } from "./stage";
import { shades, surfaced } from "./surface";
import type { Solid, Spot2 } from "./walk";

export { TEACHER, type Area, areaAt, GATE, SEATS, START } from "./plan";

/** What you see from class[3]: the board and Michael, over the heads of the front row. */
export const BOARD_VIEW: View = { x: CLASS_X - 0.25, y: 1, z: HOUSE.z0, width: 7.2, height: 6.4, pitch: 0.2, yaw: 0 };

const { x0, x1, z0, z1 } = HOUSE;
const mirror = (holes: Hole[]) => holes.map((h) => ({ ...h, x: -h.x }));

export function createBuilding(stage: Stage, font: string) {
  const { room, calm, camera } = stage;
  const paints = {
    inside: surfaced(),
    outside: surfaced(),
    // Only what it mirrors shows
    glass: new T.MeshStandardMaterial({ color: "#484e51", metalness: 1, roughness: 0.04, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false }),
    panes: new T.MeshBasicMaterial({ vertexColors: true }),
    lamps: new T.MeshBasicMaterial({ toneMapped: false, vertexColors: true }),
    bulbs: new T.MeshBasicMaterial({ color: "#ffe2a4", toneMapped: false }),
  } satisfies Paints;
  const solids: Solid[] = [...edges(), ...wallSolids(), ...PILLARS];

  /* ---------- floors and walls ---------- */
  buildFloors(room, paints);
  const shade = group(room, [0, 0, 0]);
  const wall = (x: number, z: number, turn: number, span: [number, number], thick: number, holes: Hole[], covers: Stretch[], back: Stretch[2] = "brick") =>
    buildWall(room, shade, { x, z, turn, span, thick, holes, covers, back });
  const all = (cover: Stretch[2]): Stretch[] => [[z0, z1, cover]];
  const walls = {
    north: wall(0, z0, 0, [x0, x1], OUTER, HOLES.north, [[x0, HALL.x0, "lounge"], [HALL.x0, HALL.x1, "hall"], [HALL.x1, x1, "class"]]),
    south: wall(0, z1, Math.PI, [-x1, -x0], OUTER, mirror(HOLES.south), [[-x1, -HALL.x1, "class"], [-HALL.x1, -HALL.x0, "hall"], [-HALL.x0, -x0, "lounge"]]),
    west: wall(x0, 0, Math.PI / 2, [z0, z1], OUTER, mirror(HOLES.west), all("plum")),
    east: wall(x1, 0, -Math.PI / 2, [z0, z1], OUTER, HOLES.east, all("class")),
    lounge: wall(HALL.x0, 0, -Math.PI / 2, [z0, z1], INNER, HOLES.lounge, all("lounge"), "hall"),
    class: wall(HALL.x1, 0, Math.PI / 2, [z0, z1], INNER, mirror(HOLES.class), all("class"), "hall"),
  };
  block(shade, [x1 - x0, 0.03, z1 - z0], COLOR.dark, [(x0 + x1) / 2, TALL - 0.03, 0]); // the ceiling: the sun only gets in through the windows
  const ceiling = buildCeilings(room, paints);
  entrance(walls.south.outer, font, paints);
  outfit(walls, paints);
  mural(walls.north.outer, CLASS_X);
  const { roof, setClock } = buildRoof(room, shade, paints);
  // Walls and roof cast their shadow also while they are hidden, so turning the camera doesn't change the light
  merge(shade, new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false })).receiveShadow = false;

  /* ---------- what is in it ---------- */
  let known = room.children.length;
  /** What was added to the world since the last call. */
  const added = () => room.children.slice(known, (known = room.children.length));
  const cat = furnishLounge(
    room,
    { back: walls.north.inner, front: walls.south.inner, left: walls.west.inner, right: walls.lounge.inner },
    solids, paints, font,
  );
  const toys = group(room, [0, 0, 0]); // for what moves in there, see toys.ts: it hides with the rest
  const lounge = added();
  const setBoard = furnishClass(
    room,
    {
      back: group(walls.north.inner, [CLASS_X, 0, 0]),
      front: group(walls.south.inner, [-CLASS_X, 0, 0]),
      left: walls.class.inner,
      right: walls.east.inner,
    },
    solids, paints, font,
  );
  const classroom = added();
  furnishHall(room, { left: walls.lounge.outer, right: walls.class.outer, back: walls.north.inner, front: walls.south.inner }, solids, paints, font);
  for (const [wall, row] of [[walls.class, LOCKERS.class], [walls.south, LOCKERS.lounge]] as const) solids.push(footprint(lockerRow(wall.inner, row)));
  for (const x of [5.55, 1.85, -1.85, -5.35]) solids.push(footprint(prop(walls.south.inner, "building/radiator", [x, 0, 0.11], 0, [1, 0.88, 1])));
  solids.push(footprint(prop(walls.class.inner, "building/radiator", [0.25, 0, 0.11])));
  const hall = added();
  const grounds = buildGrounds(room, paints, solids, font, stage.light);
  const planes = createPlanes(stage);
  let gloom = 0; // how dark it is outside
  const outdoors = added();
  for (const w of Object.values(walls)) w.finish(paints);

  // By day a room is lit from its windows, by night from its lamps: the same six lights move from one to the other
  const bulb = (strength: number, far: number, [x, y, z]: number[]) => {
    const lamp = new T.PointLight("#ffb978", strength, far);
    lamp.position.set(x, y, z);
    room.add(lamp);
    return lamp;
  };
  const lamps = [
    { window: [-2.8, 2.3, -3.6, 9], lamp: [-4, 1.7, -4.4, 7] },
    { window: [-3.7, 2.2, 3.4, 5], lamp: [...LAMPS.kitchen, 7] },
    { window: [3.6, 2.2, 3.4, 5], lamp: [...LAMPS.tables, 6] },
    { window: [HALL.x, 2.3, 3.8, 4], lamp: [LAMPS.hall[0], 3.1, LAMPS.hall[2], 7] },
    { window: [14.3, 2.2, 3.4, 6], lamp: [...LAMPS.front, 8] },
    { window: [19.8, 2.2, -1, 7], lamp: [...LAMPS.back, 8] },
  ].map((o) => ({ ...o, light: bulb(1, 9, o.lamp) }));
  const dim = lamps.map(() => 1); // how far somebody has turned each one down (pokes.ts); it only shows by night
  let night = 0;
  const garden = [bulb(1, 14, [HALL.x, 3.2, 8.6]), bulb(1, 14, [4.6, 3.4, -14.6])]; // at the front door, and over the ramp of the paper planes
  const warm = new T.Color("#ffe8d0");
  const cool = new T.Color("#d5e4ff"); // the sky in the windows, beside which the sun looks warm
  for (const light of garden) light.color.copy(warm);
  const sky = createSky(stage, paints);
  const indoors = createRoomLight(stage.bake);
  const beams = createBeams(room, stage.renderer.getPixelRatio(), stage.light);
  let maps: Record<"inside" | "outside", T.Texture | null> = { inside: null, outside: null };
  const lit = { inside: [paints.inside, leafPaints().inside], outside: [paints.outside, leafPaints().outside, grounds.grass, paints.glass] };
  let settled = false;
  let indoorLight = 0; // from all round
  let time = 12;
  let moved = true; // the sun
  let power: readonly number[] | undefined; // while the power is cut: how bright each lamp still is, 0 to 1
  const casting = (all: T.Object3D[]) => {
    const found: T.Object3D[] = [];
    for (const one of all) one.traverse((node) => void (node.castShadow && found.push(node)));
    return found;
  };
  const furniture = [
    { all: lounge, from: x0, till: HALL.x0 }, { all: hall, from: HALL.x0, till: HALL.x1 }, { all: classroom, from: HALL.x1, till: x1 },
  ].map((o) => ({ ...o, casts: casting(o.all) }));
  const hung = casting([walls.lounge.whole, walls.class.whole, ...[walls.north, walls.south, walls.west, walls.east].map((w) => w.inner)]); // the walls themselves always cast, see `shade`
  const trees = casting(outdoors);
  for (const thing of [sky, indoors, grounds]) stage.onDispose(thing.dispose);

  /* ---------- what the camera may see ---------- */
  const space = (x: [number, number], y: [number, number], z: [number, number]) => new T.Box3(new T.Vector3(x[0], y[0], z[0]), new T.Vector3(x[1], y[1], z[1]));
  /** `way` is where the outer side of a wall is. */
  const slab = (wall: Wall, axis: "x" | "z", from: number, to: number, way: 1 | -1) => {
    const { whole, outer } = wall;
    const inner = wall === walls.lounge || wall === walls.class ? wall.inner : undefined; // the others have blinds that show from outside
    const thick: [number, number] = [from - 0.15, to + 0.15]; // a bit more, for when you look along it
    return { whole, outer, inner, axis, way, plane: (from + to) / 2, box: axis === "x" ? space(thick, [-1, TALL], [z0, z1]) : space([x0, x1], [-1, TALL], thick) };
  };
  const hidable = [
    slab(walls.north, "z", z0 - OUTER, z0, -1),
    slab(walls.south, "z", z1, z1 + OUTER, 1),
    slab(walls.west, "x", x0 - OUTER, x0, -1),
    slab(walls.east, "x", x1, x1 + OUTER, 1),
    slab(walls.lounge, "x", HALL.x0, HALL.x0 + INNER, 1),
    slab(walls.class, "x", HALL.x1 - INNER, HALL.x1, -1),
  ];
  const house = space([x0 - OUTER, x1 + OUTER], [-1, 99], [z0 - OUTER, z1 + OUTER]);
  const eaves = space([x0 - 1.1, x1 + 1.1], [-1, 99], [-6.7, 6.7]); // the camera under the edge of the roof would see only gutter
  const above = [space([x0 - 0.8, x1 + 0.8], [TALL, 7.2], [-6.4, 6.4]), space([6.2, 11.8], [TALL, 11.2], [0, 6.6])];
  const sight = new T.Ray();
  const body = new T.Vector3();
  const hit = new T.Vector3();
  let far = 0;
  let beds: ReturnType<typeof flowerBeds> = [];
  /** Whether a box is between the camera and you. */
  const covers = (box: T.Box3) =>
    box.containsPoint(sight.origin) || (sight.intersectBox(box, hit) !== null && hit.distanceTo(sight.origin) < far);

  /** Without `you`, for flying over it, everything shows. */
  function cutaway(you?: Spot2) {
    if (!you) {
      for (const { whole, outer, inner } of hidable) {
        whole.visible = outer.visible = true;
        if (inner) inner.visible = true;
      }
      for (const { show } of grounds.tall) show(true);
      roof.visible = true;
      ceiling.visible = false; // nobody looks up from up there
      return;
    }
    sight.origin.copy(camera.position);
    body.set(you.x, 1, you.z);
    far = body.distanceTo(sight.origin);
    sight.direction.copy(body).sub(sight.origin).normalize();
    const out = areaAt(you.x, you.z) === "yard";
    const through = !out || covers(house); // from outside to outside, past the building: show all of it
    const inHall = areaAt(you.x, you.z) === "hall";
    for (const { whole, outer, inner, axis, way, plane, box } of hidable) {
      whole.visible = !((through && camera.position[axis] > plane !== you[axis] > plane) || covers(box));
      const outside = (camera.position[axis] - plane) * way > 0;
      outer.visible = inHall || outside; // nobody sees the back of it, but from the hall you look out at the porch
      if (inner) inner.visible = !(out && outside); // what stands there shows through the arch
    }
    roof.visible = out && hidable.every(({ whole }) => whole.visible) && !eaves.containsPoint(sight.origin) && !above.some(covers);
    ceiling.visible = camera.position.y < TALL - 0.1;
    for (const { show, box, near = 0 } of grounds.tall) show(!covers(box) && box.distanceToPoint(sight.origin) >= near);
  }

  const doors = Object.values(walls).flatMap(({ whole, leaves }) =>
    leaves.map(({ hinge, open, wide }) => ({ whole, hinge, open, wide, shut: hinge.rotation.y, at: hinge.getWorldPosition(new T.Vector3()), way: whole === walls.south.whole || whole === walls.class.whole ? -1 : 1, k: 0 })),
  );
  // All of them are one mesh that is drawn once
  const leaves = scatter(room, "building/leaf", paints.inside, doors.map(() => ({ at: [0, 0, 0] })));
  for (const mesh of leaves) Object.assign(mesh, { frustumCulled: false, castShadow: false });
  const place = new T.Matrix4();

  /** Draws only what you can look at, and lets only that cast a shadow. */
  function furnish(you: Spot2, others: Spot2[], flying: boolean) {
    const area = flying ? "yard" : areaAt(you.x, you.z);
    const cut = house.containsPoint(camera.position);
    const high = camera.position.y > 9; // the windows are too far away and too steep to see in
    for (const { all, casts, from, till } of furniture) {
      const [here, away] = [you.x >= from && you.x < till, Math.max(from - you.x, you.x - till, 0)];
      // From outside through the windows, and not when the camera stands in the room itself, unless somebody sits there
      const show = area === "yard" ? !high && Math.hypot(away, Math.max(0, Math.abs(you.z) - z1)) < 9 && (!cut || others.some(({ x, z }) => x > from && x < till && Math.abs(z) < z1)) : away < 7;
      for (const thing of all) thing.visible = show || all === hall; // its floor is one of them
      for (const thing of casts) thing.castShadow = area !== "yard" && here;
    }
    for (const thing of hung) thing.castShadow = area !== "yard";
    for (const [i, bed] of beds.entries()) bed(hidable[i].whole.visible);
  }

  function setHour(next: number) {
    time = next;
    for (const bed of beds) bed(true); // the coarse shadow is drawn again, with everything in it
    moved = true;
    const hour = power ? 23 : time;
    const { map, strength } = sky.setHour(hour);
    const { dark } = sky;
    setClock(hour);
    indoorLight = power ? 0.07 : T.MathUtils.lerp(0.8, 0.72, dark); // low, so that you see where the sun comes in, and the lamps
    if (power) paints.lamps.color.set("#1b1716");
    paints.bulbs.color.set(power ? "#1b1716" : "#ffe2a4");
    maps = { outside: map, inside: indoors.at(sky.glow, dark) };
    for (const material of lit.outside) Object.assign(material, { envMap: maps.outside, envMapIntensity: strength });
    for (const material of lit.inside) Object.assign(material, { envMap: maps.inside, envMapIntensity: indoorLight });
    const k = (night = T.MathUtils.smoothstep(dark, 0.2, 0.8));
    for (const [i, { light, window, lamp }] of lamps.entries()) {
      light.position.fromArray(window).lerp(new T.Vector3().fromArray(lamp), k);
      light.intensity = T.MathUtils.lerp(window[3], lamp[3] * 1.8 * dim[i], k);
      light.color.copy(sky.glow).multiply(cool).lerp(warm, k);
    }
    for (const light of garden) light.intensity = power ? 0 : 10 * dark;
    grounds.setDark((gloom = dark));
    beams.aim(sky.toLight, sky.shine, power ? 0 : 1 - dark);
  }

  return {
    solids,
    /** The lounge side of two walls. What hangs on them hides with them: x runs along the wall, y up, z into the room. */
    walls: { north: walls.north.inner, west: walls.west.inner },
    /** For toys.ts. */
    lounge: { walls: { north: walls.north.inner, south: walls.south.inner, west: walls.west.inner, east: walls.lounge.inner }, things: toys, inside: paints.inside, bulbs: paints.bulbs,
      dim(i: number, to: number) {
        dim[i] = to;
        lamps[i].light.intensity = T.MathUtils.lerp(lamps[i].window[3], lamps[i].lamp[3] * 1.8 * to, night);
      },
    },
    /** Up to three lines, lined up at the equals sign, the newest in yellow. */
    setBoard,
    setHour,
    /** The six lamps indoors: where they hang, and their light. */
    lamps: lamps.map(({ light, lamp }) => ({ light, at: lamp })),
    /** Cuts the power, for the hunt (hunt.ts): it is night, and only these lamps burn, 0 to 1 each. You may change them every frame. Nothing brings the power back. */
    cutPower(on?: readonly number[]) {
      power = on;
      setHour(time);
    },
    /** Good light in front of the lockers while you try on clothes: the lamp of the front door comes in for it. */
    fitting(on: boolean) {
      const [light] = garden;
      if (on) light.position.set(HALL.x0 + 2.7, 1.9, -0.6);
      else light.position.set(HALL.x, 3.2, 8.6);
      light.intensity = on ? 9 : 10 * gloom;
    },
    /** Each frame, after the camera has moved. people[0] is you, or your plane while you are `flying`. */
    tick(seconds: number, delta: number, people: Swinger[], flying = false) {
      if (!settled) stage.settle();
      settled = true;
      stage.renderer.toneMappingExposure = power ? 1.4 : T.MathUtils.lerp(1.9, 1.5, gloom); // lamps are warm enough
      cutaway(flying ? undefined : people[0]);
      if (power) for (const [i, { light, lamp }] of lamps.entries()) light.intensity = lamp[3] * 1.8 * (power[i] ?? 0);
      // Everybody else is lit by where you are
      const area = flying || areaAt(people[0].x, people[0].z) === "yard" ? "outside" : "inside";
      room.environment = maps[area];
      room.environmentIntensity = area === "inside" ? indoorLight : paints.outside.envMapIntensity;
      for (const [i, foot] of shades.feet.value.entries()) foot.set(people[i]?.x ?? 999, people[i]?.z ?? 999); // far away when nobody has it
      const { x, z } = people[0];
      grounds.blades.visible = area === "outside" || doors.some(({ at }) => Math.abs(at.z) > 4 && Math.hypot(x - at.x, z - at.z) < 3);
      wind.value = calm ? 0 : seconds;
      beams.tick(wind.value, area === "inside");
      grounds.tick(calm ? 0 : seconds, people);
      planes.show(!flying);
      planes.tick(seconds, delta, gloom);
      // Indoors the coarse shadow of the trees does (outdoors.ts)
      for (const thing of trees) thing.castShadow = moved || (area === "outside" && (!thing.userData.still || thing.castShadow));
      moved = false;
      sky.tick(seconds, people[0]);
      if (!beds.length) beds = flowerBeds(outdoors, hidable.slice(0, 4)); // only now, because the first look around sorts the triangles outside (grounds.ts)
      furnish(people[0], people.slice(1), flying);
      for (const [i, door] of doors.entries()) {
        const near = !(power && Math.abs(door.at.z) > 4) && people.some((p) => Math.hypot(p.x - door.at.x, p.z - door.at.z) < 2.4); // without power nobody gets out
        door.k += (Number(near) - door.k) * (calm ? 1 : 1 - Math.exp(-delta * 9));
        door.hinge.rotation.y = door.shut - door.open * door.way * door.k * 1.6;
        door.hinge.updateWorldMatrix(true, false);
        const size = door.wide / 0.86; // it is made 86 cm wide
        place.makeScale(size, 1, 1).setPosition(door.wide / 2, 0, 0).premultiply(door.hinge.matrixWorld);
        if (!door.whole.visible) place.makeScale(0, 0, 0);
        for (const mesh of leaves) {
          mesh.setMatrixAt(i, place);
          mesh.instanceMatrix.needsUpdate = true;
        }
      }
      if (!calm) cat.scale.y = 1 + Math.sin(seconds * 1.8) * 0.03;
    },
  };
}

/**
 * What stands outside near a wall has to hide with it, or a room that is cut open is full of bushes and branches. It is part of large
 * meshes, so its triangles are emptied in their index. Returns a switch for each wall.
 */
function flowerBeds(roots: T.Object3D[], walls: { axis: "x" | "z"; way: 1 | -1; plane: number }[]) {
  const parts = walls.map(() => [] as { index: T.BufferAttribute; at: number[]; corners: number[] }[]);
  const spot = new T.Vector3();
  const visit = (mesh: T.Object3D) => {
    if (!(mesh instanceof T.Mesh) || mesh instanceof T.InstancedMesh || !(mesh.material instanceof T.MeshStandardMaterial) || (mesh.userData.ground && mesh.material !== leafPaints().outside)) return;
    const { position } = mesh.geometry.attributes;
    if (!mesh.geometry.index) mesh.geometry.setIndex(Array.from({ length: position.count }, (_, i) => i));
    const index = mesh.geometry.index!;
    const found = walls.map(() => [] as number[]);
    mesh.updateWorldMatrix(true, false);
    for (let i = 0; i < index.count; i += 3) {
      const { x, z } = spot.fromBufferAttribute(position, index.getX(i)).applyMatrix4(mesh.matrixWorld);
      if (x < HOUSE.x0 - 5 || x > HOUSE.x1 + 5 || z < HOUSE.z0 - 5 || z > HOUSE.z1 + 5) continue; // as far as the camera goes
      found[walls.findIndex(({ axis, way, plane }) => (spot[axis] - plane) * way > -0.4)]?.push(i, i + 1, i + 2); // some leaves poke into the wall
    }
    for (const [k, at] of found.entries()) if (at.length) parts[k].push({ index, at, corners: at.map((i) => index.getX(i)) });
  };
  for (const root of roots) root.traverse(visit);
  return parts.map((part) => {
    let shown = true;
    return (show: boolean) => {
      if (show === shown) return;
      shown = show;
      for (const { index, at, corners } of part) {
        for (const [k, i] of at.entries()) index.setX(i, show ? corners[k] : 0);
        index.addUpdateRange(at[0], at.at(-1)! - at[0] + 1);
        index.needsUpdate = true;
      }
    };
  });
}
