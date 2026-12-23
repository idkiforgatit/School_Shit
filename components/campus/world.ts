// Everyone in the building: you, your friends and Michael, and what they do.
import * as T from "three";
import { TEACHER, type Area, areaAt, BOARD_VIEW, createBuilding, GATE, SEATS, START } from "./building";
import { buildPerson, loadPerson, type Person, type Place } from "./kit";
import { buildMichael, loadMichael } from "./michael";
import { FRIENDS, type Look, OUTFITS } from "./people";
import { createPlay, type Score } from "./play";
import { createPlayer, type Near } from "./player";
import { sounds } from "./sounds";
import { createStage, type View } from "./stage";
import { loadSurfaces } from "./surface";
import { HOUSE, TALL, WORLD } from "./plan";
import { createThings, type Kind, type Thing, THINGS } from "./things";
import type { Solid } from "./walk";
import { createWalker, RUN, type Walker } from "./walker";

export type { Area } from "./building";
export type TeacherMood = "quiet" | "talking" | "pointing";
export type World = ReturnType<Awaited<ReturnType<typeof loadWorld>>>;

const WAVE_SECONDS = 1.8;
const ALL_SEATS = Object.values(SEATS).flat();
const YOUR_DESK = SEATS.class[FRIENDS.length];

export async function loadWorld() {
  const [model, hamster] = await Promise.all([loadPerson(), loadMichael(), loadSurfaces()]);

  /** People are numbered: 0 is you, then FRIENDS in order, then Michael. */
  return function createWorld(host: HTMLElement) {
    const stage = createStage(host);
    const { room, calm } = stage;
    const font = getComputedStyle(host).fontFamily;
    const building = createBuilding(stage, font);
    const things = createThings(stage, building.walls, building.solids, font);
    const clock = () => {
      const now = new Date();
      building.setHour(now.getHours() + now.getMinutes() / 60);
    };
    clock();
    const ticking = setInterval(clock, 60_000);

    const { solids } = building;
    const teacherBox: Solid = { x0: 0, x1: 0, z0: 0, z1: 0 };
    const people: Person[] = [OUTFITS[0], ...FRIENDS.map((f) => f.look)].map((look, i) => buildPerson(model, look, calm, i));
    const michael = buildMichael(hamster, calm);
    room.add(michael.group, ...people.map((p) => p.group));

    const walkers: Walker[] = people.map((p, i) => createWalker(p, i ? SEATS.lounge[i - 1] : GATE, solids, calm));
    let waddle = 0; // how fast Michael walks
    walkers.push(createWalker({ group: michael.group, pose: (_, speed = 0) => void (waddle = speed) }, TEACHER.lounge, solids, calm));
    const [you] = walkers;
    const teacher = walkers[walkers.length - 1];
    const player = createPlayer(stage, you, ALL_SEATS, [...solids, teacherBox], (seat) => !walkers.some((w) => w.seat === seat));

    let area: Area = areaAt(you.at.x, you.at.z);
    let bound: Area | undefined; // where you are being taken
    let arriving = true; // you see the whole front until you are inside, or walk by yourself
    let together = false; // whether everyone is in class
    let lesson = false;
    let near: Near | undefined;
    let next: Thing | undefined; // what you are on your way to use
    let using: Thing | undefined;
    let mood: TeacherMood = "quiet";
    let hands: boolean[] = [];
    let now = 0;
    let step = 0;
    let waveAt = -9;
    const tell = { area: (() => {}) as (area: Area) => void, lesson: (() => {}) as (on: boolean) => void, near: (() => {}) as (near?: Near) => void, use: (() => {}) as (kind?: Kind) => void, walk: () => {}, score: (() => {}) as (score?: Score) => void };
    const play = createPlay(stage, building.solids, you, people[0], (score) => tell.score(score));
    const toClass: Near = { label: "Go to class", at: [0, 0, 0], act: () => void go("class") };
    let last = { ...you.at };
    let trod = 0; // metres since your last footstep

    /** Sends friends and Michael to class, or back to the lounge. */
    function gather(toClass: boolean) {
      if (together === toClass) return;
      together = toClass;
      FRIENDS.forEach((_, i) => walkers[i + 1].go((toClass ? SEATS.class : SEATS.lounge)[i], true));
      teacher.go(toClass ? TEACHER.class : TEACHER.lounge, true);
    }

    // Where a tap sent you
    const mark = new T.Mesh(new T.RingGeometry(0.2, 0.27, 20).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: "#fdf4df" }));
    mark.position.y = 0.04;
    mark.visible = false;
    room.add(mark);

    /** Walks to a thing and starts using it. */
    function walkTo(thing: Thing) {
      bound = undefined;
      if (you.seat === thing.place && you.seated) start(thing);
      else if (you.go(thing.place, true)) next = thing;
    }
    function start(thing?: Thing) {
      next = undefined;
      if (using?.kind === "board") things.board.leave();
      if (thing !== using) tell.use((using = thing)?.kind);
    }
    const corners = [new T.Vector3(), new T.Vector3(), new T.Vector3()] as const;
    const hitBox = new T.Box3(corners[0], corners[1]);
    /** The thing under a client pixel, if you are in the same room. */
    const thingUnder = (x: number, y: number) =>
      THINGS.find(({ hit: [from, to], place }) => {
        corners[0].set(...from);
        corners[1].set(...to);
        return areaAt(place.x, place.z) === area && stage.ray(x, y).intersectBox(hitBox, corners[2]);
      });
    /** The friend or teacher under a client pixel, by number. */
    const personUnder = (x: number, y: number) =>
      walkers.findIndex((w, i) => i > 0 && areaAt(w.at.x, w.at.z) === area && stage.ray(x, y).distanceToPoint(corners[2].set(w.at.x, 0.85, w.at.z)) < 0.4);

    const school = new T.Box3(new T.Vector3(HOUSE.x0, 0, HOUSE.z0), new T.Vector3(HOUSE.x1, TALL, HOUSE.z1));
    /** The room behind the wall under a client pixel, if you stand outside in front of it. */
    function roomUnder(x: number, y: number) {
      if (area !== "yard") return;
      const sight = stage.ray(x, y);
      const { origin } = sight;
      const wall = sight.intersectBox(school, corners[2]);
      // Nearer than you, the wall is hidden to show you: then the tap is for the ground
      if (!wall || school.containsPoint(origin) || wall.distanceTo(origin) < Math.hypot(you.at.x - origin.x, you.at.z - origin.z)) return;
      return areaAt(wall.x, wall.z);
    }

    stage.onTap = (x, y) => {
      if (using) return;
      const inside = roomUnder(x, y);
      if (inside) return void go(inside);
      const person = personUnder(x, y);
      if (person > 0) return void go(person);
      const thing = thingUnder(x, y);
      if (thing && !walkers.some((w) => w !== you && w.seat === thing.place)) return walkTo(thing);
      const spot = stage.spotUnder(x, y);
      const high = stage.spotUnder(x, y, 0.45);
      if (!spot || !high) return;
      const far = (s: Place) => Math.hypot(s.x - high.x, s.z - high.z);
      next = undefined;
      const seat = ALL_SEATS.filter((s) => far(s) < 0.6 && !walkers.some((w) => w.seat === s)).sort((a, b) => far(a) - far(b))[0];
      bound = undefined;
      if (!you.go(seat ?? spot, true)) return;
      const end = seat ?? spot;
      mark.position.set(end.x, 0.04, end.z);
      mark.visible = !seat;
      tell.walk();
    };

    stage.onFrame = (seconds, delta) => {
      now = seconds;
      step = delta;
      if (using || play.aiming) you.tick(delta); // the keys play the piano or type
      else if (player.tick(delta)) {
        bound = next = undefined;
        arriving = false;
        tell.walk();
      }
      if (!you.busy) {
        if (next) start(next);
        bound = undefined;
        mark.visible = false;
      }
      for (const walker of walkers.slice(1)) walker.tick(delta);

      const here = areaAt(you.at.x, you.at.z);
      if (here !== area) {
        arriving = false;
        tell.area((area = here));
      }
      if (area === "class" || bound === "class") gather(true);
      else if (area !== "hall") gather(false); // still in the hall: you may be coming back

      const on = you.seated && SEATS.class.includes(you.seat!) && !teacher.busy;
      if (on !== lesson) tell.lesson((lesson = on));

      if (play.holding && (you.seat || using)) play.drop();
      toClass.at = [teacher.at.x, 1.75, teacher.at.z];
      const asks = area === "lounge" && !together && !teacher.busy && !you.seat && Math.hypot(teacher.at.x - you.at.x, teacher.at.z - you.at.z) < 1.7;
      const reach = using || lesson ? undefined : (play.near() ?? (asks ? toClass : player.near()));
      if (reach !== near) tell.near((near = reach));

      // Your feet
      const [dx, dz] = [you.at.x - last.x, you.at.z - last.z];
      const pace = Math.hypot(dx, dz) / delta;
      trod += you.flying || you.seated ? 0 : pace * delta;
      if (trod > (pace > 2.6 ? 1.25 : 0.72) || (last.y > 0 && you.at.y === 0)) {
        sounds.step(area === "yard", last.y > 0 ? 2.5 : pace > 2.6 ? 1.3 : 0.8);
        trod = 0;
      }
      last = { ...you.at };

      people.forEach((p, i) => {
        // Friends near you wave back, one after the other
        const waved = now - waveAt - (i ? 0.3 + i * 0.25 : 0);
        const seesYou = !i || Math.hypot(walkers[i].at.x - you.at.x, walkers[i].at.z - you.at.z) < 7;
        const up = hands[i] || (i === 0 && (using?.kind === "board" || play.aiming));
        p.tick(now, up ? "HandUp" : waved > 0 && waved < WAVE_SECONDS && seesYou ? "Wave" : undefined);
      });
      play.tick(delta, walkers.map((w) => w.at));
      people[0].group.visible = using?.kind !== "laptop"; // you are looking through your own eyes
      michael.tick(now, delta, mood, waddle);
      const size = together ? 1.25 : 1; // the whole class has to see
      michael.group.scale.setScalar(michael.group.scale.x + (size - michael.group.scale.x) * Math.min(1, delta * 2));
      const half = teacher.busy ? 0 : 0.3;
      Object.assign(teacherBox, half ? { x0: teacher.at.x - half, x1: teacher.at.x + half, z0: teacher.at.z - half, z1: teacher.at.z + half } : { x0: 999, x1: 999, z0: 999, z1: 999 });

      const outdoors = area === "yard";
      stage.look(
        lesson
          ? BOARD_VIEW
          : arriving
            ? { x: you.at.x, y: 2.7, z: you.at.z, width: 6, height: 8.6, pitch: 0.07, yaw: 0, ease: 6 }
            : ((using?.kind === "board" ? things.board.view() : using?.view) ?? follow(outdoors, dx / delta, dz / delta)),
      );
    };
    /** The camera behind you. It looks a bit ahead of where you go, and stands back when you run. */
    function follow(outdoors: boolean, vx: number, vz: number): View {
      const fast = Math.min(1, Math.hypot(vx, vz) / RUN);
      const wide = 1 + fast * 0.12;
      const [width, height] = [outdoors ? 5.5 : stage.tall ? 3.2 : 3.9, outdoors ? 5.6 : 4.4];
      if (!play.watching) return { x: you.at.x + vx * 0.2, y: 1.25, z: you.at.z + vz * 0.2, width: width * wide, height: height * wide, ease: 6 };
      const [x, y, z] = play.hoop;
      return { x: you.at.x + (x - you.at.x) * 0.4, y: 1.1 + (y - 1.1) * 0.4, z: you.at.z + (z - you.at.z) * 0.4, width, height: 5.4, ease: 4 };
    }
    stage.onView = () => building.tick(now, step, walkers.map((w) => w.at));

    const v = new T.Vector3();
    /** Takes you somewhere. */
    function go(to: Area | number) {
      bound = typeof to === "number" ? undefined : to;
      start(undefined);
      const place =
        typeof to === "number" ? friendSide(walkers[to]) : { lounge: START, hall: { x: 9, z: 0 }, class: YOUR_DESK, yard: { x: 3.1, z: -8.5 } }[to];
      return you.go(place, true);
    }
    /** A step in front of someone, facing them. */
    const friendSide = ({ at }: Walker): Place => ({
      x: at.x + Math.sin(at.turn) * 1.1, z: at.z + Math.cos(at.turn) * 1.1, turn: at.turn + Math.PI, pose: "Stand",
    });

    go("lounge"); // you arrive at the gate and walk in

    return {
      go,
      /** Does what `near` told about. Throwing the ball starts when you press, and happens when you let go. */
      act(down: boolean) {
        if (play.holding && !(down && !near)) return play.aim(down);
        if (!down || !near) return;
        const { act, thing, place } = near;
        if (act) act();
        else if (thing) walkTo(thing);
        else if (place) you.go(place);
      },
      jump: player.jump,
      /** Stops using the board, the piano or the laptop. */
      stop: () => start(undefined),
      board: things.board,
      /** Moves a key of the piano. */
      press: things.press,
      tap: stage.onTap,
      steer: player.steer,
      /** Sets who hears about you changing area, a lesson starting or ending, what you could do here, what you are using, you walking, and throws that went in (or not). */
      on: (listeners: Partial<typeof tell>) => void Object.assign(tell, listeners),
      /** Everyone's spot on the floor, for the map. */
      places: () => walkers.map((w) => w.at),
      /** What stands on the floor, for the map. */
      plan: building.solids.filter((s) => s.x0 >= WORLD.x0 && s.x1 <= WORLD.x1 && s.z0 >= WORLD.z0 && s.z1 <= WORLD.z1),
      hoop: play.hoop,
      /** How much of the picture a card hides, in CSS pixels. */
      cover(top: number, right: number, bottom: number) {
        stage.cover = { top, right, bottom };
      },
      setLook: (look: Look) => people[0].dress(look),
      wave() {
        waveAt = now;
      },
      setTeacher(next: TeacherMood) {
        mood = next;
      },
      /** Who has a hand up: you first, then FRIENDS in order. */
      setHands(up: boolean[]) {
        hands = up;
      },
      setBoard: building.setBoard,
      onLabels: stage.onLabels,
      project: stage.project,
      /** Just over someone's head, in CSS pixels on the host. Not shown when they are in another room. */
      head(person: number) {
        const { at } = walkers[person];
        if (person === people.length) v.set(at.x, 1.42 * michael.group.scale.x, at.z);
        else people[person].head.getWorldPosition(v).setY(v.y + 0.42);
        const spot = stage.project([v.x, v.y, v.z]);
        const there = areaAt(at.x, at.z);
        const close = Math.hypot(at.x - you.at.x, at.z - you.at.z) < 5 && area !== "yard" && there !== "yard"; // through an open door, not a wall
        return { ...spot, shown: spot.shown && !lesson && !using && (close || there === area) };
      },
      dispose() {
        clearInterval(ticking);
        player.dispose();
        stage.dispose();
      },
    };
  };
}
