// The whiteboard on the wall: its canvas, and what a finger, pen or mouse does to it. The buttons are in panel.tsx.
import * as T from "three";
import { block, box, COLOR, drawn, group, merge, onPaper, rod, seeded, type Vec3 } from "../kit";
import { HOUSE } from "../plan";
import { spoken, t } from "../say";
import type { Stage, View } from "../stage";
import { apply, bounds, changes, compare, corners, find, hasEnds, INKS, isWritten, type Item, type Kind, layout, LEADING, LONGEST, MARKS, newId, type News, read, rub, sameItem, SHEET, shift, type Step, straight, type Wide, widthOf } from "./items";

/** Where the board hangs, in metres. */
export const BOARD = { x: 0.93, y: 1.53, z: HOUSE.z0 + 0.05, width: 2, height: 1.25 };
/** All of it. */
export const BOARD_VIEW: View = { x: BOARD.x, y: BOARD.y, z: BOARD.z, width: 2.2, height: 1.45, pitch: 0, yaw: 0, ease: 6 };
const SAVED = "recess:drawn";
const PAPER = "#fcfbf7";
const PICKED = INKS.Blue;

export type Tool = Kind | "move" | "rub";
export type Action = "undo" | "redo" | "clear" | "remove" | "copy" | "highlight" | "edit";
export type BoardState = {
  tool: Tool;
  /** The colour of pens and shapes, and the one of the highlighter and notes. */
  ink: string;
  mark: string;
  size: number;
  picked?: Item;
  /** The text or note that is being typed. */
  typing?: Item;
  empty: boolean;
  canUndo: boolean;
  canRedo: boolean;
};
export type Board = ReturnType<typeof createBoard>;

type Act =
  | { does: "draw"; item: Item }
  | { does: "rub"; x: number; y: number }
  | { does: "move"; item: Item; x: number; y: number }
  | { does: "pull"; item: Item; end: number }
  | { does: "pan"; x: number; y: number }
  | { does: "pinch"; apart: number; zoom: number; x: number; y: number };

export function createBoard(stage: Stage, wall: T.Object3D, font: string) {
  const { width, height } = BOARD;
  const frame = group(wall, [BOARD.x, BOARD.y, 0]);
  box(frame, [width + 0.1, height + 0.1, 0.04], COLOR.oak, [0, 0, 0.02], 0.012);
  box(frame, [width * 0.7, 0.025, 0.1], COLOR.oak, [0, -height / 2 - 0.05, 0.08], 0.006);
  for (const [i, ink] of Object.values(INKS).entries()) rod(frame, 0.012, 0.13, ink, [-0.55 + i * 0.17, -height / 2 - 0.028, 0.09], 0.012, 6).rotation.z = Math.PI / 2;
  box(frame, [0.16, 0.05, 0.06], COLOR.teal, [0.45, -height / 2 - 0.014, 0.085], 0.01);
  // A note that somebody stuck to it with two magnets, below where people draw
  const note = group(frame, [-width / 2 + 0.03, height / 2 + 0.02, 0.052]);
  note.rotation.z = 0.05;
  block(note, [0.19, 0.13, 0.001], "paper #ead992", [0, 0, 0]);
  for (const y of [0.034, 0.012, -0.01]) block(note, [0.13 - y, 0.005, 0.001], "paper #4a5574", [-0.01, y, 0.001]);
  for (const [x, color] of [[-0.075, COLOR.teal], [0.075, "#a8503a"]] as const) rod(note, 0.014, 0.012, `gloss ${color}`, [x, 0.045, 0.006], 0.014, 14).rotation.x = Math.PI / 2;
  merge(frame);

  let g!: CanvasRenderingContext2D;
  const texture = drawn(SHEET.w, SHEET.h, (context) => {
    g = context;
  });
  const sheet = new T.Mesh(new T.PlaneGeometry(width, height), new T.MeshStandardMaterial({ map: texture, color: new T.Color(1.3, 1.3, 1.27), roughness: 0.35 }));
  sheet.position.z = 0.05;
  sheet.receiveShadow = true;
  frame.add(sheet);
  const used = usedBoard();

  const wide: Wide = (text) => {
    g.font = `600 100px ${font}`;
    return g.measureText(text).width / 100;
  };

  /* ---------- drawing ---------- */

  function path(points: number[], round = false) {
    g.beginPath();
    g.moveTo(points[0], points[1]);
    if (round)
      for (let i = 2; i < points.length - 2; i += 2) g.quadraticCurveTo(points[i], points[i + 1], (points[i] + points[i + 2]) / 2, (points[i + 1] + points[i + 3]) / 2);
    else for (let i = 2; i < points.length - 2; i += 2) g.lineTo(points[i], points[i + 1]);
    g.lineTo(points.at(-2)!, points.at(-1)!);
    g.stroke();
  }

  function words(item: Item) {
    const { font: size, lines, right: sides, x, y, w } = layout(item, wide);
    const note = item.kind === "note";
    g.font = `600 ${size}px ${font}`;
    const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = g.measureText("x");
    const base = (size * LEADING - up - down) / 2 + up; // the same line as in a textarea
    for (const [i, line] of lines.entries()) {
      const top = y + i * size * LEADING;
      // Hebrew and Arabic start at the right
      const right = sides[i];
      const long = wide(line) * size;
      const left = right ? x + w - long : x;
      if (item.mark && line) {
        g.fillStyle = item.mark;
        g.beginPath();
        g.roundRect(left - size * 0.16, top + size * 0.1, long + size * 0.32, size * 1.04, size * 0.16);
        g.fill();
      }
      if (item === state.typing) continue; // the textarea shows the letters
      g.fillStyle = note ? INKS.Black : item.ink;
      g.direction = right ? "rtl" : "ltr";
      g.textAlign = right ? "right" : "left";
      g.font = `600 ${size}px ${font}`;
      g.fillText(line, right ? left + long : left, top + base);
    }
  }

  function draw(item: Item) {
    const { kind, points, ink } = item;
    if (kind === "note") {
      const [x0, y0, x1] = bounds(item, wide);
      g.save();
      g.shadowColor = "rgb(38 48 61 / 0.28)";
      g.shadowBlur = 16;
      g.shadowOffsetY = 7;
      g.fillStyle = ink;
      g.beginPath();
      g.roundRect(x0, y0, x1 - x0, x1 - x0, 8);
      g.fill();
      g.restore();
    }
    if (isWritten(item)) return words(item);
    g.save();
    g.strokeStyle = ink;
    g.lineWidth = widthOf(item);
    g.lineCap = g.lineJoin = "round";
    if (kind === "marker") g.globalCompositeOperation = "multiply"; // what is under it stays readable
    path(hasEnds(item) ? corners(item) : points, kind === "pen" || kind === "marker");
    if (kind === "arrow") {
      const [ax, ay, bx, by] = points;
      const turn = Math.atan2(by - ay, bx - ax);
      const long = Math.min(22 + widthOf(item) * 2.2, Math.hypot(bx - ax, by - ay) * 0.6);
      const tip = [-1, 1].map((s) => [bx - Math.cos(turn + s * 0.55) * long, by - Math.sin(turn + s * 0.55) * long]);
      path([...tip[0], bx, by, ...tip[1]]);
    }
    g.restore();
  }

  function redraw() {
    g.drawImage(used, 0, 0);
    if (!items.length) {
      g.fillStyle = INKS.Blue;
      g.font = `600 130px ${font}`;
      g.direction = spoken() === "he" ? "rtl" : "ltr";
      g.textAlign = "center";
      g.fillText(t("draw on me!"), SHEET.w / 2, SHEET.h / 2 + 40);
    }
    // ponytail: draws everything again on each move; keep the finished part in a second canvas if a full board lags
    for (const item of items) draw(item);
    const { picked, typing } = state;
    if (picked && !typing) {
      g.save();
      g.strokeStyle = PICKED;
      g.lineWidth = 4;
      if (hasEnds(picked)) {
        g.fillStyle = PAPER;
        for (const end of [0, 2]) {
          g.beginPath();
          g.arc(picked.points[end], picked.points[end + 1], 15, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        }
      } else {
        const [x0, y0, x1, y1] = bounds(picked, wide);
        const pad = 16 + (isWritten(picked) ? 0 : widthOf(picked) / 2);
        g.setLineDash([14, 10]);
        g.beginPath();
        g.roundRect(x0 - pad, y0 - pad, x1 - x0 + pad * 2, y1 - y0 + pad * 2, 14);
        g.stroke();
      }
      g.restore();
    }
    texture.needsUpdate = true;
    share();
  }

  /** Writes its own words again, in the language that is on. Hebrew letters come when they are first needed. */
  function say() {
    const face = `600 100px ${font}`;
    const text = t("draw on me!") + items.map((item) => item.text ?? "").join("");
    if (!document.fonts.check(face, text)) void document.fonts.load(face, text).then(redraw, () => {});
    redraw();
  }

  /* ---------- what is on it ---------- */

  let items: Item[] = [];
  let past: Step[] = []; // only what you did: undo leaves alone what the others drew meanwhile
  let future: Step[] = [];
  let state: BoardState = { tool: "pen", ink: INKS.Black, mark: MARKS.Yellow, size: 1, empty: !items.length, canUndo: false, canRedo: false };
  let tell: (state: BoardState) => void = () => {};

  function set(change: Partial<BoardState> = {}) {
    state = { ...state, ...change, empty: !items.length, canUndo: past.length > 0, canRedo: future.length > 0 };
    redraw();
    tell(state);
  }
  /** Ends a step that started from `before`, which undo goes back to. */
  function commit(before: Item[], change?: Partial<BoardState>) {
    const step = compare(before, items);
    if (step.length) {
      past = [...past.slice(-99), step];
      future = [];
      save();
    }
    set(change);
  }

  /* ---------- the others in the room ---------- */

  let line: { room: string; draw: (id: string, item?: Item) => void } | undefined;
  const told = new Map<string, { item: Item; long: number }>(); // what they know
  let number = 0; // which board of this room yours is, see News
  let telling: ReturnType<typeof setTimeout> | undefined;
  let next = 0; // when they can hear more
  /** Tells them what is new, also while you still draw it: the longer a line gets, the less often, or voices would have to wait for it. */
  function share() {
    if (!line || telling) return;
    telling = setTimeout(() => {
      telling = undefined;
      let much = 0;
      const gone = new Set(told.keys());
      for (const item of items) {
        gone.delete(item.id);
        const { length } = item.points;
        const known = told.get(item.id);
        if (known?.item === item && known.long === length) continue;
        told.set(item.id, { item, long: length });
        line?.draw(item.id, { ...item, points: item.points.map(Math.round) });
        much += length * 5 + (item.text?.length ?? 0);
      }
      for (const id of gone) {
        told.delete(id);
        line?.draw(id);
      }
      next = performance.now() + Math.max(80, much / 12);
    }, Math.max(0, next - performance.now()));
  }
  const know = () => {
    told.clear();
    for (const item of items) told.set(item.id, { item, long: item.points.length });
  };

  /** Keeps the board of the last room on this device: the server forgets it when everybody has left. */
  function save() {
    try {
      localStorage.setItem(SAVED, JSON.stringify({ room: line?.room, number, items }));
    } catch {} // storage full or blocked: it stays until the page closes
  }
  const swap = (next: Item) => void (items = items.map((item) => (item.id === next.id ? next : item)));

  function edit(item: Item) {
    before = items;
    if (!items.some(({ id }) => id === item.id)) items = [...items, item];
    set({ typing: item, picked: undefined });
  }
  /** Stops typing. Without letters it goes away. */
  function finish() {
    if (!state.typing) return;
    const { id, text } = state.typing;
    if (!text?.trim()) items = items.filter((item) => item.id !== id);
    // Opened and closed without a change is not a step
    const same = before.length === items.length && before.every((item, i) => JSON.stringify(item) === JSON.stringify(items[i]));
    if (same) items = before;
    commit(before, { typing: undefined });
  }

  /* ---------- fingers ---------- */

  let act: Act | undefined;
  let before = items; // the items when this step began
  let zoom = { x: 0, y: 0, k: 1 }; // the middle of what you see, in metres from the middle of the board
  const fingers = new Map<number, { x: number; y: number }>();
  let again = false; // this tap is on what was already picked
  let spent = false; // this tap does no more: it ended the typing, or was half of a pinch

  function spot(clientX: number, clientY: number): [number, number] {
    const { origin, direction } = stage.ray(clientX, clientY);
    const k = (BOARD.z - origin.z) / direction.z;
    return [((origin.x + direction.x * k - BOARD.x) / width + 0.5) * SHEET.w, (0.5 - (origin.y + direction.y * k - BOARD.y) / height) * SHEET.h];
  }
  const place = (x: number, y: number): Vec3 => [BOARD.x + (x / SHEET.w - 0.5) * width, BOARD.y + (0.5 - y / SHEET.h) * height, BOARD.z];
  /** How many units of the board one pixel is. */
  function perPixel() {
    const [a, b] = [stage.project(place(0, 0)), stage.project(place(100, 0))];
    return 100 / (b.x - a.x || 1);
  }
  /** Zooms to `k` so that board spot (x, y) stays under a client pixel. */
  function zoomTo(k: number, x: number, y: number, clientX: number, clientY: number) {
    const next = Math.max(1, Math.min(6, k));
    const [ux, uy] = spot(clientX, clientY);
    const [cx, cy] = [(zoom.x / width + 0.5) * SHEET.w, (0.5 - zoom.y / height) * SHEET.h];
    const shrink = zoom.k / next;
    look(x - (ux - cx) * shrink, y - (uy - cy) * shrink, next);
  }
  function look(x: number, y: number, k: number) {
    const free = (1 - 1 / k) / 2;
    const clamp = (n: number) => Math.max(-free, Math.min(free, n));
    zoom = { x: clamp(x / SHEET.w - 0.5) * width, y: clamp(0.5 - y / SHEET.h) * height, k };
  }

  const start: Record<string, (x: number, y: number) => Act | undefined> = {
    rub(x, y) {
      items = rub(items, x, y, 34, wide);
      return { does: "rub", x, y };
    },
    move(x, y) {
      const reach = 14 * perPixel();
      const { picked } = state;
      const end = picked && hasEnds(picked) ? [0, 2].find((i) => Math.hypot(picked.points[i] - x, picked.points[i + 1] - y) < reach * 1.6) : undefined;
      if (picked && end !== undefined) return { does: "pull", item: picked, end };
      const item = find(items, x, y, reach, wide);
      again = Boolean(item) && item === picked;
      if (item !== picked) set({ picked: item });
      return item ? { does: "move", item, x, y } : { does: "pan", x, y };
    },
  };

  const board = {
    say,
    /** From now on it is the board of this room, and the others there see what you draw. */
    connect(to: NonNullable<typeof line>) {
      const same = line?.room === to.room;
      line = to;
      if (same) return;
      [items, number] = [[], 0];
      [past, future] = [[], []];
      try {
        const kept = JSON.parse(localStorage.getItem(SAVED) ?? "{}");
        if (kept.room === to.room) [items, number] = [read(JSON.stringify(kept.items)), kept.number ?? 0];
      } catch {} // no storage: it starts empty
      know();
      set({ picked: undefined, typing: undefined });
      say();
    },
    /** What the others drew, or all that is on it when you come in. */
    hear(news: News) {
      const busy = state.typing?.id ?? (act && "item" in act ? act.item.id : undefined); // what you have in hand is yours until you let go
      const all = changes(items, news, number);
      const step = all.filter(({ id }) => id !== busy);
      if (busy && step.length < all.length) told.delete(busy); // they have another one now: they hear of yours when you let go
      if (news.all && news.all !== number) {
        number = news.all;
        told.clear(); // so `share` tells them what they don't have
      }
      items = apply(items, step);
      before = apply(before, step);
      for (const { id, item } of step)
        if (item) told.set(id, { item, long: item.points.length });
        else told.delete(id);
      const { picked } = state;
      set({ picked: picked && items.find(({ id }) => id === picked.id) });
      if (news.put.some(isWritten)) say(); // it may need letters that aren't here yet
      save();
    },
    /** Hears about every change; the last one who asks. Returns how to stop. */
    watch(listener: (state: BoardState) => void) {
      tell = listener;
      listener(state);
      say();
      return () => {
        if (tell === listener) tell = () => {};
      };
    },
    /** What the camera shows while you use the board. */
    view: (): View => ({ ...BOARD_VIEW, x: BOARD_VIEW.x + zoom.x, y: BOARD_VIEW.y + zoom.y, width: BOARD_VIEW.width / zoom.k, height: BOARD_VIEW.height / zoom.k, ease: act?.does === "pinch" || act?.does === "pan" ? 40 : zoom.k > 1 ? 14 : 6 }),
    /** Where the words of a text are on the screen, for the textarea on top: its corner in pixels, and pixels per unit. */
    lines(item: Item) {
      const words = layout(item, wide);
      const { x, y } = stage.project(place(words.x, words.y));
      return { ...words, left: x, top: y, scale: 1 / perPixel() };
    },

    /** Picks a tool, colour or size. With something picked, a colour or size is for that. */
    choose({ tool, ink, size }: { tool?: Tool; ink?: string; size?: number }) {
      if (state.typing && tool) finish();
      const target = state.typing ?? state.picked;
      const lit = Object.values(MARKS).includes(ink ?? "");
      const change: Partial<BoardState> = { ...(tool && { tool, picked: undefined }), ...(ink && (lit ? { mark: ink } : { ink })), ...(size !== undefined && { size }) };
      if (tool || !target) return set(change);
      const next = { ...target, ink: ink ?? target.ink, size: size ?? target.size };
      const was = items;
      swap(next);
      if (state.typing) set({ ...change, typing: next });
      else commit(was, { ...change, picked: next });
    },

    down(id: number, clientX: number, clientY: number) {
      spent = Boolean(state.typing);
      finish();
      fingers.set(id, { x: clientX, y: clientY });
      const { tool, size, ink, mark } = state;
      const [x, y] = spot(clientX, clientY);
      if (fingers.size === 2) {
        // Two fingers zoom, so what the first one began doesn't count
        spent = true;
        if (act) items = before;
        const [a, b] = [...fingers.values()];
        const [mx, my] = spot((a.x + b.x) / 2, (a.y + b.y) / 2);
        act = { does: "pinch", apart: Math.hypot(a.x - b.x, a.y - b.y), zoom: zoom.k, x: mx, y: my };
        return set({ picked: undefined });
      }
      if (fingers.size > 2) return;
      before = items;
      if (tool === "text" || tool === "note") return; // see tap()
      if (tool === "move" || tool === "rub") act = start[tool](x, y);
      else {
        const item: Item = { id: newId(), kind: tool, ink: tool === "marker" ? mark : ink, size, points: [x, y] };
        if (hasEnds(item)) item.points.push(x, y);
        act = { does: "draw", item };
        items = [...items, item];
      }
      redraw();
    },

    drag(id: number, clientX: number, clientY: number, even: boolean) {
      const finger = fingers.get(id);
      if (!finger) return;
      fingers.set(id, { x: clientX, y: clientY });
      if (!act) return;
      if (act.does === "pinch") {
        const [a, b] = [...fingers.values()];
        if (b) zoomTo((act.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / act.apart, act.x, act.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
        return;
      }
      const [x, y] = spot(clientX, clientY);
      if (act.does === "pan") {
        const [cx, cy] = [(zoom.x / width + 0.5) * SHEET.w, (0.5 - zoom.y / height) * SHEET.h];
        look(cx - (x - act.x), cy - (y - act.y), zoom.k);
      } else if (act.does === "rub") {
        const steps = Math.ceil(Math.hypot(x - act.x, y - act.y) / 25);
        for (let i = 1; i <= steps; i++) items = rub(items, act.x + ((x - act.x) * i) / steps, act.y + ((y - act.y) * i) / steps, 34, wide);
        act = { does: "rub", x, y };
        redraw();
      } else if (act.does === "move") {
        const next = shift(act.item, x - act.x, y - act.y);
        swap(next);
        state = { ...state, picked: next };
        redraw();
      } else if (act.does === "pull" || hasEnds(act.item)) {
        const end = act.does === "pull" ? act.end : 2;
        const points = [...act.item.points];
        const [ox, oy] = points.slice(2 - end);
        [points[end], points[end + 1]] = even ? straight(act.item.kind, ox, oy, x, y) : [x, y];
        const next = { ...act.item, points };
        swap(next);
        if (act.does === "pull") state = { ...state, picked: next };
        redraw();
      } else {
        if (act.item.points.length >= LONGEST) {
          act = { does: "draw", item: { ...act.item, id: newId(), points: act.item.points.slice(-2) } };
          items = [...items, act.item];
        }
        const { points } = act.item;
        if (Math.hypot(x - points.at(-2)!, y - points.at(-1)!) < 3) return;
        points.push(x, y); // the one item that changes in place: nobody else has it yet
        if (act.item.kind === "marker") return redraw();
        g.strokeStyle = act.item.ink;
        g.lineWidth = widthOf(act.item);
        g.lineCap = "round";
        path(points.slice(-4));
        texture.needsUpdate = true;
        share();
      }
    },

    up(id: number) {
      if (!fingers.delete(id) || !act) return;
      const { does } = act;
      if (does === "pinch") {
        if (!fingers.size) act = undefined;
        return;
      }
      if (does === "draw") {
        const { id: drawnId, kind } = act.item;
        const item = items.find((i) => i.id === drawnId)!;
        const [x0, y0, x1, y1] = bounds(item, wide);
        const small = Math.max(x1 - x0, y1 - y0) < 8 * perPixel();
        const beside = x1 < 0 || y1 < 0 || x0 > SHEET.w || y0 > SHEET.h;
        if (beside || (small && kind !== "pen")) items = before; // not on the board, or a tap and not a line
        const under = small && kind === "marker" && find(items.filter((i) => i.kind === "text"), x0, y0, 10 * perPixel(), wide);
        if (under) swap({ ...under, mark: under.mark === state.mark ? undefined : state.mark });
      }
      act = undefined;
      commit(before);
    },

    /** A click or tap that wasn't a drag. Typing has to start here, or a phone won't show its keyboard. */
    tap(clientX: number, clientY: number) {
      if (spent) return;
      const { tool, picked, ink, mark, size } = state;
      const [x, y] = spot(clientX, clientY);
      if (tool === "move" && again && picked && isWritten(picked)) return edit(picked);
      if (tool !== "text" && tool !== "note") return;
      const under = find(items, x, y, 6 * perPixel(), wide);
      if (under && isWritten(under)) return edit(under);
      const item: Item = { id: newId(), kind: tool, ink: tool === "note" ? mark : ink, size, points: [x, y], text: "" };
      const [x0, y0, x1, y1] = bounds(item, wide);
      const least = tool === "note" ? x1 - x0 : 360; // room to write
      const [left, top] = tool === "note" ? [x - least / 2, y - least / 2] : [x, y - (y1 - y0) / 2];
      edit({ ...item, points: [Math.max(16, Math.min(SHEET.w - least - 16, left)), Math.max(16, Math.min(SHEET.h - (y1 - y0) - 16, top))] });
    },
    wheel(clientX: number, clientY: number, by: number) {
      const [x, y] = spot(clientX, clientY);
      zoomTo(zoom.k * Math.exp(-by * 0.0015), x, y, clientX, clientY);
    },

    write(text: string) {
      if (!state.typing) return;
      const next = { ...state.typing, text: text.slice(0, 2000) };
      swap(next);
      set({ typing: next });
    },
    finish,

    do(action: Action) {
      const held = action === "remove" ? state.typing : undefined;
      if (action !== "highlight") finish();
      const target = state.typing ?? state.picked ?? held;
      const was = items;
      if (action === "undo" || action === "redo") {
        const [from, to] = action === "undo" ? [past, future] : [future, past];
        // Only what nobody else has changed since, and the step before when nothing is left of this one
        let step: Step | undefined;
        do step = from.pop()?.filter(({ id, was, item }) => sameItem(items.find((i) => i.id === id), action === "undo" ? item : was));
        while (step && !step.length);
        if (!step) return set({});
        to.push(step);
        items = apply(items, action === "undo" ? step.map(({ id, was }) => ({ id, item: was })) : step);
        save();
        set({ picked: undefined });
      } else if (action === "clear") {
        if (items.length) items = [];
        commit(was, { picked: undefined });
      } else if (!target) return;
      else if (action === "edit") edit(target);
      else if (action === "remove") {
        items = items.filter(({ id }) => id !== target.id);
        commit(was, { picked: undefined });
      } else if (action === "copy") {
        const next = { ...shift(target, 40, 40), id: newId() };
        items = [...items, next];
        commit(was, { picked: next });
      } else {
        const next = { ...target, mark: target.mark ? undefined : state.mark };
        swap(next);
        if (state.typing) set({ typing: next });
        else commit(was, { picked: next });
      }
    },
    /** Puts the pen down, when you walk away from the board. */
    leave() {
      finish();
      fingers.clear();
      if (act) items = before;
      act = undefined;
      zoom = { x: 0, y: 0, k: 1 };
      set({ picked: undefined });
    },
  };
  say();
  return board;
}

/** An empty board that has been wiped many times: a grey haze, and what the rubber left behind. */
function usedBoard() {
  const canvas = Object.assign(document.createElement("canvas"), { width: SHEET.w, height: SHEET.h });
  const g = onPaper(canvas);
  const random = seeded(17);
  g.fillStyle = PAPER;
  g.fillRect(0, 0, SHEET.w, SHEET.h);
  g.lineCap = "round";
  for (let i = 0; i < 46; i++) {
    const [x, y, long] = [random() * SHEET.w, random() * SHEET.h, 120 + random() * 420];
    g.strokeStyle = ["rgba(70, 78, 92, 0.014)", "rgba(70, 78, 92, 0.02)", "rgba(58, 84, 150, 0.02)", "rgba(160, 70, 60, 0.016)"][i % 4];
    g.lineWidth = 40 + random() * 90;
    g.beginPath();
    g.moveTo(x - long / 2, y + random() * 90);
    g.quadraticCurveTo(x, y - 90 * random(), x + long / 2, y + 30 - random() * 90);
    g.stroke();
  }
  // Strokes that nobody got off
  for (let i = 0; i < 14; i++) {
    const [x, y] = [random() * SHEET.w, random() * SHEET.h];
    g.strokeStyle = ["rgba(40, 48, 70, 0.08)", "rgba(58, 84, 150, 0.09)"][i % 2];
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(x, y);
    g.bezierCurveTo(x + random() * 90, y - 50, x + 60 + random() * 90, y + 50, x + 90 + random() * 130, y + random() * 30);
    g.stroke();
  }
  return canvas;
}
