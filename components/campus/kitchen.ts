// The kitchen of the lounge: what stands there, what you bake in it, and what everybody has in their hands. What is on screen while you cook is in kitchen-panel.tsx.
import * as T from "three";
import { BURGER, createBurger } from "./burger";
import { MICHAEL } from "./calls";
import { createBits, foodPaint, foodShape, paintOf, roast } from "./food";
import { add, block, box, group, merge, mug, rod, type Vec3 } from "./kit";
import { type Sheet } from "./lounge-furniture";
import { loadProps, prop, propNames } from "./props";
import { BITES, brown, BURNT, done, FLAT, FOODS, type Held, numberOf, pack, RECIPES, SALT, sizeOf, SPOON, unpack } from "./recipes";
import { later, t } from "./say";
import { sounds } from "./sounds";
import { THINGS } from "./things";
import type { Poke, Room, Toy } from "./toys";

const IRON = "dull #2b302f";
const OAK = "wood #a8794a";
const WALNUT = "wood #5b3a28";
const [CREAM, RUST, OCHRE, TEAL, GREEN] = ["#e9dfc8", "#a8503a", "#c08f3c", "#2f6a6c", "#3f5a48"];

/** Along the wall: the fridge and the stove, which open. */
const [FRIDGE, STOVE] = [-3.07, 0.11];
const BIN = { x: 5.8, z: -2.1 };

type Spot = [name: string, x: number, y: number, z: number, turn?: number, scale?: number | Vec3, tint?: string];
const put = (to: T.Object3D, spots: Spot[]) => spots.map(([name, x, y, z, ...how]) => prop(to, name, [x, y, z], ...how));

/** What stands still, along the wall to the hall (`right`) and in the room (`things`). It all becomes one mesh. */
export function furnishKitchen(things: T.Object3D, right: T.Object3D, solid: (...all: T.Object3D[]) => void, { show, framed, lit }: Sheet) {
  solid(...put(right, [["lounge/sink", -2.26, 0, 0.345], ["lounge/counter", -0.985, 0, 0.335], ["lounge/vending", 0.985, 0, 0.44]]));
  // Only the room these take: createKitchen makes them
  const opens = [...oldOnes(right), new T.Mesh(new T.BoxGeometry(BURGER.half * 2, 1, BURGER.half * 2).translate(BURGER.x, 0.5, BURGER.z)), new T.Mesh(new T.BoxGeometry(0.28, 1, 0.28).translate(BIN.x, 0.5, BIN.z))];
  solid(...opens);
  for (const one of opens) one.removeFromParent();
  block(right, [3.02, 0.56, 0.05], "ceramic #e6dcc4", [-1.19, 1.19, 0.025]);
  box(right, [3.02, 0.025, 0.06], OAK, [-1.19, 1.48, 0.03], 0.006);
  put(right, [["lounge/boombox", -0.55, 0.914, 0.17, -0.1, 0.85]]);
  framed(right, "tea", 0.4, [-1.92, 2.62], WALNUT, 0.01);
  framed(right, "egg", 0.32, [-1.38, 2.54], "paint #e9dfc8");
  framed(right, "year", 0.62, [-0.68, 2.6], OAK, -0.012);
  for (const [y, from] of [[1.66, 0], [2.0, 3]]) {
    box(right, [2.0, 0.034, 0.24], WALNUT, [-1.2, y, 0.13], 0.006);
    for (const x of [-2.1, -1.2, -0.3]) block(right, [0.03, 0.14, 0.18], IRON, [x, y - 0.08, 0.09]).scale.set(0.5, 1, 1);
    for (let i = 0; i < 9; i++) {
      const [x, what] = [-2.1 + i * 0.224, (i * 7 + from) % 10];
      if (what < 6) mug(right, [x, y + 0.017, 0.12 + (i % 2) * 0.03], [CREAM, RUST, GREEN, CREAM, OCHRE, TEAL][what]);
      else jar(right, [x, y + 0.017, 0.12], ["#b9803f", "#6b4226", "#d9c79c", "#8d3f2e"][what - 6]);
    }
  }
  // Pans over the stove
  rod(right, 0.008, 0.56, IRON, [0.1, 1.86, 0.07]).rotation.z = Math.PI / 2;
  for (const [x, r] of [[-0.06, 0.11], [0.24, 0.085]]) {
    const pan = group(right, [x, 1.84, 0.075]);
    box(pan, [0.022, 0.17, 0.008], IRON, [0, -0.08, 0], 0.003);
    add(pan, new T.LatheGeometry([[0, 0], [r * 0.85, 0], [r, 0.04], [r - 0.006, 0.04], [r * 0.82, 0.006], [0, 0.006]].map(([a, b]) => new T.Vector2(a, b)), 24), IRON, [0, -0.17 - r, 0]).rotation.x = Math.PI / 2;
  }
  framed(right, "menu", 1.2, [-2.98, 2.36], WALNUT);
  show(right, "machine", new T.PlaneGeometry(0.58, 1.07), [0.8, 1.065, 0.837], lit);
  show(right, "machine-sign", 0.8, [0.92, 1.755, 0.87], lit);
  // Its side is what you see through the arch
  const side = group(right, [1.397, 0, 0.44], Math.PI / 2);
  show(side, "fizz", 0.44, [-0.03, 1.12, 0]);
  show(side, "note", 0.17, [0.18, 1.625, 0.003]).rotation.z = 0.07;
  for (const s of [-1, 1]) block(side, [0.05, 0.018, 0.001], "paper #d8c79a", [0.18 + s * 0.08, 1.68 + s * 0.006, 0.004]).rotation.z = s * -0.7;
  for (const [name, x, y, turn] of [["record-1", 0.12, 1.46, 0.2], ["record-4", 0.17, 1.35, -0.14], ["record-2", 0.1, 0.72, 0.1]] as const) show(side, name, 0.095, [x, y, 0.002]).rotation.z = turn;

  // The bar to sit at
  const bar = put(things, [["lounge/bar", 5.75, 0, -0.9, -Math.PI / 2]])[0];
  solid(bar, ...put(things, [["school/stool", 5.2, 0, -1.6, 0.3, [1, 0.88, 1]], ["school/stool", 5.16, 0, -0.86, 1.1, [1, 0.88, 1]], ["school/stool", 5.24, 0, -0.18, 2, [1, 0.88, 1]]]));
}

/** The fridge and the stove in one piece each, until those that open are loaded. */
const oldOnes = (right: T.Object3D) => put(right, [["lounge/fridge", FRIDGE, 0, 0.38, 0, 1, "#dfe6dc"], ["lounge/stove", STOVE, 0, 0.345]]);

function jar(to: T.Object3D, [x, y, z]: Vec3, inside: string) {
  rod(to, 0.045, 0.13, `gloss ${inside}`, [x, y + 0.065, z]);
  rod(to, 0.047, 0.03, "glass #cfd6cf", [x, y + 0.145, z], 0.038);
  rod(to, 0.036, 0.03, OAK, [x, y + 0.17, z]);
}

/* ---------- what moves, and what you can do ---------- */

// Keys in shared.ts. Each says what somebody did, and what follows from that everybody works out from the time
const [OVEN, BAR, FRIDGE_DOOR, CAN, MICRO, KETTLE] = [10, 12, 23, 24, 25, 26];
const PLACES = Array.from({ length: 10 }, (_, i): Vec3 => [5.89 - (i % 2) * 0.28, 1.07, -1.72 + (i >> 1) * 0.36 + (i % 2) * 0.18]);
/** Seconds that they take. */
const [POPPING, BOILING, FALLING] = [4, 3, 0.4];
const OPEN = 7; // so long the fridge stays open
const SNACKS = ["apple", "melon", "ice-pop"].map(numberOf);
const CANS = ["can-cherry", "can-lemon", "can-berry"].map(numberOf);
const MUGS = [["mug-cocoa", later("Make hot cocoa")], ["mug-tea", later("Make mint tea")]] as const;
const POPCORN = numberOf("popcorn");
const plain = (what: number): Held => ({ what, bites: 0, flaws: 0, done: "golden" });
/** One is too large for shared.ts. */
const pair = (held?: Held) => [pack(held) & 32767, pack(held) >> 15];

/** What the camera sees while you cook. things.ts has the first. */
const VIEWS = {
  counter: { x: 6.98, y: 1.04, z: -0.5, width: 1.25, height: 0.95, pitch: 0.4, yaw: -0.95 },
  oven: { x: 6.87, y: 0.48, z: STOVE, width: 0.5, height: 0.42, pitch: 0.17, yaw: -1.2 },
};

/** What everybody notices about what you eat, the first time you bite or when it is gone. */
function taste({ flaws, done, what }: Held): [says: string, face: "ouch" | "wow" | "happy"] | undefined {
  if (done === "burnt") return [t("Crunchy. Very crunchy."), "ouch"];
  if (done === "raw") return [t("Still raw inside."), "ouch"];
  if (flaws & SALT) return [t("So salty!"), "ouch"];
  if (what <= RECIPES.length && !flaws) return [t("Perfect."), "wow"];
}

export function createKitchen(room: Room): Toy & {
  /** What you have in your hand, as `carry` in friends.ts packs it. */
  readonly carried: number;
  /** What somebody's arm does while they carry something. */
  arm: (i: number) => "Hold" | "Bite" | undefined;
  /** When everything is there. */
  ready: Promise<void>;
  /** For kitchen-panel.tsx: what the camera looks at. */
  look: (at: keyof typeof VIEWS) => void;
  /** You stir: how many questions are answered, and what the last one did to the dough. Nothing when you stop. */
  mix: (answered?: number, flaw?: number) => void;
  /** What is in the oven. */
  oven: () => { what: number; flaws: number; seconds: number }[];
  /** Puts it into the oven. False when that is full. */
  put: (what: number, flaws: number) => boolean;
  /** Takes the one at the left or the right out. You hold it then. */
  take: (i: number) => Held | undefined;
  toBurger: () => void;
} {
  const { stage, shared, you, inside, things, walls: { east } } = room;
  const { calm } = stage;
  let now = 0;
  let mine: Held | undefined;
  let took = { x: 0, z: 0 }; // where you got it: there you can eat it before anything else
  let bitAt = -9;
  let bitten = true; // that bite has been taken
  let soon: { at: number; act: () => void }[] = []; // what comes in a moment
  const wait = (seconds: number, act: () => void) => void soon.push({ at: now + seconds, act });
  const loud = (x: number, z: number, far = 8) => Math.max(0, 1 - Math.hypot(you.at.x - x, you.at.z - z) / far);
  const since = (key: number) => (shared.now() - (shared.get(key)?.at ?? -1e9)) / 1000;
  /** From along the wall to the room. */
  const world = (x: number, y: number, z: number): Vec3 => [east.getWorldPosition(new T.Vector3()).x - z, y, x];
  const above = (): Vec3 => [you.at.x, 1.95, you.at.z];
  const view = THINGS.find(({ kind }) => kind === "kitchen")!.view;

  const waiting = group(east, [0, 0, 0]);
  oldOnes(waiting);
  merge(waiting, inside);
  let scene: ReturnType<typeof build> | undefined;
  const ready = loadProps(["food"]).then(() => {
    if (!propNames("food").length) return;
    waiting.removeFromParent();
    scene = build();
    stage.prepare();
    stage.settle();
  });

  /** Or the vending machine would hide what you do at the wall. */
  const aside = () => void (stage.yaw = -0.85);

  /** Somebody bit into something: their arm goes up. -1 is you, and otherwise it is a friend's number. */
  const bites = new Map<number, number>();
  const bite = (by: number) => void bites.set(by < 0 ? 0 : MICHAEL + by, now);
  const feel = (what: "ouch" | "wow" | "happy") => {
    const { person } = room.people()[0];
    person?.feel(what);
    wait(1.8, () => person?.feel("plain"));
  };

  function build() {
    const bits = createBits(things, inside, calm);
    const burger = createBurger(room, bits, bite);

    /* ---------- what stands there ---------- */

    const part = (to: T.Object3D, at: Vec3, fill: (g: T.Object3D) => void) => {
      const g = group(to, at);
      fill(g);
      merge(g, inside);
      return g;
    };
    part(east, [0, 0, 0], (g) => {
      prop(g, "food/stove", [STOVE, 0, 0.335]);
      prop(g, "food/tray", [STOVE, 0.352, 0.35]);
      prop(g, "food/fridge", [FRIDGE, 0, 0.33], 0, 1, "#dfe6dc");
    });
    part(things, [0, 0, 0], (g) => {
      prop(g, "food/trolley", [BURGER.x, 0, BURGER.z]);
      prop(g, "food/bell", [5.72, 1.07, 0.06], -1.2);
      prop(g, "food/bin", [BIN.x, 0, BIN.z]);
    });
    const ovenDoor = part(east, [STOVE, 0.27, 0.615], (g) => prop(g, "food/oven-door", [0, 0, 0.02]));
    const pane = new T.Mesh(new T.PlaneGeometry(0.38, 0.24), new T.MeshBasicMaterial({ color: "#1c1009", transparent: true, opacity: 0.22, depthWrite: false }));
    pane.position.set(0, 0.22, 0.02);
    ovenDoor.add(pane);
    const heat = new T.BoxGeometry(0.49, 0.41, 0.45);
    const { position } = heat.attributes;
    const [low, high] = [new T.Color("#d9641c"), new T.Color("#3b1407")];
    heat.setAttribute("color", new T.BufferAttribute(Float32Array.from({ length: position.count * 3 }, (_, i) => (position.getY(Math.floor(i / 3)) < 0 ? low : high).toArray()[i % 3]), 3));
    const glow = new T.Mesh(heat, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide }));
    glow.position.set(STOVE, 0.495, 0.33);
    glow.visible = false;
    east.add(glow);
    // Hung on the left, away from the counter: from there you see what is in it
    const fridgeDoor = part(east, [FRIDGE - 0.345, 0.1525, 0.6], (g) => prop(g, "food/fridge-door", [-0.345, 0, 0], 0, 1, "#dfe6dc"));
    const freezerDoor = part(east, [FRIDGE - 0.345, 1.285, 0.6], (g) => prop(g, "food/freezer-door", [-0.345, 0, 0], 0, 1, "#dfe6dc"));
    fridgeDoor.scale.x = freezerDoor.scale.x = -1;
    const lamp = new T.Mesh(new T.BoxGeometry(0.5, 0.015, 0.06), new T.MeshBasicMaterial({ color: "#fffbea" }));
    lamp.position.set(FRIDGE, 1.255, 0.5);
    lamp.visible = false;
    east.add(lamp);
    const micro = part(east, [-1.5, 0.914, 0.33], (g) => prop(g, "lounge/microwave", [0, 0, 0], 0.04, 0.72));
    const shine = new T.Mesh(new T.PlaneGeometry(0.2, 0.13), new T.MeshBasicMaterial({ color: "#ffb24a", transparent: true, opacity: 0.55, depthWrite: false, blending: T.AdditiveBlending }));
    shine.visible = false;
    micro.add(shine);
    const kettle = part(east, [-1.08, 0.914, 0.3], (g) => prop(g, "lounge/kettle", [0, 0, 0], 0.6));

    /** For food: it changes what it shows. */
    const dish = (to: T.Object3D, [x, y, z]: Vec3 = [0, 0, 0], turn = 0) => {
      const mesh = new T.Mesh(new T.BufferGeometry(), paintOf(inside, "golden", false));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.position.set(x, y, z);
      mesh.rotation.y = turn;
      mesh.visible = false;
      to.add(mesh);
      return mesh;
    };
    const serve = (mesh: T.Mesh, held?: Held) => {
      mesh.visible = Boolean(held);
      if (!held) return;
      const baked = held.what <= RECIPES.length;
      mesh.geometry = foodShape(held);
      mesh.material = paintOf(inside, held.done, baked && held.done === "golden" && !held.flaws);
      const size = baked ? sizeOf(held.flaws) : 1.1;
      mesh.scale.set(size, held.flaws & FLAT ? size * 0.5 : size, size);
    };

    /* ---------- the oven ---------- */

    let ajar = -9; // until when its door is open
    let [swing, sweep, chill] = [0, 0, 0]; // how far the doors are open: the oven, the fridge, the freezer
    const racks = [0, 1].map((i) => {
      const mesh = dish(east, [STOVE, 0.372, 0.4], i * 0.7 - 0.3);
      const paint = foodPaint(inside, `rack ${i}`);
      mesh.material = paint;
      const rack = { mesh, paint, what: 0, flaws: 0, at: 0, fit: 1, late: false, smoked: 0 };
      shared.on(OVEN + i, ({ n: [what = 0, flaws = 0], at }, news) => {
        const food = RECIPES[what - 1];
        if (news && (food || rack.what)) {
          ajar = now + 0.9;
          sounds.door(loud(6.9, STOVE));
        }
        Object.assign(rack, { what: food ? what : 0, flaws: flaws & 7, at, late: !news });
        mesh.visible = Boolean(food);
        if (!food) return;
        mesh.geometry = foodShape({ what, bites: 0, flaws: rack.flaws, done: "burnt" }); // what goes on top comes later
        mesh.geometry.computeBoundingBox();
        const { min, max } = mesh.geometry.boundingBox!;
        rack.fit = Math.min(0.2 / Math.max(max.x - min.x, max.z - min.z), 0.105 / (max.y - min.y)); // under the wire shelf
      });
      return rack;
    });
    const secondsOf = (rack: (typeof racks)[number]) => (shared.now() - rack.at) / 1000;

    /* ---------- the bar, and who holds what ---------- */

    const bar: (Held | undefined)[] = PLACES.map((_, i) => (i === 1 || i === 4 || i === 7 ? plain(numberOf(i === 4 ? "cookie" : "croissant")) : undefined));
    const plates = PLACES.map((at, i) => dish(things, at, i * 1.9));
    for (const [i, mesh] of plates.entries()) {
      serve(mesh, bar[i]);
      shared.on(BAR + i, ({ n: [a = 0, b = 0] }, news) => {
        serve(mesh, (bar[i] = unpack(a + b * 32768)));
        if (news && bar[i]) sounds.thunk(loud(PLACES[i][0], PLACES[i][2]) * 0.6);
      });
    }
    const hands = new Map<number, { mesh: T.Mesh; key: number; bites: number; what: number; k: number }>();
    const palm = new T.Vector3();
    function hand(i: number, at: { x: number; z: number; turn: number }, person: NonNullable<ReturnType<Room["people"]>[number]["person"]>, held: Held | undefined, delta: number) {
      let has = hands.get(i);
      if (!has && !held) return;
      const frame = person.group.children[0];
      if (!has) hands.set(i, (has = { mesh: dish(frame), key: 0, bites: 0, what: 0, k: 0 }));
      const { mesh } = has;
      const key = pack(held);
      if (key !== has.key) {
        // A friend took a bite: you hear and see it
        const gone = held ? held.what === has.what && held.bites > has.bites : has.bites === BITES - 1;
        if (i && gone) {
          const food = FOODS[has.what - 1];
          bites.set(i, now);
          sounds[food.sound === "soft" ? "munch" : food.sound](loud(at.x, at.z) * 0.8);
          if (food.crumb) bits.crumbs({ x: at.x + Math.sin(at.turn) * 0.28, y: 1.35, z: at.z + Math.cos(at.turn) * 0.28 }, food.crumb, 8);
        }
        Object.assign(has, { key, bites: held?.bites ?? 0, what: held?.what ?? 0 });
        serve(mesh, held);
      }
      if (!held) return;
      const joint = person.group.getObjectByName("handR")!;
      palm.set(-0.656, -0.755, 0).multiplyScalar(0.075).applyMatrix4(joint.matrixWorld);
      has.k += (Number(now - (bites.get(i) ?? -9) < 0.9) - has.k) * Math.min(1, delta * 10);
      const drink = !FOODS[held.what - 1].crumb;
      mesh.position.set(palm.x, palm.y + 0.01 + (drink ? -0.03 : 0.03 * has.k), palm.z + 0.05);
      mesh.rotation.set(drink ? -0.7 * has.k : 0.12, Math.PI / 2 - 0.25, 0);
    }
    const nearest = (full: boolean) => {
      let [best, far] = [-1, Infinity];
      for (const [i, [x, , z]] of PLACES.entries()) {
        const away = Math.hypot(x - you.at.x, z - you.at.z);
        if (Boolean(bar[i]) === full && away < far) [best, far] = [i, away];
      }
      return best;
    };
    /** You have it now. What you had goes on the bar. */
    function hold(next: Held) {
      const free = nearest(false);
      if (mine && free >= 0) shared.set(BAR + free, pair(mine));
      mine = next;
      took = { x: you.at.x, z: you.at.z };
    }
    function eat() {
      if (!mine || now - bitAt < 0.6) return;
      bitAt = now;
      bitten = false;
      bites.set(0, now);
    }
    /** Your teeth are in it. */
    function swallow() {
      bitten = true;
      if (!mine) return;
      const food = FOODS[mine.what - 1];
      const { x, z, turn } = you.at;
      const says = taste(mine);
      sounds[food.sound === "soft" && mine.done !== "burnt" ? "munch" : food.sound === "slurp" ? "slurp" : "crunch"](1);
      if (food.crumb) bits.crumbs({ x: x + Math.sin(turn) * 0.28, y: 1.35, z: z + Math.cos(turn) * 0.28 }, mine.done === "burnt" ? "#2a2220" : food.crumb, 10);
      const eaten = mine.bites + 1;
      if (says && (says[1] === "ouch" ? eaten === 1 : eaten === BITES)) {
        room.note(says[0], above());
        feel(says[1]);
      }
      if (mine.flaws & SPOON && eaten === 3) {
        sounds.ring();
        room.note(t("Clonk. There is the spoon."), above());
        feel("ouch");
      }
      mine = eaten < BITES ? { ...mine, bites: eaten } : undefined;
      if (!mine && !says && food.crumb) feel("happy");
    }

    /* ---------- the bowl ---------- */

    const bowl = part(east, [-0.5, 0.914, 0.44], (g) => prop(g, "food/bowl", [0, 0, 0]));
    const dough = part(bowl, [0, 0.03, 0], (g) => prop(g, "food/dough", [0, 0, 0]));
    const whisk = part(bowl, [0, 0.03, 0], (g) => prop(g, "food/whisk", [0, 0, 0]));
    const spoon = dish(bowl, [0.05, 0.05, -0.02]);
    spoon.geometry = foodShape({ ...plain(1), flaws: 0 });
    let [stirs, amount, filled] = [false, 0, 0];

    /* ---------- the fridge, the machine, the microwave and the kettle ---------- */

    const can = dish(east, [0.8, 0, 0.87]);
    const popcorn = dish(east, [-1.5, 0.914, 0.56]);
    const cup = dish(east, [-0.93, 0.914, 0.48], 0.5);
    let heard = 0; // the last one of these you heard finish
    const once = (key: number) => {
      const at = shared.get(key)!.at + key;
      return heard !== at && Boolean((heard = at));
    };
    let hums = 0;
    let steams = 0;
    shared.on(FRIDGE_DOOR, ({ n: [, taken] }, news) => void (news && (taken ? sounds.door : sounds.click)(loud(6.8, FRIDGE))));
    shared.on(CAN, ({ n: [k = 0] }, news) => {
      if (!news || !CANS[k]) return;
      serve(can, plain(CANS[k]));
      can.scale.multiplyScalar(0.8);
      wait(FALLING, () => sounds.clunk(loud(6.7, 0.9)));
    });

    /** The same object as long as it says the same, or its button would be made again every frame. */
    const known = new Map<string, Poke>();
    const may = (id: string, label: string, [x, y, z]: Vec3, act: () => void, reach = 1.3, sitting = false) => {
      const key = id + label;
      let poke = known.get(key);
      if (!poke) known.set(key, (poke = { label, at: [x, y, z], act, reach, sitting }));
      poke.at[0] = x;
      poke.at[2] = z;
      poke.act = act;
      all.push(poke);
    };
    const all: Poke[] = [];
    const facing = ([x, , z]: Vec3) => {
      const [dx, dz] = [x - you.at.x, z - you.at.z];
      return dx * Math.sin(you.at.turn) + dz * Math.cos(you.at.turn) > 0.6 * Math.hypot(dx, dz);
    };
    const AT = { fridge: world(FRIDGE, 1.25, 0.72), can: world(0.95, 1.25, 0.86), micro: world(-1.5, 1.3, 0.45), kettle: world(-1.05, 1.25, 0.45), bin: [BIN.x, 0.75, BIN.z] as Vec3 };

    return {
      bits, burger, racks, secondsOf, hold,
      mix(answered?: number, flaw = 0) {
        stirs = answered !== undefined;
        amount = answered ?? 0;
        if (!stirs) filled = 0;
        const [x, y, z] = world(-0.5, 1.12, 0.44);
        if (flaw & SALT) bits.crumbs({ x, y: y + 0.12, z }, "#ffffff", 24, 0.22, 0.5);
        if (flaw & FLAT) bits.puff({ x, y, z }, "#f3e7cf", 0.22, 0.15);
        if (flaw & SPOON) sounds.ring();
        else if (answered) sounds.squelch(0.5, 0);
      },
      pokes() {
        all.length = 0;
        const { x, z, turn } = you.at;
        const ahead = Math.hypot(x - took.x, z - took.z) < 0.4 ? 0 : 0.3; // further on everything else goes first
        if (mine) may("eat", FOODS[mine.what - 1].crumb ? later("Eat") : later("Drink"), [x + Math.sin(turn) * ahead, 1.3, z + Math.cos(turn) * ahead], eat, 0.33, true);
        if (Math.hypot(x - 6, z + 0.6) > 4.5) return all;
        burger.pokes(all);
        const [free, full] = [nearest(false), nearest(true)];
        if (mine && free >= 0 && facing(PLACES[free])) may("put", later("Put it on the bar"), PLACES[free], () => {
          shared.set(BAR + free, pair(mine));
          mine = undefined;
        }, 1.05);
        if (mine && facing(AT.bin)) may("bin", later("Throw it away"), AT.bin, () => {
          mine = undefined;
          sounds.thunk(1);
        }, 1);
        if (!mine && full >= 0) may("take", t`Take ${t(FOODS[bar[full]!.what - 1].name)}`, PLACES[full], () => {
          const held = bar[full];
          if (!held) return;
          shared.set(BAR + full, [0, 0]);
          hold(held);
        }, 1.05);

        const { n: [pick = 2, shut = 1] = [] } = shared.get(FRIDGE_DOOR) ?? {};
        if (shut || since(FRIDGE_DOOR) > OPEN) may("fridge", later("Open the fridge"), AT.fridge, () => {
          aside();
          shared.set(FRIDGE_DOOR, [(pick + 1) % SNACKS.length, 0]);
        }, 1.2);
        else may("snack", t`Take ${t(FOODS[SNACKS[pick] - 1].name)}`, AT.fridge, () => {
          hold(plain(SNACKS[pick]));
          shared.set(FRIDGE_DOOR, [pick, 1]);
        }, 1.2);

        if (since(CAN) > 1.5) may("can", later("Get a soda"), AT.can, () => room.ask(t("One soda for one answer"), (knew) => {
          if (!knew) return;
          aside();
          const k = Math.floor(Math.random() * CANS.length);
          shared.set(CAN, [k]);
          wait(FALLING + 0.7, () => {
            hold(plain(CANS[k]));
            sounds.fizz(0.7);
          });
        }), 1.2);

        const { n: [burst = 0, eaten = 1] = [] } = shared.get(MICRO) ?? {};
        if (eaten) may("micro", later("Make popcorn"), AT.micro, () => {
          aside();
          shared.set(MICRO, [Number(Math.random() < 0.35), 0]);
        });
        else if (since(MICRO) > POPPING + 0.4) may("popcorn", later("Take the popcorn"), AT.micro, () => {
          hold({ ...plain(POPCORN), done: burst ? "burnt" : "golden", bites: burst ? 1 : 0 });
          shared.set(MICRO, [burst, 1]);
        });

        const { n: [kind = 1, drunk = 1] = [] } = shared.get(KETTLE) ?? {};
        const other = kind ? 0 : 1;
        if (drunk) may("kettle", MUGS[other][1], AT.kettle, () => {
          aside();
          shared.set(KETTLE, [other, 0]);
        });
        else if (since(KETTLE) > BOILING) may("mug", t`Take ${t(FOODS[numberOf(MUGS[kind ? 1 : 0][0]) - 1].name)}`, AT.kettle, () => {
          hold(plain(numberOf(MUGS[kind ? 1 : 0][0])));
          shared.set(KETTLE, [kind, 1]);
        });
        return all;
      },
      tick(delta: number) {
        const soft = Math.min(1, delta * 7);
        if (!bitten && now - bitAt > 0.32) swallow();
        for (const { i, at, person, doing } of room.people()) if (person && i !== MICHAEL) hand(i, at, person, i ? unpack(doing) : mine, delta);
        if (hands.size > 1) {
          const here = room.people();
          for (const [i, { mesh }] of hands) if (mesh.visible && !here.some((p) => p.i === i)) mesh.visible = false;
        }

        // The oven
        swing += (Number(now < ajar) - swing) * soft;
        ovenDoor.rotation.x = swing * 1.35;
        glow.visible = racks.some(({ what }) => what);
        for (const [i, rack] of racks.entries()) {
          if (!rack.what) continue;
          const alone = !racks[1 - i].what;
          rack.mesh.position.x = STOVE + (alone ? 0 : i ? 0.115 : -0.115);
          const seconds = secondsOf(rack);
          const how = brown(seconds);
          const up = Math.min(1, seconds / 7);
          roast(rack.paint, how, 1.5); // it is dark in there
          const size = rack.fit * (0.82 + 0.18 * up) * (sizeOf(rack.flaws) / 1.24) * (alone ? 1.5 : 1.1);
          rack.mesh.scale.set(size, size * (0.5 + 0.5 * up) * (rack.flaws & FLAT ? 0.55 : 1), size);
          if (seconds < BURNT) continue;
          if (!rack.late) {
            rack.late = true;
            sounds.alarm(loud(6.9, STOVE));
          }
          if (seconds < BURNT + 45 && now > rack.smoked) {
            rack.smoked = now + (calm ? 0.9 : 0.28);
            const [x, y, z] = world(STOVE + (Math.random() - 0.5) * 0.4, 0.72, 0.66);
            bits.puff({ x, y, z }, "#6d6763", 0.2, 0.5);
          }
        }

        // The bowl
        filled += (amount - filled) * Math.min(1, delta * 4);
        dough.visible = filled > 0.05;
        dough.scale.set(1, 0.5 + filled * 0.38, 1).multiplyScalar(0.8 + filled * 0.06);
        const round = stirs ? now * (calm ? 2 : 7) : 0.6;
        whisk.position.set(Math.cos(round) * 0.045, 0.02 + filled * 0.012, Math.sin(round) * 0.045);
        whisk.rotation.set(Math.sin(round) * 0.32, 0, -Math.cos(round) * 0.32);

        // The fridge
        const { n: [pick = 0, shut = 1] = [] } = shared.get(FRIDGE_DOOR) ?? {};
        const open = !shut && since(FRIDGE_DOOR) < OPEN;
        sweep += (Number(open && pick < 2) - sweep) * soft;
        chill += (Number(open && pick === 2) - chill) * soft;
        fridgeDoor.rotation.y = sweep * -1.75;
        freezerDoor.rotation.y = chill * -1.75;
        lamp.visible = sweep > 0.08;

        // A can falls into the tray of the machine
        const fell = since(CAN);
        if (can.visible) {
          can.visible = fell < FALLING + 0.7;
          const k = Math.min(1, fell / FALLING);
          can.position.y = 1.15 - 0.87 * k * k;
          can.rotation.z = k * 1.57;
        }

        // Popcorn
        const { n: [burst = 0, eaten = 1] = [] } = shared.get(MICRO) ?? {};
        const popping = since(MICRO);
        const on = !eaten && popping < POPPING;
        shine.visible = on;
        micro.position.x = on && !calm ? -1.5 + Math.sin(now * 70) * 0.0015 * popping : -1.5;
        if (on && now > hums) {
          hums = now + 0.5;
          sounds.hum(loud(7, -1.5));
        }
        if (on && Math.random() < delta * popping * 3) sounds.tick(loud(7, -1.5) * 0.5, Math.random() < 0.5);
        const shownAt = !eaten && popping >= POPPING;
        if (shownAt && !popcorn.visible) {
          serve(popcorn, { ...plain(POPCORN), done: burst ? "burnt" : "golden", bites: burst ? 1 : 0 });
          if (popping < POPPING + 1 && once(MICRO)) {
            const [x, y, z] = world(-1.5, 1.1, 0.5);
            if (burst) {
              sounds.bang(loud(x, z));
              bits.crumbs({ x, y, z }, "#fff3d6", 60, 1, 1.9);
              for (let i = 0; i < 9; i++) bits.puff({ x, y: y + Math.random() * 0.2, z }, "#8b8580", 0.34, 0.5);
              if (Math.hypot(you.at.x - x, you.at.z - z) < 4) room.note(t("Boom. Too much popcorn."), [x, y + 0.35, z]);
            } else sounds.ding(loud(x, z));
          }
        }
        if (!shownAt) popcorn.visible = false;
        const jump = burst && !eaten && !calm ? Math.max(0, 1 - Math.abs(popping - POPPING - 0.25) / 0.25) : 0;
        micro.position.y = 0.914 + jump * 0.16;
        micro.rotation.z = jump * 0.2;

        // The kettle
        const { n: [kind = 0, drunk = 1] = [] } = shared.get(KETTLE) ?? {};
        const boiling = since(KETTLE);
        if (!drunk && boiling < BOILING + 1.2 && now > steams) {
          steams = now + (calm ? 0.6 : 0.16);
          const [x, y, z] = world(-1.08, 1.16, 0.32);
          if (boiling > 0.8) bits.puff({ x, y, z }, "#ffffff", 0.13, 0.45);
        }
        if (!drunk && boiling >= BOILING && !cup.visible) {
          serve(cup, plain(numberOf(MUGS[kind ? 1 : 0][0])));
          if (boiling < BOILING + 1 && once(KETTLE)) sounds.whistle(loud(7, -1));
        }
        if (drunk || boiling < BOILING) cup.visible = false;
        kettle.position.x = -1.08 + (!drunk && boiling < BOILING && !calm ? Math.sin(now * 60) * 0.0012 * boiling : 0);

        burger.tick(now, delta);
        bits.tick(delta, stage.camera);
      },
    };
  }

  return {
    ready,
    get carried() {
      return pack(mine);
    },
    arm(i) {
      if (now - (bites.get(i) ?? -9) < 0.9) return "Bite";
      const has = i ? unpack(room.people().find((p) => p.i === i)?.doing ?? 0) : mine;
      return has && "Hold";
    },
    pokes: () => scene?.pokes() ?? [],
    tick(seconds, delta) {
      now = seconds;
      if (soon.some(({ at }) => at <= now)) {
        const due = soon.filter(({ at }) => at <= now);
        soon = soon.filter(({ at }) => at > now);
        for (const { act } of due) act();
      }
      scene?.tick(delta);
    },
    look: (at) => void Object.assign(view, VIEWS[at]),
    mix: (answered, flaw) => scene?.mix(answered, flaw),
    oven: () => scene?.racks.map((rack) => ({ what: rack.what, flaws: rack.flaws, seconds: scene!.secondsOf(rack) })) ?? [],
    put(what, flaws) {
      const free = scene?.racks.findIndex((rack) => !rack.what) ?? -1;
      if (free >= 0) shared.set(OVEN + free, [what, flaws]);
      return free >= 0;
    },
    take(i) {
      const rack = scene?.racks[i];
      if (!rack?.what) return;
      const held: Held = { what: rack.what, flaws: rack.flaws, bites: 0, done: done(scene!.secondsOf(rack)) };
      shared.set(OVEN + i, [0]);
      scene!.hold(held);
      aside();
      you.at.turn = stage.yaw; // to the camera, to show what you made
      if (held.done === "golden" && !held.flaws) sounds.tada(1);
      room.note(held.done === "raw" ? t("Too early. It is raw inside.") : held.done === "burnt" ? t("Too late. It is coal.") : held.flaws ? t("Golden. Just in time.") : t("Golden, and three out of three!"), above());
      return held;
    },
    toBurger: () => void (scene && you.go(scene.burger.place, true)),
  };
}
