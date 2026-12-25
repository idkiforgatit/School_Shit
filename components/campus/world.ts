// Everyone in the building: you, your friends and Michael, and what they do.
import * as T from "three";
import type { News } from "./duel";
import { botsWith, type Call, HAMSTER, MICHAEL, numberOf } from "./calls";
import { TEACHER, type Area, areaAt, BOARD_VIEW, createBuilding, GATE, SEATS, START } from "./building";
import { ABOUT, type Emote, isEmote } from "./emotes";
import { createFlight, type Flight } from "./flight";
import { DOING, type Friends, type Moment } from "./friends";
import type { Exam } from "./exam";
import { ACT, type Match } from "./match";
import type { Said } from "./meet";
import { COURT } from "./grounds";
import type { Haunt } from "./haunt";
import type { News as HuntNews } from "./hunt";
import { createRink, type Rink } from "./rink";
import type { News as HockeyNews } from "./hockey";
import type { News as RideNews, Race } from "./ride";
import { later, spoken } from "./say";
import { createUnder } from "./under";
import { buildPerson, loadPerson, type Person, type Place, type Pose, type Vec3 } from "./kit";
import { buildMichael, loadMichael, SQUASHED } from "./michael";
import { FRIENDS, type Look, OUTFITS, RIVAL } from "./people";
import type { Mood } from "./person";
import { clearing, createPile } from "./pile";
import { createPlay, type Score } from "./play";
import { createPlayer, type Near } from "./player";
import type { Question } from "./questions";
import { createAtmosphere, type Ground, type Setting, sounds } from "./sounds";
import { createStage, type View } from "./stage";
import { standStill } from "./still";
import { loadSurfaces } from "./surface";
import { BACK, BASEMENT, examSpot, FENCE_Z, FOOT, HALL, HOLES, HOUSE, SECOND, STAIRS, WORLD } from "./plan";
import { createKitchen } from "./kitchen";
import { createPokes } from "./pokes";
import { createSecretToy } from "./secret";
import { createShared } from "./shared";
import { createThings, type Kind, type Thing, THINGS } from "./things";
import type { Room } from "./toys";
import { createTv } from "./tv";
import { type Solid, type Spot2, stroll, walk } from "./walk";
import { createWalker, RUN, type Walker } from "./walker";

export type { Area } from "./building";
export type TeacherMood = "quiet" | "talking" | "pointing";
/** One question for you alone, see ask.tsx. */
export type Ask = { title: string; done: (right?: boolean) => void };
export type World = ReturnType<Awaited<ReturnType<typeof loadWorld>>>;

const WAVE_SECONDS = 1.8;
const ALL_SEATS = Object.values(SEATS).flat();
const DESKS = [3, 4, 5, 0, 1, 2].map((i) => SEATS.class[i]); // the computer's friends sit in the first three

const AWAY: Solid = { x0: 999, x1: 999, z0: 999, z1: 999 };

/** The Hebrew letters for the signs: a browser only fetches them when it needs them, and a picture can't wait. */
const hebrew = () => (spoken() === "he" ? document.fonts.load(`700 40px ${getComputedStyle(document.querySelector("main .font-display") ?? document.body).fontFamily}`, "אב").catch(() => {}) : undefined);

export async function loadWorld() {
  const [model, hamster] = await Promise.all([loadPerson(), loadMichael(), loadSurfaces(), hebrew()]);

  /** How people are numbered is in calls.ts: you, the computer's friends, Michael, your real friends. */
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
    stage.onRestore(clock);
    const ticking = setInterval(clock, 60_000);

    const { solids } = building;
    const teacherBox: Solid = { x0: 0, x1: 0, z0: 0, z1: 0 };
    const people: (Person | undefined)[] = [OUTFITS[0], ...FRIENDS.map((f) => f.look)].map((look, i) => buildPerson(model, look, calm, i)); // Michael isn't one of them
    const me = people[0]!;
    const doing = { pose: "Stand" as Pose, speed: 0 }; // you, for your friends to see
    const michael = buildMichael(hamster, calm);
    const groups = [michael.group, ...people.map((p) => p!.group)];
    room.add(...groups);
    const under = createUnder(stage, building, host, font, groups, clock);
    below = () => under.below;
    for (const person of groups) person.userData.moves = true;
    standStill(room);

    const body = {
      group: me.group,
      pose(name: Pose, speed = 0) {
        Object.assign(doing, { pose: name, speed });
        me.pose(name, speed);
      },
    };
    const walkers: (Walker | undefined)[] = people.map((p, i) => createWalker(i ? p! : body, i ? SEATS.lounge[i - 1] : GATE, solids, calm));
    const teacher = (walkers[MICHAEL] = createWalker(michael, TEACHER.lounge, solids, calm));
    const you = walkers[0]!;
    /** The ways out. Shut while the hunt is on, and out of the way otherwise. */
    const exits = [HOUSE.z0, HOUSE.z1].flatMap((z) => HOLES[z < 0 ? "north" : "south"].filter((h) => h.kind === "door").map((h) => ({ x0: h.x - h.width / 2, x1: h.x + h.width / 2, z0: z - 0.2, z1: z + 0.2 })));
    const shut: Solid[] = exits.map(() => ({ ...AWAY }));
    const blocks = [...solids, teacherBox, ...shut]; // what stops you when you walk by hand
    under.lists.push(blocks);

    let net: Friends | undefined;
    const moments: (Moment | undefined)[] = []; // of your real friends
    const looks: Look[] = [];
    /** Who is in the building now, by number. */
    const isHere = (i: number) => i === 0 || i === MICHAEL || (i < MICHAEL ? botsWith(net?.guests.length ?? 0).includes(i) : Boolean(moments[i]));
    const present = () => walkers.flatMap((w, i) => (w && isHere(i) ? [{ i, at: w.at, seat: w.seat }] : []));
    const farOff = (at: Spot2) => Math.hypot(at.x - you.at.x, at.z - you.at.z);
    /** Where everybody is, you first and then who is nearest: not all of them get a soft shadow at their feet. */
    const spots = () => present().map((w) => w.at).sort((a, b) => Number(b === you.at) - Number(a === you.at) || farOff(a) - farOff(b));
    /** Who else has a seat, by number. */
    const holder = (seat: Place) => present().find((w) => w.i && (w.i > MICHAEL ? Math.hypot(w.at.x - seat.x, w.at.z - seat.z) < 0.35 : w.seat === seat))?.i;
    const taken = (seat: Place) => holder(seat) !== undefined;
    const shared = createShared();
    const lounge: Room = {
      stage, font, shared, you, blocks,
      ...building.lounge,
      people: () => present().map(({ i, at }) => ({ i, at, person: people[i], doing: moments[i]?.doing ?? 0 })),
      note: (text, at) => tell.note({ text, at }),
      ask(title, done) {
        asked = true;
        tell.ask({ title, done: (right) => (asked = false, done(right)) });
      },
      use: (kind) => start(THINGS.find((thing) => thing.kind === kind)),
    };
    const [tv, kitchen, pokes] = [createTv(lounge), createKitchen(lounge), createPokes(lounge)];
    const secret = createSecretToy(lounge, {
      sneak: () => under.sneak(), got: () => tell.cat(), who: (id) => numberOf(id, net?.you ?? 0), quiet: () => Boolean(lesson || using || haunt || studying || asked || under.crossing || under.ride),
    });
    under.keep(secret.cat);
    room.add(secret.cat);
    const toys = [tv, kitchen, pokes, secret];
    const player = createPlayer(stage, you, ALL_SEATS, blocks, (seat) => !taken(seat), () => toys.flatMap((toy) => toy.pokes()));
    /** A free desk, or a spot behind them. Two who come at once don't often pick the same one, see `share`. */
    function desk(): Place {
      const [desks, back] = [DESKS, BACK].map((all) => all.filter((seat) => !taken(seat)));
      const free = desks.length ? desks : back;
      return free[(net?.guests.length ? net.you : 0) % Math.max(1, free.length)] ?? BACK[0];
    }
    const luck = 1 + Math.random() * 23; // until you have a number
    /** Your own spot round one where everybody goes: like the seeds of a sunflower, nobody stands on anybody's feet. */
    function own<P extends Spot2>(to: P): P {
      const n = net?.you || luck;
      return { ...to, ...stroll(to, n * 2.4, Math.sqrt(n) * 0.42, blocks) };
    }

    /** Puts your real friends where they are, and tells them where you are. */
    function meet() {
      if (!net) return;
      const { guests } = net;
      const game = match && (flight?.duel ?? rink?.game);
      if (match && !guests.some((g) => g.id === match!.foe)) game?.quit();
      net.quick = Boolean(game && !game.over);
      for (let i = MICHAEL + 1; i < moments.length; i++) if (moments[i] && !guests.some((g) => MICHAEL + g.id === i)) moments[i] = undefined;
      for (const { id, look } of guests) {
        const i = MICHAEL + id;
        const seen = net.see(id);
        const moment = seen && rink && id === match?.foe ? { ...seen, ...SECOND.hockey } : seen; // on your screen you are the one at this end
        if (!moment) continue;
        // Making somebody takes a while: when many come in at once they show up one after the other, and the picture goes on
        if (looks[i] !== look && now > made + 0.1) {
          if (!people[i]) {
            people[i] = buildPerson(model, look, calm, i);
            room.add(people[i]!.group);
            under.keep(people[i]!.group);
            walkers[i] = createWalker(people[i]!, GATE, solids, calm);
            made = now;
          } else if (JSON.stringify(looks[i]) !== JSON.stringify(look)) {
            people[i]!.dress(look);
            made = now;
          }
          looks[i] = look;
        }
        const person = people[i];
        if (!person || (looks[i] !== look && !moments[i])) continue; // or somebody new would first look like who had their number before
        moments[i] = moment;
        if (!heap?.kids.has(i) && !racing.has(i)) walkers[i]!.put(moment, moment.pose, moment.speed);
        person.talk(Boolean(moment.doing & DOING.talking));
      }
      const flags = [
        [DOING.hand, hands[0] || using?.kind === "board" || play.reaching], [DOING.wave, now - waveAt < WAVE_SECONDS], [DOING.talking, voice.talking], [DOING.muted, voice.muted], [DOING.voice, voice.on],
        [DOING.busy, studying || using || lesson || under.crossing || under.ride || heap?.kids.has(0)], [DOING.away, under.ride || haunt?.inside],
      ] as const;
      const train = under.ride;
      const race = train ? { race: train.race, more: [], far: train.rail.at, side: train.rail.side, fast: train.left ? 0 : train.rail.speed } : { race: match && game ? match.id : 0, more: match && game ? game.more : [] };
      Object.assign(net.mine, you.at, doing, race, { doing: flags.reduce((sum, [flag, on]) => sum + (on ? flag : 0), kitchen.carried) });
    }

    let area: Area = areaAt(you.at.x, you.at.z);
    let bound: Area | undefined; // where you are being taken
    let arriving = true; // you see the whole front until you are inside, or walk by yourself
    let where: "lounge" | "class" | "basement" = "lounge"; // where the others are
    let after: (() => void) | undefined; // what to do once you are off the stairs
    let lesson = false;
    let stood: Place | undefined; // your spot in class when you have no desk
    let sat = 0; // when you sat down
    let near: Near | undefined;
    let next: Thing | undefined; // what you are on your way to use
    let using: Thing | undefined;
    let studying = false;
    let asked = false; // a question is open: the key that closes it must not press what is behind it
    let flight: Flight | undefined; // the paper plane fight you are in
    let sky: View | undefined; // what you see from your plane
    let haunt: Haunt | undefined; // the hunt in the dark school
    let exam: Exam | undefined; // the Boss exam you fight
    let row: number[] = []; // the computer's friends who fight it with you
    let rink: Rink | undefined; // the air hockey you play
    let match: Match | undefined; // when it is a friend you fly or play hockey against
    let heap: { show: ReturnType<typeof createPile>; at: number; kids: Set<number> } | undefined; // a קטלה: who is in it
    let racing = new Set<number>(); // who rides with you
    let voice = { on: false, talking: false, muted: false };
    let mood: TeacherMood = "quiet";
    let hands: boolean[] = [];
    let now = 0;
    let made = -1; // when somebody new was last made
    const drawn: number[] = []; // when each of them last moved their arms and legs
    let step = 0;
    let waveAt = -9;
    let shown: { name: Emote; at: number } | undefined; // the move you are doing
    const party = new Set<number>(); // the computer's friends who do it too
    const felt: (Mood | undefined)[] = []; // the faces that go with moves
    let gone = false;
    let visit = 0; // counts what you use, to notice that you left and came back
    const tell = { area: (() => {}) as (area: Area) => void, lesson: (() => {}) as (on: boolean) => void, near: (() => {}) as (near?: Near) => void, use: (() => {}) as (kind?: Kind) => void, note: (() => {}) as (note: { text: string; at: Vec3 }) => void, ask: (() => {}) as (ask: Ask) => void, walk: () => {}, cat: () => {}, heap: (() => {}) as (on: boolean) => void, score: (() => {}) as (score?: Score) => void };
    const play = createPlay(stage, building.solids, you, me, (score) => tell.score(score));
    const toClass: Near = { label: later("Go to class"), at: [0, 0, 0], act: () => void go("class") };
    let last = { ...you.at };
    const atmosphere = createAtmosphere();
    const steps: number[] = []; // of everybody, for the sound of their feet
    const groundAt = ({ x, z }: { x: number; z: number }): Ground => {
      if (x > 200) return z > 30 ? "earth" : "concrete";
      const inside = areaAt(x, z);
      if (inside !== "yard") return inside === "hall" ? "tile" : "wood";
      const court = x > COURT.x0 && x < COURT.x1 && z > COURT.z0 && z < COURT.z1;
      return court || z > FENCE_Z || (z > 0 && Math.abs(x - HALL.x) < 1.4) ? "concrete" : "grass";
    };

    /** Sends your friends to a room, and Michael with them unless it is the basement. */
    function gather(to: typeof where) {
      if (where === to) return;
      const stairs = where === "basement" || to === "basement"; // they were faster than you
      where = to;
      FRIENDS.forEach((_, i) => {
        const [friend, seat] = [walkers[i + 1]!, SEATS[to][i]];
        if (heap?.kids.has(i + 1)) return;
        if (!stairs) return void friend.go(seat, true);
        Object.assign(friend.at, { x: seat.x, z: seat.z, turn: seat.turn });
        friend.sit(seat);
      });
      if (!heap?.kids.has(MICHAEL)) toPost();
    }
    const toPost = () => teacher.go(where === "class" ? TEACHER.class : TEACHER.lounge, true);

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

    /** Walks to a thing and starts using it, over the stairs if need be. */
    function walkTo(thing: Thing) {
      if (thing.many && thing.place.pose === "Stand" && THINGS.includes(thing)) return walkTo({ ...thing, place: own(thing.place) }); // your own spot in front of it
      if (under.crossing) return void (after = () => walkTo(thing));
      bound = undefined;
      if (under.apart(you.at, thing.place)) {
        start(undefined);
        return void cross(() => walkTo(thing));
      }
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
      examOver();
      toSeats(row);
      row = [];
      if (thing !== using) tell.use((using = thing)?.kind);
    }
    /** You leave a game against a friend: they have to know. */
    function leave() {
      if (match && !(flight?.duel ?? rink?.game)?.over) match.say(ACT.quit);
      match = undefined;
    }
    function land() {
      if (flight) leave();
      flight?.dispose();
      flight = sky = undefined;
      stage.yaw = 0; // behind you, where you took off
    }
    function examOver() {
      exam?.dispose();
      exam = undefined;
      things.sheet.visible = true;
    }
    const toSeats = (friends: number[]) => friends.forEach((i) => walkers[i]!.go(SEATS[where][i - 1], true));
    function offTrain() {
      under.leave(you);
      offCarts(new Set());
    }
    /** Who isn't in `next` is back in their seat. Your real friends say themselves where they are. */
    function offCarts(next: typeof racing) {
      for (const i of racing) if (!next.has(i) && i < MICHAEL) walkers[i]!.sit(SEATS[where][i - 1]);
      racing = next;
    }
    /** Everybody gets up, and the computer's friends go back to what they did. */
    function getUp() {
      const kids = heap?.kids;
      heap?.show.leave();
      heap = undefined;
      tell.heap(false);
      for (const i of kids ?? []) if (i && i < MICHAEL && !taken(SEATS[where][i - 1])) walkers[i]!.go(SEATS[where][i - 1]);
      if (kids?.has(MICHAEL)) toPost();
    }
    function putAway() {
      if (rink) leave();
      rink?.dispose();
      rink = undefined;
      if (where === "basement") walkers[RIVAL + 1]!.go(SEATS.basement[RIVAL]);
    }
    function lightsOn() {
      haunt?.dispose();
      haunt = undefined;
      for (const box of shut) Object.assign(box, AWAY);
    }
    /** A clap makes a sound, a dab ends, and the computer's friends join in with a dance. When you stop they sit down again. */
    function dance(delta: number) {
      if (shown && you.emoting !== shown.name) shown = undefined; // you walked off
      if (shown) {
        const { name, at } = shown;
        const { long, aside = 0 } = ABOUT[name];
        const age = now - at;
        if (you.busy) shown.at = now; // still getting up
        else if (long && age > long) you.emote((shown = undefined));
        else if (name === "Clap" && Math.floor(age / 0.4) !== Math.floor((age - delta) / 0.4)) sounds.clap();
        if (!long && !aside)
          for (let i = 1; i < MICHAEL; i++) {
            const friend = walkers[i]!;
            if (party.has(i) || age < 0.4 + i * 0.5 || !isHere(i) || friend.busy || heap?.kids.has(i) || racing.has(i) || Math.hypot(friend.at.x - you.at.x, friend.at.z - you.at.z) > 7) continue;
            party.add(i);
            friend.emote(name, stage.yaw + aside);
          }
      }
      for (const i of party) {
        if (shown?.name === walkers[i]!.emoting) continue;
        party.delete(i);
        if (!walkers[i]!.emoting) continue; // called away meanwhile
        walkers[i]!.emote();
        if (!shown || ABOUT[shown.name].long) toSeats([i]);
      }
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
      present().find(({ i, at }) => i > 0 && areaAt(at.x, at.z) === area && stage.ray(x, y).distanceToPoint(corners[2].set(at.x, 0.85, at.z)) < 0.4)?.i;

    // A tap picks a friend or a thing, never a spot on the floor: you walk by hand
    stage.onTap = (x, y) => {
      if (using || under.crossing || heap?.kids.has(0)) return;
      const person = personUnder(x, y);
      if (person) return void go(person);
      const thing = thingUnder(x, y);
      if (thing && (thing.many || !taken(thing.place))) walkTo(thing);
    };

    stage.onFrame = (seconds, delta) => {
      now = seconds;
      step = delta;
      let eye: View | undefined; // what you see on the stairs and on the rails
      meet();
      const lying = heap?.show.tick((net!.now() - heap.at) / 1000);
      const jumped = heap?.kids.has(0);
      dance(delta);
      if (heap && (net!.now() - heap.at) / 1000 > heap.show.end) getUp();
      if (jumped) bound = next = after = stood = undefined;
      else if (under.crossing) eye = under.cross(delta, you, me);
      else if (under.ride) eye = under.ride.tick(seconds, delta);
      else if (haunt ? !haunt.free : using || play.aiming) you.tick(delta); // the keys play the piano or type
      else if (player.tick(delta)) {
        bound = next = after = stood = undefined;
        arriving = false;
        tell.walk();
        const way = haunt ? undefined : under.meets(you.at);
        if (way) under.enter(way);
      }
      // Two who stand in the same spot make room for each other
      if (!you.busy && !you.seat && !under.crossing && !using && !jumped && !lesson)
        for (const { i, at } of present()) {
          const [dx, dz] = [you.at.x - at.x, you.at.z - at.z];
          const far = Math.hypot(dx, dz);
          if (i <= MICHAEL || far > 0.7) continue;
          const way = far > 0.02 ? Math.atan2(dx, dz) : net!.you * 2.4;
          Object.assign(you.at, walk(you.at, Math.sin(way) * delta, Math.cos(way) * delta, blocks));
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
      for (let i = 1; i <= MICHAEL; i++) if (!heap?.kids.has(i) && !racing.has(i)) walkers[i]!.tick(delta);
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

      share();
      const on = !teacher.busy && (stood ? !you.busy && farOff(stood) < 0.1 : you.seated && SEATS.class.includes(you.seat!));
      if (on !== lesson) tell.lesson((lesson = on));

      if (play.holding && (you.seat || using || under.crossing || jumped)) play.drop();
      toClass.at = [teacher.at.x, 1.75, teacher.at.z];
      const asks = area === "lounge" && where !== "class" && !teacher.busy && !heap?.kids.has(MICHAEL) && !you.seat && Math.hypot(teacher.at.x - you.at.x, teacher.at.z - you.at.z) < 2.2;
      const beside = asks ? player.near() : undefined;
      const closer = beside && Math.hypot(beside.at[0] - you.at.x, beside.at[2] - you.at.z) < farOff(teacher.at) ? beside : undefined; // the fridge is next to Michael
      const reach = haunt ? haunt.near() : using || asked || lesson || under.crossing || jumped ? undefined : (play.near() ?? (asks && !closer ? toClass : (closer ?? player.near() ?? under.near(you.at, under.enter))));
      if (reach !== near) tell.near((near = reach));

      // Your feet
      const [dx, dz] = [you.at.x - last.x, you.at.z - last.z];
      const pace = Math.hypot(dx, dz) / delta;
      if (last.y > 0 && you.at.y === 0) sounds.land();
      // A foot of somebody comes down
      for (const [i, person] of people.entries()) {
        const [step, at] = [person?.step ?? 0, i < MICHAEL ? walkers[i]?.at : undefined];
        if (step === steps[i]) continue;
        steps[i] = step;
        if (!at || at.y > 0 || (!i && (you.flying || you.seated || under.crossing || jumped))) continue;
        const near = i ? 0.75 * Math.max(0, 1 - Math.hypot(at.x - you.at.x, at.z - you.at.z) / 8) : pace > 2.6 ? 1.3 : 0.85;
        if (near) sounds.step(groundAt(at), near);
      }
      const below: Setting = you.at.z > 30 ? "secret" : you.at.x > BASEMENT.x1 || you.at.z < -30 ? "rails" : "basement";
      atmosphere.tick(you.at.x > 200 ? below : area === "basement" ? "basement" : area, delta, building.night > 0.5);
      last = { ...you.at };
      const dark = haunt?.tick(seconds, delta, pace);
      exam?.tick(seconds, delta);

      const alone = Boolean(haunt || under.ride); // the others are at home while the hunt is on
      sight.setFromProjectionMatrix(lens.multiplyMatrices(stage.camera.projectionMatrix, stage.camera.matrixWorldInverse));
      michael.group.visible = !alone;
      people.forEach((p, i) => {
        if (!p) return;
        const { doing: theirs = 0 } = moments[i] ?? {};
        p.group.visible = !i || racing.has(i) || (!alone && isHere(i) && !(theirs & DOING.away && !heap?.kids.has(i)) && !(i > MICHAEL && under.apart(you.at, walkers[i]!.at)));
        if (!p.group.visible) return;
        const pose = i > MICHAEL ? moments[i]?.pose : walkers[i]!.emoting;
        const feels = pose && isEmote(pose) ? ABOUT[pose].mood : undefined;
        if (feels !== felt[i]) p.feel((felt[i] = feels) ?? "plain");
        if (i > MICHAEL && !racing.has(i)) {
          // Fewer steps a second for who is far away, and hardly any for who is not in the picture
          const { at } = walkers[i]!;
          const far = farOff(at);
          if (now < (drawn[i] ?? 0) + (sight.intersectsSphere(ball.set(corners[2].set(at.x, 1, at.z), 3)) ? (far < 9 ? 0 : far / 200) : 0.2)) return;
          drawn[i] = now;
        }
        if (i > MICHAEL) return p.tick(now, theirs & DOING.hand ? "HandUp" : theirs & DOING.wave ? "Wave" : kitchen.arm(i));
        // Friends near you wave back, one after the other
        const waved = now - waveAt - (i ? 0.3 + i * 0.25 : 0);
        const { at } = walkers[i]!;
        const seesYou = farOff(at) < 7;
        const up = hands[i] || (i === 0 && (using?.kind === "board" || play.reaching));
        p.tick(now, up ? "HandUp" : waved > 0 && waved < WAVE_SECONDS && seesYou ? "Wave" : i ? undefined : kitchen.arm(0));
      });
      play.tick(delta, present().map((w) => w.at));
      for (const toy of toys) toy.tick(seconds, delta);
      me.group.visible = using?.kind !== "laptop" && using?.kind !== "arcade" && !rink && !haunt?.inside; // or you are looking through your own eyes
      michael.tick(now, delta, mood);
      const size = where === "class" ? 1.25 : 1; // the whole class has to see
      michael.group.scale.setScalar(michael.group.scale.x + (size - michael.group.scale.x) * Math.min(1, delta * 2));
      const close = teacherBox.x0 === AWAY.x0 && Math.hypot(teacher.at.x - you.at.x, teacher.at.z - you.at.z) < 0.7; // or it would wall you in: it waits until you step away
      const half = close || teacher.busy || haunt || heap?.kids.has(MICHAEL) ? 0 : 0.3;
      Object.assign(teacherBox, half ? { x0: teacher.at.x - half, x1: teacher.at.x + half, z0: teacher.at.z - half, z1: teacher.at.z + half } : AWAY);

      const outdoors = area === "yard";
      under.shade(!outdoors);
      stage.look(
        eye
          ? eye
          : jumped && lying
          ? lying
          : sky
          ? sky
          : haunt
          ? (dark ?? { x: area === "hall" ? 9 + (you.at.x - 9) * 0.35 : you.at.x + (dx / delta) * 0.2, y: 1.3, z: you.at.z + (dz / delta) * 0.2, width: stage.tall ? 2.4 : 3, height: 3.4, ease: 7 })
          : lesson
          ? BOARD_VIEW
          : arriving
            ? { x: you.at.x, y: 2.7, z: you.at.z, width: 6, height: 8.6, pitch: 0.07, yaw: 0, ease: 6 }
            : ((using?.kind === "board" ? things.board.view() : (exam?.view ?? using?.view)) ?? follow(outdoors, dx / delta, dz / delta)),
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
      const boom = under.below ? under.boom : building.constrainCamera;
      if (!boom || (under.crossing && !under.below) || flight || rink || using?.kind === "lockers") return;
      const avatar = me.group;
      pivot.copy(avatar.position);
      pivot.y += 1.25;
      const distance = boom(stage.camera.position, pivot, delta, calm);
      // Switch to first person before the camera enters your own model.
      if (distance <= 0.85) avatar.visible = false;
    };
    stage.onView = () => {
      if (under.below) return under.tick(now, step, spots());
      const places: Parameters<typeof building.tick>[2] = haunt ? [you.at, haunt.blot] : spots();
      if (flight) places[0] = { ...you.at, ...flight.spot };
      building.fitting(using?.kind === "lockers");
      building.tick(now, step, places, Boolean(flight));
    };

    /** When somebody else was quicker you look for another place. When you both sit down at once, the one with the higher number does. */
    function share() {
      const place = stood ?? you.seat;
      if (!you.seated && !(stood && !you.busy)) sat = now;
      const other = place && net ? holder(place) : undefined;
      if (!place || !other || other <= MICHAEL || moments[other]?.pose !== place.pose || (now > sat && (now > sat + 3 || other > MICHAEL + net!.you))) return;
      if (stood || SEATS.class.includes(place)) return void go("class");
      start(undefined);
      if (you.seated) you.jump();
      else you.go({ ...you.at });
    }

    const v = new T.Vector3();
    const [sight, lens, ball] = [new T.Frustum(), new T.Matrix4(), new T.Sphere()];
    /** Takes you somewhere, or to somebody. */
    function go(to: Area | number) {
      if (heap?.kids.has(0) || (typeof to === "number" && !walkers[to])) return false;
      if (under.crossing) return Boolean((after = () => void go(to))); // first off the stairs
      bound = typeof to === "number" ? undefined : to;
      start(undefined);
      const place = typeof to === "number" ? friendSide(walkers[to]!) : to === "class" ? desk() : own({ lounge: START, hall: { x: 9, z: 0 }, yard: { x: 3.1, z: -8.5 }, basement: FOOT }[to]);
      stood = BACK.find((spot) => spot === place);
      return under.apart(you.at, place) ? cross(() => void go(to)) : you.go(place, true);
    }
    /** A step in front of someone, facing them. Or beside them, when they sit at a table. */
    const friendSide = ({ at }: Walker): Place => {
      const spots = [0, 1, -1, 2, -2, 3].map((a): Place => ({ x: at.x + Math.sin(at.turn + a) * 1.1, z: at.z + Math.cos(at.turn + a) * 1.1, turn: at.turn + a + Math.PI, pose: "Stand" }));
      return spots.find((p) => !solids.some((s) => p.x > s.x0 - 0.25 && p.x < s.x1 + 0.25 && p.z > s.z0 - 0.25 && p.z < s.z1 + 0.25)) ?? spots[0];
    };

    Object.assign(you.at, own({ x: GATE.x, z: GATE.z }));
    go("lounge"); // you arrive at the gate and walk in

    return {
      ready: stage.ready,
      go,
      /** From now on you see the friends in a room, and they see you. */
      meet(friends: Friends) {
        net = friends;
        shared.connect(friends);
        things.board.connect(friends);
      },
      /** What everybody sees the same. */
      shared,
      tv,
      pokes,
      /** The cat of the secret tunnel, and the door to it. */
      secret,
      kitchen,
      /** Whether you talk, for your friends to see. */
      setVoice(next: typeof voice) {
        voice = next;
        me.talk(next.talking);
      },
      /** Runs over to somebody a call is for, wherever they are. */
      hurry(id: number): void {
        if (under.crossing) return void (after = () => this.hurry(id));
        const to = walkers[numberOf(id, net?.you ?? 0)];
        if (!to) return;
        if (!under.apart(you.at, to.at)) return void go(numberOf(id, net?.you ?? 0));
        start(undefined);
        under.hop(you.at, friendSide(to));
      },
      /** Takes you to a thing a friend waits at, and starts using it. `nth` is for more of a kind: the platform in the basement is the first. */
      join(kind: Kind, nth = 0): void {
        if (under.crossing) return void (after = () => this.join(kind, nth));
        const first = THINGS.filter((t) => t.kind === kind)[nth];
        const thing = kind === "planes" || kind === "hockey" ? { ...first, place: SECOND[kind] } : first; // the friend who called has the first place
        start(undefined);
        under.hop(you.at, kind === "boss" ? own(thing.place) : thing.place); // the whole room may come to the exam
        after = () => void (!under.apart(you.at, thing.place) && start(thing));
      },
      /** Room for a heap near somebody. */
      clearing(id: number): Spot2 | undefined {
        const { at } = walkers[numberOf(id, net?.you ?? 0)] ?? {};
        return at && clearing(at, solids);
      },
      /** Shows a קטלה that has begun, with `who` jumping in that order. False if you are too far away to be part of it or see it. */
      pile({ on, begun }: Pick<Call, "on" | "begun">, who: number[]) {
        if (!begun || !net || heap || haunt || under.ride || under.crossing) return false;
        const numbers = [...who, on].map((id) => numberOf(id, net!.you));
        const [mine, near] = [numbers.includes(0), !under.apart(you.at, begun)];
        if (!near || (mine && using) || (on === HAMSTER && lesson && !mine)) return false; // Michael is teaching you
        const kids = numbers.map((i) => {
          const [walker, person, high] = [walkers[i], i === MICHAEL ? michael : people[i], i === MICHAEL ? SQUASHED * michael.group.scale.x : undefined];
          return walker && person && isHere(i) && (i <= MICHAEL || !under.apart(walker.at, begun)) ? { walker, person, high } : undefined;
        });
        if (mine) start(undefined);
        arriving = false;
        heap = { show: createPile({ middle: begun, kids: kids.slice(0, -1), target: kids.at(-1), out: begun.out, solids, calm }), at: begun.at, kids: new Set(numbers.filter((_, n) => kids[n])) };
        if (mine) tell.heap(true);
        return true;
      },
      /** Does what `near` told about. Throwing the ball starts when you press, and happens when you let go. */
      act(down: boolean) {
        if (play.holding && !(down && !near)) return play.aim(down);
        if (!down || !near) return;
        const { act, thing, place } = near;
        if (act) act();
        else if (thing) walkTo(thing);
        else if (place) you.go(place);
      },
      jump: () => void (!heap?.kids.has(0) && player.jump()),
      /** Shows your other side, in front of the lockers. */
      turnRound: () => void (you.at.turn += Math.PI),
      /** Walks to a kind of thing and uses it. */
      use: (kind: Kind) => walkTo(THINGS.find((thing) => thing.kind === kind)!),
      /** Stops using the board, the piano, the laptop, or whatever you play. */
      stop: () => start(undefined),
      /** Starts a paper plane fight while you are at the planes. `next` asks, `skill` from 0 to 1 is your rival's. */
      fly(next: () => Question, skill: number, hear: (news: News) => void, against?: Match) {
        land();
        match = against;
        building.tick(now, step, present().map((w) => w.at), true); // puts the roof on, for a look at what is in the way
        flight = createFlight(stage, next, skill, hear, against);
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
        stage.prepare();
        return true;
      },
      /** Starts the rail chase while you are on a platform, or just a ride on it if `quiet`. `race` is for who rides with you: `who` are all of them, you too, by id. False if you left meanwhile. */
      async ride(quiet: boolean, next: () => Question, skill: number, hear: (news: RideNews) => void, race?: Pick<Race, "id" | "start" | "seed" | "questions"> & { who: number[] }) {
        const mine = visit;
        const blot = quiet ? undefined : await import("./blot").then((m) => m.loadBlot());
        const still = () => !gone && mine === visit && using?.kind === "rails";
        if (!still()) return false;
        const self = net?.you ?? 0;
        const riders = (race?.who ?? []).map((id, lane) => ({ id, lane, i: numberOf(id, self) }));
        const others = riders.flatMap(({ id, lane, i }) => (i && people[i] ? [{ id, lane, person: people[i]!, last: id > 0 ? () => net?.last(id) : undefined }] : []));
        const more = race && { ...race, now: () => net!.now(), lane: riders.find((r) => !r.i)?.lane ?? 0, others };
        offCarts(new Set(others.map(({ id }) => numberOf(id, self))));
        const on = await under.start(you, me, blot, { next, skill, race: more }, hear, still).catch((error) => {
          offCarts(new Set());
          throw error;
        });
        if (!on && !under.ride) offCarts(new Set());
        return on;
      },
      /** Everybody who fights the exam, by id, side by side in front of it. Your real friends walk there on their own screens. */
      lineUp(who: number[]) {
        const numbers = who.map((id) => numberOf(id, net?.you ?? 0));
        numbers.forEach((i, n) => i < MICHAEL && walkers[i]!.go(examSpot(n, who.length), true));
        toSeats(row.filter((i) => !numbers.includes(i)));
        row = numbers.filter((i) => i && i < MICHAEL);
      },
      /** Brings the exam to life while you are at it. False if you left meanwhile. */
      async boss() {
        const mine = visit;
        const { createExam } = await import("./exam");
        const made = gone || mine !== visit ? undefined : await createExam(stage, font);
        if (gone || mine !== visit) made?.dispose();
        if (!made || gone || mine !== visit) return false;
        examOver();
        things.sheet.visible = false;
        exam = made;
        return true;
      },
      /** The exam you fight. */
      get exam() {
        return exam;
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
      hockey(next: () => Question, skill: number, hear: (news: HockeyNews) => void, against?: Match) {
        putAway();
        match = against;
        rink = createRink(stage, next, skill, hear, against);
        if (!against) walkers[RIVAL + 1]!.go(SECOND.hockey, true);
      },
      /** What your friend said in the game you play, or you. */
      hear({ of, by, at, n = [] }: Said) {
        const game = flight?.duel ?? rink?.game;
        if (!match || !game || of !== match.id || (by !== match.foe && by !== net?.you)) return;
        if (n[0] !== ACT.quit) game.hear(by === match.foe ? 1 : 0, at, n);
        else if (by === match.foe) game.quit();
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
      on(listeners: Partial<typeof tell>) {
        Object.assign(tell, listeners);
        listeners.near?.(near); // it is only told when it changes
      },
      /** Everyone's spot on the floor by number, for the map. Nothing for who isn't here. */
      places: () => walkers.map((w, i) => (w && isHere(i) ? w.at : undefined)),
      /** What stands on the floor, for the map. */
      plan: building.solids.filter((s) => s.x0 >= WORLD.x0 && s.x1 <= WORLD.x1 && s.z0 >= WORLD.z0 && s.z1 <= WORLD.z1),
      hoop: play.hoop,
      /** How much of the picture a card hides, in CSS pixels. At the side it is on the right, or on the left when it is less than 0. */
      cover(top: number, side: number, bottom: number) {
        stage.cover = { top, side, bottom };
      },
      /** While you learn on a page over everything nobody can pull you out of it. */
      study: (on: boolean) => void (stage.hidden = studying = on),
      setLook: (look: Look) => me.dress(look),
      wave() {
        waveAt = now;
      },
      /** Shows a move, turned to the camera. */
      emote(name: Emote) {
        if (using || lesson || haunt || under.crossing || under.ride || heap?.kids.has(0)) return;
        if (play.holding) play.drop();
        arriving = false;
        bound = next = after = undefined;
        you.emote(name, stage.yaw + (ABOUT[name].aside ?? 0));
        shown = { name, at: now };
      },
      setTeacher(next: TeacherMood) {
        mood = next;
      },
      /** Who has a hand up: you first, then the computer's friends in order. */
      setHands(up: boolean[]) {
        hands = up;
      },
      setBoard: building.setBoard,
      onLabels: stage.onLabels,
      project: stage.project,
      /** Just over someone's head, in CSS pixels on the host. Not shown when they are in another room. */
      head(person: number) {
        const { at } = walkers[person] ?? you;
        if (person === MICHAEL) v.set(at.x, 1.42 * michael.group.scale.x, at.z);
        else people[person]?.head.getWorldPosition(v).setY(v.y + (people[person]!.pet ? 0.68 : 0.42));
        const spot = stage.project([v.x, v.y, v.z]);
        return { ...spot, far: Math.hypot(at.x - you.at.x, at.z - you.at.z), shown: spot.shown && person > 0 && isHere(person) && !heap?.kids.has(person) && (person === MICHAEL ? michael.group : people[person]!.group).visible && !lesson && !using && !under.crossing && areaAt(at.x, at.z) === area && Math.abs(at.z - you.at.z) < 30 };
      },
      dispose() {
        gone = true;
        clearInterval(ticking);
        land();
        lightsOn();
        examOver();
        rink?.dispose();
        under.dispose();
        atmosphere.dispose();
        player.dispose();
        stage.dispose();
      },
    };
  };
}
