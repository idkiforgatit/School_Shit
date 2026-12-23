/** The rules of 2048 and Mines, without the pictures. */

/* ---------- 2048 ---------- */

export const SIDE = 4;
export type Tile = { id: number; n: number; x: number; y: number };
export type Way = readonly [x: number, y: number];
const WAYS: Way[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Pushes every tile that way. Two of the same become one, once per push. */
export function slide(tiles: Tile[], [dx, dy]: Way) {
  const done: Tile[] = [];
  const joined = new Set<number>();
  let points = 0;
  let moved = false;
  // The ones nearest the wall go first
  for (const tile of tiles.toSorted((a, b) => dx * (b.x - a.x) + dy * (b.y - a.y))) {
    let { n, x, y } = tile;
    for (;;) {
      const [nx, ny] = [x + dx, y + dy];
      if (Math.min(nx, ny) < 0 || Math.max(nx, ny) >= SIDE) break;
      const there = done.findIndex((t) => t.x === nx && t.y === ny);
      if (there >= 0 && (done[there].n !== n || joined.has(done[there].id))) break;
      [x, y, moved] = [nx, ny, true];
      if (there < 0) continue;
      done.splice(there, 1); // the moving one stays, so you see it slide in
      joined.add(tile.id);
      n *= 2;
      points += n;
      break;
    }
    done.push({ id: tile.id, n, x, y });
  }
  return { tiles: done, points, moved };
}

/** Puts a new 2, or sometimes a 4, on a free square. The chances are 0 to 1. */
export function drop(tiles: Tile[], where: number, which: number): Tile[] {
  const free = Array.from({ length: SIDE * SIDE }, (_, i) => ({ x: i % SIDE, y: Math.floor(i / SIDE) })).filter((s) => !tiles.some((t) => t.x === s.x && t.y === s.y));
  if (!free.length) return tiles;
  return [...tiles, { id: 1 + Math.max(0, ...tiles.map((t) => t.id)), n: which < 0.9 ? 2 : 4, ...free[Math.floor(where * free.length)] }];
}

export const isStuck = (tiles: Tile[]) => WAYS.every((way) => !slide(tiles, way).moved);

/* ---------- Mines ---------- */

/** Squares are counted row by row. */
export type Field = { wide: number; high: number };

export const around = (square: number, { wide, high }: Field) => {
  const [x, y] = [square % wide, Math.floor(square / wide)];
  return [-1, 0, 1]
    .flatMap((dy) => [-1, 0, 1].map((dx) => [x + dx, y + dy]))
    .filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < wide && ny < high && (nx !== x || ny !== y))
    .map(([nx, ny]) => ny * wide + nx);
};

/** Hides the mines after your first dig, never on it or right next to it. */
export function hide(field: Field, mines: number, first: number, luck: () => number): number[] {
  const free = Array.from({ length: field.wide * field.high }, (_, i) => i).filter((i) => i !== first && !around(first, field).includes(i));
  return Array.from({ length: mines }, () => free.splice(Math.floor(luck() * free.length), 1)[0]);
}

export const count = (square: number, field: Field, mines: number[]) => around(square, field).filter((i) => mines.includes(i)).length;

/** Every square that opens when you dig here: a square with no mines around it opens its neighbours too. */
export function dig(square: number, field: Field, mines: number[], opened: number[]): number[] {
  const open = new Set(opened);
  const line = [square];
  for (let next = line.pop(); next !== undefined; next = line.pop()) {
    if (open.has(next)) continue;
    open.add(next);
    if (!mines.includes(next) && count(next, field, mines) === 0) line.push(...around(next, field));
  }
  return [...open];
}
