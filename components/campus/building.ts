// The school as one 3D building with its surroundings. world.ts puts people in it.
import * as T from "three";
import { furnishClass, furnishHall } from "./class-furniture";
import { buildGrounds, type Swinger } from "./grounds";
import { leafPaints, wind } from "./foliage";
import { block, COLOR, group, merge, planks } from "./kit";
import { createRoomLight } from "./light";
import { furnishLounge } from "./lounge-furniture";
import { createSky } from "./outdoors";
import { areaAt, CLASS_X, edges, HALL, type Hole, HOLES, HOUSE, INNER, OUTER, TALL, wallSolids } from "./plan";
import { buildRoof, buildWall, entrance, mural, type Paints, PILLARS, type Wall } from "./shell";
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
    glass: new T.MeshStandardMaterial({ color: "#000000", roughness: 0.04, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false }),
    panes: new T.MeshBasicMaterial({ vertexColors: true }),
    lamps: new T.MeshBasicMaterial({ toneMapped: false, vertexColors: true }),
    bulbs: new T.MeshBasicMaterial({ color: "#ffe2a4", toneMapped: false }),
  } satisfies Paints;
  const solids: Solid[] = [...edges(), ...wallSolids(), ...PILLARS];

  /* ---------- floors and walls ---------- */
  const floor = group(room, [0, 0, 0]);
  block(floor, [x1 - x0 + OUTER * 2 + 0.1, 0.1, z1 - z0 + OUTER * 2 + 0.1], `stone ${COLOR.cream}`, [(x0 + x1) / 2, -0.09, 0]);
  planks(group(floor, [0, 0, 0]), HALL.x0 - x0, z1 - z0, 0);
  planks(group(floor, [CLASS_X, 0, 0]), x1 - HALL.x1, z1 - z0, 0);
  merge(floor, paints.inside).castShadow = false;

  const shade = group(room, [0, 0, 0]);
  const wall = (x: number, z: number, turn: number, span: [number, number], thick: number, holes: Hole[], hall = false) =>
    buildWall(room, shade, { x, z, turn, span, thick, holes, hall });
  const walls = {
    north: wall(0, z0, 0, [x0, x1], OUTER, HOLES.north),
    south: wall(0, z1, Math.PI, [-x1, -x0], OUTER, mirror(HOLES.south)),
    west: wall(x0, 0, Math.PI / 2, [z0, z1], OUTER, mirror(HOLES.west)),
    east: wall(x1, 0, -Math.PI / 2, [z0, z1], OUTER, HOLES.east),
    lounge: wall(HALL.x0, 0, -Math.PI / 2, [z0, z1], INNER, HOLES.lounge, true),
    class: wall(HALL.x1, 0, Math.PI / 2, [z0, z1], INNER, mirror(HOLES.class), true),
  };
  block(shade, [x1 - x0, 0.03, z1 - z0], COLOR.dark, [(x0 + x1) / 2, TALL - 0.03, 0]); // the ceiling: the sun only gets in through the windows
  // Walls cast their shadow also while they are hidden, so turning the camera doesn't change the light
  merge(shade, new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false })).receiveShadow = false;

  entrance(walls.south.outer, font, paints);
  mural(walls.north.outer, CLASS_X);
  const { roof, setClock } = buildRoof(room, paints);

  /* ---------- what is in it ---------- */
  const cat = furnishLounge(
    room,
    { back: walls.north.inner, front: walls.south.inner, left: walls.west.inner, right: walls.lounge.inner },
    solids, paints, font,
  );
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
  furnishHall(room, { left: walls.lounge.outer, right: walls.class.outer, back: walls.north.inner, front: walls.south.inner }, solids, paints, font);
  const grounds = buildGrounds(room, paints, solids, font, stage.light);
  for (const w of Object.values(walls)) w.finish(paints);

  // By day a room is lit from its windows, by night from its lamps: the same six lights move from one to the other
  const bulb = (strength: number, far: number, [x, y, z]: number[]) => {
    const lamp = new T.PointLight("#ffb978", strength, far);
    lamp.position.set(x, y, z);
    room.add(lamp);
    return lamp;
  };
  const lamps = [
    { window: [-2.8, 2.2, -2.9, 9], lamp: [-4, 1.7, -4.4, 7] },
    { window: [-3.7, 2.2, 2.6, 8], lamp: [6.2, 2.1, -0.9, 7] },
    { window: [3.6, 2.2, 2.4, 8], lamp: [3.2, 2.6, 3.4, 6] },
    { window: [HALL.x, 2.3, 3.6, 6], lamp: [HALL.x, 2.9, 0.6, 7] },
    { window: [14.3, 2.2, 2.4, 9], lamp: [12.8, 3.1, -3.7, 8] },
    { window: [19, 2.2, -1, 9], lamp: [18.6, 3, 2.6, 8] },
  ].map((o) => ({ ...o, light: bulb(1, 9, o.lamp) }));
  const garden = [bulb(1, 14, [HALL.x, 3.2, 8.6]), bulb(1, 14, [4, 3.4, -17.6])]; // at the front door, and over the tables in the yard
  const warm = new T.Color("#ffd9b0");
  const sky = createSky(stage, paints);
  const indoors = createRoomLight(stage.bake);
  let maps: Record<"inside" | "outside", T.Texture | null> = { inside: null, outside: null };
  const lit = { inside: [paints.inside, leafPaints().inside], outside: [paints.outside, leafPaints().outside, grounds.grass, paints.glass] };
  let settled = false;
  let indoorLight = 0; // from all round
  const furniture: T.Object3D[] = [];
  room.traverse((node) => {
    if (node instanceof T.Mesh && node.castShadow && (node.material === paints.inside || node.material === leafPaints().inside)) furniture.push(node);
  });
  for (const thing of [sky, indoors, grounds]) stage.onDispose(thing.dispose);

  /* ---------- what the camera may see ---------- */
  const space = (x: [number, number], y: [number, number], z: [number, number]) => new T.Box3(new T.Vector3(x[0], y[0], z[0]), new T.Vector3(x[1], y[1], z[1]));
  const slab = ({ whole }: Wall, axis: "x" | "z", from: number, to: number) => {
    const thick: [number, number] = [from - 0.15, to + 0.15]; // a bit more, for when you look along it
    return { whole, axis, plane: (from + to) / 2, box: axis === "x" ? space(thick, [-1, TALL], [z0, z1]) : space([x0, x1], [-1, TALL], thick) };
  };
  const hidable = [
    slab(walls.north, "z", z0 - OUTER, z0),
    slab(walls.south, "z", z1, z1 + OUTER),
    slab(walls.west, "x", x0 - OUTER, x0),
    slab(walls.east, "x", x1, x1 + OUTER),
    slab(walls.lounge, "x", HALL.x0, HALL.x0 + INNER),
    slab(walls.class, "x", HALL.x1 - INNER, HALL.x1),
  ];
  const house = space([x0 - OUTER, x1 + OUTER], [-1, 99], [z0 - OUTER, z1 + OUTER]);
  const above = [space([x0 - 0.8, x1 + 0.8], [TALL, 6.9], [-6.4, 6.4]), space([6.2, 11.8], [TALL, 9.8], [0, 6.6])];
  const sight = new T.Ray();
  const body = new T.Vector3();
  const hit = new T.Vector3();
  let far = 0;
  /** Whether a box is between the camera and you. */
  const covers = (box: T.Box3) =>
    box.containsPoint(sight.origin) || (sight.intersectBox(box, hit) !== null && hit.distanceTo(sight.origin) < far);

  function cutaway(you: Spot2) {
    sight.origin.copy(camera.position);
    body.set(you.x, 1, you.z);
    far = body.distanceTo(sight.origin);
    sight.direction.copy(body).sub(sight.origin).normalize();
    const out = areaAt(you.x, you.z) === "yard";
    const through = !out || covers(house); // from outside to outside, past the building: show all of it
    for (const { whole, axis, plane, box } of hidable)
      whole.visible = !((through && camera.position[axis] > plane !== you[axis] > plane) || covers(box));
    roof.visible = out && hidable.every(({ whole }) => whole.visible) && !house.containsPoint(sight.origin) && !above.some(covers);
    for (const { thing, box } of grounds.tall) thing.visible = !covers(box);
  }

  const doors = Object.values(walls).flatMap(({ whole, leaves }) =>
    leaves.map(({ hinge, open }) => ({ hinge, open, at: hinge.getWorldPosition(new T.Vector3()), way: whole === walls.south.whole || whole === walls.class.whole ? -1 : 1, k: 0 })),
  );

  return {
    solids,
    /** The lounge side of two walls. What hangs on them hides with them: x runs along the wall, y up, z into the room. */
    walls: { north: walls.north.inner, west: walls.west.inner },
    /** Up to three lines, lined up at the equals sign, the newest in yellow. */
    setBoard,
    setHour(hour: number) {
      const { map, strength } = sky.setHour(hour);
      const { dark } = sky;
      setClock(hour);
      indoorLight = 0.75 + 0.25 * dark;
      maps = { outside: map, inside: indoors.at(sky.glow, dark) };
      for (const material of lit.outside) Object.assign(material, { envMap: maps.outside, envMapIntensity: strength });
      for (const material of lit.inside) Object.assign(material, { envMap: maps.inside, envMapIntensity: indoorLight });
      const k = T.MathUtils.smoothstep(dark, 0.2, 0.8);
      for (const { light, window, lamp } of lamps) {
        light.position.fromArray(window).lerp(new T.Vector3().fromArray(lamp), k);
        light.intensity = T.MathUtils.lerp(window[3], lamp[3] * 1.8, k);
        light.color.copy(sky.glow).lerp(warm, k);
      }
      for (const light of garden) light.intensity = 16 * dark;
      grounds.setDark(dark);
    },
    /** Each frame, after the camera has moved. people[0] is you. */
    tick(seconds: number, delta: number, people: Swinger[]) {
      if (!settled) stage.settle();
      settled = true;
      cutaway(people[0]);
      // Everybody else is lit by where you are
      const place = areaAt(people[0].x, people[0].z) === "yard" ? "outside" : "inside";
      room.environment = maps[place];
      room.environmentIntensity = place === "inside" ? indoorLight : paints.outside.envMapIntensity;
      for (const [i, foot] of shades.feet.value.entries()) if (people[i]) foot.set(people[i].x, people[i].z);
      const { x, z } = people[0];
      const near = x > x0 - 1 && x < x1 + 1 && z > z0 - 1 && z < z1 + 1;
      for (const thing of furniture) thing.castShadow = near; // out there nobody sees the shadow of a chair
      grounds.blades.visible = place === "outside" || doors.some(({ at }) => Math.abs(at.z) > 4 && Math.hypot(x - at.x, z - at.z) < 3);
      wind.value = calm ? 0 : seconds;
      grounds.tick(calm ? 0 : seconds, people);
      sky.tick(seconds, people[0]);
      for (const door of doors) {
        const near = people.some((p) => Math.hypot(p.x - door.at.x, p.z - door.at.z) < 2.4);
        door.k += (Number(near) - door.k) * (calm ? 1 : 1 - Math.exp(-delta * 9));
        door.hinge.rotation.y = -door.open * door.way * door.k * 1.6;
      }
      if (!calm) cat.scale.y = 1 + Math.sin(seconds * 1.8) * 0.03;
    },
  };
}
