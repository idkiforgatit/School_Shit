// What can be on the whiteboard, and everything that can be worked out without drawing it.
// Items never change in place, so a list of them is also a step to undo to.

/** The board in its own units: everything below is measured in these. */
export const SHEET = { w: 1536, h: 960 };

export const INKS = { Black: "#26303d", Blue: "#2f62d9", Red: "#d8432f", Green: "#2f8f53", Purple: "#7a4fc4" };
/** For the highlighter and for sticky notes. */
export const MARKS = { Yellow: "#ffe066", Pink: "#ffb3c7", Green: "#b5e8a8", Blue: "#a9d8ff", Orange: "#ffc890" };

export const SHAPES = ["line", "box", "oval", "triangle"] as const;
const KINDS = ["pen", "marker", "arrow", ...SHAPES, "text", "note"] as const;
export type Kind = (typeof KINDS)[number];

export type Item = {
  id: string;
  kind: Kind;
  ink: string;
  /** 0 to 3. What it means depends on the kind: see below. */
  size: number;
  /** x, y, x, y… The line of a pen; both ends of an arrow or shape; the top left corner of a text or note. */
  points: number[];
  text?: string;
  /** The colour a text is highlighted in. */
  mark?: string;
};

export const SIZES = 4;
export const LINE = [6, 11, 20, 34];
const MARKER = [30, 46, 70, 100];
const TEXT = [46, 70, 110, 170];
const NOTE = [230, 310, 410, 540];
export const LEADING = 1.2;

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const widthOf = ({ kind, size }: Item) => (kind === "marker" ? MARKER : LINE)[size];
export const isWritten = ({ kind }: Item) => kind === "text" || kind === "note";
/** Has two ends you can pull. */
export const hasEnds = ({ kind }: Item) => kind === "arrow" || (SHAPES as readonly string[]).includes(kind);

/** How wide a text is at font size 1. Drawing has a canvas to ask; tests make one up. */
export type Wide = (text: string) => number;

/** Breaks lines like a browser does, so a text doesn't jump when you stop typing. */
function wrap(text: string, room: number, wide: Wide) {
  const [lines, right]: [string[], boolean[]] = [[], []];
  for (const paragraph of text.split("\n")) {
    const from = /^[^A-Za-z]*[\u0590-\u08ff]/.test(paragraph); // the whole paragraph goes by its first letter, also a line of it that begins with English
    let line = "";
    for (const word of paragraph.match(/[^ ]* */g) ?? []) {
      if (line && wide((line + word).trimEnd()) > room) {
        lines.push(line.trimEnd());
        line = "";
      }
      line += word;
      while (line.length > 1 && wide(line.trimEnd()) > room) {
        let fits = line.length - 1;
        while (fits > 1 && wide(line.slice(0, fits)) > room) fits--;
        lines.push(line.slice(0, fits));
        line = line.slice(fits);
      }
    }
    lines.push(line.trimEnd());
    while (right.length < lines.length) right.push(from);
  }
  return { lines, right };
}

/** Where the words of a text or note go: the font size, its lines, which of them start at the right, and the box they fill from `x`, `y`. */
export function layout({ kind, size, points: [x, y], text = "" }: Item, wide: Wide) {
  if (kind === "note") {
    const side = NOTE[size];
    const pad = side * 0.09;
    const room = side - pad * 2;
    let font = side * 0.17;
    let words = wrap(text, room / font, wide);
    // A long note gets smaller letters
    while (words.lines.length * font * LEADING > room && font > side * 0.05) {
      font *= 0.93;
      words = wrap(text, room / font, wide);
    }
    return { font, ...words, x: x + pad, y: y + pad, w: room, h: room, room };
  }
  const font = TEXT[size];
  const room = Math.max(font * 2, SHEET.w - x - 24);
  const { lines, right } = wrap(text, room / font, wide);
  return { font, lines, right, x, y, w: Math.max(...lines.map(wide)) * font, h: lines.length * font * LEADING, room };
}

/** Left, top, right and bottom. */
export function bounds(item: Item, wide: Wide): [number, number, number, number] {
  const { points, kind, size } = item;
  if (kind === "note") return [points[0], points[1], points[0] + NOTE[size], points[1] + NOTE[size]];
  if (kind === "text") {
    const { x, y, w, h } = layout(item, wide);
    return [x, y, x + w, y + h];
  }
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < points.length; i += 2) {
    x0 = Math.min(x0, points[i]);
    x1 = Math.max(x1, points[i]);
    y0 = Math.min(y0, points[i + 1]);
    y1 = Math.max(y1, points[i + 1]);
  }
  return [x0, y0, x1, y1];
}

/** The corners a shape is drawn through. */
export function corners({ kind, points: [ax, ay, bx, by] }: Item) {
  if (kind === "box") return [ax, ay, bx, ay, bx, by, ax, by, ax, ay];
  if (kind === "triangle") return [(ax + bx) / 2, ay, bx, by, ax, by, (ax + bx) / 2, ay];
  if (kind !== "oval") return [ax, ay, bx, by];
  return Array.from({ length: 33 }, (_, i) => (i * Math.PI) / 16).flatMap((a) => [
    (ax + bx) / 2 + (Math.cos(a) * (bx - ax)) / 2,
    (ay + by) / 2 + (Math.sin(a) * (by - ay)) / 2,
  ]);
}

function toLine(points: number[], x: number, y: number) {
  let least = Math.hypot(points[0] - x, points[1] - y);
  for (let i = 2; i < points.length; i += 2) {
    const [ax, ay, bx, by] = points.slice(i - 2, i + 2);
    const long = (bx - ax) ** 2 + (by - ay) ** 2;
    const k = long ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long)) : 0;
    least = Math.min(least, Math.hypot(ax + (bx - ax) * k - x, ay + (by - ay) * k - y));
  }
  return least;
}

const inside = ([x0, y0, x1, y1]: number[], x: number, y: number, reach: number) => x > x0 - reach && x < x1 + reach && y > y0 - reach && y < y1 + reach;

function touches(item: Item, x: number, y: number, reach: number, wide: Wide) {
  const near = reach + (isWritten(item) ? 0 : widthOf(item) / 2);
  if (!inside(bounds(item, wide), x, y, near)) return false;
  return isWritten(item) || toLine(hasEnds(item) ? corners(item) : item.points, x, y) < near;
}

/** The top item at a spot. Inside a shape counts too, if nothing else is there. */
export function find(items: Item[], x: number, y: number, reach: number, wide: Wide) {
  return items.findLast((item) => touches(item, x, y, reach, wide)) ?? items.findLast((item) => hasEnds(item) && item.kind !== "arrow" && inside(bounds(item, wide), x, y, 0));
}

/** Rubs a round spot out of the pen lines, and takes away whatever else it touches. */
export function rub(items: Item[], x: number, y: number, radius: number, wide: Wide) {
  if (!items.some((item) => touches(item, x, y, radius, wide))) return items;
  return items.flatMap((item) => {
    if (!touches(item, x, y, radius, wide)) return item;
    if (item.kind !== "pen" && item.kind !== "marker") return [];
    const near = radius + widthOf(item) / 2;
    const left: number[][] = [[]];
    const { points } = item;
    for (let i = 0; i < points.length; i += 2) {
      const [ax, ay] = points.slice(Math.max(0, i - 2));
      const [bx, by] = points.slice(i);
      // A quick line has few points: look between them too
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 12));
      for (let k = 1; k <= steps; k++) {
        const [px, py] = [ax + ((bx - ax) * k) / steps, ay + ((by - ay) * k) / steps];
        if (Math.hypot(px - x, py - y) < near) left.push([]);
        else left.at(-1)!.push(px, py);
      }
    }
    return left.filter((part) => part.length >= 4).map((part) => ({ ...item, id: newId(), points: part }));
  });
}

export const shift = (item: Item, dx: number, dy: number): Item => ({ ...item, points: item.points.map((n, i) => n + (i % 2 ? dy : dx)) });

/** With Shift held: arrows and lines go straight or at 45°, shapes get equal sides. */
export function straight(kind: Kind, ax: number, ay: number, bx: number, by: number): [number, number] {
  const [dx, dy] = [bx - ax, by - ay];
  if (kind === "arrow" || kind === "line") {
    const turn = (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI) / 4;
    const long = Math.hypot(dx, dy);
    return [ax + Math.cos(turn) * long, ay + Math.sin(turn) * long];
  }
  const side = Math.max(Math.abs(dx), Math.abs(dy));
  return [ax + (Math.sign(dx) || 1) * side, ay + (Math.sign(dy) || 1) * side];
}

/** Items from a saved text, which could be broken or from someone else. Whatever isn't right is left out. */
export function read(saved: string | null): Item[] {
  try {
    const found: unknown = JSON.parse(saved ?? "[]");
    return Array.isArray(found) ? found.filter(isItem).slice(-2000) : [];
  } catch {
    return [];
  }
}

/** One thing that is new, different (`item`) or gone (without), and how it was. */
export type Step = { id: string; was?: Item; item?: Item }[];
/** What the others did, or everything that is on it: then `all` says which board that is. The server forgets a board when it starts again or everybody has left, and the next one has another number.
 * ponytail: `fresh` is only for pages that were open before 2026-12-27, take it out some day */
export type News = { v: number; put: Item[]; off: string[]; all?: number; fresh?: boolean };

/** What has to happen to `from` to get `to`. */
export function compare(from: Item[], to: Item[]): Step {
  const [old, now] = [from, to].map((items) => new Map(items.map((item) => [item.id, item])));
  return [...from.filter((i) => now.get(i.id) !== i).map((was) => ({ id: was.id, was, item: now.get(was.id) })), ...to.filter((i) => !old.has(i.id)).map((item) => ({ id: item.id, item }))];
}
/** Whether nobody has changed it. What the others send back is rounded. */
export const sameItem = (a: Item | undefined, b: Item | undefined) => a === b || Boolean(a && b && [a, b].map((i) => JSON.stringify({ ...i, points: i.points.map(Math.round) })).every((text, _, [first]) => text === first));
/** What news change on your board, which is the one with the number `mine`. When the server has another one it has forgotten yours: what only you have stays, and you bring it back. */
export const changes = (items: Item[], { put, off, all }: News, mine: number): Step =>
  all ? compare(items, put).filter(({ item }) => item || all === mine) : [...put.map((item) => ({ id: item.id, item })), ...off.map((id) => ({ id }))];
/** Does that. What isn't there yet comes on top. */
export function apply(items: Item[], step: Step): Item[] {
  const next = new Map(items.map((item) => [item.id, item]));
  for (const { id, item } of step) if (item) next.set(id, item);
    else next.delete(id);
  return [...next.values()];
}

export const LONGEST = 3000; // numbers in a line: a longer one goes on as another
const isColor = (v: unknown) => typeof v === "string" && /^#[0-9a-f]{6}$/.test(v);

export function isItem(v: unknown): v is Item {
  if (typeof v !== "object" || v === null) return false;
  const { id, kind, ink, size, points, text, mark } = v as Record<string, unknown>;
  return (
    typeof id === "string" &&
    /^\w{1,24}$/.test(id) &&
    (KINDS as readonly unknown[]).includes(kind) &&
    isColor(ink) &&
    (mark === undefined || isColor(mark)) &&
    [0, 1, 2, 3].includes(size as number) &&
    Array.isArray(points) &&
    points.length >= (hasEnds(v as Item) ? 4 : 2) &&
    points.length <= LONGEST + 2 &&
    points.length % 2 === 0 &&
    points.every((n) => Number.isFinite(n) && Math.abs(n) < 1e4) &&
    (isWritten(v as Item) ? typeof text === "string" && text.length <= 2000 : text === undefined)
  );
}
