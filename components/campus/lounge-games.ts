// The rules of the small games in the lounge: darts, table tennis and the board game on the rug. No 3D in here.

/** A number from 0 to 1 that is the same for everybody: `k` is the how-manieth one of this seed. */
export function chance(seed: number, k: number) {
  let n = (Math.imul(seed + 1, 73856093) ^ Math.imul(k + 1, 19349663)) >>> 0;
  n = Math.imul(n ^ (n >>> 15), 2246822519) >>> 0;
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}

/* ---------- darts: x to the right and y up from the middle, 100 is the edge of the picture (art/lounge_art.py) ---------- */

const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]; // clockwise from the top
export function points(x: number, y: number) {
  const far = Math.hypot(x, y);
  if (far <= 3.6) return 50;
  if (far <= 8) return 25;
  if (far > 78) return 0;
  const field = ORDER[(Math.round((Math.atan2(x, y) / Math.PI) * 10) + 20) % 20];
  return field * (far > 74 ? 2 : far > 45 && far <= 49 ? 3 : 1);
}
/** Where a dart goes that somebody only throws. It is meant for the 20. */
export const toss = (seed: number, k: number): [x: number, y: number] => [
  (chance(seed, k * 4) + chance(seed, k * 4 + 1) - 1) * 62, 22 + (chance(seed, k * 4 + 2) + chance(seed, k * 4 + 3) - 1) * 62,
];

/* ---------- table tennis ---------- */

export const STROKE = 0.62; // seconds from one bat to the other
export const TABLE = { y: 0.782, half: 1.42 };
const BOUNCE = 0.7; // how far across it touches the table
/** Which end hit the ball: 0 is where x is low. */
export const hitter = (serves: number, stroke: number) => (serves + stroke) % 2;
/** Puts the ball where it is `s` seconds after the serve, seen from the middle of the table. False once it is on the floor and gone. */
export function ballAt(s: number, serves: number, strokes: number, seed: number, at: { x: number; y: number; z: number }) {
  const stroke = Math.floor(s / STROKE);
  const last = stroke >= strokes; // nobody got the last one: it drops behind the table
  const u = s / STROKE - Math.min(stroke, strokes);
  if (u > 2.2) return false;
  const way = hitter(serves, Math.min(stroke, strokes - 1)) ? -1 : 1;
  const side = (k: number) => (chance(seed, k) - 0.5) * 1.1;
  if (last) {
    at.x = way * (TABLE.half + u * 0.9);
    at.z = side(strokes) + (side(strokes) - side(strokes - 1)) * u * 0.4;
    at.y = u < 1 ? 1.02 - u * u : 0.02 + 0.5 * (u - 1) * (2.2 - u);
    return true;
  }
  at.x = way * TABLE.half * (u * 2 - 1);
  at.z = side(stroke) + (side(stroke + 1) - side(stroke)) * u;
  const v = u < BOUNCE ? u / BOUNCE : (u - BOUNCE) / (1 - BOUNCE);
  at.y = u < BOUNCE ? 1.02 + (TABLE.y - 1.02) * v + 1.1 * v * (1 - v) : TABLE.y + (1.02 - TABLE.y) * v * (2 - v);
  return true;
}
/** What the score is after that: who hit last gets the point, and at 5 it starts again. */
export function score([a, b]: number[], serves: number, strokes: number): [number, number] {
  const [x, y] = a >= 5 || b >= 5 ? [0, 0] : [a, b];
  return hitter(serves, strokes - 1) ? [x, y + 1] : [x + 1, y];
}

/* ---------- the board game: 31 squares, round and round to the middle ---------- */

export const END = 30;
/** Every fifth square has a question on it. */
export const asks = (square: number) => square % 5 === 3;
const WAY = (() => {
  const way: [column: number, row: number][] = [];
  const line = (x: number, y: number, dx: number, dy: number, n: number) => Array.from({ length: n }, (_, i) => way.push([x + dx * i, y + dy * i]));
  line(0, 0, 1, 0, 7);
  line(6, 1, 0, 1, 6);
  line(5, 6, -1, 0, 6);
  line(0, 5, 0, -1, 4);
  line(1, 2, 1, 0, 4);
  line(4, 3, 0, 1, 2);
  line(3, 4, -1, 0, 2);
  return way;
})();
export const squareAt = (square: number) => WAY[Math.max(0, Math.min(END, square))];
/** Where the four figures are, in two numbers: only four go into a message (shared.ts). */
export const pack = (at: number[]) => [at[0] * 32 + at[1], at[2] * 32 + at[3]];
export const unpack = ([a = 0, b = 0]: number[]) => [a >> 5, a & 31, b >> 5, b & 31];
/** Moves a figure. When somebody has got to the end, all begin again first. */
export function move(at: number[], who: number, by: number) {
  const from = at.includes(END) ? [0, 0, 0, 0] : at;
  return from.map((square, i) => (i === who ? Math.max(0, Math.min(END, square + by)) : square));
}
