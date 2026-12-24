// How the basketball flies, bounces and goes through the hoop. No 3D in here, so it can be tested.
import type { Solid } from "./walk";

export type Ball = { x: number; y: number; z: number; vx: number; vy: number; vz: number };
export type Block = Solid & { y0: number; y1: number };

export const RADIUS = 0.12;
/** The ring in the yard: its middle, and how wide it is. */
export const HOOP = { x: 15.2, y: 2.7, z: -23.6, radius: 0.24 };
const TUBE = 0.022;
const BOARD: Block = { x0: 14.35, x1: 16.05, y0: 2.5, y1: 3.6, z0: -23.93, z1: -23.87 };

const G = 9.8;
const RISE = (57 * Math.PI) / 180; // every throw leaves at this angle
export const SOFT = 3.4; // the slowest and the fastest throw, metres a second
export const HARD = 10.4;

/** Moves the ball on. Says how hard it hit something, what, and whether it went through the hoop. */
export function fly(b: Ball, delta: number, blocks: Block[]) {
  const news = { hit: 0, ring: false, floor: false, scored: false };
  /** Pushes the ball `deep` metres out along a direction, and sends it back that way. */
  const bounce = (x: number, y: number, z: number, deep: number, spring: number) => {
    b.x += x * deep;
    b.y += y * deep;
    b.z += z * deep;
    const into = b.vx * x + b.vy * y + b.vz * z;
    if (into >= 0) return;
    news.hit = Math.max(news.hit, -into);
    const back = -into * (1 + (into > -0.5 ? 0 : spring)); // too slow to bounce: stay
    b.vx += x * back;
    b.vy += y * back;
    b.vz += z * back;
  };

  for (let left = delta; left > 1e-6; left -= 1 / 240) {
    const dt = Math.min(1 / 240, left);
    const before = b.y;
    b.vy -= G * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;

    const [dx, dz] = [b.x - HOOP.x, b.z - HOOP.z];
    const off = Math.hypot(dx, dz);
    if (before >= HOOP.y && b.y < HOOP.y && off < HOOP.radius) {
      news.scored = true;
      b.vx *= 0.25; // the net takes the speed out
      b.vz *= 0.25;
      b.vy *= 0.6;
    }
    if (off > 0.01 && Math.abs(b.y - HOOP.y) < 0.2 && off < 0.5) {
      const [x, y, z] = [dx - (dx / off) * HOOP.radius, b.y - HOOP.y, dz - (dz / off) * HOOP.radius]; // from the nearest bit of the ring
      const far = Math.hypot(x, y, z);
      if (far > 0 && far < RADIUS + TUBE) {
        news.ring = true;
        bounce(x / far, y / far, z / far, RADIUS + TUBE - far, 0.45);
      }
    }
    for (const s of [BOARD, ...blocks]) {
      if (b.x < s.x0 - RADIUS || b.x > s.x1 + RADIUS || b.z < s.z0 - RADIUS || b.z > s.z1 + RADIUS || b.y > s.y1 + RADIUS || b.y < s.y0 - RADIUS) continue;
      const [x, y, z] = [b.x - Math.min(s.x1, Math.max(s.x0, b.x)), b.y - Math.min(s.y1, Math.max(s.y0, b.y)), b.z - Math.min(s.z1, Math.max(s.z0, b.z))];
      const far = Math.hypot(x, y, z);
      if (far >= RADIUS) continue;
      if (far > 0) bounce(x / far, y / far, z / far, RADIUS - far, 0.6);
      else {
        // The middle is inside: leave by the nearest side
        const ways: [number, number][] = [[-1, b.x - s.x0], [1, s.x1 - b.x], [-2, b.z - s.z0], [2, s.z1 - b.z]];
        const [way, deep] = ways.sort((p, q) => p[1] - q[1])[0];
        bounce(Math.abs(way) === 1 ? way : 0, 0, Math.abs(way) === 2 ? way / 2 : 0, deep + RADIUS, 0.6);
      }
    }
    if (b.y < RADIUS) {
      news.floor = true;
      bounce(0, 1, 0, RADIUS - b.y, 0.74);
      const slow = Math.exp(-dt * (b.vy === 0 ? 0.9 : 6)); // it rolls for a while, and loses some speed each time it lands
      b.vx *= slow;
      b.vz *= slow;
    }
  }
  return news;
}

/** The speed of a throw that goes in from here, if there is one. */
export function perfect(from: { x: number; y: number; z: number }) {
  const far = Math.hypot(HOOP.x - from.x, HOOP.z - from.z);
  const drop = far * Math.tan(RISE) - (HOOP.y - from.y);
  if (drop <= 0) return;
  const speed = Math.sqrt((G * far * far) / (2 * Math.cos(RISE) ** 2 * drop));
  return speed >= SOFT && speed <= HARD ? speed : undefined;
}

/** Facing about the right way aims at the hoop, and nearly the right speed becomes the right one. */
export function helped(from: { x: number; y: number; z: number }, heading: number, speed: number) {
  const right = Math.atan2(HOOP.x - from.x, HOOP.z - from.z);
  const best = perfect(from);
  const off = Math.abs(Math.atan2(Math.sin(right - heading), Math.cos(right - heading)));
  if (!best || off > 0.8) return { heading, speed, sure: false };
  const sure = Math.abs(speed - best) < 0.07 * best + 0.2; // about a third of a second to let go
  return { heading: right, speed: sure ? best : speed, sure };
}

export const thrown = (from: { x: number; y: number; z: number }, heading: number, speed: number): Ball => ({
  x: from.x,
  y: from.y,
  z: from.z,
  vx: Math.sin(heading) * Math.cos(RISE) * speed,
  vy: Math.sin(RISE) * speed,
  vz: Math.cos(heading) * Math.cos(RISE) * speed,
});
