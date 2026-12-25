// The boss of the exam: a giant exam paper that came alive in front of the blackboard. Who hits it when, and what it asks, is up to world.ts.
import * as T from "three";
import { add, disposeTree, drawn, merge, seeded } from "./kit";
import { CLASS_X, HOUSE } from "./plan";
import { isHebrew, keepSums } from "./questions";
import { sounds } from "./sounds";
import type { Stage, View } from "./stage";
import { surfaced } from "./surface";
import type { Spot2 } from "./walk";

export type Exam = Awaited<ReturnType<typeof createExam>>;

const AT = { x: CLASS_X, z: HOUSE.z0 + 1.15 };
const [WIDE, HIGH, LEG] = [1.86, 2.42, 0.42]; // of the paper, and how far it is off the floor
const PX = { w: 1024, h: 1332 }; // of its picture
const FITS = 0.135; // how small a ball of the paper goes into the bin
const [ACROSS, DOWN] = [18, 26]; // squares of the sheet in front
const FOLDS = 14; // in an arm or a leg
const QUADS = 4 * FOLDS + 2 * 3 + 2 * 2; // with hands and feet
const BALLS = 9; // eight to throw, and the last is the paper itself
const INK = "#23262d";
const RED = "#cc2f2a";

const { clamp, lerp, smoothstep } = T.MathUtils;
/** 0, up to 1 halfway and back. */
const bump = (t: number, from: number, till: number) => Math.sin(Math.PI * clamp((t - from) / (till - from), 0, 1));
/** Swings out after a blow. */
const ring = (t: number) => (t < 0 ? 0 : Math.exp(-3.6 * t) * Math.sin(10 * t));
/** Back and forth between -1 and 1 with sharp turns. */
const fold = (x: number) => Math.abs(((x % 4) + 4) % 4 - 2) - 1;

type Act = "idle" | "hit" | "strike" | "gloat" | "crumple";
type Mood = "grumpy" | "hurt" | "laugh";

/** `font` as in createBuilding. */
export async function createExam(stage: Stage, font: string) {
  const { calm, room, renderer } = stage;
  const random = seeded(7);
  const all = new T.Group();
  all.position.set(AT.x, 0, AT.z);
  const bin = room.getObjectByName("class-bin")!; // by the blackboard (class-furniture.ts)
  const binAt = bin.getWorldPosition(new T.Vector3()).sub(all.position);

  /* ---------- what is on the paper ---------- */
  let question = "";
  let points = 100;
  let mood: Mood = "grumpy";
  let mark: "tick" | "cross" | "F" | undefined;
  let g!: CanvasRenderingContext2D;
  const picture = drawn(PX.w, PX.h, (canvas) => (g = canvas));

  /** One stroke of the red pen, through these points. */
  function pen(width: number, ...dots: number[]) {
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(dots[0], dots[1]);
    let i = 2;
    for (; i < dots.length - 2; i += 2) g.quadraticCurveTo(dots[i], dots[i + 1], (dots[i] + dots[i + 2]) / 2, (dots[i + 1] + dots[i + 3]) / 2);
    g.lineTo(dots[i], dots[i + 1]);
    g.stroke();
  }

  function face(x: number, y: number) {
    g.save();
    g.translate(x, y);
    for (const s of [-1, 1]) {
      if (mood === "hurt") pen(15, s * 118, -34, s * 66, -8, s * 66, -8, s * 118, 20);
      else {
        pen(19, s * 138, -62, s * 90, -44, s * 42, -18); // the brow
        if (mood === "laugh") pen(15, s * 116, 22, s * 84, -18, s * 54, 24);
        else {
          g.beginPath();
          g.ellipse(s * 82, 12, 17, 22, 0, 0, 7);
          g.fill();
        }
      }
    }
    if (mood === "grumpy") pen(16, -74, 98, -40, 66, 6, 64, 48, 68, 78, 104);
    else if (mood === "hurt") pen(15, -66, 84, -40, 62, -18, 88, 8, 100, 24, 74, 44, 62, 68, 88);
    else {
      g.beginPath();
      g.moveTo(-88, 52);
      g.quadraticCurveTo(0, 74, 88, 48);
      g.quadraticCurveTo(70, 132, 4, 134);
      g.quadraticCurveTo(-66, 132, -88, 52);
      g.fill();
      g.strokeStyle = "#f8f5ec";
      pen(13, -58, 76, 0, 88, 58, 73); // teeth
    }
    g.restore();
  }

  function paint() {
    const right = isHebrew(question); // Hebrew starts at the right, and so does its paper
    const flip = (x: number) => (right ? PX.w - x : x);
    g.fillStyle = "#f8f5ec";
    g.fillRect(0, 0, PX.w, PX.h);

    // As big as it goes in five lines, and the paper is ruled to fit
    const room = { x: 116, y: 296, w: 880, h: 424 };
    let size = 132;
    let lines: string[] = [];
    do {
      size -= 3;
      g.font = `700 ${size}px ${font}`;
      lines = [""];
      for (const word of question.split(/\s+/)) {
        const longer = `${lines.at(-1)} ${word}`.trim();
        if (g.measureText(longer).width > room.w && lines.at(-1)) lines.push(word);
        else lines[lines.length - 1] = longer;
      }
    } while (size > 40 && (lines.length * size * 1.16 > room.h || lines.some((line) => g.measureText(line).width > room.w)));
    const step = size * 1.16;
    // It was folded in four once
    for (const [x1, y1, dark, light] of [[1, 0, 505, 545], [0, 1, 850, 812]]) {
      for (const [from, color] of [[dark, "96 84 60"], [light, "255 255 255"]] as const) {
        const middle = (dark + light) / 2;
        const shade = g.createLinearGradient(x1 * middle, y1 * middle, x1 * (from * 2 - middle), y1 * (from * 2 - middle));
        shade.addColorStop(0, `rgb(${color} / 0.16)`);
        shade.addColorStop(1, `rgb(${color} / 0)`);
        g.fillStyle = shade;
        const near = Math.min(middle, from * 2 - middle);
        g.fillRect(x1 * near, y1 * near, x1 ? 40 : PX.w, y1 ? 40 : PX.h);
      }
    }
    g.lineWidth = 2.5;
    g.strokeStyle = "#a9c3da";
    for (let y = room.y + step; y < PX.h; y += step) g.strokeRect(-9, y, PX.w + 18, 0);
    g.strokeStyle = "#e39a94";
    g.strokeRect(flip(94), -9, 0, PX.h + 18);
    for (const y of [0.13, 0.5, 0.87]) {
      g.fillStyle = "#c9c4b6";
      g.beginPath();
      g.arc(flip(46), y * PX.h, 25, 0, 7);
      g.fill();
      g.fillStyle = "#26302e";
      g.beginPath();
      g.arc(flip(46) + 2, y * PX.h + 3, 22, 0, 7);
      g.fill();
    }
    g.fillStyle = INK;
    g.direction = right ? "rtl" : "ltr";
    g.textAlign = right ? "right" : "left";
    for (const [i, line] of lines.entries()) {
      g.fillText(right ? keepSums(line) : line, flip(room.x), room.y + step * (i + 0.86));
    }

    g.lineCap = g.lineJoin = "round";
    g.strokeStyle = g.fillStyle = RED;
    face(flip(455), 170);
    // The points it still has, circled twice
    g.direction = "ltr";
    g.textAlign = "center";
    g.font = `700 ${points > 99 ? 96 : 118}px ${font}`;
    g.fillText(String(Math.round(points)), flip(842), 212);
    for (const [turn, wide] of [[-0.12, 122], [0.07, 114]]) {
      g.lineWidth = 9;
      g.beginPath();
      g.ellipse(flip(842), 174, wide, wide * 0.72, turn, 0.3, 6.9);
      g.stroke();
    }
    if (mark === "tick") pen(58, 250, 560, 330, 610, 420, 740, 420, 740, 560, 500, 830, 320);
    else if (mark === "cross") {
      pen(56, 300, 340, 520, 520, 730, 730);
      pen(56, 740, 320, 520, 540, 280, 720);
    } else if (mark === "F") {
      pen(92, 400, 400, 385, 610, 390, 830);
      pen(92, 400, 400, 560, 390, 730, 375);
      pen(92, 390, 610, 520, 602, 640, 590);
    }
    picture.needsUpdate = true;
  }

  /* ---------- the paper: three sheets, and arms and legs out of folded strips. One mesh that is bent anew every frame ---------- */
  const sheets = [
    { across: ACROSS, down: DOWN, back: 0, turn: 0 },
    { across: 8, down: 12, back: 0.03, turn: 0.032 },
    { across: 8, down: 12, back: 0.05, turn: -0.04 },
  ];
  const spots: { u: number; v: number; back: number; turn: number }[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  for (const { across, down, back, turn } of sheets) {
    const first = spots.length;
    for (let j = 0; j <= down; j++)
      for (let i = 0; i <= across; i++) {
        const [u, v] = [i / across, j / down];
        spots.push({ u: u * 2 - 1, v, back, turn });
        uvs.push(u, back ? v * 0.3 : v); // of the ones behind you only see the edges, which nobody wrote on
        if (i === across || j === down) continue;
        const a = first + j * (across + 1) + i;
        index.push(a, a + 1, a + across + 2, a, a + across + 2, a + across + 1);
      }
  }
  for (let q = 0; q < QUADS; q++) {
    const a = spots.length + q * 4;
    index.push(a, a + 1, a + 2, a, a + 2, a + 3);
    uvs.push(...[0, 1, 2, 3].flatMap(() => [0.5, 0.004])); // blank
  }
  const shape = new T.BufferGeometry();
  const position = new T.BufferAttribute(new Float32Array((spots.length + QUADS * 4) * 3), 3).setUsage(T.DynamicDrawUsage);
  shape.setAttribute("position", position);
  shape.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  shape.setIndex(index);
  const paper = add(all, shape, new T.MeshStandardMaterial({ map: picture, emissiveMap: picture, emissive: "#ffffff", emissiveIntensity: 0.28, roughness: 0.9, side: T.DoubleSide }), [0, 0, 0]);
  paper.frustumCulled = false;

  /** How it holds itself: to the side, forwards, round itself, how flat and how high up; `crush` from 0, smooth, to 1, a ball. */
  const pose = { lean: 0, nod: 0, twist: 0, squash: 1, hop: 0, crush: 0, breath: 0, time: 0 };
  /** Where a spot on the paper is: `u` from -1 to 1 across, `v` from 0 to 1 up. */
  function bend(u: number, v: number, back = 0, turn = 0) {
    const { lean, nod, twist, squash, hop, breath, time } = pose;
    let x = (u * WIDE) / 2 + turn * (1 - v) * HIGH;
    let y = v * HIGH - (turn * u * WIDE) / 2;
    // The lower corners curl up and the upper ones hang over a bit, but only of the sheet in front
    const corner = back ? 0 : Math.max(0, Math.abs(u) + (1 - v) * 1.5 - 1.95);
    const ear = back ? 0 : Math.max(0, Math.abs(u) + v * 2 - 2.72);
    let z = -0.13 * u * u + 0.05 * breath * (1 - u * u) * Math.sin(Math.PI * v) + 0.045 * Math.sin(v * 5 + u * 1.5 - time * 1.6) * (1 - v) - back;
    z += (corner ** 1.5) * 0.75 + ear * 0.5;
    y += corner * corner * 0.8 - ear * 0.24;
    x -= Math.sign(u) * corner * corner * 0.7;
    const [c, s] = [Math.cos(twist * (0.35 + v * 0.65)), Math.sin(twist * (0.35 + v * 0.65))];
    [x, z] = [x * c + z * s, z * c - x * s];
    return new T.Vector3(x / Math.sqrt(squash) + lean * v * v, LEG * squash + hop + y * squash - (lean * lean + nod * nod) * 0.3 * v, z + nod * v * v);
  }

  let corner = 0; // of the strips, while they are written
  const quad = (...four: T.Vector3[]) => {
    for (const p of four) position.setXYZ(spots.length + corner++, p.x, p.y, p.z);
  };
  const FRONT = new T.Vector3(0, 0, 1);
  /** An arm or a leg from `a` to `b` by way of `by`. Returns which way its end goes, and which way is across it. */
  function strip(a: T.Vector3, by: T.Vector3, b: T.Vector3, wide: number) {
    const way = new T.Vector3();
    const across = new T.Vector3();
    let last: T.Vector3[] = [];
    for (let i = 0; i <= FOLDS; i++) {
      const s = i / FOLDS;
      const p = a.clone().multiplyScalar((1 - s) ** 2).addScaledVector(by, 2 * s * (1 - s)).addScaledVector(b, s * s);
      way.copy(by).sub(a).multiplyScalar(1 - s).addScaledVector(b, s).addScaledVector(by, -s).normalize();
      across.crossVectors(FRONT, way).normalize().multiplyScalar(0.84).addScaledVector(FRONT, 0.54).normalize();
      p.addScaledVector(across.clone().cross(way), (i % 2 ? 1 : -1) * 0.05);
      const next = [p.clone().addScaledVector(across, -wide / 2), p.addScaledVector(across, wide / 2)];
      if (i) quad(last[0], last[1], next[1], next[0]);
      last = next;
    }
    return { way, across };
  }
  /** A mitten with a thumb. */
  function hand(at: T.Vector3, { way, across }: { way: T.Vector3; across: T.Vector3 }, thumb: number) {
    const p = (long: number, side: number, out = 0) => at.clone().addScaledVector(way, long).addScaledVector(across, side).addScaledVector(FRONT, out);
    quad(p(-0.02, -0.06), p(-0.02, 0.06), p(0.1, 0.13), p(0.1, -0.13));
    quad(p(0.1, -0.13), p(0.1, 0.13), p(0.24, 0.07, 0.07), p(0.24, -0.07, 0.07));
    quad(p(0.02, thumb * 0.07), p(0.11, thumb * 0.12), p(0.17, thumb * 0.23, 0.05), p(0.1, thumb * 0.21, 0.05));
  }

  /* ---------- the clip on its head and its pen ---------- */
  const paintwork = surfaced();
  const clip = new T.Group();
  const side = new T.Shape([[-0.13, 0.2], [0.13, 0.2], [0.15, 0.17], [0.045, -0.2], [0.03, -0.2], [0.115, 0.165], [-0.115, 0.165], [-0.03, -0.2], [-0.045, -0.2], [-0.15, 0.17]].map(([z, y]) => new T.Vector2(z, y)));
  const body = new T.ExtrudeGeometry(side, { depth: 0.86, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }).rotateY(Math.PI / 2).translate(-0.43, 0, 0);
  add(clip, body, "gloss #2b3038", [0, 0, 0]);
  for (const s of [-1, 1]) {
    add(clip, new T.CylinderGeometry(0.024, 0.024, 0.88, 12).rotateZ(Math.PI / 2), "gloss #2b3038", [0, -0.2, s * 0.046]);
    const wire = new T.CatmullRomCurve3([[-0.2, -0.2, 0.05], [-0.16, 0, 0.115], [-0.13, 0.22, 0.19], [-0.17, 0.4, 0.25], [-0.1, 0.52, 0.285], [0.1, 0.52, 0.285], [0.17, 0.4, 0.25], [0.13, 0.22, 0.19], [0.16, 0, 0.115], [0.2, -0.2, 0.05]].map(([x, y, z]) => new T.Vector3(x, y, z * s)));
    add(clip, new T.TubeGeometry(wire, 48, 0.017, 8), "metal #d3d6da", [0, 0, 0]);
  }
  clip.children.forEach((part) => part.scale.multiplyScalar(0.85));
  merge(clip, paintwork);

  const redPen = new T.Group(); // you hold it at its middle, and it writes upwards
  const turned = (paint: string, ...profile: [number, number][]) => add(redPen, new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 24), paint, [0, 0, 0]);
  turned("gloss #c62a25", [0, -0.62], [0.05, -0.62], [0.066, -0.6], [0.068, -0.5]);
  turned("gloss #efe9dc", [0.068, -0.5], [0.07, -0.49], [0.07, 0.3], [0.068, 0.31]);
  turned("gloss #c62a25", [0.068, 0.31], [0.066, 0.33], [0.06, 0.42], [0.034, 0.56], [0.03, 0.57]);
  turned("rubber #8d1d1a", [0.026, 0.56], [0.024, 0.63], [0.012, 0.67], [0, 0.675]);
  merge(redPen, paintwork);
  all.add(clip, redPen);

  /* ---------- paper balls ---------- */
  const lump = new T.IcosahedronGeometry(1, 4);
  const at = new T.Vector3();
  for (let i = 0; i < lump.attributes.position.count; i++) {
    at.fromBufferAttribute(lump.attributes.position, i);
    at.multiplyScalar(0.84 + 0.08 * fold(at.x * 5.1 + at.y * 2.7) + 0.07 * fold(at.y * 5.7 - at.z * 3.3 + 1) + 0.07 * fold(at.z * 7.3 + at.x * 3.9));
    lump.attributes.position.setXYZ(i, at.x, at.y, at.z);
  }
  lump.computeVertexNormals();
  const balls = new T.InstancedMesh(lump, paper.material, BALLS);
  balls.castShadow = balls.receiveShadow = true;
  balls.frustumCulled = false;
  all.add(balls);
  const flights = Array.from({ length: BALLS }, () => ({ size: 0, from: new T.Vector3(), to: new T.Vector3(), start: 0, spin: 0 }));
  const place = new T.Object3D();
  const press = new T.Matrix4();
  /** `flat` below 1 is pressed down on the floor. */
  function put(i: number, x: number, y: number, z: number, size: number, spin: number, flat = 1) {
    place.rotation.set(spin, spin * 0.7, 0);
    place.updateMatrix();
    const wide = size / Math.sqrt(flat);
    place.matrix.premultiply(press.makeScale(wide, size * flat, wide)).setPosition(x, y, z);
    balls.setMatrixAt(i, place.matrix);
    balls.instanceMatrix.needsUpdate = true;
  }
  for (let i = 0; i < BALLS; i++) put(i, 0, -1, 0, 0, 0);

  /* ---------- what it does ---------- */
  let act: Act = "idle";
  let now = 0;
  let since = 0;
  let age = 0;
  let cues: [at: number, run: () => void][] = [];
  /** `then` is what happens at which second. What was still to come of the last thing happens now. */
  function begin(next: Act, ...then: typeof cues) {
    for (const [, run] of cues) run();
    [act, since, cues] = [next, now, then];
  }
  const show = (next: Mood, stamp?: typeof mark) => {
    [mood, mark] = [next, stamp];
    paint();
  };

  const hands = [new T.Vector3(-1.3, 1.5, 0.32), new T.Vector3(1.34, 1.62, 0.35), new T.Vector3(0.2, 1, 0)]; // the last is where the pen points
  const goals = hands.map((v) => v.clone());
  const UP = new T.Vector3(0, 1, 0);

  const view: View = stage.tall
    ? { x: AT.x, y: 1.4, z: AT.z, width: 2.4, height: 3.4, pitch: 0.25, yaw: 0, ease: 4 }
    : { x: AT.x, y: 1.93, z: AT.z, width: 3.4, height: 2.36, pitch: 0.12, yaw: 0, ease: 4 };
  const { y: eye, height: tall, width: across, pitch = 0 } = view;

  function tick(seconds: number, delta: number) {
    now = seconds;
    const t = seconds - since;
    while (cues.length && t >= cues[0][0]) cues.shift()![1]();
    const time = calm ? 0 : seconds;
    const move = calm ? 0 : 1;
    age += delta;
    const here = calm ? 1 : smoothstep(age, 0.1, 0.9); // it comes as a paper ball that unfolds, and then its hat drops on it
    Object.assign(pose, { time, lean: 0.06 * Math.sin(time * 0.9), nod: 0.03 * Math.sin(time * 0.7), twist: 0.09 * Math.sin(time * 0.55), squash: 1 + 0.012 * Math.sin(time * 1.8), hop: 0, crush: 1 - here, breath: Math.sin(time * 1.8) });
    const [free, holds, aim] = goals;
    free.set(-1.3, 1.5 + 0.06 * Math.sin(time * 1.8), 0.32);
    holds.set(1.34, 1.62 + 0.05 * Math.sin(time * 1.8 + 1), 0.35);
    aim.set(0.28, 1, 0.05);

    if (act === "hit") {
      const blow = t - 0.5;
      pose.nod += move * -0.75 * ring(blow);
      pose.twist += move * 0.5 * ring(blow - 0.08);
      pose.squash -= move * 0.1 * ring(blow);
      if (blow > 0 && blow < 0.7) {
        free.set(-1.3, 1.9, 0.1);
        holds.set(1.35, 1.8, 0.1);
        aim.set(0.8, 0.8, -0.2);
      }
    } else if (act === "strike") {
      const swing = smoothstep(t, 0.24, 0.44);
      if (t < 0.24) {
        holds.set(1.25, 2.1, -0.1);
        aim.set(0.7, 0.7, -0.5);
      } else if (t < 0.62) {
        holds.set(lerp(1.25, -0.1, swing), lerp(2.1, 1.7, swing), 0.95);
        aim.set(lerp(0.6, -0.8, swing), 0.25, 0.8);
      }
      pose.twist += move * (0.35 * bump(t, 0, 0.3) - 0.55 * bump(t, 0.24, 0.7));
      pose.nod += move * (0.3 * bump(t, 0.24, 0.7) - 0.16 * bump(t, 0.6, 1.2));
      pose.hop = move * 0.07 * Math.abs(Math.sin(t * 16)) * bump(t, 0.5, 1.2);
    } else if (act === "gloat") {
      if (t < 0.6) {
        holds.set(0.85, 1.75, 0.95);
        aim.set(-0.55, -0.05, -0.8);
        pose.nod += move * -0.12 * bump(t, 0.35, 0.6);
      } else {
        const beat = (t - 0.6) * 6.5;
        const step = Math.sin(beat / 2);
        pose.lean += move * 0.3 * step;
        pose.twist += move * 0.35 * Math.cos(beat / 2);
        pose.hop = move * 0.13 * Math.abs(Math.sin(beat / 2));
        pose.squash += move * 0.05 * Math.cos(beat);
        free.set(-1.2, 1.75 + move * 0.45 * step, 0.3);
        holds.set(1.25, 1.75 - move * 0.45 * step, 0.3);
        aim.set(0.35 + move * 0.4 * step, 1, 0);
      }
    } else if (act === "crumple") {
      const k = calm ? 9 : t;
      pose.crush = smoothstep(k, 0.3, 1.05);
      pose.lean += 0.12 * Math.sin(k * 38) * bump(k, 0, 0.6);
      pose.hop = 0.12 * bump(k, 0, 0.3);
      fall(k);
    }

    const quick = calm ? 1 : 1 - Math.exp(-delta * (act === "strike" ? 26 : 13));
    for (const [i, v] of hands.entries()) v.lerp(goals[i], quick);
    if (paper.visible) shapeUp();
    if (act !== "crumple") {
      clip.position.copy(bend(0, 1)).y += 0.05 + move * 2 * (1 - smoothstep(age, 0.7, 1));
      clip.rotation.set(Math.atan((2 * pose.nod) / HIGH), pose.twist, -Math.atan((2 * pose.lean) / HIGH), "YXZ");
      redPen.position.copy(hands[1]).y -= 2.5 * (1 - here);
      redPen.quaternion.setFromUnitVectors(UP, at.copy(hands[2]).normalize());
    }
    if (act === "hit" && !calm) for (const [i, f] of flights.entries()) if (f.size) fly(i, t);
  }

  /** Writes where every corner of the paper is now. */
  function shapeUp() {
    const middle = new T.Vector3(0, 1.45, 0.1);
    for (const [i, { u, v, back, turn }] of spots.entries()) {
      const p = bend(u, v, back, turn);
      position.setXYZ(i, p.x, p.y, p.z);
    }
    corner = 0;
    const { hop, lean, twist } = pose;
    const [free, holds] = hands;
    for (const [s, to] of [[-1, free], [1, holds]] as const) {
      const from = bend(s * 0.97, 0.52);
      const by = new T.Vector3((from.x + to.x) / 2 + s * 0.34, Math.min(from.y, to.y) - 0.24, (from.z + to.z) / 2 + 0.1);
      hand(to, strip(from, by, to, 0.2), s);
    }
    for (const s of [-1, 1]) {
      const foot = new T.Vector3(s * 0.52 + lean * 0.2, 0.03 + Math.max(0, hop * (1 + s * Math.sign(lean)) - 0.02), 0.12 + s * twist * 0.2);
      const from = bend(s * 0.5, 0.02);
      strip(from, new T.Vector3((from.x + foot.x) / 2 + s * 0.05, (from.y + foot.y) / 2, 0.16), foot, 0.2);
      const p = (x: number, y: number, z: number) => new T.Vector3(foot.x + x + s * z * 0.3, foot.y + y, foot.z + z);
      quad(p(-0.12, 0, -0.06), p(0.12, 0, -0.06), p(0.15, 0.02, 0.2), p(-0.15, 0.02, 0.2));
      quad(p(-0.15, 0.02, 0.2), p(0.15, 0.02, 0.2), p(0.1, 0.09, 0.34), p(-0.1, 0.09, 0.34));
    }
    if (pose.crush)
      for (let i = 0; i < position.count; i++) {
        const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
        const [a, b] = [x * 2.1, y * 1.9];
        at.set(fold(a + b * 0.6), fold(b - a * 0.4 + 0.5), fold(a * 0.7 + b * 1.2 + z)).setLength(0.24 + 0.1 * fold(a * 3 + b * 2));
        const k = smoothstep(pose.crush * 1.5 - 0.25 * (1 + fold(a * 0.7 - b * 0.5)), 0, 1);
        position.setXYZ(i, lerp(x, middle.x + at.x, k), lerp(y, middle.y + at.y, k), lerp(z, middle.z + at.z, k));
      }
    position.needsUpdate = true;
    shape.computeVertexNormals();
  }

  /** A thrown ball: up to the paper, and off it to the floor. */
  function fly(i: number, t: number) {
    const { from, to, start, size, spin } = flights[i];
    const k = (t - start) / 0.42;
    if (k < 0) return;
    if (k < 1) return put(i, lerp(from.x, to.x, k), lerp(from.y, to.y, k) + 0.5 * k * (1 - k), lerp(from.z, to.z, k), size, spin + k * 7);
    const s = t - start - 0.42;
    const floor = size * 0.85;
    const lands = Math.sqrt((2 * (to.y - floor)) / 9.8);
    const far = Math.min(s, lands) + 0.3 * smoothstep(s, lands, lands + 0.7);
    put(i, to.x + Math.sin(spin * 9) * 0.5 * far, Math.max(floor + 0.1 * bump(s, lands, lands + 0.3), to.y - 4.9 * s * s), to.z + 1.3 * far, size, spin + far * 6);
  }

  /** The end, after `t` seconds: the paper is a ball, squeezes itself until it fits the bin, hops there and jumps in. Clip and pen drop. */
  function fall(t: number) {
    paper.visible = t < 1.05;
    if (!paper.visible) {
      const part = (from: number, till: number) => clamp((t - from) / (till - from), 0, 1);
      const [drop, squeeze, way, leap] = [part(1.05, 1.45), part(1.75, 2.3), part(2.3, 2.96), part(3.16, 3.86)];
      const size = lerp(0.33, FITS, smoothstep(squeeze + 0.09 * Math.sin(squeeze * 4 * Math.PI), 0, 1));
      const [low, x, z] = [size * 0.9, binAt.x - 0.62, binAt.z + 0.75]; // where it takes off
      const over = Math.min(1, leap / 0.85); // above the bin before it goes down, or it would go through the rim
      const flat = 1 - 0.4 * bump(t, 2.96, 3.18) - 0.22 * bump(t, 1.45, 1.6) + 0.1 * Math.sin(squeeze * 6 * Math.PI) + 0.14 * bump(t, 3.16, 3.5);
      const high = drop < 1 ? lerp(1.45, low, drop * drop)
        : leap ? lerp(low, 0.18, leap) + 4 * 1.25 * leap * (1 - leap) + 0.2 * bump(t, 3.86, 4.16)
        : low * flat + 0.2 * bump(t, 1.45, 1.75) + 0.2 * Math.abs(Math.sin(way * 3 * Math.PI));
      put(BALLS - 1, lerp(lerp(0.55 * drop, x, way), binAt.x, over), high, lerp(lerp(lerp(0.1, 0.35, drop), z, way), binAt.z, over), size, Math.min(t, 1.45) * 5 + way * 4 + leap * 6, flat);
    }
    const wobble = 0.2 * ring(t - 3.86);
    bin.rotation.z = wobble;
    bin.position.y = 0.15 * Math.abs(Math.sin(wobble)); // on its edge
    const drop = smoothstep(t, 0.35, 0.95);
    clip.position.set(-0.75 * drop, Math.max(0.16, LEG + HIGH + 0.05 + 1.5 * drop - 4.4 * drop * drop), 0.62 * drop);
    clip.rotation.set(-1.45 * drop, 0.5 * drop, 5.9 * drop);
    redPen.position.lerpVectors(hands[1], at.set(1.15, 0.07, 0.8), drop * drop);
    redPen.rotation.set(0, 0.4 * drop, lerp(-0.28, -Math.PI / 2, drop));
    // From the big paper to a small ball and into the bin, over the heads of who fights it
    const near = smoothstep(t, 1.1, 2.3);
    Object.assign(view, { x: AT.x + 1.5 * near, y: lerp(eye, 0.7, near), width: lerp(across, 2.6, near), height: lerp(tall, 2.1, near), pitch: lerp(pitch, 0.62, near) });
  }

  paint();
  renderer.initTexture(picture);
  tick(0, 0);
  room.add(all);
  stage.prepare();

  return {
    /** What the camera sees during the fight. It changes by itself when the paper is beaten: `stage.look` once is enough. */
    view,
    /** Writes a question of up to about 140 letters on it, and the points it still has, 0 to 100. */
    ask(text: string, left: number) {
      begin("idle");
      [question, points] = [text, left];
      show("grumpy");
      sounds.crumple();
      const face = `700 60px ${font}`;
      if (!document.fonts.check(face, text)) void document.fonts.load(face, text).then(paint); // Hebrew letters come when they are first needed
    },
    /** Everybody at these spots throws a paper ball at it. It keeps `left` points. 1.6 s. */
    hit(from: Spot2[], left: number) {
      begin("hit",
        [0.5, () => {
          points = left;
          show("hurt", "tick");
          sounds.thump(0.6);
          sounds.crumple();
        }],
        [1.6, () => (act = "idle")],
      );
      sounds.whoosh();
      for (const [i, f] of flights.entries()) {
        const spot = from[i];
        f.size = spot && i < BALLS - 1 ? 0.085 : 0;
        put(i, 0, -1, 0, 0, 0);
        if (!f.size) continue;
        f.from.set(spot.x - AT.x, 1.45, spot.z - AT.z);
        f.to.copy(bend(random() * 1.2 - 0.6, 0.45 + random() * 0.4)).z += 0.08;
        f.start = 0.08 + i * 0.045;
        f.spin = random() * 6;
      }
    },
    /** A wrong answer: it swings its pen and laughs. 1.2 s. */
    strike() {
      begin("strike", [0.24, sounds.whoosh], [0.44, () => {
        show("laugh", "cross");
        sounds.wrong();
      }], [1.2, () => {
        act = "idle";
        show("grumpy");
      }]);
    },
    /** Beaten: it crumples and jumps into the bin. 5 s, then it stays there. */
    crumple() {
      begin("crumple", [0.3, sounds.crumple], [0.6, sounds.crumple], [0.9, () => {
        sounds.crumple();
        sounds.clang(0.5);
      }], [1.45, () => sounds.bounce(4)], [1.8, sounds.crumple], [2.05, sounds.crumple], ...[2.3, 2.52, 2.74, 2.96].map((at): [number, () => void] => [at, () => sounds.bounce(1.6)]), [3.16, sounds.whoosh], [3.86, () => {
        sounds.crumple();
        sounds.clang(0.8);
      }], [4.16, sounds.crumple]);
      show("hurt");
    },
    /** You lost: it gives itself an F and dances, until you ask something new. */
    gloat() {
      begin("gloat", [0.5, () => {
        show("laugh", "F");
        sounds.thump(0.2);
      }]);
    },
    /** Every frame. */
    tick,
    dispose() {
      all.removeFromParent();
      bin.rotation.z = bin.position.y = 0;
      disposeTree(all);
      balls.dispose();
    },
  };
}
