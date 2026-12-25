// The basketball: carrying, aiming, throwing and counting. How it flies is in ball.ts.
import * as T from "three";
import { type Ball, type Block, fly, HARD, helped, HOOP, RADIUS, SOFT, thrown } from "./ball";
import { angleTo, drawn, type Person, seeded, type Vec3 } from "./kit";
import { edges, TALL, wallSolids } from "./plan";
import type { Near } from "./player";
import { later } from "./say";
import { sounds } from "./sounds";
import type { Stage } from "./stage";
import type { Solid, Spot2 } from "./walk";
import type { Walker } from "./walker";
import { strike } from "./piano-sound";

const DOTS = 18;
const SWEEP = 1.5; // seconds from the softest throw to the hardest
const START: Ball = { x: 16.55, y: RADIUS, z: -21, vx: 0, vy: 0, vz: 0 };
const KEEP = "recess:hoops"; // your best streak

export type Score = { streak: number; best: number };

export function createPlay(stage: Stage, solids: Solid[], you: Walker, body: Person, onScore: (score?: Score) => void) {
  const blocks: Block[] = [
    ...edges().map((s) => ({ ...s, y0: 0, y1: 99 })), // nobody gets it back from out there
    ...wallSolids().map((s) => ({ ...s, y0: 0, y1: TALL })),
    // ponytail: every piece of furniture counts as this high; give Solid a height if balls on tables start to matter
    ...solids.map((s) => ({ ...s, y0: 0, y1: 0.8 })),
  ];

  const skin = new T.MeshStandardMaterial({ ...leather(), roughness: 0.72 });
  const mesh = new T.Mesh(new T.SphereGeometry(RADIUS, 32, 20), skin);
  mesh.castShadow = true;
  const dots = new T.InstancedMesh(new T.SphereGeometry(0.035, 8, 6), new T.MeshBasicMaterial({ color: "#fff6e0", toneMapped: false }), DOTS);
  dots.visible = dots.frustumCulled = false;
  stage.room.add(mesh, dots);

  let ball: Ball = { ...START };
  let holding = false;
  let aiming = -1; // seconds since you started to aim
  let since = 9; // seconds since the throw
  let shot = false; // in the air, and not in yet
  let bounced = 0; // half turns of the dribble
  let streak = 0;
  let best = 0;
  try {
    best = Number(localStorage.getItem(KEEP)) || 0;
  } catch {
    // Storage is blocked: you start from nothing
  }
  const hand = body.group.getObjectByName("handR")!;
  const at = new T.Vector3();
  const spot = new T.Matrix4();
  const axis = new T.Vector3();
  const lying: Near = { label: later("Pick up"), at: [0, 0, 0], act: () => ((holding = true), (shot = false), (bounced = 0)) };
  const inHand: Near = {
    label: later("Throw"),
    at: [0, 0, 0], // `hint` puts it at the bottom of the screen
    hint: [later("hold to aim, let go when the dots turn yellow"), later("Hold to aim, let go when the dots turn yellow")],
  };

  /** The throw as it would be now. You throw where you look. */
  function plan() {
    const sweep = Math.abs(((aiming / SWEEP + 1) % 2) - 1); // up, and down again
    hand.getWorldPosition(at);
    const from = { x: at.x, y: at.y + 0.16, z: at.z };
    return { from, ...helped(from, stage.yaw + Math.PI, SOFT + (HARD - SOFT) * sweep) };
  }

  return {
    get holding() {
      return holding;
    },
    get aiming() {
      return aiming >= 0;
    },
    /** Your arm is up while you aim, and just after the throw. */
    get reaching() {
      return aiming >= 0 || since < 0.35;
    },
    /** Whether the camera should show the hoop with you. */
    get watching() {
      return Math.hypot(HOOP.x - you.at.x, HOOP.z - you.at.z) < 11 && (aiming >= 0 || (shot && since < 2.5));
    },
    near(): Near | undefined {
      if (holding) return inHand;
      if (you.busy || you.seat || ball.y > 1.2 || since < 0.5 || Math.hypot(ball.x - you.at.x, ball.z - you.at.z) > 1.1) return;
      lying.at = [ball.x, ball.y + 0.35, ball.z];
      return lying;
    },
    drop() {
      holding = false;
      aiming = -1;
      Object.assign(ball, { vx: 0, vy: 0, vz: 0 });
    },
    /** Press to aim, let go to throw. */
    aim(down: boolean) {
      if (down && holding) aiming = 0;
      if (down || aiming < 0) return;
      const { from, heading, speed } = plan();
      ball = thrown(from, heading, speed);
      holding = false;
      aiming = -1;
      since = 0;
      shot = true;
    },
    /** Call every frame, after people have moved. */
    tick(delta: number, people: Spot2[]) {
      since += delta;
      // It may have rolled where nobody gets it: once you have left it, it lies at the hoop again
      const left = (spot: Spot2) => Math.hypot(spot.x - you.at.x, spot.z - you.at.z) > 9;
      if (!holding && since > 45 && left(ball) && left(START)) ball = { ...START };
      dots.visible = aiming >= 0;
      if (aiming >= 0) {
        aiming += delta;
        const { from, heading, speed, sure } = plan();
        you.at.turn = angleTo(you.at.turn, heading, Math.min(1, delta * 8));
        stage.yaw = angleTo(stage.yaw, heading - Math.PI, Math.min(1, delta * 4));
        Object.assign(ball, from);
        // Where it would fly. The dots grow and turn yellow when it would go in
        dots.material.color.set(sure ? "#ffb52e" : "#fff6e0");
        const path = thrown(from, heading, speed);
        for (let i = 0; i < DOTS; i++) {
          const t = (i + 1) * 0.075;
          const size = sure ? 1.7 : 1;
          spot.makeScale(size, size, size).setPosition(path.x + path.vx * t, path.y + path.vy * t - 4.9 * t * t, path.z + path.vz * t);
          dots.setMatrixAt(i, spot);
        }
        dots.instanceMatrix.needsUpdate = true;
      } else if (holding) {
        const { x, z, turn, y } = you.at;
        const before = Math.floor(bounced);
        bounced += delta * 1.9;
        if (y === 0 && Math.floor(bounced) !== before && !stage.calm) sounds.bounce(2.6);
        const high = stage.calm || y > 0 ? 1 : Math.abs(Math.sin(bounced * Math.PI)) ** 0.8;
        const [ahead, side] = [0.3, 0.27];
        ball.x = x + Math.sin(turn) * ahead - Math.cos(turn) * side;
        ball.z = z + Math.cos(turn) * ahead + Math.sin(turn) * side;
        ball.y = y + RADIUS + high * 0.62;
        mesh.rotation.x += delta * 3;
      } else if (Math.hypot(ball.vx, ball.vz) > 0.03 || ball.y > RADIUS + 0.001 || people.some((p) => Math.hypot(p.x - ball.x, p.z - ball.z) < 0.5)) {
        // A foot against it is a kick
        if (since > 0.6 && ball.y < 0.6)
          for (const p of people) {
            const [x, z] = [ball.x - p.x, ball.z - p.z];
            const far = Math.hypot(x, z);
            if (far > 0.34 || far < 0.001) continue;
            Object.assign(ball, { x: p.x + (x / far) * 0.34, z: p.z + (z / far) * 0.34 });
            const pace = Math.max(2.4, Math.hypot(ball.vx, ball.vz));
            Object.assign(ball, { vx: (x / far) * pace, vy: Math.max(ball.vy, 1.2), vz: (z / far) * pace });
            sounds.bounce(2);
          }
        const news = fly(ball, delta, blocks);
        if (news.ring) sounds.ring();
        else if (news.hit > 0.7) sounds.bounce(news.hit);
        if (shot && news.scored) {
          shot = false;
          streak++;
          best = Math.max(best, streak);
          try {
            localStorage.setItem(KEEP, String(best));
          } catch {
            // Only for today, then
          }
          sounds.net();
          strike(Math.min(24, 5 + streak * 2))(); // one note higher each time
          onScore({ streak, best });
        } else if (shot && news.floor) {
          shot = false;
          streak = 0;
          onScore();
        }
        axis.set(ball.vz, 0, -ball.vx);
        const roll = axis.length();
        if (roll > 0.01) mesh.rotateOnWorldAxis(axis.divideScalar(roll), (roll / RADIUS) * delta * (ball.y < 0.2 ? 1 : 0.3));
      }
      mesh.position.set(ball.x, ball.y, ball.z);
    },
    hoop: [HOOP.x, HOOP.y + 1.3, HOOP.z] as Vec3, // above the board,
  };
}

/** Orange leather with its pebbles and the black seams between eight panels. The picture goes round the ball once. */
function leather() {
  const [w, h] = [1024, 512];
  const random = seeded(29);
  const line = (g: CanvasRenderingContext2D, width: number, color: string) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(0, h / 2);
    g.lineTo(w, h / 2);
    for (const x of [0, w / 2, w]) {
      g.moveTo(x, 0);
      g.lineTo(x, h);
    }
    for (const x of [w / 4, (w * 3) / 4]) {
      g.moveTo(x + w * 0.135, h / 2);
      g.ellipse(x, h / 2, w * 0.135, h * 0.36, 0, 0, Math.PI * 2);
    }
    g.stroke();
  };
  /** Rows of pebbles, fewer of them towards the poles where the picture is squeezed. */
  const pebbles = (g: CanvasRenderingContext2D, light: string, dark: string) => {
    for (let y = 4; y < h; y += 7) {
      const wide = Math.min(12, 1 / Math.max(0.08, Math.sin((y / h) * Math.PI)));
      for (let x = (y % 2) * 3.5 * wide; x < w; x += 7 * wide) {
        const [px, py] = [x + random() * 1.5, y + random() * 1.5];
        for (const [color, off] of [[dark, 0.9], [light, -0.4]] as const) {
          g.fillStyle = color;
          g.beginPath();
          g.ellipse(px, py + off, 2.3 * wide, 2.3, 0, 0, 7);
          g.fill();
        }
      }
    }
  };
  const map = drawn(w, h, (g) => {
    g.fillStyle = "#b9521f";
    g.fillRect(0, 0, w, h);
    pebbles(g, "#d06a30", "#8f3c14");
    line(g, 13, "#1d1310");
  });
  const high = drawn(w, h, (g) => {
    g.fillStyle = "#808080";
    g.fillRect(0, 0, w, h);
    pebbles(g, "#d0d0d0", "#606060");
    line(g, 15, "#000000");
  });
  high.colorSpace = T.NoColorSpace;
  return { map, bumpMap: high, bumpScale: 1.4 };
}
