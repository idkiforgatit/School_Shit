// Everything underground: the ways down and up, and which part of the world is there while you are in it. The rooms are in basement.ts and tunnel.ts, the ride in ride.ts.
import * as T from "three";
import type { createBasement, Hide } from "./basement";
import { createStairs } from "./basement";
import type { createBuilding } from "./building";
import { breathe, hurry, type Person, type Place } from "./kit";
import { createRoomLight } from "./light";
import { areaAt, FOOT, type Flight, HATCH, HATCH_VIEW, OLD_FOOT, PLATFORMS, SECRET, STAIRS, STREET } from "./plan";
import type { Near } from "./player";
import { createRide } from "./ride";
import { later, t } from "./say";
import { sounds } from "./sounds";
import type { Stage, View } from "./stage";
import { standingStill } from "./still";
import { shades } from "./surface";
import { createStreet } from "./tunnel";
import type { Solid, Spot2 } from "./walk";
import type { Walker } from "./walker";

export type Under = ReturnType<typeof createUnder>;

const PACE = 1.5; // metres a second on the stairs
const STEEP = 0.93; // how much you go down for a metre ahead
const LONGEST = 15_000; // ms to wait in the dark for what is down there
const DARK = 0.3; // seconds the picture takes to go black

/** `flat` is through a door, `yaw` where the camera is then, if not behind you. */
type Way = { from: Place; to: Place; down: boolean; label: string; flat?: true; yaw?: number };
const ahead = ({ x, z, turn }: { x: number; z: number; turn: number }, far: number) => ({ x: x + Math.sin(turn) * far, z: z + Math.cos(turn) * far });
/** In front of its top step, facing down, or facing away. */
const top = (flight: Flight, off = 0): Place => ({ ...ahead(flight, -0.35 - off), turn: flight.turn, pose: "Stand" });
const away = (place: Place): Place => ({ ...place, turn: place.turn + Math.PI });
const SECRET_FOOT: Place = { x: (SECRET.x0 + SECRET.x1) / 2, z: SECRET.z0 + 2.7, turn: 0, pose: "Stand" };
const WAYS: Way[] = [
  { from: top(STAIRS), to: FOOT, down: true, label: later("Basement") },
  { from: away(FOOT), to: away(top(STAIRS, 0.5)), down: false, label: later("Lounge") },
  { from: top(STREET), to: OLD_FOOT, down: true, label: later("Underground") },
  { from: away(OLD_FOOT), to: away(top(STREET, 0.5)), down: false, label: later("Street") },
  { from: { ...SECRET_FOOT, z: SECRET.z0 + 0.95, turn: Math.PI }, to: away(HATCH), down: false, label: later("Back to the basement"), flat: true, yaw: HATCH_VIEW },
];
/** Through the secret door. Not one of those: it only opens for who knows about it. */
const SNEAK: Way = { from: HATCH, to: SECRET_FOOT, down: false, label: "", flat: true };
const isBelow = ({ x, z }: Spot2) => areaAt(x, z) === "basement";
const isOld = ({ z }: Spot2) => z < -30;
/** The rooms down there that are never seen together, and up here. */
const levelOf = (at: Spot2): "up" | "basement" | "street" | "secret" => (!isBelow(at) ? "up" : isOld(at) ? "street" : at.z > 30 ? "secret" : "basement");

/** The hole of a flight, so that nobody falls in. */
const holeOf = ({ x, z, turn, wide, long }: Flight): Solid => {
  const [dx, dz] = [Math.sin(turn), Math.cos(turn)];
  const [ex, ez] = [x + dx * long, z + dz * long];
  const [sx, sz] = [(Math.abs(dz) * wide) / 2, (Math.abs(dx) * wide) / 2];
  return { x0: Math.min(x, ex) - sx, x1: Math.max(x, ex) + sx, z0: Math.min(z, ez) - sz, z1: Math.max(z, ez) + sz };
};

/** Cuts a hole into everything flat on the ground: triangles that reach into it keep only what is outside. */
function cut(root: T.Object3D, { x0, x1, z0, z1 }: Solid) {
  type Corner = { x: number; z: number; w: number[] }; // `w` is how much of each corner of the triangle is in it
  const sides: ((c: Corner) => number)[] = [(c) => c.x - x0, (c) => x1 - c.x, (c) => c.z - z0, (c) => z1 - c.z]; // above 0 is inside
  const part = (shape: Corner[], far: (c: Corner) => number) =>
    shape.flatMap((a, i) => {
      const b = shape[(i + 1) % shape.length];
      const [p, q] = [far(a), far(b)];
      const k = p / (p - q);
      const here = p >= 0 ? [a] : [];
      return p >= 0 === q >= 0 ? here : [...here, { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, w: a.w.map((w, j) => w + (b.w[j] - w) * k) }];
    });
  const spot = new T.Vector3();
  const [low, bounds] = [new T.Box3(new T.Vector3(x0, -0.35, z0), new T.Vector3(x1, 0.05, z1)), new T.Box3()];
  root.updateMatrixWorld(true);
  root.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh) || mesh instanceof T.InstancedMesh || mesh instanceof T.SkinnedMesh || !mesh.geometry.attributes.position?.count) return;
    const shape: T.BufferGeometry = mesh.geometry;
    if (!shape.boundingBox) shape.computeBoundingBox();
    if (!bounds.copy(shape.boundingBox!).applyMatrix4(mesh.matrixWorld).intersectsBox(low)) return;
    const { position } = shape.attributes;
    const index = shape.index?.array ?? Uint32Array.from({ length: position.count }, (_, i) => i);
    const [kept, fresh]: [number[], { of: number[]; w: number[] }[]] = [[], []];
    for (let i = 0; i < index.length; i += 3) {
      const of = [index[i], index[i + 1], index[i + 2]];
      let flat = true;
      let left: Corner[] = of.map((n, j) => {
        spot.fromBufferAttribute(position, n).applyMatrix4(mesh.matrixWorld);
        flat &&= spot.y > low.min.y && spot.y < low.max.y;
        return { x: spot.x, z: spot.z, w: [0, 1, 2].map((m) => Number(m === j)) };
      });
      if (!flat || sides.some((side) => left.every((c) => side(c) <= 0))) {
        kept.push(...of);
        continue;
      }
      for (const side of sides) {
        const out = part(left, (c) => -side(c));
        for (let j = 2; j < out.length; j++) for (const c of [out[0], out[j - 1], out[j]]) fresh.push({ of, w: c.w });
        left = part(left, side);
      }
    }
    if (kept.length === index.length) return;
    const next = new T.BufferGeometry();
    for (const [name, { array, itemSize, normalized }] of Object.entries(shape.attributes as Record<string, T.BufferAttribute>)) {
      const all = new (array.constructor as Float32ArrayConstructor)(array.length + fresh.length * itemSize);
      all.set(array);
      fresh.forEach(({ of, w }, n) => {
        for (let j = 0; j < itemSize; j++) all[array.length + n * itemSize + j] = of.reduce((sum, corner, m) => sum + array[corner * itemSize + j] * w[m], 0);
      });
      next.setAttribute(name, new T.BufferAttribute(all, itemSize, normalized));
    }
    next.setIndex([...kept, ...fresh.map((_, n) => position.count + n)]);
    mesh.geometry = next;
    shape.dispose();
  });
}

type Rooms = { basement: Part[]; street: Part[]; secret: Part[]; tunnel: typeof import("./tunnel") };
type Made = Awaited<ReturnType<typeof createBasement>>;
type Part = Pick<Made, "group" | "hides" | "paints"> & Partial<Pick<Made, "lamps" | "tick" | "boom">>;

/** Call while the world is being built. `people` are never hidden with the rest, `risen` sets the light again when you are back up. */
export function createUnder(stage: Stage, building: ReturnType<typeof createBuilding>, host: HTMLElement, font: string, people: T.Object3D[], risen: () => void) {
  const { room, camera, calm } = stage;
  const { solids } = building;
  for (const flight of [STAIRS, STREET]) cut(room, holeOf(flight));
  const stairs = createStairs(font);
  for (const { group, solids: more } of [stairs, createStreet(font)]) {
    room.add(group);
    solids.push(...more);
  }
  const rails: T.Mesh[] = [];
  stairs.group.traverse((node) => {
    if (node instanceof T.Mesh && node.castShadow) rails.push(node);
  });
  solids.push(holeOf(STAIRS), holeOf(STREET));

  const night = document.createElement("div");
  night.style.cssText = `position:absolute;inset:0;pointer-events:none;background:#0c090c;opacity:0;transition:opacity ${DARK}s`;
  host.append(night);
  const black = (on: boolean) => void (night.style.opacity = on ? "1" : "0");

  const own = new Set(people);
  const lists = [solids]; // what gets the solids down here once they are there
  const hidden: T.Object3D[] = []; // what is up there, while you are down here
  const envs = new Map<T.MeshStandardMaterial, [T.Texture | null, number]>();
  let rooms: Rooms | undefined;
  let loading: Promise<Rooms> | undefined;
  let warm: ReturnType<typeof createRoomLight> | undefined;
  let glow: T.Texture | undefined;
  let below = false;
  let crossing: { way: Way; gone: number; busy: boolean; hop?: boolean } | undefined;
  let gone = false;
  let ride: ReturnType<typeof createRide> | undefined;
  const fog = () => room.fog as T.FogExp2;
  const thick = fog().density;

  /** Loads the rooms down there, once. */
  function load() {
    loading ??= (async () => {
      const [basement, tunnel, secret, { loadProps }] = await Promise.all([import("./basement"), import("./tunnel"), import("./secret"), import("./props")]);
      await loadProps(["basement", "rails"]);
      if (gone) throw new Error("left");
      const made = { basement: [await basement.createBasement(stage, font), await tunnel.createBasementPlatform(font)], street: [await tunnel.createOldStation(stage, font)], secret: [await secret.createSecret(calm)], tunnel };
      for (const part of [...made.basement, ...made.street, ...made.secret]) {
        await breathe();
        if (gone) throw new Error("left");
        part.group.visible = false;
        own.add(part.group);
        room.add(part.group);
        for (const steps = standingStill(part.group); !steps.next().done; ) await breathe();
        for (const list of lists) list.push(...part.solids);
      }
      warm ??= createRoomLight(stage.bake);
      glow = warm.at(new T.Color("#ffcf9a"), 1);
      return (rooms = made);
    })().catch((error) => {
      setTimeout(() => (loading = undefined), 2000); // so the next try loads again, but not in every frame
      throw error;
    });
    return loading;
  }
  stage.onDispose(() => warm?.dispose());

  const roomsAt = (at: Spot2): Part[] => {
    const level = levelOf(at);
    return level === "up" ? [] : (rooms?.[level] ?? []);
  };
  let level = levelOf({ x: 0, z: 0 }); // the one that is shown
  const reach = building.lamps.map(({ light: { distance, decay } }) => ({ distance, decay })); // the ride changes them
  /** Puts away the world up there and lights the one down here, or the other way round. */
  function show(at: Spot2) {
    const was = below;
    below = isBelow(at);
    level = levelOf(at);
    if (below && !was) {
      for (const thing of room.children) {
        if (own.has(thing) || !thing.visible) continue;
        if (thing instanceof T.Light) thing.intensity = 0;
        else {
          thing.visible = false;
          hidden.push(thing);
        }
      }
      stage.renderer.shadowMap.autoUpdate = false;
      room.background = fog().color;
    }
    for (const level of ["basement", "street", "secret"] as const) for (const part of rooms?.[level] ?? []) part.group.visible = levelOf(at) === level && !ride;
    for (const [i, { light }] of building.lamps.entries()) Object.assign(light, reach[i], below && { intensity: 0 });
    if (below) {
      fog().color.set(ride ? "#050405" : "#120d0c");
      fog().density = ride ? 0.012 : 0.004;
      stage.renderer.toneMappingExposure = ride ? 1.4 : 1.9;
      room.environment = glow!;
      room.environmentIntensity = ride ? 0.1 : 0.45;
      for (const { paints, lamps } of roomsAt(at)) {
        for (const paint of paints) {
          if (!envs.has(paint)) envs.set(paint, [paint.envMap, paint.envMapIntensity]);
          Object.assign(paint, { envMap: glow, envMapIntensity: 0.45 });
        }
        lamps?.forEach(({ at: spot, strength, color = "#ffe8d0" }, i) => {
          const { light } = building.lamps[i];
          light.position.set(...spot);
          light.intensity = strength;
          light.color.set(color);
        });
      }
    } else if (was) {
      for (const thing of hidden.splice(0)) thing.visible = true;
      for (const [paint, [envMap, envMapIntensity]] of envs) Object.assign(paint, { envMap, envMapIntensity });
      envs.clear();
      stage.renderer.shadowMap.autoUpdate = true;
      fog().density = thick;
      risen();
    }
  }

  const sight = new T.Ray();
  const body = new T.Vector3();
  const hit = new T.Vector3();
  function cutaway(hides: Hide[], you: Spot2) {
    sight.origin.copy(camera.position);
    body.set(you.x, 1, you.z);
    const far = body.distanceTo(sight.origin);
    sight.direction.copy(body).sub(sight.origin).normalize();
    for (const { whole, axis, plane, box } of hides)
      whole.visible = !(camera.position[axis] > plane !== body[axis] > plane || box.containsPoint(sight.origin) || (sight.intersectBox(box, hit) && hit.distanceTo(sight.origin) < far));
  }

  let shown: Near | undefined;
  return {
    load,
    lists,
    /** Somebody new, who is not hidden with the rest either. */
    keep: (person: T.Object3D) => void own.add(person),
    /** At the far end of the railway. */
    old: isOld,
    get below() {
      return below;
    },
    /** The stairs in the lounge need no shadow while you are outside. */
    shade(on: boolean) {
      for (const mesh of rails) mesh.castShadow = on;
    },
    /** On the stairs. */
    get crossing() {
      return Boolean(crossing);
    },
    /** What keeps the camera out of the stairs, in the basement. */
    get boom() {
      return !ride && level !== "up" ? rooms?.[level][0].boom : undefined;
    },
    get ride() {
      return ride;
    },
    /** The top or the foot of the stairs that lead from where you are to the other level. */
    way: (you: Spot2) => WAYS[{ up: 0, basement: 1, street: 3, secret: 4 }[levelOf(you)]],
    /** Whether you have to take the stairs to get from one spot to another. */
    apart: (a: Spot2, b: Spot2) => levelOf(a) !== levelOf(b),
    /** The stairs you are at. */
    near(you: Spot2, act: (way: Way) => void): Near | undefined {
      const way = WAYS.find(({ from }) => Math.hypot(from.x - you.x, from.z - you.z) < 1.3);
      if (!way) return (shown = undefined);
      const { x, z } = ahead(way.from, 0.6);
      if (shown?.label !== way.label) shown = { label: way.label, at: [x, way.down ? 0.5 : way.flat ? 1.2 : 2.05, z], act: () => act(way) };
      return shown;
    },
    /** The stairs you walk onto now, if any. */
    meets: (you: Walker["at"]) => WAYS.find(({ from }) => Math.hypot(from.x - you.x, from.z - you.z) < 0.5 && Math.cos(from.turn - you.turn) > 0.6),
    /** Takes you down or up some stairs. */
    enter(way: Way) {
      crossing ??= { way, gone: 0, busy: false };
      void load().catch(() => {});
    },
    /** Takes you through the secret door. */
    sneak(): void {
      this.enter(SNEAK);
    },
    /** Takes you right there in the dark, without the stairs. */
    hop(you: Walker["at"], to: Place) {
      if (crossing) return;
      crossing = { way: { ...WAYS[0], from: { ...you, pose: "Stand" }, to }, gone: 0.76, busy: false, hop: true };
      black(true);
      void load().catch(() => {});
    },
    /** Every frame while you are on the stairs, instead of walking. Gives what the camera shows then. */
    cross(delta: number, walker: Walker, person: Person): View | undefined {
      if (!crossing) return;
      const { way } = crossing;
      const { at } = walker;
      if (!crossing.busy) {
        const before = crossing.gone;
        crossing.gone += delta;
        const far = crossing.hop ? 0 : crossing.gone * PACE;
        const line = ahead(way.from, far);
        const k = Math.min(1, crossing.gone * 5);
        at.x += (line.x - at.x) * k;
        at.z += (line.z - at.z) * k;
        at.turn = way.from.turn;
        at.y = way.flat ? 0 : Math.max(0, far - 0.35) * STEEP * (way.down ? -1 : 1);
        person.pose(crossing.hop ? "Stand" : "Walk", PACE);
        person.group.position.set(at.x, at.y, at.z);
        person.group.rotation.set(0, at.turn, 0);
        if (!crossing.hop && Math.floor(crossing.gone / 0.4) !== Math.floor(before / 0.4)) sounds.step("wood");
        if (crossing.gone > 0.75) black(true);
        if (crossing.gone > 0.8 + DARK) {
          crossing.busy = true;
          hurry(true);
          // Up here everything is there already. For the rest nobody waits in the dark for ever: it goes on loading, for the next time
          const there = levelOf(way.to) === "up" ? Promise.resolve() : Promise.race([load(), new Promise((_, stop) => setTimeout(stop, LONGEST))]);
          there.finally(() => hurry(false)).then(
            () => way.to,
            () => way.from, // no connection: you stay where you were
          ).then((to) => {
            if (gone) return;
            const place = to === way.from && !crossing?.hop ? { ...away(to), ...ahead(to, -0.5) } : to;
            Object.assign(at, { x: place.x, z: place.z, turn: place.turn, y: 0 });
            walker.sit(place);
            stage.yaw = (to === way.to ? way.yaw : undefined) ?? place.turn - Math.PI;
            show(at);
            setTimeout(() => {
              crossing = undefined;
              black(false);
            }, 120); // a frame or two to get ready in the dark
          });
        }
      }
      if (crossing.busy) walker.tick(delta);
      // An eye of its own for a moment, and the camera is there at once
      return crossing.busy ? { x: at.x, y: 1, z: at.z - 1, width: 1, height: 1, eye: [at.x, 1.4, at.z] } : undefined;
    },
    /** Starts a ride from the platform you are at. See createRide. */
    async start(you: Walker, person: Person, blot: Parameters<typeof createRide>[4], more: Omit<Parameters<typeof createRide>[5], "names" | "up">, tell: Parameters<typeof createRide>[6], still: () => boolean) {
      const { tunnel } = await load();
      black(true);
      await new Promise((ready) => setTimeout(ready, DARK * 1000 + 50));
      if (gone || !still()) {
        black(false);
        return false;
      }
      this.leave(you); // the last ride, if you go again
      const up = !isOld(you.at);
      const names: [string, string] = up ? [t("Studyland"), t("Old Street")] : [t("Old Street"), t("Studyland")];
      ride = createRide(stage, tunnel.createTunnel(stage, font), building.lamps.map(({ light }) => light), person, blot, { ...more, names }, tell);
      show(you.at);
      const mine = ride;
      await mine.ready;
      setTimeout(() => black(false), 50);
      return mine === ride;
    },
    /** Gets you out of the cart: at the other end if you made it. */
    leave(you: Walker) {
      if (!ride) return;
      const made = ride.rail.over === "won";
      ride.dispose();
      ride = undefined;
      const old = isOld(you.at) !== made;
      const place: Place = old ? { ...OLD_FOOT, z: OLD_FOOT.z - 2, turn: -Math.PI / 2 } : { x: PLATFORMS.basement.x0 + 0.9, z: 0, turn: -Math.PI / 2, pose: "Stand" };
      Object.assign(you.at, { x: place.x, z: place.z, turn: place.turn, y: 0 });
      you.sit(place);
      stage.yaw = place.turn - Math.PI;
      show(you.at);
    },
    /** Every frame once the camera has moved, instead of the building's. */
    tick(seconds: number, delta: number, people: Spot2[]) {
      if (ride) return ride.draw();
      const [you] = people;
      for (const { hides, tick } of roomsAt(you)) {
        cutaway(hides, you);
        tick?.(calm ? 0 : seconds, delta);
      }
      for (const [i, foot] of shades.feet.value.entries()) foot.set(people[i]?.x ?? 999, people[i]?.z ?? 999); // far away when nobody has it
    },
    dispose() {
      gone = true;
      ride?.dispose();
      night.remove();
    },
  };
}

