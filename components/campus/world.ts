// Everyone in the building: you, your friends and Michael, and what they do.
import * as T from "three";
import type { News } from "./duel";
import { TEACHER, type Area, areaAt, BOARD_VIEW, createBuilding, GATE, SEATS, START } from "./building";
import { createFlight, type Flight } from "./flight";
import type { Haunt } from "./haunt";
import type { News as HuntNews } from "./hunt";
import { createRink, type Rink } from "./rink";
import type { News as HockeyNews } from "./hockey";
import type { News as RideNews } from "./rail";
import { createUnder } from "./under";
import { buildPerson, loadPerson, type Person, type Place } from "./kit";
import { buildMichael, loadMichael } from "./michael";
import { FRIENDS, type Look, OUTFITS, RIVAL } from "./people";
import { createPlay, type Score } from "./play";
import { createPlayer, type Near } from "./player";
import type { Question } from "./questions";
import { sounds } from "./sounds";
import { createStage, type View } from "./stage";
import { loadSurfaces } from "./surface";
import { FOOT, HOCKEY, HOLES, HOUSE, STAIRS, WORLD } from "./plan";
import { createThings, type Kind, type Thing, THINGS } from "./things";
import type { Solid } from "./walk";
import { createWalker, RUN, type Walker } from "./walker";

export type { Area } from "./building";
export type TeacherMood = "quiet" | "talking" | "pointing";
export type World = ReturnType<Awaited<ReturnType<typeof loadWorld>>>;

const WAVE_SECONDS = 1.8;
const ALL_SEATS = Object.values(SEATS).flat();
const YOUR_DESK = SEATS.class[FRIENDS.length];

const AWAY: Solid = { x0: 999, x1: 999, z0: 999, z1: 999 };

export async function loadWorld() {
  const [model, hamster] = await Promise.all([loadPerson(), loadMichael(), loadSurfaces()]);

  /** People are numbered: 0 is you, then FRIENDS in order, then Michael. */
  return function createWorld(host: HTMLElement) {
    const stage = createStage(host);
    const { room, calm } = stage;
    const font = getComputedStyle(host).fontFamily;
    const building = createBuilding(stage, font);
    const things = createThings(stage, building.walls, building.solids, font);
    let below = () => false;
    const clock = () => {
      if (below()) return; // no sun down there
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
    const under = createUnder(stage, building, host, font, [michael.group, ...people.map((p) => p.group)], clock);
    below = () => under.below;

    const walkers: Walker[] = people.map((p, i) => createWalker(p, i ? SEATS.lounge[i - 1] : GATE, solids, calm));
    let waddle = 0; // how fast Michael walks
    walkers.push(createWalker({ group: michael.group, pose: (_, speed = 0) => void (waddle = speed) }, TEACHER.lounge, solids, calm));
    const [you] = walkers;
    const teacher = walkers[walkers.length - 1];
    /** The ways out. Shut while the hunt is on, and out of the way otherwise. */
    const exits = [HOUSE.z0, HOUSE.z1].flatMap((z) => HOLES[z < 0 ? "north" : "south"].filter((h) => h.kind === "door").map((h) => ({ x0: h.x - h.width / 2, x1: h.x + h.width / 2, z0: z - 0.2, z1: z + 0.2 })));
    const shut: Solid[] = exits.map(() => ({ ...AWAY }));
    const blocks = [...solids, teacherBox, ...shut]; // what stops you when you walk by hand
    under.lists.push(blocks);
    const player = createPlayer(stage, you, ALL_SEATS, blocks, (seat) => !walkers.some((w) => w.seat === seat));

    let area: Area = areaAt(you.at.x, you.at.z);
    let bound: Area | undefined; // where you are being taken
    let arriving = true; // you see the whole front until you are inside, or walk by yourself
    let where: "lounge" | "class" | "basement" = "lounge"; // where the others are
    let after: (() => void) | undefined; // what to do once you are off the stairs
    let lesson = false;
    let near: Near | undefined;
    let next: Thing | undefined; // what you are on your way to use
    let using: Thing | undefined;
    let flight: Flight | undefined; // the paper plane fight you are in
    let sky: View | undefined; // what you see from your plane
    let haunt: Haunt | undefined; // the hunt in the dark school
    let rink: Rink | undefined; // the air hockey you play
    let mood: TeacherMood = "quiet";
    let hands: boolean[] = [];
    let now = 0;
    let step = 0;
    let waveAt = -9;
    let gone = false;
    let visit = 0; // counts what you use, to notice that you left and came back
    const tell = { area: (() => {}) as (area: Area) => void, lesson: (() => {}) as (on: boolean) => void, near: (() => {}) as (near?: Near) => void, use: (() => {}) as (kind?: Kind) => void, walk: () => {}, score: (() => {}) as (score?: Score) => void };
    const play = createPlay(stage, building.solids, you, people[0], (score) => tell.score(score));
    const toClass: Near = { label: "Go to class", at: [0, 0, 0], act: () => void go("class") };
    let last = { ...you.at };
    let trod = 0; // metres since your last footstep

    /** Sends your friends to a room, and Michael with them unless it is the basement. */
    function gather(to: typeof where) {
      if (where === to) return;
      const stairs = where === "basement" || to === "basement"; // they were faster than you
      where = to;
      FRIENDS.forEach((_, i) => {
        const [friend, seat] = [walkers[i + 1], SEATS[to][i]];
        if (!stairs) return void friend.go(seat, true);
        Object.assign(friend.at, { x: seat.x, z: seat.z, turn: seat.turn });
        friend.sit(seat);
      });
      teacher.go(to === "class" ? TEACHER.class : TEACHER.lounge, true);
    }

    /** Walks to the stairs and takes them, then does the rest. */
    function cross(then: () => void) {
      const [way, from] = [under.way(you.at), { ...you.at }];
      if (!you.go(way.from, true)) return false;
      after = () => {
        after = () => void (under.apart(you.at, from) && then()); // without a connection you are still here
        under.enter(way);
      };
      return true;
    }

    /** Walks to a thing and starts using it. */
    function walkTo(thing: Thing) {
      bound = undefined;
      if (you.seat === thing.place && you.seated) start(thing);
      else if (you.go(thing.place, true)) next = thing;
    }
    function start(thing?: Thing) {
      next = undefined;
      visit++;
      if (using?.kind === "board") things.board.leave();
      if (flight) land();
      if (haunt) lightsOn();
      if (rink) putAway();
      if (under.ride) offTrain();
      if (thing !== using) tell.use((using = thing)?.kind);
    }
    function land() {
      flight?.dispose();
      flight = sky = undefined;
      stage.yaw = 0; // behind you, where you took off
    }
    /** The others are at home while the hunt is on. */
    const others = [michael.group, ...people.slice(1).map((p) => p.group)];
    function offTrain() {
      under.leave(you);
      for (const other of others) other.visible = true;
    }
    function putAway() {
      rink?.dispose();
      rink = undefined;
      if (where === "basement") walkers[RIVAL + 1].go(SEATS.basement[RIVAL]);
    }
    function lightsOn() {
      haunt?.dispose();
      haunt = undefined;
      for (const box of shut) Object.assign(box, AWAY);
      for (const other of others) other.visible = true;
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

    // A tap picks a friend or a thing, never a spot on the floor: you walk by hand
    stage.onTap = (x, y) => {
      if (using || under.crossing) return;
      const person = personUnder(x, y);
      if (person > 0) return void go(person);
      const thing = thingUnder(x, y);
      if (thing && !walkers.some((w) => w !== you && w.seat === thing.place)) walkTo(thing);
    };

    stage.onFrame = (seconds, delta) => {
      now = seconds;
      step = delta;
      let eye: View | undefined; // what you see on the stairs and on the rails
      if (under.crossing) eye = under.cross(delta, you, people[0]);
      else if (under.ride) eye = under.ride.tick(seconds, delta);
      else if (haunt ? !haunt.free : using || play.aiming) you.tick(delta); // the keys play the piano or type
      else if (player.tick(delta)) {
        bound = next = after = undefined;
        arriving = false;
        tell.walk();
        const way = haunt ? undefined : under.meets(you.at);
        if (way) under.enter(way);
      }
      if (!you.busy && !under.crossing) {
        if (next) start(next);
        else if (after) {
          const then = after;
          after = undefined;
          then();
        } else bound = undefined;
      }
      if (rink) {
        const [right, ahead] = player.push();
        rink.tick(delta, right, ahead);
      }
      if (!under.below && !under.crossing && Math.hypot(you.at.x - STAIRS.x, you.at.z - STAIRS.z) < 3) void under.load().catch(() => {}); // so it is there when you go down
      for (const walker of walkers.slice(1)) walker.tick(delta);
      if (flight) {
        const [right, ahead] = player.push();
        sky = flight.tick(seconds, delta, right, ahead);
        stage.yaw = flight.duel.planes[0].yaw;
      }

      const here = areaAt(you.at.x, you.at.z);
      if (here !== area) {
        arriving = false;
        tell.area((area = here));
      }
      if (haunt) bound = undefined;
      else if (area === "basement") {
        if (!under.old(you.at)) gather("basement");
      } else if (area === "class" || bound === "class") gather("class");
      else if (area !== "hall") gather("lounge"); // still in the hall: you may be coming back

      const on = you.seated && SEATS.class.includes(you.seat!) && !teacher.busy;
      if (on !== lesson) tell.lesson((lesson = on));

      if (play.holding && (you.seat || using || under.crossing)) play.drop();
      toClass.at = [teacher.at.x, 1.75, teacher.at.z];
      const asks = area === "lounge" && where !== "class" && !teacher.busy && !you.seat && Math.hypot(teacher.at.x - you.at.x, teacher.at.z - you.at.z) < 2.2;
      const reach = haunt ? haunt.near() : using || lesson || under.crossing ? undefined : (play.near() ?? (asks ? toClass : (player.near() ?? under.near(you.at, under.enter))));
      if (reach !== near) tell.near((near = reach));

      // Your feet
      const [dx, dz] = [you.at.x - last.x, you.at.z - last.z];
      const pace = Math.hypot(dx, dz) / delta;
      trod += you.flying || you.seated || under.crossing ? 0 : pace * delta;
      if (trod > (pace > 2.6 ? 1.25 : 0.72) || (last.y > 0 && you.at.y === 0)) {
        sounds.step(area === "yard", last.y > 0 ? 2.5 : pace > 2.6 ? 1.3 : 0.8);
        trod = 0;
      }
      last = { ...you.at };
      const dark = haunt?.tick(seconds, delta, pace);

      people.forEach((p, i) => {
        // Friends near you wave back, one after the other
        const waved = now - waveAt - (i ? 0.3 + i * 0.25 : 0);
        const seesYou = !i || Math.hypot(walkers[i].at.x - you.at.x, walkers[i].at.z - you.at.z) < 7;
        const up = hands[i] || (i === 0 && (using?.kind === "board" || play.reaching));
        p.tick(now, up ? "HandUp" : waved > 0 && waved < WAVE_SECONDS && seesYou ? "Wave" : undefined);
      });
      play.tick(delta, walkers.map((w) => w.at));
      people[0].group.visible = using?.kind !== "laptop" && using?.kind !== "arcade" && !rink && !haunt?.inside; // or you are looking through your own eyes
      michael.tick(now, delta, mood, waddle);
      const size = where === "class" ? 1.25 : 1; // the whole class has to see
      michael.group.scale.setScalar(michael.group.scale.x + (size - michael.group.scale.x) * Math.min(1, delta * 2));
      const half = teacher.busy || haunt ? 0 : 0.3;
      Object.assign(teacherBox, half ? { x0: teacher.at.x - half, x1: teacher.at.x + half, z0: teacher.at.z - half, z1: teacher.at.z + half } : AWAY);

      const outdoors = area === "yard";
      under.shade(!outdoors);
      stage.look(
        eye
          ? eye
          : sky
          ? sky
          : haunt
          ? (dark ?? { x: area === "hall" ? 9 + (you.at.x - 9) * 0.35 : you.at.x + (dx / delta) * 0.2, y: 1.3, z: you.at.z + (dz / delta) * 0.2, width: stage.tall ? 2.4 : 3, height: 3.4, ease: 7 })
          : lesson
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
    const pivot = new T.Vector3();
    stage.onCamera = (delta) => {
      if (under.below || under.crossing || flight || rink) return;
      const avatar = people[0].group;
      pivot.copy(avatar.position);
      pivot.y += 1.25;
      const distance = building.constrainCamera(stage.camera.position, pivot, delta, calm);
      // Switch to first person before the camera enters your own model.
      if (distance <= 0.85) avatar.visible = false;
    };
    stage.onView = () => {
      if (under.below) return under.tick(now, step, walkers.map((w) => w.at));
      const places: Parameters<typeof building.tick>[2] = haunt ? [you.at, haunt.blot] : walkers.map((w) => w.at);
      if (flight) places[0] = { ...you.at, ...flight.spot };
      building.tick(now, step, places, Boolean(flight));
    };

    const v = new T.Vector3();
    /** Takes you somewhere. */
    function go(to: Area | number) {
      bound = typeof to === "number" ? undefined : to;
      start(undefined);
      const place =
        typeof to === "number" ? friendSide(walkers[to]) : { lounge: START, hall: { x: 9, z: 0 }, class: YOUR_DESK, yard: { x: 3.1, z: -8.5 }, basement: FOOT }[to];
      return under.apart(you.at, place) ? cross(() => void go(to)) : you.go(place, true);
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
      /** Walks to a kind of thing and uses it. */
      use: (kind: Kind) => walkTo(THINGS.find((thing) => thing.kind === kind)!),
      /** Stops using the board, the piano, the laptop, or whatever you play. */
      stop: () => start(undefined),
      /** Starts a paper plane fight while you are at the planes. `next` asks, `skill` from 0 to 1 is your rival's. */
      fly(next: () => Question, skill: number, hear: (news: News) => void) {
        land();
        building.tick(now, step, walkers.map((w) => w.at), true); // puts the roof on, for a look at what is in the way
        flight = createFlight(stage, next, skill, hear);
      },
      /** The fight you are in. */
      get flight() {
        return flight;
      },
      /** Cuts the power and lets Blot out, while you are at the fuse box. `next` asks, `skill` from 0 to 1 is how good it is. False if you left meanwhile. */
      async haunt(next: () => Question, skill: number, hear: (news: HuntNews) => void) {
        const mine = visit;
        const [{ createHaunt }, blot] = await Promise.all([import("./haunt"), import("./blot").then((m) => m.loadBlot())]);
        if (gone || mine !== visit || using?.kind !== "hunt") return false;
        lightsOn();
        shut.forEach((box, i) => Object.assign(box, exits[i]));
        haunt = createHaunt(stage, building, [...solids, ...shut], you, blot, next, skill, hear);
        for (const other of others) other.visible = false;
        return true;
      },
      /** Starts the rail chase while you are on a platform, or just a ride on it if `quiet`. False if you left meanwhile. */
      async ride(quiet: boolean, next: () => Question, skill: number, hear: (news: RideNews) => void) {
        const mine = visit;
        const blot = quiet ? undefined : await import("./blot").then((m) => m.loadBlot());
        const still = () => !gone && mine === visit && using?.kind === "rails";
        if (!still() || !(await under.start(you, people[0], blot, { next, skill }, hear, still))) return false;
        for (const other of others) other.visible = false;
        return true;
      },
      /** The cart you are in. */
      get train() {
        return under.ride;
      },
      /** Whether you are at the far end of the railway. */
      get old() {
        return under.old(you.at);
      },
      /** Starts air hockey while you are at the table. */
      hockey(next: () => Question, skill: number, hear: (news: HockeyNews) => void) {
        rink?.dispose();
        rink = createRink(stage, next, skill, hear);
        walkers[RIVAL + 1].go({ x: HOCKEY.x, z: HOCKEY.z - HOCKEY.long / 2 - 0.4, turn: 0, pose: "Stand" }, true);
      },
      /** The air hockey you play. */
      get rink() {
        return rink;
      },
      /** The hunt you are in. */
      get hunt() {
        return haunt?.hunt;
      },
      /** Where to go in it, on the picture. */
      goal: () => haunt?.goal(),
      /** Where the monster is, when it is near and not on the picture. */
      threat: () => haunt?.threat(),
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
        return { ...spot, shown: spot.shown && (person !== 0 || people[0].group.visible) && !lesson && !using && !under.crossing && areaAt(at.x, at.z) === area && Math.abs(at.z - you.at.z) < 30 };
      },
      dispose() {
        gone = true;
        clearInterval(ticking);
        land();
        lightsOn();
        rink?.dispose();
        under.dispose();
        player.dispose();
        stage.dispose();
      },
    };
  };
}
