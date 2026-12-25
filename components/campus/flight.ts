// What you see of the paper plane fight: the planes, the balloons, the paper balls, and the camera behind you. The rules are in duel.ts.
import * as T from "three";
import { aimAt, type Balloon, createDuel, MIDDLE, type News, nose, type Plane } from "./duel";
import type { Match } from "./match";
import { LAUNCH } from "./plan";
import type { Question } from "./questions";
import { sounds } from "./sounds";
import type { Stage, View } from "./stage";
import { strike } from "./piano-sound";

/** Where something is on the picture, in CSS pixels. `edge` is which way it is, in radians, when you can't see it. */
export type Sight = { x: number; y: number; far: number; edge?: number };

type Point3 = { x: number; y: number; z: number };
const w = new T.Vector3();

export function sightOf({ camera, size: { width, height } }: Stage, at: Point3): Sight {
  w.set(at.x, at.y, at.z);
  const far = w.distanceTo(camera.position);
  w.applyMatrix4(camera.matrixWorldInverse);
  const half = Math.tan((camera.fov * Math.PI) / 360) * Math.max(0.01, -w.z);
  const [x, y] = [w.x / half / camera.aspect, w.y / half];
  if (w.z < 0 && Math.abs(x) < 0.94 && Math.abs(y) < 0.9) return { x: ((x + 1) / 2) * width, y: ((1 - y) / 2) * height, far };
  const edge = Math.atan2(-w.y, w.x);
  return { x: width / 2 + Math.cos(edge) * (width / 2), y: height / 2 + Math.sin(edge) * (height / 2), far, edge };
}

const PAPER = "#f6efe0";
const SIDES = ["#e8a93a", "#4c8fd0"]; // you wear yellow, your rival blue
const BALLOONS = ["#d9604a", "#2f8f8c", "#7a5fb8"];
const TAIL = 28; // pieces of the line behind a plane
const SCRAPS = 48;

export function createFlight(stage: Stage, next: () => Question, skill: number, tell: (news: News) => void, match?: Match) {
  const { room, calm } = stage;
  const high = roofs(stage);
  const duel = createDuel(next, skill, high, { x: LAUNCH.x, y: 4.2, z: LAUNCH.z - 1.5 }, match);
  const all = new T.Group();
  const [you, rival] = duel.planes;

  const planes = SIDES.map((color) => {
    const body = new T.Mesh(dart(), new T.MeshStandardMaterial({ map: lined(color), side: T.DoubleSide, roughness: 0.8, flatShading: true }));
    body.rotation.order = "YXZ";
    body.castShadow = true;
    const tail = ribbon(color);
    all.add(body, tail.mesh);
    return { body, tail };
  });

  const skin = balloon();
  const balloons = BALLOONS.map((color) => {
    const mesh = new T.Mesh(skin, new T.MeshStandardMaterial({ color, roughness: 0.32, emissive: color, emissiveIntensity: 0.3 }));
    mesh.castShadow = true;
    mesh.visible = false;
    all.add(mesh);
    return mesh;
  });

  const paper = new T.MeshStandardMaterial({ color: PAPER, roughness: 0.9, flatShading: true, side: T.DoubleSide });
  const balls = new T.InstancedMesh(crumpled(), paper, 8);
  const scraps = new T.InstancedMesh(new T.PlaneGeometry(0.32, 0.22), new T.MeshStandardMaterial({ roughness: 0.9, side: T.DoubleSide }), SCRAPS);
  for (const many of [balls, scraps]) many.frustumCulled = false;
  const bits = Array.from({ length: SCRAPS }, () => ({ at: new T.Vector3(), way: new T.Vector3(), spin: new T.Euler(), left: 0 }));
  let nextBit = 0;
  all.add(balls, scraps);
  room.add(all);

  /** Paper flying apart. */
  function burst(at: { x: number; y: number; z: number }, color: string, count: number) {
    for (let i = 0; i < count; i++) {
      const bit = bits[nextBit];
      bit.at.set(at.x, at.y, at.z);
      bit.way.randomDirection().multiplyScalar(3 + Math.random() * 7);
      bit.left = 1.1 + Math.random() * 0.6;
      scraps.setColorAt(nextBit, tint.set(color));
      nextBit = (nextBit + 1) % SCRAPS;
    }
    if (scraps.instanceColor) scraps.instanceColor.needsUpdate = true;
  }

  const tint = new T.Color();
  const spot = new T.Matrix4();
  const turned = new T.Quaternion();
  const size = new T.Vector3();
  const v = new T.Vector3();
  const eye = new T.Vector3(you.x, you.y + 3, you.z + 8);
  const goal = new T.Vector3(you.x, you.y, you.z - 10);
  let roll = 0;
  let firing = false;
  let shake = 0;
  let streak = 0;

  const sight = (at: Point3) => sightOf(stage, at);

  return {
    duel,
    /** Throws a paper ball as soon as it can. */
    fire: () => void (firing = true),
    /** Where the balloons and your rival are on the picture, and whether a throw would go for them. */
    sights: () => ({ balloons: duel.balloons.map((b): (Balloon & { on: Sight }) => ({ ...b, on: sight(b) })), rival: sight(rival), locked: you.balls > 0 && !rival.safe && aimAt(you, rival) !== undefined }),
    get spot() {
      return { x: you.x, z: you.z };
    },
    tick(seconds: number, delta: number, turn: number, climb: number): View {
      const flat = Math.max(1, Math.hypot(turn, climb));
      const news = duel.tick(delta, { turn: turn / flat, climb: climb / flat, fire: firing });
      firing = false;
      const time = duel.slow ? delta * 0.18 : delta;
      for (const n of news) {
        if (n.kind === "pop") {
          const colour = BALLOONS[n.question.options.findIndex((o) => o.hint === n.hint)] ?? BALLOONS[0];
          burst(n.at, colour, 14);
          sounds.pop();
          if (n.by === 0 && n.hint) {
            streak = 0;
            sounds.wrong();
          } else if (n.by === 0) strike(Math.min(24, 7 + streak++ * 2))(); // one note higher each time
        } else if (n.kind === "throw") sounds.whoosh();
        else if (n.kind === "hit") {
          burst(n.at, PAPER, 16);
          sounds.crumple();
          if (n.by) shake = 1;
          else strike(19)();
        }
        tell(n);
      }

      planes.forEach(({ body, tail }, i) => {
        const p = duel.planes[i];
        body.position.set(p.x, p.y, p.z);
        const flutter = calm ? 0 : Math.sin(seconds * 9 + i * 2) * 0.03;
        body.rotation.set(p.pitch, p.yaw, -p.turning * 0.95 + flutter + (p.dazed ? p.dazed * 9 : 0));
        body.visible = !p.safe || p.dazed > 0 || Math.floor(p.safe * 8) % 2 === 0; // blinks while it can't be hit
        tail.add(p, time);
      });

      balloons.forEach((mesh, i) => {
        const b = duel.balloons[i];
        mesh.visible = Boolean(b && !b.gone);
        if (!b) return void mesh.scale.setScalar(0.01);
        mesh.position.set(b.x, b.y + (calm ? 0 : Math.sin(seconds * 1.3 + i * 2) * 0.35), b.z);
        mesh.rotation.z = calm ? 0 : Math.sin(seconds * 0.9 + i) * 0.06;
        mesh.scale.setScalar(mesh.scale.x + (1 - mesh.scale.x) * Math.min(1, delta * 7));
      });

      duel.shots.slice(0, 8).forEach((s, i) => {
        turned.setFromEuler(new T.Euler(s.age * 14, s.age * 9, 0));
        balls.setMatrixAt(i, spot.compose(v.set(s.x, s.y, s.z), turned, size.setScalar(1)));
      });
      balls.count = Math.min(8, duel.shots.length);
      balls.instanceMatrix.needsUpdate = true;

      bits.forEach((bit, i) => {
        bit.left = Math.max(0, bit.left - time);
        bit.way.multiplyScalar(1 - Math.min(0.9, time * 2.4)).setY(bit.way.y - time * 4);
        bit.at.addScaledVector(bit.way, time);
        bit.spin.set(bit.left * 8 + i, bit.left * 5, i);
        scraps.setMatrixAt(i, spot.compose(bit.at, turned.setFromEuler(bit.spin), size.setScalar(Math.min(1, bit.left * 2.5) || 0.0001)));
      });
      scraps.instanceMatrix.needsUpdate = true;

      return follow(delta);
    },
    dispose() {
      room.remove(all);
      all.traverse((node) => {
        if (!(node instanceof T.Mesh)) return;
        node.geometry.dispose();
        node.material.map?.dispose();
        node.material.dispose();
      });
    },
  };

  /** Behind you and a little over you. It leans with you, and falls back when you dive. */
  function follow(delta: number): View {
    const way = nose(you);
    const back = 6.4 + (you.speed - 15) * 0.12 + (stage.tall ? 1.6 : 0);
    const k = (speed: number) => 1 - Math.exp(-delta * speed);
    v.set(you.x - way.x * back, you.y - way.y * back * 0.75 + 2, you.z - way.z * back);
    eye.lerp(v, k(9));
    // No building comes between you and the camera
    for (let i = 1; i <= 10; i++) {
      v.set(you.x, you.y, you.z).lerp(eye, i / 10);
      if (high(v.x, v.z) + 0.4 < v.y) continue;
      eye.set(you.x, you.y, you.z).lerp(v, (i - 1) / i);
      break;
    }
    goal.lerp(v.set(you.x + way.x * 12, you.y + way.y * 12 + 0.6, you.z + way.z * 12), k(12));
    roll += ((calm ? 0 : -you.turning * 0.3) - roll) * k(5);
    shake = Math.max(0, shake - delta * 2);
    const wobble = calm ? 0 : shake * Math.sin(shake * 40) * 0.08;
    return { x: goal.x, y: goal.y, z: goal.z, width: 1, height: 1, eye: [eye.x, eye.y, eye.z], roll: roll + wobble };
  }
}
export type Flight = ReturnType<typeof createFlight>;

/* ---------- how high the town is ---------- */

const SPAN = 160; // metres
const CELLS = 256;
const WING = 3; // cells: so far a plane stays away from a wall

/** Looks down on the world once, so that planes fly over whatever stands there. */
function roofs({ renderer, room }: Stage) {
  const above = new T.OrthographicCamera(-SPAN / 2, SPAN / 2, SPAN / 2, -SPAN / 2, 1, 80);
  above.position.set(MIDDLE.x, 60, MIDDLE.z);
  above.rotation.x = -Math.PI / 2;
  const target = new T.WebGLRenderTarget(CELLS, CELLS);
  const measure = new T.ShaderMaterial({
    side: T.DoubleSide,
    blending: T.NoBlending,
    vertexShader: `
      varying float vHigh;
      void main() {
        vec4 at = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          at = instanceMatrix * at;
        #endif
        at = modelMatrix * at;
        vHigh = at.y;
        gl_Position = projectionMatrix * viewMatrix * at;
      }`,
    fragmentShader: "varying float vHigh; void main() { gl_FragColor = vec4(clamp(vHigh / 60.0, 0.0, 1.0), 0.0, 0.0, 1.0); }",
  });
  room.userData.onlySeen(); // also what is behind you now, or you could fly through it later
  const { overrideMaterial, background } = room;
  Object.assign(room, { overrideMaterial: measure, background: null });
  renderer.setRenderTarget(target);
  renderer.clear();
  renderer.render(room, above);
  const pixels = new Uint8Array(CELLS * CELLS * 4);
  renderer.readRenderTargetPixels(target, 0, 0, CELLS, CELLS, pixels);
  renderer.setRenderTarget(null);
  Object.assign(room, { overrideMaterial, background });
  target.dispose();
  measure.dispose();

  // The highest of a cell and those round it, so that a wing doesn't touch a wall either: first along the rows, then along the columns
  let high = Float32Array.from({ length: CELLS * CELLS }, (_, i) => (pixels[i * 4] / 255) * 60);
  for (const step of [1, CELLS])
    high = high.map((_, i) => {
      let top = 0;
      for (let k = -WING; k <= WING; k++) top = Math.max(top, high[i + k * step] ?? 0);
      return top;
    });
  return (x: number, z: number) => {
    const column = Math.floor(((x - MIDDLE.x) / SPAN + 0.5) * CELLS);
    const row = Math.floor((0.5 - (z - MIDDLE.z) / SPAN) * CELLS); // the picture's first row is its lower edge
    return Math.min(32, high[row * CELLS + column] || 0);
  };
}

/* ---------- things made of paper, and balloons ---------- */

/** A folded dart, 2.3 m long, nose to -z. */
function dart() {
  const nose = [0, 0, -1.3];
  const wing = (s: number) => [
    ...[nose, [s * 0.98, 0.16, 1], [s * 0.09, 0, 1]], // the wing
    ...[[0, 0.012, -1.05], [s * 0.52, 0.115, 0.15], [s * 0.075, 0.03, 0.15]], // the flap folded over it
    ...[nose, [s * 0.09, 0, 1], [0, -0.46, 0.92]], // half of the body under it
    ...[[s * 0.98, 0.16, 1], [s * 0.72, 0.118, 0.4], [s * 0.96, 0.36, 0.98]], // the tip, folded up
  ];
  const points = [...wing(1), ...wing(-1)];
  const shape = new T.BufferGeometry();
  shape.setAttribute("position", new T.Float32BufferAttribute(points.flat(), 3));
  shape.setAttribute("uv", new T.Float32BufferAttribute(points.flatMap(([x, y, z]) => [0.5 + x * 0.48 + y * 0.1, 0.5 - z * 0.38]), 2));
  shape.computeVertexNormals();
  return shape;
}

/** Paper from an exercise book, with a coloured band at the wing tips. */
function lined(color: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = PAPER;
  g.fillRect(0, 0, 512, 512);
  g.fillStyle = "#8fb0cf";
  for (let y = 14; y < 512; y += 26) g.fillRect(0, y, 512, 2);
  g.fillStyle = "#45506e";
  g.font = "italic 30px cursive";
  for (const [text, x, y] of [["3x + 5 = 20", 120, 440], ["x = 5", 300, 388], ["a² + b² = c²", 262, 466]] as const) g.fillText(text, x, y);
  g.fillStyle = color;
  g.fillRect(0, 0, 92, 512);
  g.fillRect(420, 0, 92, 512);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** 3.4 m across, with its knot and string. */
function balloon() {
  const side: T.Vector2[] = [];
  for (let i = 0; i <= 22; i++) {
    const a = (i / 22) * Math.PI;
    side.push(new T.Vector2(Math.sin(a) * 1.7 * (1 - 0.13 * (1 - Math.cos(a)) * 0.5), Math.cos(a) * (a > Math.PI / 2 ? 2.15 : 1.75)));
  }
  side.push(new T.Vector2(0.2, -2.36), new T.Vector2(0.02, -2.3), new T.Vector2(0.02, -6), new T.Vector2(0, -6));
  return new T.LatheGeometry(side.reverse(), 28);
}

function crumpled() {
  const ball = new T.IcosahedronGeometry(0.34, 1);
  const at = ball.getAttribute("position");
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const k = 0.86 + 0.24 * Math.abs(Math.sin(x * 37 + y * 53 + z * 71)); // the same for corners in the same place
    at.setXYZ(i, x * k, y * k, z * k);
  }
  ball.computeVertexNormals();
  return ball;
}

/** The line a plane leaves in the air. */
function ribbon(color: string) {
  const at = new Float32Array(TAIL * 6);
  const { r, g, b } = new T.Color(color).lerp(new T.Color("#fff8ea"), 0.55);
  const shade = new Float32Array(Array.from({ length: TAIL * 2 }, (_, i) => [r, g, b, 0.55 * (1 - Math.floor(i / 2) / (TAIL - 1)) ** 1.5]).flat());
  const shape = new T.BufferGeometry();
  const position = new T.BufferAttribute(at, 3).setUsage(T.DynamicDrawUsage);
  shape.setAttribute("position", position);
  shape.setAttribute("color", new T.BufferAttribute(shade, 4));
  shape.setIndex(Array.from({ length: TAIL - 1 }, (_, i) => [0, 1, 2, 2, 1, 3].map((k) => i * 2 + k)).flat());
  const mesh = new T.Mesh(shape, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide }));
  mesh.frustumCulled = false;
  let since = 1;
  let fresh = true;
  return {
    mesh,
    add(p: Plane, delta: number) {
      since += delta;
      if (since > 0.045) {
        since = 0;
        at.copyWithin(6, 0, at.length - 6);
      }
      const way = nose(p);
      const [x, y, z] = [p.x - way.x * 1.1, p.y - way.y * 1.1, p.z - way.z * 1.1];
      const [sx, sz] = [Math.cos(p.yaw) * 0.09, -Math.sin(p.yaw) * 0.09];
      at.set([x - sx, y, z - sz, x + sx, y, z + sz]);
      if (fresh) for (let i = 6; i < at.length; i += 6) at.copyWithin(i, 0, 6);
      fresh = false;
      position.needsUpdate = true;
    },
  };
}
