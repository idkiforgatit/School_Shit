// What you see and hear of the rail chase: you in the cart, Blot behind you, your friends in theirs, the mirror and the camera. The rules are in rail.ts, the line itself in tunnel.ts.
import * as T from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { buildBlot } from "./blot";
import type { Moment } from "./friends";
import type { Mode } from "./hunt";
import { type Person, seeded } from "./kit";
import { asScreen } from "./light";
import { strike } from "./piano-sound";
import { RAILS } from "./plan";
import type { Question } from "./questions";
import { createRider } from "./race";
import { createRail, type News as RailNews } from "./rail";
import { sounds } from "./sounds";
import type { Stage, View } from "./stage";
import type { createTunnel, Look } from "./tunnel";

export type Ride = ReturnType<typeof createRide>;
/** `home`: one of the computer's friends has reached the end. */
export type News = RailNews | { kind: "home"; id: number; ms: number };
/** All of it the same for everybody in it, except `lane`, the track you begin on. `last` is what was heard of a friend: nothing when the computer rides. */
export type Race = {
  id: number;
  /** When it starts, on the clock of `now`, in ms. */
  start: number;
  now: () => number;
  seed: number;
  questions: Question[];
  lane: number;
  others: { id: number; person: Person; lane: number; last?: () => (Moment & { ago: number }) | undefined }[];
};

const BIG = 1.45; // Blot down here
const BEHIND = 1.5; // from the middle of the cart to where Blot has you
const CLOSE = 7; // from here it runs beside you, or it would stand in the picture
const DOWN: Look[] = ["pipes", "brick", "crystal", "cavern", "rock", "lava", "cavern", "crystal", "brick"]; // from the basement: every wall opens into the next one
const NEAR = 2.7; // metres between two carts on the same track
const PAINTS = ["#a8402e", "#2f6f8f", "#c08a2a", "#4d7a4a"]; // by the place you start from
const { clamp, damp, lerp } = T.MathUtils;

/** `source` is Blot, or nothing for a quiet ride. `names` are the stations you leave from and go to. */
export function createRide(
  stage: Stage, tunnel: ReturnType<typeof createTunnel>, lights: T.PointLight[], you: Person, source: GLTF | undefined,
  { next, skill, names, race }: { next: () => Question; skill: number; names: [from: string, to: string]; race?: Race },
  tell: (news: News) => void,
) {
  const { room, camera, renderer, calm } = stage;
  const lines = (questions: () => Question, start: number) => createRail({ next: questions, skill, quiet: !source, race: true, luck: seeded(race!.seed), start });
  const rail = race ? lines(next, race.lane % 3) : createRail({ next, skill, quiet: !source });
  const { cart, seat } = tunnel;
  const looks = DOWN; // the jumps and the trains are made for this order
  tunnel.lay(source ? looks.map((look, i) => ({ from: i ? rail.wall(i - 1) : 0, look })) : (["brick", "crystal", "lava", "brick"] as const).map((look, i) => ({ from: [0, 170, 370, 600][i], look })), rail.length, names, rail.jumps);
  tunnel.items(rail.items);
  tunnel.group.position.set(RAILS.x, 0, 0);
  const all = new T.Group();
  all.add(tunnel.group);
  room.add(all);
  const sit = (person: Person, into: T.Object3D) => {
    into.add(person.group);
    person.group.position.set(0, seat.y, seat.z);
    person.group.rotation.set(0, Math.PI, 0);
    person.group.scale.y = 1;
    person.pose("Cart");
  };
  sit(you, cart);
  tunnel.paint(PAINTS[race?.lane ?? 0]);

  // The others. The computer's friends ride by the same rules as you, of real ones you hear where they are
  const riders = (race?.others ?? []).slice(0, tunnel.rivals.length).map((other, i) => {
    const rival = tunnel.rivals[i];
    let asked = 0;
    const theirs = other.last ? undefined : lines(() => race!.questions[asked++ % race!.questions.length], other.lane % 3);
    const drive = theirs && createRider(theirs, clamp(skill + 0.1 - i * 0.15, 0, 1), seeded(race!.seed + 31 * (i + 1)));
    sit(other.person, rival.cart);
    rival.paint(PAINTS[other.lane]);
    const [side, ahead] = [other.lane % 3, other.lane > race!.lane]; // `ahead`: you see them in front of you
    return { ...other, ...rival, theirs, drive, far: 0, side, ahead, push: ahead && side === race!.lane % 3 ? NEAR : 0, hop: 0, here: true, home: false, seen: new T.Vector3() };
  });
  let count = 9; // seconds to the start that you have heard

  /** Moves everybody else. */
  function ridden(delta: number, waits: boolean) {
    for (const r of riders) {
      if (r.theirs) {
        if (!waits) r.theirs.tick(delta, r.drive!(delta));
        [r.far, r.side] = [r.theirs.at, r.theirs.side];
        if (r.theirs.over && !r.home) tell({ kind: "home", id: r.id, ms: race!.now() - race!.start });
      } else {
        const last = r.last!();
        r.here = last?.race === race!.id;
        if (last && r.here) {
          // Where they must be by now
          const goal = Math.min(rail.length, last.far + last.fast * Math.min(1.2, last.ago));
          r.far = Math.abs(goal - r.far) > 25 ? goal : damp(r.far + last.fast * delta, goal, 5, delta);
          r.side = damp(r.side, last.side, 12, delta);
        }
      }
      r.home ||= r.far > rail.length - 1 && !rail.over;
    }
    // Who is on your track jumps over you, and waits behind the camera for it. The others make room for each other the same way
    // It takes a clear lead to get past, or two who are level would change places all the time
    const taken: { side: number; far: number }[] = [];
    for (const r of riders.toSorted((a, b) => a.far + a.push * 0.3 - b.far - b.push * 0.3)) {
      const off = r.far - rail.at;
      const shares = Math.abs(r.side - rail.side) < 0.7;
      const led = r.ahead;
      r.ahead = off > (shares ? (led ? -1.5 : 1.5) : 0);
      let place = !shares ? r.far : r.ahead ? Math.max(r.far, rail.at + NEAR) : Math.min(r.far, rail.at - NEAR);
      for (const other of taken) if ((!shares || r.ahead) && Math.abs(other.side - r.side) < 0.7 && place > other.far - 0.5 && place < other.far + NEAR) place = other.far + NEAR;
      taken.push({ side: r.side, far: place });
      const wanted = place - r.far;
      if (shares && r.ahead && !led) r.push = -off - 1; // the jump starts right behind you
      r.push = calm ? wanted : damp(r.push, wanted, 9, delta);
      const show = off + r.push;
      r.hop = damp(r.hop, !calm && shares && Math.abs(show) < 2 ? 1.5 : 0, 14, delta);
      const between = Math.sin(Math.PI * (r.side - Math.floor(r.side)));
      r.cart.visible = r.here && !(shares && show < -1 && show > -8);
      r.cart.position.set((r.side - 1) * RAILS.gap, between * 0.42 + r.hop + lift(r.far), -rail.at - show);
      r.cart.rotation.set(pitch(r.far), 0, 0);
      r.wheels(r.far / 0.2);
    }
  }
  /** Over a gap in the tracks. */
  const flown = (at: number) => {
    const jump = rail.jumps.find((j) => at > j.at && at < j.at + j.long);
    return jump ? (at - jump.at) / jump.long : 0;
  };
  const lift = (at: number) => {
    const k = flown(at);
    return tunnel.ramp(at) + 4 * k * (1 - k) * 1.1;
  };
  const pitch = (at: number) => {
    const k = flown(at);
    return k && !calm ? (0.5 - k) * 0.4 : 0;
  };

  const monster = source && buildBlot(source, calm);
  const beast = new T.Group();
  if (monster) beast.add(monster.group);
  beast.scale.setScalar(BIG);
  beast.rotation.y = Math.PI;
  tunnel.group.add(beast);

  // The mirror hangs at the top of the picture. It is the way behind you, drawn a second time and small
  const back = new T.PerspectiveCamera(50, 2.7, 0.5, 80);
  const target = asScreen(new T.WebGLRenderTarget(stage.light ? 324 : 540, stage.light ? 120 : 200, { samples: stage.light ? 0 : 4 }));
  const plate = (w: number, h: number, r: number, material: T.Material) => {
    const shape = new T.Shape().moveTo(-w + r, -h).lineTo(w - r, -h).quadraticCurveTo(w, -h, w, -h + r).lineTo(w, h - r).quadraticCurveTo(w, h, w - r, h)
      .lineTo(-w + r, h).quadraticCurveTo(-w, h, -w, h - r).lineTo(-w, -h + r).quadraticCurveTo(-w, -h, -w + r, -h);
    const flat = new T.ShapeGeometry(shape, 6);
    const [at, uv] = [flat.getAttribute("position"), flat.getAttribute("uv")];
    for (let i = 0; i < at.count; i++) uv.setXY(i, 0.5 - at.getX(i) / w / 2, 0.5 + at.getY(i) / h / 2); // left stays left
    return new T.Mesh(flat, material);
  };
  const over = { depthTest: false, depthWrite: false, fog: false, transparent: true };
  const mirror = new T.Group();
  const frame = plate(1.035, 0.405, 0.1, new T.MeshBasicMaterial({ ...over, color: "#2a2023" }));
  const glass = plate(1, 0.37, 0.07, new T.ShaderMaterial({
    ...over,
    uniforms: { map: { value: target.texture } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "varying vec2 vUv; uniform sampler2D map; void main() { gl_FragColor = vec4(texture2D(map, vUv).rgb, 1.0); }", // it has the colours of the screen already
  }));
  frame.renderOrder = 20;
  glass.renderOrder = 21;
  mirror.add(frame, glass);
  mirror.matrixAutoUpdate = false;
  mirror.visible = Boolean(source);
  for (const part of [frame, glass]) part.frustumCulled = false;
  all.add(mirror);
  /** Where the mirror is on the picture, in CSS pixels. */
  const spot = { top: 0, height: 0 };

  const rumble = sounds.rumble();
  const eye = new T.Vector3(0, 2.6, 5);
  const look = new T.Vector3(0, 1.1, -12);
  const goal = new T.Vector3();
  const local = new T.Matrix4();
  let go = false; // full speed into the wall
  let shake = 0;
  let step = 0; // seconds since the last frame
  let now = 0;
  let odd = false;
  let beside = 1; // which side of you Blot runs on
  let good = 0; // right answers in a row
  let beat = 0;
  let clack = 0;
  let ended = 0; // seconds since it was over
  let far = rail.gap;
  let dash = 0; // how much of a boost you see

  function react(news: News) {
    if (news.kind === "ask") {
      go = false;
      tunnel.gate(rail.wall(rail.passed), news.question.options.map((o) => o.text));
      strike(12)();
      setTimeout(() => strike(16)(), 130);
    } else if (news.kind === "right") {
      tunnel.pass(news.lane, true);
      sounds.crumple();
      sounds.whoosh();
      if (rail.gap < 20) sounds.screech(0);
      for (const [i, note] of [7, 11, 14].entries()) setTimeout(() => strike(Math.min(24, note + good))(), i * 70);
      good++;
      shake = 0.5;
    } else if (news.kind === "wrong") {
      tunnel.pass(news.lane, false);
      good = 0;
      shake = 1.4;
      sounds.crumple();
      sounds.clang(1);
      sounds.wrong();
      setTimeout(() => sounds.growl(1, 0), 250);
    } else if (news.kind === "bump") {
      shake = 1;
      sounds.crumple();
      sounds.clang(0.7);
    } else if (news.kind === "caught") {
      shake = 1.5;
      good = 0;
      sounds.growl(1, 0);
      sounds.clang(0.8);
    } else if (news.kind === "light") strike(19 + (Math.floor(rail.at) % 3) * 2)();
    else if (news.kind === "near") sounds.growl(1, 0.3 * beside);
    else if (!source || news.kind === "home") return;
    else if (news.won) for (const [i, note] of [7, 12, 16, 19, 24].entries()) setTimeout(() => strike(note)(), 200 + i * 120);
    else {
      sounds.growl(1, 0);
      sounds.powerCut();
    }
  }

  // The shaders are made side by side while it is still dark, or the first pictures would take seconds
  let shown = false;
  all.visible = false;
  renderer.setRenderTarget(target);
  const ready = renderer.compileAsync(all, camera, room).then(() => void (shown = all.visible = true));
  renderer.setRenderTarget(null);

  return {
    /** When there is something to see. */
    ready,
    rail,
    glass: spot,
    /** The race it is, and who else is in it. */
    race: race?.id ?? 0,
    riders,
    /** Seconds until it starts. */
    get left() {
      return race ? Math.max(0, (race.start - race.now()) / 1000) : 0;
    },
    /** What you are now: 1 is the first. */
    get place() {
      return 1 + riders.filter((r) => r.home || (r.here && !rail.over && r.far + r.push > rail.at + 0.3)).length;
    },
    /** Where the name of a rider goes. Nothing when they are not ahead of you. */
    name({ far: at, side, push, hop, here }: (typeof riders)[number]): [number, number, number] | undefined {
      const show = at + push - rail.at;
      if (!here || show < 1 || show > 75) return;
      tunnel.spot(at + push, (side - 1) * RAILS.gap, 2.15 + hop, goal);
      return [RAILS.x + goal.x, goal.y, goal.z];
    },
    /** You are sure: full speed into the wall. */
    sure() {
      if (rail.asking) go = true;
    },
    get sureNow() {
      return go;
    },
    /** Every frame. Gives what the camera shows. */
    tick(seconds: number, delta: number): View {
      now = seconds;
      step = delta;
      const waits = !shown || this.left > 0;
      if (this.left && Math.ceil(this.left) < count && this.left < 3) {
        count = Math.ceil(this.left);
        strike(12)();
      } else if (race && !waits && count) {
        count = 0;
        strike(24)();
        sounds.whoosh();
      }
      const was = flown(rail.at);
      for (const news of waits ? [] : rail.tick(delta, go)) {
        react(news);
        tell(news);
      }
      if (was && !flown(rail.at)) {
        tunnel.land(cart.position.x);
        shake = Math.max(shake, 0.6);
        sounds.clang(0.45);
      }
      ridden(delta, waits);
      const { at, side, lane, speed, boost, held, over: end } = rail;
      const [right, rise] = tunnel.bend(at);
      if (end) ended += delta;
      shake = Math.max(0, shake - delta * 2.2);
      const jolt = calm ? 0 : shake * 0.07 + speed * 0.0004;

      // The cart. Between two tracks it jumps
      const hop = Math.sin(Math.PI * (side - Math.floor(side)));
      const way = Math.sign(lane - side);
      cart.position.set((side - 1) * RAILS.gap, hop * 0.42 + lift(at) + Math.abs(Math.sin(at * 1.6)) * speed * 0.0006, -at);
      cart.rotation.set(pitch(at) + shake * 0.05 * Math.sin(seconds * 31) + (hop ? 0.06 : 0), -way * hop * 0.16, calm ? 0 : -way * hop * 0.13 + right * speed * 0.35 + shake * 0.05 * Math.sin(seconds * 23));
      tunnel.wheels(at / 0.2);
      tunnel.rush((dash = damp(dash, boost > 0 && !calm ? 1 : 0, 6, delta)));
      rumble(held || end === "lost" ? 0 : speed / 25);
      if (Math.floor(at / 6) !== clack) {
        clack = Math.floor(at / 6);
        if (!hop && !flown(at)) sounds.clack(Math.min(1, speed / 16));
      }

      // Blot
      if (monster) {
        const wanted = end === "lost" ? 0.2 : rail.gap;
        far = damp(far, wanted, end === "lost" ? 3 : 9, delta);
        const room = lane === 0 ? 1 : lane === 2 ? -1 : 0;
        if (room) beside = room;
        const aside = end === "lost" ? 0 : clamp((CLOSE - far) / 3, 0, 1) * RAILS.gap * 0.86 * beside;
        beast.position.set(damp(beast.position.x, cart.position.x + aside, 5, delta), 0, -at + far + BEHIND);
        const mode: Mode = end === "lost" ? "bite" : end === "won" || boost > 1.2 ? "flee" : "chase";
        beast.visible = end !== "won" || far < 60;
        beast.rotation.y = Math.PI + (aside && !end ? clamp((CLOSE - far) / 6, 0, 0.5) * beside : 0);
        monster.tick(seconds, delta, { mode: held ? "seek" : mode, speed: held || end === "lost" ? 0 : Math.min(6, speed * 0.45 + 1), up: 1, reach: 0 });
        if (!end && !held && rail.gap < 14 && seconds > beat) {
          beat = seconds + 0.35 + rail.gap * 0.045;
          sounds.heart(1 - rail.gap / 18);
        }
      }

      // Behind you, a bit to the middle. When it has you, you see its face
      const x = cart.position.x;
      const k = calm ? 1 : 1 - Math.exp(-delta * 7);
      const caught = end === "lost" && ended > 0.35;
      goal.set(x * 0.8, 2.55 + lift(at) * 0.6 - rise * 6, caught ? -at - 3.4 : -at + (stage.tall ? 5 : 4.5) + (boost > 0 && !calm ? 0.9 : 0));
      if (caught) goal.x = x + (x > 0 ? -1.5 : 1.5);
      eye.x = lerp(eye.x, goal.x, k);
      eye.y = lerp(eye.y, goal.y - (caught ? 0.9 : 0), k);
      eye.z = caught ? damp(eye.z, goal.z, 5, delta) : goal.z + (eye.z - goal.z) * Math.exp(-delta * 9) * Number(Math.abs(eye.z - goal.z) < 3);
      goal.set(caught ? x : x * 0.72 + right * 90, caught ? 1.6 : 1.05 + rise * 40, caught ? -at + 1.5 : -at - 12);
      look.x = lerp(look.x, goal.x, k);
      look.y = lerp(look.y, goal.y, k);
      look.z = caught ? damp(look.z, goal.z, 6, delta) : goal.z;
      return {
        x: RAILS.x + look.x, y: look.y + Math.sin(seconds * 41) * jolt, z: look.z, width: 1, height: 1,
        eye: [RAILS.x + eye.x + Math.sin(seconds * 37) * jolt, eye.y + Math.sin(seconds * 29) * jolt, eye.z], roll: calm || caught ? 0 : -right * speed * 0.4 - way * hop * 0.03,
      };
    },
    /** Once the camera has moved, before drawing. */
    draw() {
      const { at, speed } = rail;
      tunnel.tick(now, step, at, speed, lights);
      if (!monster || !shown) return;
      const { width, height } = stage.size;
      const wide = stage.tall ? Math.min(width * 0.6, 300) : clamp(width * 0.26, 190, 340);
      Object.assign(spot, { top: stage.tall ? 76 : 12, height: wide * 0.4 });
      // One metre in front of the camera, where a pixel is this big
      const pixel = (2 * Math.tan((camera.fov * Math.PI) / 360)) / height;
      const size = (wide / 2) * pixel;
      mirror.matrix.copy(camera.matrixWorld).multiply(local.makeTranslation(0, (height / 2 - spot.top - spot.height / 2) * pixel, -1)).scale(goal.setScalar(size));
      mirror.matrixWorldNeedsUpdate = true;
      mirror.visible = !rail.over;
      odd = !odd;
      if (rail.over || (stage.light && odd)) return;
      back.position.set(RAILS.x + cart.position.x * 0.9, 2, -at - 0.2);
      // It zooms in on Blot, who would be a dot back there
      back.fov = clamp(T.MathUtils.radToDeg(2 * Math.atan(1.8 / (far + BEHIND))), 11, 58);
      back.updateProjectionMatrix();
      back.lookAt(RAILS.x + lerp(cart.position.x, beast.position.x, 0.8), 1.45, -at + far + BEHIND);
      mirror.visible = false;
      cart.visible = false;
      const seen = riders.map((r) => r.cart.visible);
      for (const r of riders) r.cart.visible = r.here && r.far + r.push < at - 1;
      tunnel.mirror(true);
      const was = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.render(room, back);
      renderer.setRenderTarget(was);
      tunnel.mirror(false);
      cart.visible = mirror.visible = true;
      riders.forEach((r, i) => void (r.cart.visible = seen[i]));
    },
    dispose() {
      rumble(-1);
      room.add(you.group, ...riders.map((r) => r.person.group));
      tunnel.group.remove(beast);
      room.remove(all);
      void ready.then(() => {
        target.dispose();
        for (const part of [frame, glass]) {
          part.geometry.dispose();
          part.material.dispose();
        }
        beast.traverse((node) => {
          if (node instanceof T.SkinnedMesh) node.skeleton.dispose();
        });
        tunnel.dispose();
      });
    },
  };
}
