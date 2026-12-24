// Everything else in the school that reacts when you touch it: lamps, the cat, records, books, plants.
// Everybody sees the same: each thing has a number in shared.ts, and how it looks follows from how long ago somebody touched it.
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { MICHAEL } from "./calls";
import { CAPITALS } from "./facts";
import { leafPaints } from "./foliage";
import * as hebrew from "./he/facts";
import { add, angleTo, ball, block, box, group, merge, plant, rod, stringLights, type Vec3 } from "./kit";
import { asks, ballAt, END, hitter, move as go, pack, points, score, squareAt, STROKE, TABLE, toss, unpack } from "./lounge-games";
import { BEANBAGS, BRASS, CREAM, dart, GREEN, HOOK, IRON, lying, OAK, OCHRE, openSheet, PLANTS, RUST, WALNUT } from "./lounge-furniture";
import { DEN, HOLES, HOUSE, SEATS, TABLES } from "./plan";
import { prop } from "./props";
import { createQuiz, rightAnswer, type Topic, TOPICS } from "./questions";
import { recordPlayer, RECORDS, strum } from "./records";
import { later, ltr, spoken, t } from "./say";
import { LAMPS } from "./shell";
import { cloth } from "./soft";
import { sounds } from "./sounds";
import type { Poke, Room, Toy } from "./toys";

/** The number of each thing in shared.ts. */
const LAMP = 50, DESK = 51, BULBS = 53, SWITCH = 54, RECORD = 55, CAT = 56, BOOK = 57, GLOBE = 58, PLANT = 59, GUITAR = 63, DARTS = 64, TENNIS = 65, GAME = 66, BOARD = 67,
  CONSOLE = 68, PILLOW = 69, MAP = 71, CURTAINS = 72, COATS = 73, NOTICES = 74, BAG = 75, PIZZA = 77, CHAIR = 78, CLOCK = 79, SHOES = 80;

const POCKETS = [
  later("A bus ticket from three winters ago"), later("Half a biscuit. Still crunchy"), later("A key that fits nothing"), later("A note: “Meet me at the cat”"),
  later("Eleven pencils and no sharpener"), later("A very small paper plane"),
];
const NOTICE = [
  later("Lost: one left sock. It may be in a backpack"), later("The cat gets up after six pats. Science!"), later("Chess club: nobody came. Checkmate"), later("Wanted: somebody to serve at table tennis"),
  later("Three darts, and the last one goes to whoever knows the answer"), later("Free to a good home: homework, slightly wrong"), later("Whoever watered the plants: thank you. Whoever drowned them: talk to us"),
];
const PLACES = [
  later("Mount Homework: nobody has come back yet"), later("The Bay of Snacks: always go west"), later("The Great Nap Sea: calm all year round"), later("Here be hamsters. One of them teaches"), later("X marks the spot. Somebody was faster"),
];
const FINDS: [name: string, words: string, scale?: number][][] = [
  [["pokes/duck", later("A rubber duck. Tell it your homework, it helps")], ["school/skull", later("Biology has been looking for this")], ["pokes/sock", later("The left sock! Nobody knows since when")]],
  [["school/football", later("How did that fit in there?")], ["school/apple", later("Lunch, from last term")], ["school/cup", later("World champion in finding excuses"), 0.8]],
];
const COLORS = [["#b8402f", later("Red")], ["#2b679c", later("Blue")], ["#d59d2b", later("Yellow")], ["#ece3cf", later("White")]] as const;
const NONE: number[] = [];

/** Which way the camera faces to see that wall. */
const [SOUTH, EAST] = [Math.PI, -Math.PI / 2];

/** What is still moving `s` seconds after a push, from -1 to 1. */
const swing = (s: number, fast = 9, calm = 2) => (s < 7 ? Math.sin(s * fast) * Math.exp(-s * calm) : 0);
/** Up and down again once, in `long` seconds. */
const hop = (s: number, long: number) => (s > 0 && s < long ? Math.sin((s / long) * Math.PI) : 0);
const { lerp, smoothstep } = T.MathUtils;
/** 0 to 1 between two moments, and back between two later ones. */
const away = (s: number, a: number, b: number, c: number, d: number) => smoothstep(s, a, b) - smoothstep(s, c, d);

export function createPokes(room: Room): Toy & { /** What the books are about. Without it: a bit of everything. */ teach: (topic?: Topic) => void } {
  const { stage, shared, you, walls, things } = room;
  const { show, framed, ink, lit } = openSheet();
  const parts: T.Object3D[] = [];
  const moves: ((seconds: number) => void)[] = [];
  const list: Poke[] = [];

  /** Something that moves on its own. What it stands on comes first. */
  function part(to: T.Object3D, at: Vec3 = [0, 0, 0], turn = 0) {
    const one = group(to, at, turn);
    parts.push(one);
    return one;
  }
  const state = (key: number) => shared.get(key)?.n ?? NONE;
  /** How many seconds ago somebody touched it. */
  const since = (key: number) => {
    const last = shared.get(key);
    return last ? Math.max(0, (shared.now() - last.at) / 1000) : 1e9;
  };
  /** How loud something there is for you, 0 to 1. */
  const loud = ([x, , z]: Vec3) => Math.max(0, 1 - Math.hypot(you.at.x - x, you.at.z - z) / 9);
  /** A line that everybody reads who stands there. */
  const say = (text: string, at: Vec3) => void (things.visible && loud(at) > 0.6 && room.note(text, at));
  const count = (key: number) => shared.set(key, [((state(key)[0] ?? 0) + 1) % 5040]);

  let pressed = 0;
  let turnTo: number | undefined;
  /**
   * Puts a button on a thing. `face` is where the camera turns to for what hangs behind it.
   * Returns how to change its words: only a new object gets them on the screen.
   */
  function offer(label: string, at: Vec3, act: () => void, reach = 1, sitting = false, face?: number) {
    const once = () => {
      if (performance.now() - pressed < 300) return;
      pressed = performance.now();
      // Past the side of you that is further from it, not through your head
      turnTo = face && face + (Math.sin(face - Math.atan2(you.at.x - at[0], you.at.z - at[2])) < 0 ? -0.5 : 0.5);
      act();
    };
    const i = list.push({ label, at, act: once, reach, sitting }) - 1;
    return (to: string) => {
      if (list[i].label !== to) list[i] = { ...list[i], label: to };
    };
  }
  /** `news` is when somebody does it, with how loud it is here; `move` is how it looks `s` seconds after that. */
  function watch(key: number, at: Vec3, news?: (n: number[], near: number) => void, move?: (s: number, n: number[], seconds: number) => void) {
    let heard = 0;
    shared.on(key, ({ n }, fresh) => {
      if (!fresh || !things.visible) return;
      const now = performance.now();
      news?.(n, now - heard > 220 ? loud(at) : 0); // ten people at once are not ten times as loud
      heard = now;
    });
    if (move) moves.push((seconds) => move(since(key), state(key), seconds));
  }

  /* ---------- lamps ---------- */
  /** Whether it is on: what counts is what was touched last, the lamp itself or the switch at the door. */
  function on(key: number) {
    const own = shared.get(key);
    const all = shared.get(SWITCH);
    return (own && (!all || own.at >= all.at) ? own : all)?.n[0] ?? 1;
  }
  const bright = [1, 1, 1];
  const dim = (i: number, to: number) => {
    if (bright[i] !== to) room.dim(i, (bright[i] = to));
  };
  /** The same shade twice, one that shines and one that doesn't. */
  function lamp(key: number, holder: T.Object3D, shade: () => T.BufferGeometry, y: number, at: Vec3, sitting: boolean) {
    const [shines, dark] = [lit, ink].map((paint) => {
      const one = part(holder);
      show(one, "shade", shade(), [0, y, 0], paint);
      return one;
    });
    const label = offer(later("Turn the lamp off"), at, () => shared.set(key, [on(key) ? 0 : 1]), 0.9, sitting);
    watch(key, at, (_, near) => sounds.click(near), (s) => {
      dark.visible = !(shines.visible = Boolean(on(key)));
      holder.rotation.x = swing(s, 14, 5) * 0.03;
      label(shines.visible ? later("Turn the lamp off") : later("Turn the lamp on"));
    });
  }
  lamp(LAMP, group(things, [DEN.x - 1.42, 0, DEN.z - 3.05]), () => new T.CylinderGeometry(0.17, 0.23, 0.3, 28, 1, true), 1.66, [DEN.x - 1.42, 1.15, DEN.z - 2.95], false);
  for (const [i, table] of TABLES.entries()) {
    const stand = part(things, [table.x - 0.12, 0.74, table.z + (i ? 0.18 : 0.08)], i ? 2.6 : -0.5);
    rod(stand, 0.075, 0.02, IRON, [0, 0.01, 0], 0.07);
    rod(stand, 0.006, 0.3, BRASS, [-0.05, 0.16, 0]).rotation.z = 0.36;
    rod(stand, 0.006, 0.3, BRASS, [0.015, 0.36, 0]).rotation.z = -0.8;
    const hood = part(stand, [0.13, 0.45, 0]);
    hood.rotation.z = 0.5;
    const round = (line: number[][]) => new T.LatheGeometry(line.map(([r, h]) => new T.Vector2(r, h)), 20);
    add(hood, round([[0.078, -0.075], [0.08, -0.075], [0.066, -0.03], [0.03, 0.005], [0.022, 0.035], [0, 0.037]]), `gloss ${GREEN}`, [0, 0, 0]);
    lamp(DESK + i, hood, () => round([[0, 0], [0.028, 0], [0.063, -0.032], [0.077, -0.075]]), 0, [table.x - 0.1, 1.5, table.z + 0.1], true);
  }

  // The string lights: warm, in colours, or off. Each bulb looks up its colour in a small table that is moved along
  const rows = [["#4a4438"], ["#ffffff"], ["#ff5340", "#ffe95e", "#57e07c", "#6fb6ff"]].map((row) => Array.from({ length: 4 }, (_, i) => row[i % row.length]));
  const table = new T.DataTexture(new Uint8Array(rows.flat().flatMap((color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)).concat(255))), 4, 3);
  Object.assign(table, { colorSpace: T.SRGBColorSpace, wrapS: T.RepeatWrapping, needsUpdate: true });
  const party = new T.MeshBasicMaterial({ map: table, toneMapped: false });
  party.color = room.bulbs.color; // the same one, so it goes dark with the others when the power is cut
  for (const [wall, x0, x1] of [[walls.north, -7.3, 7.2], [walls.west, -5.3, 5.3]] as const) {
    const long = Math.round((x1 - x0) / 0.42);
    const line = part(wall);
    stringLights(line, Array.from({ length: long + 1 }, (_, i) => new T.Vector3(x0 + ((x1 - x0) * i) / long, 3.42 - 0.13 * Math.sin(((i % 5) / 5) * Math.PI), 0.09)), party, 0.03);
    const { uv } = (line.children.at(-1) as T.Mesh).geometry.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, ((Math.floor((i * (long + 1)) / uv.count) % 4) + 0.5) / 4, 0.5 / 3);
  }
  const plug = part(walls.west, [-2.72, 1.12, 0]);
  box(plug, [0.085, 0.085, 0.016], "gloss #e4dccb", [0, 0, 0.008], 0.005);
  box(plug, [0.045, 0.05, 0.034], "rubber #2b282c", [0, -0.004, 0.032], 0.008);
  add(plug, new T.TubeGeometry(new T.CatmullRomCurve3([[0, 0, 0.045], [0.02, 0.08, 0.05], [0.012, 0.5, 0.012], [0.014, 1.5, 0.012], [0, 2.28, 0.08]].map(([x, y, z]) => new T.Vector3(x, y, z))), 24, 0.004, 5), "rubber #2b282c", [0, 0, 0]);
  const plugAt: Vec3 = [HOUSE.x0 + 0.2, 1.3, 2.72];
  const bulbs = offer(later("Party lights"), plugAt, () => shared.set(BULBS, [[1, 2, 0][on(BULBS)]]));
  watch(BULBS, plugAt, (_, near) => sounds.click(near), (_s, _n, seconds) => {
    const how = on(BULBS);
    table.offset.set(how === 2 ? (Math.floor(seconds * 1.6) % 4) / 4 : 0, how / 3);
    bulbs(how === 1 ? later("Party lights") : how ? later("Turn the string lights off") : later("Turn the string lights on"));
  });

  const plate = part(walls.east, [4.34, 1.15, 0]);
  box(plate, [0.09, 0.09, 0.012], BRASS, [0, 0, 0.006], 0.004);
  const rocker = part(plate, [0, 0, 0.013]);
  box(rocker, [0.036, 0.052, 0.012], "gloss #efe7d6", [0, 0, 0], 0.004);
  const dead = part(things); // over the bulbs in the lamps on the ceiling
  for (const [x, y, z] of [LAMPS.kitchen, ...[-1.5, 0, 1.5].map((by) => [LAMPS.tables[0] + by, LAMPS.tables[1], LAMPS.tables[2]])]) ball(dead, 0.057, "gloss #8f8676", [x, y + 0.06, z]);
  const plateAt: Vec3 = [HOUSE.x0 + 14.8, 1.35, 4.34];
  const master = offer(later("All lights off"), plateAt, () => shared.set(SWITCH, [state(SWITCH)[0] === 0 ? 1 : 0]));
  watch(SWITCH, plateAt, (_, near) => sounds.click(near), (_, [all = 1]) => {
    rocker.rotation.x = all ? -0.18 : 0.18;
    dead.visible = !all;
    master(all ? later("All lights off") : later("All lights on"));
    dim(0, on(LAMP) ? 1 : 0); // it stands in its shade, which any light makes glow
    // It never gets so dark that you can't find the switch again
    dim(1, all ? 1 : 0.14);
    dim(2, (all ? 0.76 : 0.1) + (on(DESK) + on(DESK + 1)) * 0.12);
  });

  /* ---------- music ---------- */
  const deck = part(walls.west, [1.27, 0.516, 0.25], -0.05);
  prop(deck, "lounge/record-player", [0, 0, 0]);
  const disc = part(deck, [-0.045, 0.1175, 0]);
  rod(disc, 0.144, 0.003, "gloss #17151a", [0, 0, 0]);
  rod(disc, 0.05, 0.004, `paper ${RUST}`, [0, 0.0006, 0]);
  box(disc, [0.034, 0.004, 0.012], `paper ${CREAM}`, [0.026, 0.0012, 0], 0);
  rod(disc, 0.004, 0.012, BRASS, [0, 0.006, 0]);
  const sleeves = ([0, 1, 2, 3, 4] as const).map((i) => {
    const one = part(walls.west, [0.8 + i * 0.024, 0.665, 0.14 + i * 0.012]);
    one.rotation.x = -0.16;
    show(one, `record-${i}`, 0.3, [0, 0, 0]);
    return one;
  });
  const deckAt: Vec3 = [HOUSE.x0 + 0.3, 0.85, -1.38];
  const player = recordPlayer();
  stage.onDispose(player.stop);
  const music = offer(later("Play a record"), deckAt, () => shared.set(RECORD, [((state(RECORD)[0] ?? 0) + 1) % (RECORDS.length + 1)]), 1.3);
  watch(RECORD, deckAt, ([song], near) => {
    sounds.click(near);
    if (song) say(`♪ ${t(RECORDS[song - 1])}`, deckAt);
  }, (s, [song = 0]) => {
    if (song) disc.rotation.y = -((s * 3.49) % (Math.PI * 2));
    for (const [i, sleeve] of sleeves.entries()) sleeve.position.y = 0.665 + (i + 1 === song ? 0.085 * smoothstep(s, 0, 0.5) : 0);
    music(!song ? later("Play a record") : song < RECORDS.length ? later("Next record") : later("Stop the music"));
  });

  const guitar = part(walls.west, [-0.5, 0, 0.36], -0.1);
  prop(guitar, "lounge/guitar", [0, 0, 0]);
  const guitarAt: Vec3 = [HOUSE.x0 + 0.4, 1, 0.5];
  offer(later("Strum the guitar"), guitarAt, () => count(GUITAR));
  watch(GUITAR, guitarAt, ([n], near) => strum(n, near), (s) => void (guitar.rotation.z = swing(s, 16, 4) * 0.03));

  /* ---------- the cat ---------- */
  const bed = stage.room.getObjectByName("cat")!;
  const asleep = new T.Group().add(...bed.children); // the bed itself breathes, see building.ts
  bed.add(asleep);
  const catAt: Vec3 = [bed.position.x, 0.5, bed.position.z];
  const upright = part(things, [bed.position.x, 0, bed.position.z]);
  prop(upright, "pokes/cat-up", [0, 0, 0]);
  const heart = new T.Shape().moveTo(0, -0.5).bezierCurveTo(-0.9, 0.1, -0.5, 0.75, 0, 0.3).bezierCurveTo(0.5, 0.75, 0.9, 0.1, 0, -0.5);
  const hearts = [0, 1, 2].map(() => {
    const one = part(things);
    add(one, new T.ExtrudeGeometry(heart, { depth: 0.14, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 6 }), "gloss #d0453a", [0, 0, 0]);
    return one;
  });
  offer(later("Pet the cat"), catAt, () => count(CAT));
  watch(CAT, catAt, (_, near) => sounds.purr(near), (s, [n = 0]) => {
    const walks = n > 0 && n % 6 === 0 && s < 5;
    asleep.visible = !walks;
    upright.visible = walks;
    asleep.scale.set(1 + hop(s, 1.8) * 0.02, 1 + hop(s, 1.8) * 0.05 * (1 + 0.5 * Math.sin(s * 22)), 1 + hop(s, 1.8) * 0.03);
    if (walks) {
      // Up, once round its cushion and down again
      const out = away(s, 0.3, 1, 4, 4.7) * 0.4;
      const a = bed.rotation.y + smoothstep(s, 0.3, 4.7) * Math.PI * 2;
      const steps = s * 9;
      upright.position.set(bed.position.x + Math.sin(a) * out, 0.07 * (1 - away(s, 0.4, 0.8, 4.2, 4.6)) + Math.abs(Math.sin(steps)) * 0.014, bed.position.z + Math.cos(a) * out);
      upright.rotation.set(0, a + (Math.PI / 2) * away(s, 0.2, 0.7, 4.3, 4.8), Math.sin(steps) * 0.03);
      upright.scale.set(1, lerp(0.55, 1, away(s, 0, 0.35, 4.65, 5)), 1);
    }
    for (const [i, one] of hearts.entries()) {
      const mine = s - i * 0.28;
      one.visible = mine > 0 && mine < 1.5;
      if (!one.visible) continue;
      one.position.set(catAt[0] + Math.sin(i * 2.4 + mine * 2) * 0.12, 0.34 + mine * 0.34, catAt[2] + Math.cos(i * 2.4) * 0.1);
      one.rotation.y = stage.yaw;
      one.scale.setScalar(0.001 + hop(mine, 1.5) * 0.075);
    }
  });

  /* ---------- what you can read ---------- */
  let topic: Topic | undefined;
  let quiz: { of: string; next: ReturnType<typeof createQuiz>["next"] } | undefined;
  const bits = TOPICS.filter(({ id }) => id.startsWith("facts:"));
  const told = (ask: string, answer: string) => `${ask}${/[?:.…]$/.test(ask) ? " " : ": "}${answer.replaceAll("\n", ". ")}`;
  /** Something to know, from what you learn now. */
  function fact() {
    const about = topic ?? bits[Math.floor(Math.random() * bits.length)];
    const of = `${spoken()} ${about.id}`;
    if (quiz?.of !== of) quiz = { of, next: createQuiz(about, 2).next };
    const question = quiz.next();
    return told(question.ask, rightAnswer(question));
  }
  const [bookX, bookY, bookZ] = [-5.87, 1.0, HOUSE.z0 + 0.2];
  const book = part(things, [bookX, bookY, bookZ]);
  for (const side of [-1, 1]) box(book, [0.005, 0.225, 0.16], "leather #8a3b34", [side * 0.019, 0.1125, 0], 0.002);
  box(book, [0.042, 0.225, 0.006], "leather #8a3b34", [0, 0.1125, 0.08], 0.003);
  box(book, [0.033, 0.215, 0.15], "paper #e8dec6", [0, 0.1125, -0.002], 0);
  const spread = part(things);
  prop(spread, "school/open-book", [0, 0, 0]);
  const shelfAt: Vec3 = [bookX, 2, bookZ + 0.2];
  offer(later("Read a book"), shelfAt, () => {
    count(BOOK);
    room.note(fact(), shelfAt); // only you: what the others learn is something else
  }, 1.1);
  watch(BOOK, shelfAt, (_, near) => sounds.rustle(near), (s) => {
    const out = away(s, 0, 0.45, 6.4, 6.9);
    spread.visible = s > 0.45 && s < 6.4;
    book.visible = !spread.visible;
    book.position.set(bookX, bookY + out * 0.12, bookZ + out * 0.34);
    if (!spread.visible) return;
    spread.position.set(bookX, bookY + 0.22 + Math.sin(s * 1.7) * 0.008, bookZ + 0.44);
    spread.rotation.set(0.85, 0, 0);
    spread.scale.set(lerp(0.25, 1, away(s, 0.45, 0.8, 6.05, 6.4)), 1, 1);
  });

  const globe = part(things, [-6.62, 1.295, HOUSE.z0 + 0.2]);
  prop(globe, "school/globe", [0, 0, 0], 0, 0.72);
  const globeAt: Vec3 = [-6.62, 2, HOUSE.z0 + 0.4];
  offer(later("Spin the globe"), globeAt, () => count(GLOBE), 1.1);
  watch(GLOBE, globeAt, ([n], near) => {
    sounds.whoosh(near);
    const all = spoken() === "he" ? hebrew.CAPITALS : CAPITALS;
    say(told(...all[(n * 7) % all.length]), globeAt);
  }, (s, [n = 0]) => void (globe.rotation.y = n * 2.1 - (s < 6 ? 14 * Math.exp(-s * 1.1) - 14 * Math.exp(-6.6) : 0)));

  const over = ([x, y, z]: Vec3): Vec3 => [x, y + 1.15, z]; // the button is under what hangs on a wall, the words above it
  /** Things that swing a little and have something to say. */
  function reads(key: number, label: string, at: Vec3, words: string[], sound: (near: number) => void, move: (s: number, n: number) => void, reach = 1, face?: number) {
    offer(label, at, () => count(key), reach, false, face);
    watch(key, at, ([n], near) => {
      sound(near);
      say(t(words[(n - 1 + words.length) % words.length]), face ? over(at) : at);
    }, (s, [n = 0]) => move(s, n));
  }
  const map = part(walls.south, [-3.6, 2.42, 0]);
  framed(map, "map", 0.95, [0, -0.4], WALNUT);
  reads(MAP, later("Look at the map"), [3.6, 1.4, HOUSE.z1 - 0.2], PLACES, sounds.rustle, (s, n) => void (map.rotation.z = (n % 3 === 1 ? 0.045 : 0) + swing(s, 6, 1.1) * 0.09), 1.1, SOUTH);
  const cork = part(walls.east, [4.95, 2.2, 0]);
  framed(cork, "cork", 0.88, [0, -0.28], OAK);
  reads(NOTICES, later("Read the notices"), [HOUSE.x0 + 14.75, 1.35, 5.0], NOTICE, sounds.rustle, (s) => void (cork.rotation.z = swing(s, 8, 2) * 0.035), 1, EAST);
  const coats = ([["coat", "#4e5a55", 1], ["jacket", "#b08038", 1], ["coat", "#7c3d36", [0.92, 0.84, 1]]] as const).map(([name, tint, size], i) => {
    const one = part(walls.east, [HOOK.x + i * 0.44, HOOK.y, 0.07]);
    prop(one, `lounge/${name}`, [0, -0.02, 0], 0, size as number | Vec3, tint);
    return one;
  });
  reads(COATS, later("Look in the pockets"), [HOUSE.x0 + 14.75, 1.1, HOOK.x], POCKETS, sounds.rustle, (s) => {
    for (const [i, one] of coats.entries()) one.rotation.set(-Math.abs(swing(s - i * 0.08, 7, 1.6)) * 0.05, 0, s > i * 0.08 ? swing(s - i * 0.08, 7, 1.6) * 0.13 : 0);
  }, 1, EAST);
  const shoes = part(things, [1.95, 0.012, 1.12], 0.7);
  prop(shoes, "school/shoes", [0, 0, 0]);
  reads(SHOES, later("Smell the shoes"), [1.95, 0.35, 1.12], [later("Cheese. Definitely cheese")], sounds.squeak, (s) => {
    shoes.position.y = 0.012 + hop(s, 0.3) * 0.12 + hop(s - 0.3, 0.2) * 0.04;
    shoes.rotation.z = swing(s, 20, 4) * 0.12;
  }, 0.8);

  /* ---------- plants, and one can for all of them ---------- */
  const can = part(things);
  prop(can, "pokes/watering-can", [0, 0, 0]);
  const drops = part(things);
  for (let i = 0; i < 6; i++) ball(drops, 0.009, "glass #a9d3e2", [Math.sin(i * 2.4) * 0.035, -i * 0.045, Math.cos(i * 2.4) * 0.035], [1, 1.7, 1]);
  const REST = [[-6.25, 4.42], [-0.92, 4.86], [0.72, 4.82], [-4.6, -4.75]]; // where it stands next to each of them
  const thirsty = PLANTS.filter((one) => one[4]);
  for (const [i, [x, z, size, up]] of thirsty.entries()) {
    const pot = part(things, [x, up, z], x * 7 + z);
    plant(pot, [0, 0, 0], size);
    const leaves = part(things, [x, up + 0.235 * size, z], x * 7 + z);
    const green: T.Object3D[] = [];
    pot.traverse((node) => void (node instanceof T.Mesh && node.material === leafPaints().inside && green.push(node)));
    for (const one of green) leaves.attach(one);
    const at: Vec3 = [x + Math.sign(REST[i][0] - x) * 0.1, up + size * 0.62 + 0.62, z];
    offer(later("Water the plant"), at, () => shared.set(PLANT + i, [Math.min(5, (state(PLANT + i)[0] ?? 0) + 1), Number(state(PLANT + i)[0] === 5)]), 1.1);
    watch(PLANT + i, at, ([, full], near) => {
      sounds.drops(near);
      if (full) say(t("That's enough water"), at);
    }, (s, [grown = 0, full = 0]) => {
      const now = grown - (full ? 0 : 1 - smoothstep(s, 1.1, 2.2));
      const size = 1 + Math.max(0, now) * 0.075;
      leaves.scale.set(size, size + swing(s - 1.1 > 0 ? s - 1.1 : 0, 11, 3) * 0.04, size);
    });
  }
  moves.push(() => {
    let i = 0;
    for (let k = 1; k < thirsty.length; k++) if (since(PLANT + k) < since(PLANT + i)) i = k;
    const [x, z, size, up] = thirsty[i];
    const s = since(PLANT + i);
    const [rx, rz] = REST[i];
    const yaw = Math.atan2(x - rx, z - rz);
    const over = away(s, 0, 0.45, 2, 2.5);
    can.position.set(lerp(rx, x - Math.sin(yaw) * 0.3, over), over * (up + size * 0.62 + 0.24), lerp(rz, z - Math.cos(yaw) * 0.3, over));
    can.rotation.set(away(s, 0.4, 0.7, 1.7, 2) * 0.8, yaw, 0, "YXZ");
    drops.visible = s > 0.65 && s < 1.9;
    if (drops.visible) drops.position.set(x - Math.sin(yaw) * 0.08, up + size * 0.62 + 0.2 - ((s * 9) % 1) * 0.045, z - Math.cos(yaw) * 0.08);
  });

  /* ---------- games ---------- */
  const target = group(walls.south, [0, 1.73, 0.064]);
  const darts = [RUST, OCHRE, RUST].map((color) => {
    const one = dart(target, color, [0, 0, 0]);
    parts.push(one);
    return one;
  });
  const dartsAt: Vec3 = [0, 1.2, HOUSE.z1 - 0.5];
  const spotOf = (k: number, how: number, seed: number) => (how === 1 && k === 2 ? [0, 0] : how === 2 && k === 2 ? [-96, 88] : toss(seed, k));
  offer(later("Throw a dart"), dartsAt, () => {
    const [n = 0, total = 0, , old = 0] = state(DARTS);
    const k = n % 3;
    if (k < 2) {
      const seed = k ? old : Math.floor(Math.random() * 9999);
      return shared.set(DARTS, [n + 1, (k ? total : 0) + points(...toss(seed, k)), 0, seed]);
    }
    room.ask(t("The last dart: if you know it, it hits the middle"), (right) => {
      if (right !== undefined && state(DARTS)[0] === n) shared.set(DARTS, [(n + 1) % 3000, total + (right ? 50 : 0), right ? 1 : 2, old]);
    });
  }, 1.5, false, SOUTH);
  watch(DARTS, dartsAt, ([n, total, how, seed], near) => {
    const k = (n + 2) % 3;
    sounds.whoosh(near);
    setTimeout(() => {
      sounds.thunk(near);
      const got = points(...toss(seed, k));
      say(k === 2 ? t`Three darts, ${total} points` : t`Points: ${got}`, over(dartsAt));
      if (how === 1) sounds.jingle(near);
    }, 300);
  }, (s, [n = 0, , how = 0, seed = 0]) => {
    for (const [k, one] of darts.entries()) {
      const last = (n + 2) % 3;
      one.visible = n > 0 && k <= last;
      if (!one.visible) continue;
      const [x, y] = spotOf(k, how, seed);
      const u = k === last ? Math.min(1, s / 0.3) : 1;
      const shake = k === last && u === 1 ? swing(s - 0.3, 60, 14) * 0.09 : 0;
      one.position.set(x * 0.00226 * u, y * 0.00226 * u - 0.25 * (1 - u) + hop(u, 1) * 0.12, (1 - u) * 2.6);
      one.rotation.set(1.48 + shake + (1 - u) * 0.1, 0, x * 0.002);
    }
  });

  const court = group(things, [-3.9, 0, 2.75]);
  const pea = part(court);
  ball(pea, 0.02, "gloss #f0e6d2", [0, 0, 0]);
  const BATS = [[-1.05, 0.3, 2.1, "#ffffff"], [1.05, -0.25, -0.9, "#7f8896"]] as const;
  const bats = BATS.map(([, , , tint]) => {
    const one = part(court);
    prop(one, "lounge/bat", [0, 0, 0], 0, 1, tint);
    return one;
  });
  const flying = { x: 0, y: 0, z: 0 };
  for (const end of [0, 1]) {
    const at: Vec3 = [-3.9 + (end ? 1.55 : -1.55), 1.1, 2.75];
    offer(later("Serve"), at, () => {
      if (since(TENNIS) < (state(TENNIS)[0] >> 1) * STROKE + 0.8) return; // the ball is still in the air
      const other = -3.9 - (at[0] + 3.9) * 1.2;
      const both = room.people().some(({ i, at: { x, z } }) => i && Math.hypot(x - other, z - 2.75) < 1.5);
      const strokes = both ? 4 + Math.floor(Math.random() * 8) : 1;
      const [, a = 0, b = 0] = state(TENNIS);
      shared.set(TENNIS, [end + strokes * 2, ...(both ? score([a, b], end, strokes) : [a, b]), Math.floor(Math.random() * 9999)]);
      if (!both) room.note(t("Nobody there to hit it back"), at);
    });
  }
  let beats = 0;
  const courtAt: Vec3 = [-3.9, 1.35, 2.75];
  watch(TENNIS, courtAt, ([how, a, b]) => {
    beats = 0;
    const stands = ltr(`${a} : ${b}`);
    if (how >> 1 > 1) setTimeout(() => say(a >= 5 || b >= 5 ? t`${stands}. That's the game!` : stands, courtAt), (how >> 1) * STROKE * 1000 + 300);
  }, (s, [how = 0, , , seed = 0]) => {
    const [serves, strokes] = [how & 1, how >> 1];
    const plays = strokes > 0 && ballAt(s, serves, strokes, seed, flying);
    pea.visible = plays || s > strokes * STROKE + 2;
    if (plays) pea.position.set(flying.x, flying.y, flying.z);
    else pea.position.set(-0.7, TABLE.y, 0.05);
    const rally = plays && s < strokes * STROKE + 0.4;
    // It clicks on a bat and on the table
    const beat = rally ? Math.floor(s / STROKE) * 2 + 1 + Number(s % STROKE > STROKE * 0.7) : 0;
    if (beat > beats && beat <= strokes * 2) sounds.tick(loud(courtAt), beat % 2 === 1);
    beats = beat;
    for (const [i, bat] of bats.entries()) {
      const [x, z, turn] = BATS[i];
      const holds = rally && (i === serves || strokes > 1) ? smoothstep(s, i === serves ? -0.2 : 0, 0.3) * (1 - smoothstep(s, strokes * STROKE, strokes * STROKE + 0.4)) : 0;
      const hits = holds && hitter(serves, Math.round(s / STROKE)) === i ? 1 - Math.min(1, Math.abs(s / STROKE - Math.round(s / STROKE)) * 4) : 0;
      const side = i ? 1 : -1;
      bat.position.set(lerp(x, side * (TABLE.half + 0.03 - hits * 0.06), holds), lerp(0.762, 0.98, holds), lerp(z, flying.z, holds));
      bat.rotation.set(0, turn * (1 - holds), side * holds * (Math.PI / 2 - 0.25 + hits * 0.4), "YXZ");
    }
  });

  // The board on the crate, in the size of the picture on it (art/lounge_art.py)
  const crate = group(things, [1.5, 0, 0.5], 0.3);
  const game = group(crate, [-0.06, 0.332, 0], 0.08);
  const PIXEL = 0.42 / 190;
  const figures = COLORS.map(([color]) => {
    const one = part(game);
    rod(one, 0.012, 0.024, `gloss ${color}`, [0, 0.012, 0], 0.0055, 10);
    ball(one, 0.0092, `gloss ${color}`, [0, 0.03, 0]);
    return one;
  });
  const die = part(crate);
  box(die, [0.026, 0.026, 0.026], "gloss #f1e9d8", [0, 0, 0], 0.004);
  const FACES: [number, number][] = [[0, 0], [-Math.PI / 2, 0], [0, Math.PI / 2], [0, -Math.PI / 2], [Math.PI / 2, 0], [Math.PI, 0]]; // turned so that 1 to 6 is on top
  const dots: [number, number][][] = [[[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]], [[-1, -1], [1, 1], [1, -1], [-1, 1]], [[-1, -1], [1, 1], [1, -1], [-1, 1], [0, 0]], [[-1, -1], [1, 1], [1, -1], [-1, 1], [-1, 0], [1, 0]]];
  for (const [i, [x, z]] of FACES.entries()) {
    const side = group(die, [0, 0, 0]);
    side.rotation.set(-x, 0, -z);
    for (const [a, b] of dots[i]) add(side, new T.CircleGeometry(0.0026, 7).rotateX(-Math.PI / 2), "gloss #2a2226", [a * 0.007, 0.0132, b * 0.007]);
  }
  const gameAt: Vec3 = [1.5, 0.75, 0.5];
  let mine: number | undefined;
  let before = [0, 0, 0, 0];
  let now = before;
  const play = (who: number, by: number, what: number) => shared.set(GAME, [...pack(go(unpack(state(GAME)), who, by)), who * 10 + what]);
  offer(later("Roll the dice"), gameAt, () => {
    if (since(GAME) < 2.4) return;
    mine ??= state(GAME).length ? (Math.floor(state(GAME)[2] / 10) + 1) % 4 : 0; // the next colour that is free
    const who = mine;
    const rolled = 1 + Math.floor(Math.random() * 6);
    const to = go(unpack(state(GAME)), who, rolled)[who];
    play(who, rolled, rolled);
    if (asks(to))
      setTimeout(() => {
        if (loud(gameAt) > 0.6) room.ask(t("A question square: 2 ahead if you know it, 2 back if you don't"), (right) => right !== undefined && play(who, right ? 2 : -2, right ? 7 : 8));
      }, 900 + rolled * 220);
  }, 1);
  shared.on(GAME, ({ n }, news) => {
    before = news ? now : unpack(n);
    now = unpack(n);
    if (before.includes(END)) before = [0, 0, 0, 0];
  });
  watch(GAME, gameAt, ([, , how], near) => {
    const [who, what] = [Math.floor(how / 10), how % 10];
    const name = t(COLORS[who][1]);
    if (what <= 6) {
      sounds.dice(near);
      setTimeout(() => say(`${name}: ${what}`, gameAt), 700);
    } else (what === 7 ? sounds.jingle : sounds.thunk)(near);
    if (now[who] === END)
      setTimeout(() => {
        sounds.jingle(near);
        say(t`${name} has won the game!`, gameAt);
      }, 2300);
  }, (s, [, , how = 1]) => {
    const [who, what] = [Math.floor(how / 10), how % 10];
    const wait = what <= 6 ? 0.8 : 0;
    for (const [i, one] of figures.entries()) {
      const far = Math.abs(now[i] - before[i]);
      const u = i === who ? T.MathUtils.clamp((s - wait) / 0.22, 0, far) : far;
      const way = Math.sign(now[i] - before[i]);
      const [a, b] = [squareAt(before[i] + Math.floor(u) * way), squareAt(before[i] + Math.ceil(u) * way)];
      const k = u % 1;
      one.position.set((lerp(a[0], b[0], k) * 23.6 + 24 - 95 + ((i % 2) * 2 - 1) * 5) * PIXEL, hop(k, 1) * 0.03, (lerp(a[1], b[1], k) * 23.6 + 24 - 95 + (i > 1 ? 5 : -5)) * PIXEL);
    }
    const face = FACES[Math.min(what, 6) - 1];
    if (what > 6) return;
    const rolls = 1 - smoothstep(s, 0, 0.65);
    die.position.set(0.225 - rolls * 0.12, 0.344 + Math.abs(Math.sin(s * 11)) * rolls * 0.09, 0.1 + rolls * 0.1);
    die.rotation.set(face[0] + rolls * 9, 0.5 * (1 - rolls), face[1] + rolls * 7);
  });

  /* ---------- what flies, rolls and falls out ---------- */
  const board = part(things, [0.62, 0, 1.52], 0.35);
  prop(board, "lounge/skateboard", [0, 0, 0]);
  const boardAt: Vec3 = [0.62, 0.45, 1.52];
  offer(later("Push the skateboard"), boardAt, () => count(BOARD), 0.9);
  watch(BOARD, boardAt, (_, near) => {
    sounds.roll(near);
    setTimeout(() => sounds.clack(near * 2), 3000);
  }, (s) => {
    const far = s < 3.1 ? Math.sin((s / 3.1) * Math.PI) ** 0.8 * 2.2 : 0;
    board.position.set(0.62 - Math.cos(0.35) * far, 0, 1.52 + Math.sin(0.35) * far);
    board.rotation.x = s > 3.1 ? swing(s - 3.1, 18, 5) * 0.12 : hop(s, 3.1) * 0.02 * Math.sin(s * 30);
  });

  /** A cushion that you throw at whoever is near. It lies there for a moment and goes home by itself. */
  function pillow(key: number, one: T.Object3D) {
    const [home, still] = [one.position.clone(), one.quaternion.clone()];
    const [tumble, axis] = [new T.Quaternion(), new T.Vector3(1, 0, 0.3).normalize()];
    const at: Vec3 = [home.x, home.y + 0.45, home.z];
    let threw = -9;
    offer(later("Throw the pillow"), at, () => {
      if (since(key) < 5) return;
      let [x, z, least] = [you.at.x + Math.sin(you.at.turn) * 2.2, you.at.z + Math.cos(you.at.turn) * 2.2, 7];
      for (const { i, at: p } of room.people()) {
        const far = Math.hypot(p.x - you.at.x, p.z - you.at.z) + (i > MICHAEL ? 0 : 2); // rather at a real friend
        if (i && far < least && p.x < HOUSE.x0 + 15) [x, z, least] = [p.x, p.z, far];
      }
      threw = performance.now();
      shared.set(key, [x, z].map((n) => Math.round(n * 100) / 100));
    }, 0.9);
    watch(key, at, ([x, z], near) => {
      sounds.whoosh(near);
      setTimeout(() => {
        sounds.poof(Math.max(near, loud([x, 0, z])));
        if (performance.now() - threw > 1500 && Math.hypot(you.at.x - x, you.at.z - z) < 0.8) room.note(t("Pillow fight!"), [x, 1.9, z]);
      }, 620);
    }, (s, [x = 0, z = 0]) => {
      const u = Math.min(1, s / 0.62);
      const down = smoothstep(s, 0.62, 1);
      const back = smoothstep(s, 4.2, 4.9);
      const long = Math.hypot(x - home.x, z - home.z) || 1;
      const past = 1 + (0.35 * down) / long; // it drops behind them
      const flies = s < 4.9;
      one.position.copy(home);
      one.quaternion.copy(still);
      if (!flies) return;
      const k = u * (1 - back);
      one.position.x += (x - home.x) * past * k;
      one.position.z += (z - home.z) * past * k;
      one.position.y = lerp(lerp(lerp(home.y, 1.3, u) + hop(u, 1) * 0.35, 0.1, down), home.y, back) + hop(back, 1) * 0.6;
      one.quaternion.premultiply(tumble.setFromAxisAngle(axis, (u + down * 0.25) * Math.PI * 2 * (1 - back)));
    });
  }
  const settee = group(things, [0.12, 0, -1.32], -2.06, 1.12);
  const yellow = part(settee, [-0.36, 0.39, 0.04]);
  yellow.rotation.set(-0.4, 0.25, 0, "YXZ");
  prop(yellow, "lounge/cushion", [0, 0, 0], 0, 0.76, OCHRE);
  things.attach(yellow);
  pillow(PILLOW, yellow);
  const red = part(things, [1.02, 0.012, 0.98], -0.75);
  lying(red, [0, 0, 0], 0, "#8c4a3c");
  pillow(PILLOW + 1, red);

  for (const [i, [x, z, turn, scale, tint]] of ([[0.14, 3.3, 1.9, 1, "#8a4a38"], [6.45, 2.62, -0.7, 0.95, "#4b5f58"]] as const).entries()) {
    const bag = part(things, [x, 0, z], turn);
    prop(bag, "lounge/backpack", [0, 0, 0], 0, scale, tint);
    const finds = FINDS[i].map(([name, , size]) => {
      const one = part(things);
      prop(one, name, [0, 0, 0], 0, size);
      return one;
    });
    const falls = i ? turn : turn + Math.PI; // not under the table
    const at: Vec3 = [x, 0.75, z];
    offer(later("Look in the backpack"), at, () => since(BAG + i) > 1.2 && count(BAG + i), 0.9);
    watch(BAG + i, at, ([n], near) => {
      const k = (n - 1) % finds.length;
      sounds.rustle(near);
      setTimeout(() => {
        (i === 0 && k === 0 ? sounds.squeak : sounds.thunk)(near);
        say(t(FINDS[i][k][1]), at);
      }, 650);
    }, (s, [n = 0]) => {
      bag.scale.set(1 + swing(s, 14, 4) * 0.05, 1 - swing(s, 14, 4) * 0.09, 1 + swing(s, 14, 4) * 0.05);
      for (const [k, one] of finds.entries()) {
        one.visible = n > 0 && k === (n - 1) % finds.length && s > 0.15 && s < 6;
        if (!one.visible) continue;
        const out = away(s, 0.15, 0.7, 5.4, 6);
        one.position.set(x + Math.sin(falls) * 0.42 * out, lerp(0.35, 0, out) + hop(out, 1) * 0.5 + hop(s - 0.7, 0.3) * 0.07, z + Math.cos(falls) * 0.42 * out);
        one.rotation.set((1 - out) * 5, falls + swing(s - 0.7 > 0 ? s - 0.7 : 0, 10, 3) * 0.5, 0);
        one.scale.setScalar(lerp(0.4, 1, out));
      }
    });
  }

  /* ---------- open and shut ---------- */
  const carton = group(group(things, [DEN.x, 0, DEN.z - 1]), [-0.03, 0.397, 0.02], 0.3);
  const lid = part(carton, [0, 0, 0]);
  box(lid, [0.38, 0.005, 0.38], "card #b99a6b", [0.192, 0, 0], 0);
  for (const s of [-1, 1]) box(lid, [0.37, 0.022, 0.004], "card #b99a6b", [0.192, 0.012, s * 0.186], 0);
  box(lid, [0.004, 0.022, 0.37], "card #b99a6b", [0.38, 0.012, 0], 0);
  const pizzaAt: Vec3 = [DEN.x - 0.05, 0.75, DEN.z - 1.12];
  const cover = offer(later("Close the pizza box"), pizzaAt, () => shared.set(PIZZA, [state(PIZZA)[0] ? 0 : 1]), 0.9);
  watch(PIZZA, pizzaAt, (_, near) => sounds.rustle(near), (s, [shut = 0]) => {
    const k = shut ? smoothstep(s, 0, 0.5) : 1 - smoothstep(s, 0, 0.5);
    lid.rotation.z = lerp(0.02, Math.PI, k);
    lid.position.y = lerp(0.005, 0.032, k);
    cover(shut ? later("Open the pizza box") : later("Close the pizza box"));
  });

  const drapes = ([[walls.north, HOLES.north[0].x, HOLES.north[0]], [walls.west, -HOLES.west[0].x, HOLES.west[0]]] as const).flatMap(([wall, x, { width, high }]) => curtains(part(wall), x, width, high, part));
  const drapesAt: Vec3 = [HOUSE.x0 + 0.3, 1.5, HOLES.west[0].x + 0.2];
  const pull = offer(later("Close the curtains"), drapesAt, () => shared.set(CURTAINS, [state(CURTAINS)[0] ? 0 : 1]), 1.1);
  watch(CURTAINS, drapesAt, (_, near) => sounds.slide(near), (s, [shut = 0]) => {
    const k = shut ? smoothstep(s, 0, 0.9) : 1 - smoothstep(s, 0, 0.9);
    for (const [tied, loose] of drapes) {
      tied.visible = k === 0;
      loose.visible = k > 0;
      loose.scale.x = lerp(0.24, 1, k);
    }
    pull(shut ? later("Open the curtains") : later("Close the curtains"));
  });

  /* ---------- and the rest ---------- */
  const whoopee = part(things, [-6.55, 0.47, -3.72], 1.15);
  prop(whoopee, "lounge/cushion", [0, 0.035, -0.18], 0, [0.8, 0.76, 0.9], RUST).rotation.x = Math.PI / 2;
  const chairAt: Vec3 = [-6.5, 1, -3.68];
  offer(later("Sit on the cushion"), chairAt, () => count(CHAIR), 0.9);
  watch(CHAIR, chairAt, (_, near) => sounds.toot(near), (s) => {
    const flat = hop(s, 0.75) + swing(s - 0.75 > 0 ? s - 0.75 : 0, 16, 5) * -0.3;
    whoopee.scale.set(1 + flat * 0.1, 1 - flat * 0.6, 1 + flat * 0.1);
    whoopee.rotation.z = hop(s, 0.75) * 0.05 * Math.sin(s * 50);
  });

  const face = part(walls.south, [3.7, 2.66, 0]);
  rod(face, 0.2, 0.045, WALNUT, [0, 0, 0.0225], 0.19).rotation.x = Math.PI / 2;
  rod(face, 0.168, 0.006, "paper #f0e8d6", [0, 0, 0.046]).rotation.x = Math.PI / 2;
  add(face, new T.TorusGeometry(0.17, 0.008, 6, 36), BRASS, [0, 0, 0.049]);
  for (let i = 0; i < 12; i++) block(face, [i % 3 ? 0.006 : 0.011, i % 3 ? 0.018 : 0.03, 0.002], "paint #2a2226", [Math.sin((i * Math.PI) / 6) * 0.142, Math.cos((i * Math.PI) / 6) * 0.142, 0.05]).rotation.z = (-i * Math.PI) / 6;
  const hands = ([[0.012, 0.09], [0.008, 0.135]] as const).map(([wide, long], i) => {
    const one = part(face, [0, 0, 0.053 + i * 0.004]);
    box(one, [wide, long, 0.003], "paint #2a2226", [0, long / 2 - 0.018, 0], 0);
    if (i) rod(one, 0.012, 0.006, BRASS, [0, 0, 0.002]).rotation.x = Math.PI / 2;
    return one;
  });
  const clockAt: Vec3 = [-3.7, 2.2, HOUSE.z1 - 0.4];
  offer(later("What time is it?"), clockAt, () => count(CLOCK), 1, false, SOUTH);
  let [minutes, looked] = [0, -99];
  watch(CLOCK, clockAt, (_, near) => {
    sounds.cuckoo(near);
    const time = ltr(new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }));
    say(t`${time}. Time flies!`, clockAt);
  }, (s, _, seconds) => {
    if (Math.abs(seconds - looked) > 5) {
      const date = new Date();
      [minutes, looked] = [date.getHours() * 60 + date.getMinutes(), seconds];
    }
    const at = minutes + (smoothstep(s, 0, 2.2) % 1) * 720; // twelve hours in two seconds
    hands[0].rotation.z = -((at / 720) % 1) * Math.PI * 2;
    hands[1].rotation.z = -((at / 60) % 1) * Math.PI * 2;
    face.rotation.z = swing(s, 9, 2) * 0.04;
  });

  const pad = part(walls.west, [0.62, 0.013, 1.45], 0.5);
  box(pad, [0.15, 0.026, 0.075], "gloss #55524d", [0, 0, 0], 0.012);
  for (const s of [-1, 1]) rod(pad, 0.011, 0.014, "rubber #2a282b", [s * 0.03, 0.018, 0.012]);
  const eye = part(walls.west, [0.22, 0.04, 0.8215]);
  show(eye, "shade", new T.CircleGeometry(0.009, 10), [0, 0, 0], lit);
  const consoleAt: Vec3 = [HOUSE.x0 + 0.75, 0.4, -0.25];
  offer(later("Start the console"), consoleAt, () => count(CONSOLE), 0.8);
  watch(CONSOLE, consoleAt, ([n], near) => {
    sounds.jingle(near);
    const done = ltr(`${(n * 7) % 100}%`);
    say(t`Installing an update: ${done}`, consoleAt);
  }, (s) => {
    eye.visible = s < 4 && s % 0.4 < 0.24;
    pad.position.y = 0.013 + hop(s - 0.4, 0.25) * 0.05 + hop(s - 0.8, 0.25) * 0.05;
  });

  // The beanbags give way when somebody sits down
  const bags = ["#2f5a5c", "#8f5c3c"].map((tint, i) => {
    const seat = SEATS.lounge[BEANBAGS[i]];
    const one = part(things, [seat.x - Math.sin(seat.turn) * 0.1, 0, seat.z - Math.cos(seat.turn) * 0.1], seat.turn);
    prop(one, "lounge/beanbag", [0, 0, 0], 0, 1, tint);
    return { one, seat, sat: -9, full: false };
  });
  let counted = 0;
  moves.push((seconds) => {
    if (Math.abs(seconds - counted) > 0.25) {
      counted = seconds;
      const people = room.people();
      for (const bag of bags) {
        const full = people.some(({ at }) => Math.hypot(at.x - bag.seat.x, at.z - bag.seat.z) < 0.3);
        if (full !== bag.full) {
          if (full && bag.sat > 0) sounds.poof(loud([bag.seat.x, 0, bag.seat.z]) * 0.5);
          Object.assign(bag, { full, sat: seconds });
        }
      }
    }
    for (const { one, sat } of bags) {
      const k = swing(Math.max(0, seconds - sat), 13, 4);
      one.scale.set(1 + k * 0.05, 1 - k * 0.09, 1 + k * 0.05);
    }
  });

  const write = joinMoving(things, room.inside, parts);
  return {
    pokes: () => list,
    tick(seconds, delta) {
      if (turnTo !== undefined && performance.now() - pressed < 900) stage.yaw = angleTo(stage.yaw, turnTo, 1 - Math.exp(-delta * 7));
      const near = loud(deckAt);
      const power = room.bulbs.color.r > 0.5; // it is cut while you hunt (building.ts)
      player.tick(state(RECORD)[0] ?? 0, since(RECORD), things.visible && power ? near * near : 0);
      if (!things.visible) return;
      for (const move of moves) move(seconds);
      write();
    },
    teach: (to) => void (topic = to),
  };
}

/**
 * Curtains at both sides of a window. Each is there twice: tied back, and loose with its outer edge at x = 0, so that it is
 * drawn together by making it narrower, as pleats do.
 */
function curtains(rail: T.Object3D, x: number, width: number, high: number, part: (to: T.Object3D, at?: Vec3) => T.Object3D) {
  const top = high + 0.1;
  rod(rail, 0.014, width + 0.92, IRON, [x, top, 0.13]).rotation.z = Math.PI / 2;
  return [-1, 1].map((s) => {
    ball(rail, 0.03, IRON, [x + s * (width / 2 + 0.47), top, 0.13]);
    const [tied, loose] = [0, 1].map(() => part(rail, [x + s * (width / 2 + 0.42), 0, 0.13]));
    const tie = 0.64;
    // How wide it is: gathered at the tie, and it falls open again below
    const span = (v: number) => (v < tie ? lerp(0.52, 0.17, smoothstep(v, 0.12, tie)) : lerp(0.17, 0.32, smoothstep(v, tie, 1)));
    const pleat = (u: number, deep: number) => Math.sin(u * 16 * Math.PI) * deep + Math.sin(u * 21.6 + 1.3) * 0.014;
    cloth(tied, "fabric #4c6650", [32, 10], [1.3, high], (u, v) => [-s * u * span(v), top - 0.02 - v * (top - 0.04), pleat(u, 0.026 + 0.022 * Math.min(1, span(v) / 0.4))]);
    cloth(loose, "fabric #4c6650", [48, 3], [1.3 * (width / 2 + 0.42), high], (u, v) => [-s * u * (width / 2 + 0.43), top - 0.02 - v * (top - 0.04), pleat(u, 0.036)]);
    const band = add(tied, new T.TorusGeometry(0.095, 0.014, 6, 20), "fabric #b98a3a", [-s * 0.085, top - tie * (top - 0.04) - 0.02, -0.005]);
    band.rotation.x = Math.PI / 2 - 0.25;
    band.scale.set(1, 0.62, 1.8);
    return [tied, loose] as const;
  });
}

/**
 * Makes one mesh for each material out of all these parts, so that a hundred of them cost a few draw calls.
 * Call what you get every frame: it writes the corners of those that have moved, or that are hidden now with the wall they hang on.
 */
function joinMoving(to: T.Object3D, inside: T.Material, parts: T.Object3D[]) {
  type Piece = { mesh: T.Mesh; from: number; spots: ArrayLike<number>; normals: ArrayLike<number> };
  const mine = new Set(parts);
  for (const part of [...parts].reverse()) merge(part, inside); // from the top down, or the lower one would take in what stands on it
  const all = parts.map((part) => ({ part, last: new T.Matrix4(), shown: undefined as boolean | undefined, pieces: [] as Piece[] }));
  const shapes = new Map<T.Material, { pieces: Piece[]; shape: T.BufferGeometry }[]>();
  for (const { part, pieces } of all) {
    part.updateWorldMatrix(true, true);
    const back = part.matrixWorld.clone().invert();
    const found: T.Mesh[] = [];
    const look = (node: T.Object3D) => {
      for (const child of node.children) {
        if (mine.has(child)) continue;
        if (child instanceof T.Mesh) found.push(child);
        look(child);
      }
    };
    look(part);
    for (const mesh of found) {
      mesh.removeFromParent();
      const { position } = mesh.geometry.attributes;
      if (!position) continue;
      const shape: T.BufferGeometry = mesh.geometry.applyMatrix4(back.clone().multiply(mesh.matrixWorld));
      if (!shape.index) shape.setIndex(Array.from({ length: position.count }, (_, i) => i));
      const paint = mesh.material as T.Material;
      if (!shapes.has(paint)) shapes.set(paint, []);
      shapes.get(paint)!.push({ pieces, shape });
    }
  }
  for (const [paint, some] of shapes) {
    const mesh = add(to, mergeGeometries(some.map(({ shape }) => shape)), paint, [0, 0, 0]);
    mesh.frustumCulled = false;
    mesh.castShadow = Boolean(paint.userData.surfaced || paint.userData.leaves);
    let from = 0;
    for (const { pieces, shape } of some) {
      pieces.push({ mesh, from, spots: shape.attributes.position.array, normals: shape.attributes.normal.array });
      from += shape.attributes.position.array.length;
    }
  }

  const turned = new T.Matrix3();
  return () => {
    for (const one of all) {
      const { part, last, pieces } = one;
      let shown = true;
      for (let node: T.Object3D | null = part; node && shown; node = node.parent) shown = node.visible;
      if (shown) part.updateWorldMatrix(false, false);
      if (shown === one.shown && (!shown || last.equals(part.matrixWorld))) continue;
      one.shown = shown;
      const m = last.copy(part.matrixWorld).elements;
      const n = turned.getNormalMatrix(last).elements;
      for (const { mesh, from, spots, normals } of pieces) {
        const position = mesh.geometry.attributes.position as T.BufferAttribute;
        const normal = mesh.geometry.attributes.normal as T.BufferAttribute;
        const [p, q] = [position.array, normal.array];
        if (!shown) p.fill(0, from, from + spots.length);
        else
          for (let i = 0; i < spots.length; i += 3) {
            const k = from + i;
            const x = spots[i], y = spots[i + 1], z = spots[i + 2];
            const a = normals[i], b = normals[i + 1], c = normals[i + 2];
            p[k] = m[0] * x + m[4] * y + m[8] * z + m[12];
            p[k + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
            p[k + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
            const u = n[0] * a + n[3] * b + n[6] * c, v = n[1] * a + n[4] * b + n[7] * c, w = n[2] * a + n[5] * b + n[8] * c;
            const long = Math.sqrt(u * u + v * v + w * w) || 1;
            q[k] = u / long;
            q[k + 1] = v / long;
            q[k + 2] = w / long;
          }
        position.addUpdateRange(from, spots.length);
        position.needsUpdate = true;
        if (!shown) continue;
        normal.addUpdateRange(from, spots.length);
        normal.needsUpdate = true;
      }
    }
  };
}
