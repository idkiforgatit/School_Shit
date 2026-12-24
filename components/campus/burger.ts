// THE BURGER beside the bar. Everybody builds it together, a layer for every right answer, until it touches the lamps; and everybody eats it, until it falls over.
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { type Bits, bitten, type Cut, foodPaint, piece } from "./food";
import { seeded, type Vec3 } from "./kit";
import { biteAt, type Burger, falls, highOf, LAYERS, packBurger, PLATE, pull, ROW, rowAt, ROWS, SIDES, unpackBurger } from "./recipes";
import { later, t } from "./say";
import { sounds } from "./sounds";
import type { Poke, Room } from "./toys";
import { stroll } from "./walk";

/** Where it stands, and its key in shared.ts. */
export const BURGER = { x: 4.95, z: 1.35, half: 0.5 };
const KEY = 22;
/** The bell on the end of the bar: from there you order the next layer. */
export const BELL: Vec3 = [5.72, 1.07, 0.06];
const FALL = 1.1; // seconds until it lies there
const MESS = 7; // and that long it stays

/** What they look like inside. Sauce, cheese and leaves are the same all through. */
const CRUMBS: Record<string, string> = {
  "bun-bottom": "#fbeac2", "bun-middle": "#fbeac2", "bun-top": "#fbeac2", patty: "#7a4526", cheese: "#f9b52c", lettuce: "#bcd873", tomato: "#e4553c",
  onion: "#f4e6ee", "onion-rings": "#f3d79a", pickles: "#a9b950", egg: "#fffaf0", ketchup: "#b81a12", mayo: "#fbf0cf", flag: "#d9b27c",
};
const MOUTH = ROW * 0.62; // how far a bite goes up and down
const TALLER = 1.17; // than they are modelled
const random = seeded(77);
const LIES = LAYERS.map(() => ({ x: (random() - 0.5) * 0.05, z: (random() - 0.5) * 0.05, turn: random() * 6.28 }));

export function createBurger(room: Room, bits: Bits, bitesOf: (i: number) => void) {
  const { stage, shared } = room;
  const home = new T.Group();
  home.position.set(BURGER.x, 0, BURGER.z);
  room.things.add(home);
  const paint = foodPaint(room.inside, "burger");
  paint.transparent = true; // so that it can thin out when it stands between you and the camera
  const mesh = (shape = new T.BufferGeometry()) => {
    const one = new T.Mesh(shape, paint);
    one.castShadow = one.receiveShadow = true;
    home.add(one);
    return one;
  };
  const [tower, falling, mess] = [mesh(), mesh(), mesh()];
  tower.matrixAutoUpdate = false;
  falling.visible = mess.visible = false;

  let burger: Burger = { layers: 1, bites: [] };
  let now = 0;
  let landing = 0; // when the layer in the air gets there
  let hit = -9; // when something last shook it, and how hard
  let hard = 0;
  let over: { at: number; turn: number; high: number; layers: number } | undefined;
  const lean = { x: 0, z: 0 };

  /* ---------- its shape ---------- */

  /** How far the corners of cheese, leaves and sauce hang below their middle, which is what lies on the layer under it. */
  const hangs = (prop: string) => {
    const { position } = piece(prop).attributes;
    let low = 9;
    for (let k = 0; k < position.count; k++) if (Math.hypot(position.getX(k), position.getZ(k)) < 0.3) low = Math.min(low, position.getY(k));
    return prop === "cheese" ? low - 0.025 : low; // or the meat sticks through it
  };
  const layerAt = (i: number) => piece(LAYERS[i].prop).clone().translate(0, -hangs(LAYERS[i].prop), 0).rotateY(LIES[i].turn).scale(1, TALLER, 1).translate(LIES[i].x, highOf(i), LIES[i].z);
  const flag = () => piece("flag").clone().scale(1, 0.95, 1).translate(0, highOf(LAYERS.length) - 0.3, 0);
  /** Everything within a mouthful of a place that is bitten is gone. */
  const cutOf = (bites: number[]): Cut => {
    const holes = bites.map((b) => ({ turn: (Math.floor(b / ROWS) / SIDES) * Math.PI * 2, y: rowAt(b % ROWS) }));
    return {
      to: ({ x, y, z }, out) => out.set(Math.hypot(x, z), y, Math.atan2(x, z), 0),
      from: (at, out) => out.set(Math.sin(at.z) * at.x, at.y, Math.cos(at.z) * at.x),
      limit(y, turn) {
        let left = 0.72;
        for (const hole of holes) {
          const side = Math.atan2(Math.sin(turn - hole.turn), Math.cos(turn - hole.turn)) * 0.5;
          const far = (side / 0.235) ** 2 + ((y - hole.y) / MOUTH) ** 2;
          if (far < 1) left = Math.min(left, 0.72 - 0.4 * Math.sqrt(1 - far) + 0.014 * Math.abs(Math.sin(turn * 21 + hole.y * 9)));
        }
        return left;
      },
      crumb: (y, turn) => [0.5 + turn * 0.6, (y * 1.5) % 1],
      fine: 0.09,
    };
  };
  const wholes = LAYERS.map((_, i) => {
    const shape = layerAt(i);
    shape.computeBoundingBox();
    return shape;
  });
  const kept = new Map<number, { key: string; shape: T.BufferGeometry }>(); // layers whose bites are still the same
  function layered(i: number) {
    const { min, max } = wholes[i].boundingBox!;
    const bites = burger.bites.filter((b) => rowAt(b % ROWS) + MOUTH > min.y && rowAt(b % ROWS) - MOUTH < max.y);
    if (!bites.length) return wholes[i];
    const key = bites.join();
    const old = kept.get(i);
    if (old?.key === key) return old.shape;
    const shape = bitten(wholes[i], cutOf(bites), CRUMBS[LAYERS[i].prop]);
    old?.shape.dispose();
    kept.set(i, { key, shape });
    return shape;
  }
  function build(layers = burger.layers) {
    const all = LAYERS.slice(0, layers).map((_, i) => layered(i));
    if (layers === LAYERS.length) all.push(flag());
    tower.geometry.dispose();
    tower.geometry = mergeGeometries(all);
  }
  /** Where all of it lies after it fell that way. */
  function spill(turn: number, layers: number) {
    const dice = seeded(9);
    const start = { x: BURGER.x + Math.sin(turn) * 0.8, z: BURGER.z + Math.cos(turn) * 0.8 };
    mess.geometry.dispose();
    mess.geometry = mergeGeometries(Array.from({ length: layers - 1 }, (_, k) => {
      const i = k + 1;
      const at = stroll(start, turn + (dice() - 0.5) * 0.9, Math.max(0, highOf(i) - 0.9), room.blocks);
      const flat = piece(LAYERS[i].prop).clone();
      flat.rotateX((dice() - 0.5) * 0.5).rotateZ((dice() - 0.5) * 0.5 + (dice() < 0.3 ? Math.PI : 0)).rotateY(dice() * 6).computeBoundingBox();
      return flat.translate(at.x - BURGER.x, 0.01 + dice() * 0.1 - flat.boundingBox!.min.y, at.z - BURGER.z);
    }));
  }

  /* ---------- what happens to it ---------- */

  const loud = (far = 9) => Math.max(0, 1 - Math.hypot(room.you.at.x - BURGER.x, room.you.at.z - BURGER.z) / far);
  shared.on(KEY, ({ n, text, by }, news) => {
    const next = unpackBurger(n);
    const was = burger;
    burger = next;
    const fell = /^fell-(\d+)$/.exec(text);
    if (fell && news) {
      over = { at: now, turn: (Number(fell[1]) / 64) * Math.PI * 2, high: highOf(was.layers), layers: was.layers };
      burger = was;
      build();
      burger = next;
      sounds.creak(loud());
      return;
    }
    if (over) return; // it is built when that is done
    const fresh = next.bites.find((b) => !was.bites.includes(b));
    if (news && next.layers > was.layers && !stage.calm) {
      falling.geometry.dispose();
      falling.geometry = next.layers === LAYERS.length ? mergeGeometries([layerAt(next.layers - 1), flag()]) : layerAt(next.layers - 1);
      falling.visible = true;
      landing = now + 0.42;
      return build(next.layers - 1);
    }
    if (news && fresh !== undefined) {
      const turn = (Math.floor(fresh / ROWS) / SIDES) * Math.PI * 2;
      bits.crumbs({ x: BURGER.x + Math.sin(turn) * 0.5, y: rowAt(fresh % ROWS), z: BURGER.z + Math.cos(turn) * 0.5 }, "#e8b56a", 16, 0.8);
      sounds.crunch(loud());
      shake(0.5);
      bitesOf(by);
    }
    build();
  });
  build();
  function shake(by: number) {
    hit = now;
    hard = stage.calm ? 0 : by;
  }

  /* ---------- what you do ---------- */

  const add: Poke = { label: later("Add lettuce"), at: [BELL[0] - 0.12, 1.3, 0.5], reach: 1.5, act: order };
  const adds = LAYERS.map(({ name }): Poke => ({ ...add, at: [...add.at], label: name }));
  const bite: Poke = {
    label: later("Take a bite"), at: [0, 1.3, 0], reach: 1.6,
    act() {
      const place = biteAt(burger, side());
      if (place === undefined || over) return;
      const next = { layers: burger.layers, bites: [...burger.bites, place] };
      const down = falls(next);
      bitesOf(-1);
      if (down === undefined) shared.set(KEY, packBurger(next));
      else shared.set(KEY, [1, 0, 0, 0], `fell-${Math.round((down / Math.PI / 2) * 64 + 64) % 64}`);
    },
  };
  const toMe = () => Math.atan2(room.you.at.x - BURGER.x, room.you.at.z - BURGER.z);
  const side = () => (Math.round((toMe() / Math.PI / 2) * SIDES) + SIDES) % SIDES;
  function order() {
    const next = LAYERS[burger.layers];
    if (!next || over) return;
    room.ask(t(next.name), (right) => {
      if (right) return shared.set(KEY, packBurger({ ...burger, layers: Math.min(LAYERS.length, burger.layers + 1) }));
      if (right === false) room.note(t("No layer this time. Ask for another question."), [BELL[0], 1.45, BELL[2]]);
    });
  }

  const matrix = tower.matrix;
  const [tip, turned, axis] = [new T.Matrix4(), new T.Matrix4(), new T.Vector3()];
  return {
    /** Where you go to work on it. */
    place: { x: BURGER.x + 1.05, z: BURGER.z - 0.35, turn: -Math.PI / 2, pose: "Stand" as const },
    pokes(all: Poke[]) {
      if (over) return;
      const turn = toMe();
      const edge = (poke: Poke) => {
        poke.at[0] = BURGER.x + Math.sin(turn) * 0.5;
        poke.at[1] = Math.min(1.5, highOf(burger.layers) + 0.25);
        poke.at[2] = BURGER.z + Math.cos(turn) * 0.5;
        return poke;
      };
      if (burger.layers < LAYERS.length) all.push(burger.layers < 4 ? edge(adds[burger.layers]) : adds[burger.layers]);
      if (burger.layers > 3) all.push(edge(bite));
    },
    tick(seconds: number, delta: number) {
      now = seconds;
      if (falling.visible) {
        const left = landing - now;
        falling.position.y = Math.max(0, left / 0.42) * (left > 0 ? 1 : 0) * Math.max(0.5, 3.6 - highOf(burger.layers));
        if (left <= 0) {
          falling.visible = false;
          build();
          shake(1);
          sounds.splat(loud());
          if (burger.layers === LAYERS.length) {
            sounds.tada(loud());
            bits.crumbs({ x: BURGER.x, y: 3.2, z: BURGER.z }, "#fff3d8", 30, 1, 2);
          }
        }
      }
      // Skewed to where it leans: it wobbles for a moment after every hit, and always a little when it is high
      const to = pull(burger.bites);
      for (const key of ["x", "z"] as const) lean[key] += (Math.max(-0.16, Math.min(0.16, to[key] * 0.017)) - lean[key]) * Math.min(1, delta * 4);
      const age = now - hit;
      const ring = hard * Math.exp(-age * 3.4);
      const high = highOf(burger.layers);
      const sway = stage.calm ? 0 : 0.006 * Math.max(0, high - 1.4) ** 1.5;
      const x = lean.x + ring * 0.035 * Math.sin(age * 13) + sway * Math.sin(now * 1.3);
      const z = lean.z + ring * 0.03 * Math.cos(age * 11) + sway * Math.cos(now * 1.7);
      const flat = 1 - 0.13 * ring * Math.cos(age * 19);
      const wide = 1 / Math.sqrt(flat);
      matrix.set(wide, x, 0, -x * PLATE, 0, flat, 0, PLATE * (1 - flat), 0, z, wide, -z * PLATE, 0, 0, 0, 1);
      if (over) {
        const k = stage.calm ? 1 : Math.min(1, (now - over.at) / FALL);
        const lies = now - over.at - FALL;
        axis.set(Math.cos(over.turn), 0, -Math.sin(over.turn));
        const [px, pz] = [Math.sin(over.turn) * 0.45, Math.cos(over.turn) * 0.45];
        turned.makeRotationAxis(axis, 1.5 * k ** 3);
        matrix.premultiply(tip.makeTranslation(-px, -PLATE, -pz)).premultiply(turned).premultiply(tip.makeTranslation(px, PLATE * (1 - k ** 6), pz));
        if (k === 1 && tower.visible && !mess.visible) {
          tower.visible = false;
          spill(over.turn, over.layers);
          mess.visible = true;
          sounds.splat(loud(), true);
          for (let i = 0; i < 6; i++) {
            const far = 0.7 + i * 0.35;
            bits.crumbs({ x: BURGER.x + Math.sin(over.turn) * far, y: 0.4, z: BURGER.z + Math.cos(over.turn) * far }, i % 2 ? "#d2452c" : "#f0c983", 9, 1, 1.6);
          }
          const near = Math.hypot(room.you.at.x - BURGER.x, room.you.at.z - BURGER.z) < 6;
          if (near) {
            room.note(t("It fell over! Start again."), [BURGER.x, 1.5, BURGER.z]);
            room.people().forEach(({ person }) => person?.feel("laugh"));
          }
        }
        if (mess.visible) mess.position.y = -Math.max(0, lies - MESS + 1) * 0.6;
        if (lies > 2.5 && !tower.visible) {
          tower.visible = true; // the next one is there already
          kept.clear();
          build(1);
          room.people().forEach(({ person }) => person?.feel("plain"));
        }
        if (tower.visible && lies > 0) matrix.identity();
        if (lies > MESS) {
          over = undefined;
          mess.visible = false;
          mess.position.y = 0;
          build();
        }
      }
      tower.matrixWorldNeedsUpdate = true;
      // You are behind it: it thins out
      const { camera } = stage;
      const [ax, az, bx, bz] = [camera.position.x - BURGER.x, camera.position.z - BURGER.z, room.you.at.x - BURGER.x, room.you.at.z - BURGER.z];
      const k = Math.max(0, Math.min(1, (ax * (ax - bx) + az * (az - bz)) / ((ax - bx) ** 2 + (az - bz) ** 2 || 1)));
      const hides = k > 0.02 && k < 0.98 && Math.hypot(ax + (bx - ax) * k, az + (bz - az) * k) < 0.62 && highOf(burger.layers) > 1.2;
      paint.opacity += ((hides ? 0.25 : 1) - paint.opacity) * Math.min(1, delta * 7);
      if (paint.opacity > 0.985) paint.opacity = 1;
    },
  };
}
