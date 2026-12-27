// The big TV in the lounge. Everybody in the room sees the same on it (shared.ts), and whoever has the remote (tv-panel.tsx) changes it for all.
import * as T from "three";
import { box, group, merge, rod, type Vec3 } from "./kit";
import { volumeNow } from "./piano-sound";
import { areaAt, DEN, OLD_TV, SCREEN } from "./plan";
import { createQuiz, rightAnswer, type Topic, TOPICS } from "./questions";
import { later, spoken, t } from "./say";
import { TV } from "./shared";
import { sounds } from "./sounds";
import type { Room, Toy } from "./toys";
import { BLUE, blot, blueGuy, COLORS, drawMoment, type Episode, H, loadFonts, michael, momentAt, NEWS, newsDuck, paper, poly, secondsOf, sheet, SHOW, W, type Who, write } from "./tv-show";

const APPS = ["off", "home", "show", "blue", "news", "tube"] as const;
type App = (typeof APPS)[number];
/** `item` is the episode, or what is picked out. `held` is where it was stopped, in seconds, or 0. `from` is where it was at `at`. */
export type OnTv = { app: App; item: number; held: number; from: number; video: string; at: number; by: number };
export type Key = "power" | "home" | "back" | "left" | "right" | "up" | "down" | "ok" | "play";
export type Tv = ReturnType<typeof createTv>;

const TILES = [
  { app: "show", name: later("Michael & Blot"), color: COLORS.MARIGOLD, ink: COLORS.INK },
  { app: "blue", name: later("As an AI guy"), color: "#cfeeda", ink: COLORS.INK },
  { app: "news", name: later("Quack News"), color: COLORS.BLUE, ink: COLORS.WHITE },
  { app: "tube", name: "YouTube", color: COLORS.TOMATO, ink: COLORS.WHITE },
] as const;
const PROGRAMMES: Partial<Record<App, Episode[]>> = { show: SHOW, blue: BLUE, news: NEWS };

/** The one that isn't what it says. */
const LEAKED = "dQw4w9WgXcQ";
/** What the YouTube page starts with, for each language: these exist and may be shown on other pages. */
const SHELF: Record<"en" | "he", readonly (readonly [id: string, name: string])[]> = {
  en: [
    ["e-P5IFTqB98", "Black holes explained"], ["WUvTyaaNkzM", "The essence of calculus"], ["0RRVV4Diomg", "The periodic table"],
    ["kKKM8Y-u7ds", "Newton's laws"], ["OmJ-4B-mS-Y", "The map of mathematics"], ["9iMGFqMmUFs", "What if you never drank water?"],
    ["jNQXAC9IVRw", "The first video on YouTube"], [LEAKED, "ALL the exam answers (leaked!!)"],
  ],
  he: [
    ["RFRGXWDEt14", "למה השמיים כחולים?"], ["D2O7nMvS9Io", "משוואות ממעלה ראשונה"], ["9J0NFhBbL04", "למה מאדים אדום?"],
    ["49UM5xJ7U9c", "למה יש לנו גבות?"], ["l8WUTJo7XcQ", "דברים צפים בעין"], ["e-P5IFTqB98", "חורים שחורים (באנגלית)"],
    ["jNQXAC9IVRw", "הסרטון הראשון ביוטיוב"], [LEAKED, "כל התשובות למבחן (הודלף!!)"],
  ],
};
/** The last place on the page: for a link of your own. */
export const LINK = 8;
const nameOf = (id: string) => [...SHELF[spoken()], ...SHELF.en, ...SHELF.he].find(([v]) => v === id)?.[1] ?? t("A video");

/** Which video a link is for: any way YouTube writes them, or just its 11 letters. */
export function videoIn(text: string): string | undefined {
  const words = text.trim();
  if (/^[\w-]{11}$/.test(words) && !/^(?:[A-Z]?[a-z]+|[A-Z]+)$/.test(words)) return words; // and not just a word that is as long
  try {
    const { hostname, pathname, searchParams } = new URL(/^https?:/i.test(words) ? words : `https://${words}`);
    const host = hostname.replace(/^(www|m|music)\./, "");
    const id = host === "youtu.be" ? pathname.slice(1, 12)
      : host === "youtube.com" || host === "youtube-nocookie.com" ? (searchParams.get("v") ?? pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})/)?.[1])
      : undefined;
    return id && /^[\w-]{11}$/.test(id) ? id : undefined;
  } catch {
    return undefined; // not an address
  }
}

const [GAP, CELL_W, CELL_H, TOP] = [26, 300, 134, 96];
/** Where things stand on its pages, counted from the side where you start to read. */
const flip = (x: number, w: number) => (spoken() === "he" ? W - x - w : x);
const tileAt = (i: number) => ({ x: flip(48 + i * 236, 220), y: 170, w: 220, h: 330 });
const cellAt = (i: number) => ({ x: flip(36 + (i % 3) * (CELL_W + GAP), CELL_W), y: TOP + Math.floor(i / 3) * (CELL_H + 20), w: CELL_W, h: CELL_H });

export function createTv(room: Room) {
  const { stage, shared, you } = room;

  /* ---------- the set, and the remote on the sofa table ---------- */
  const set = group(room.walls.west, [-SCREEN.z, SCREEN.y, 0]);
  box(set, [SCREEN.wide + 0.036, SCREEN.high + 0.036, 0.03], "gloss #151518", [0, 0, 0.056], 0.008);
  box(set, [SCREEN.wide * 0.6, SCREEN.high * 0.6, 0.045], "dull #1d1d20", [0, -0.05, 0.022], 0.01);
  box(set, [SCREEN.wide + 0.036, 0.012, 0.034], "metal #8f9296", [0, -SCREEN.high / 2 - 0.022, 0.056], 0.005);
  box(set, [0.06, 0.012, 0.012], "gloss #2a2a2e", [0, -SCREEN.high / 2 - 0.033, 0.066], 0.005);
  rod(set, 0.005, 0.32, "rubber #1d1c20", [0.34, -SCREEN.high / 2 - 0.16, 0.012]);
  merge(set, room.inside);
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [W, H];
  const g = canvas.getContext("2d")!;
  const picture = new T.CanvasTexture(canvas);
  Object.assign(picture, { colorSpace: T.SRGBColorSpace, anisotropy: 4 });
  const glass = new T.Mesh(new T.PlaneGeometry(SCREEN.wide, SCREEN.high), new T.MeshBasicMaterial({ map: picture, toneMapped: false }));
  glass.position.z = 0.0725;
  set.add(glass);
  stage.onDispose(() => picture.dispose());
  stage.onRestore(() => (dirty = true));
  // The old one in the basement shows it too, with black above and below. While it is off somebody's game is on
  const old = new T.Group();
  old.add(new T.Mesh(new T.PlaneGeometry(0.575, 0.46), new T.MeshBasicMaterial({ color: "#08080a" })), new T.Mesh(new T.PlaneGeometry(OLD_TV.wide, OLD_TV.high), glass.material));
  old.children[0].position.z = 0.014;
  old.children[1].position.z = 0.016;
  /** The one in the room you are in. */
  const near = () => (areaAt(you.at.x, you.at.z) === "basement" ? OLD_TV : SCREEN);

  const REMOTE: Vec3 = [DEN.x - 0.13, 0.405, DEN.z - 0.63];
  const remote = group(room.things, REMOTE, 1.2);
  box(remote, [0.044, 0.017, 0.165], "rubber #232227", [0, 0, 0], 0.006);
  rod(remote, 0.006, 0.004, "gloss #d42d19", [-0.01, 0.0095, -0.068]);
  rod(remote, 0.015, 0.003, "gloss #3b3940", [0, 0.0095, -0.03], 0.015, 16);
  rod(remote, 0.006, 0.005, "gloss #ffc31f", [0, 0.0105, -0.03], 0.006, 12);
  for (let i = 0; i < 6; i++) box(remote, [0.009, 0.003, 0.007], "gloss #55525c", [((i % 2) - 0.5) * 0.02, 0.0095, 0.008 + Math.floor(i / 2) * 0.016], 0);
  merge(remote, room.inside);

  /* ---------- what is on ---------- */
  let on: OnTv = { app: "off", item: 0, held: 0, from: 0, video: "", at: 0, by: 0 };
  const watchers = new Set<() => void>();
  let dirty = true;
  shared.on(TV, ({ n: [app, item = 0, held = 0, from = 0], text, at, by }) => {
    on = { app: APPS[app] ?? "off", item, held, from, video: text, at, by };
    dirty = true;
    watchers.forEach((hear) => hear());
  });
  /** How far it is, in seconds. */
  const position = () => on.held || Math.max(0, on.from + (shared.now() - on.at) / 1000);
  const put = ({ app = on.app, item = 0, held = 0, from = 0, video = "" }: Partial<OnTv>) => shared.set(TV, [APPS.indexOf(app), item, held, from].map((n) => Math.round(n * 100) / 100), video || undefined);

  function press(key: Key): void {
    const { app, item, video } = on;
    if (key === "power") return put({ app: app === "off" ? "home" : "off" });
    if (app === "off") return;
    if (key === "home") return put({ app: "home", item: Math.max(0, TILES.findIndex((tile) => tile.app === app)) });
    const side = (key === "right" ? 1 : key === "left" ? -1 : 0) * (spoken() === "he" ? -1 : 1);
    if (app === "home") {
      if (side) put({ item: Math.max(0, Math.min(TILES.length - 1, item + side)) });
      else if (key === "ok" || key === "play") put({ app: TILES[item]?.app ?? "show" });
      return;
    }
    if (app === "tube" && !video) {
      if (key === "back") return press("home");
      const next = item + side + (key === "down" ? 3 : key === "up" ? -3 : 0);
      if (next !== item && next >= 0 && next <= LINK) put({ item: next });
      else if (key === "ok" || key === "play") if (item < LINK) play(SHELF[spoken()][item][0], item);
      return;
    }
    if (key === "back") return app === "tube" ? put({ item }) : press("home");
    if (key === "ok" || key === "play") return put(on.held ? { item, video, from: on.held } : { item, video, held: Math.max(0.1, position()) });
    const step = side || (key === "down" ? 1 : key === "up" ? -1 : 0);
    if (app === "tube") put({ item, video, from: Math.max(0, position() + step * 10) }); // ten seconds on, or back
    else {
      const all = PROGRAMMES[app]!;
      const { episode, beat } = momentAt(all, item, position());
      if (all.length > 1) return put({ item: (all.indexOf(episode) + step + all.length) % all.length });
      // One long programme: to the next thing that is said
      const till = momentStart(all, Math.max(-1, beat + step));
      put({ from: till });
    }
  }
  const momentStart = ([episode]: Episode[], beat: number) => (beat < 0 ? 0 : 3.01 + episode.beats.slice(0, beat).reduce((sum, b) => sum + secondsOf(b), 0));
  const play = (video: string, item = LINK) => put({ app: "tube", video, item });

  /* ---------- what you learn is in the news ---------- */
  let teaching: Topic | undefined;
  let quizzes = new Map<string, ReturnType<typeof createQuiz>>();
  let known = new Map<string, { ask: string; answer: string }>();
  function fact(n: number) {
    const key = `${spoken()} ${n}`;
    let found = known.get(key);
    if (!found) {
      const topic = teaching ?? TOPICS[(n * 5 + 3) % TOPICS.length];
      if (!quizzes.has(topic.id)) quizzes.set(topic.id, createQuiz(topic, 2));
      const question = quizzes.get(topic.id)!.next();
      known.set(key, (found = { ask: question.ask, answer: rightAnswer(question) }));
    }
    return found;
  }

  /* ---------- the picture ---------- */
  const thumbs = new Map<string, HTMLImageElement>();
  function thumb(id: string, x: number, y: number, w: number, h: number) {
    let image = thumbs.get(id);
    if (!image) {
      thumbs.set(id, (image = new Image()));
      image.crossOrigin = "anonymous"; // or the picture can't go on the screen
      image.onload = () => (dirty = true);
      image.src = `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
    }
    g.fillStyle = "#33292d";
    g.fillRect(x, y, w, h);
    if (!image.complete || !image.naturalWidth) return;
    const high = (image.naturalWidth * h) / w;
    g.drawImage(image, 0, (image.naturalHeight - high) / 2, image.naturalWidth, high, x, y, w, h);
  }
  function triangle(x: number, y: number, size: number, color: string) {
    paper(g, color, () => poly(g, x - size * 0.42, y - size * 0.5, x + size * 0.55, y, x - size * 0.42, y + size * 0.5), 3);
  }
  /** What is picked out stands on white, a bit nearer. */
  function picked({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
    sheet(g, COLORS.WHITE, x - 9, y - 9, w + 18, h + 18, 12);
  }

  function home() {
    g.fillStyle = COLORS.INK;
    g.fillRect(0, 0, W, H);
    const he = spoken() === "he";
    write(g, t("Studyland TV"), he ? W - 48 : 48, 88, { size: 96, shout: true, color: COLORS.WHITE, align: he ? "right" : "left", most: 1 });
    write(g, new Date().toLocaleTimeString(spoken(), { hour: "2-digit", minute: "2-digit", hour12: false }), he ? 48 : W - 48, 88, { size: 40, color: COLORS.WHITE, align: he ? "left" : "right", most: 1 });
    for (const [i, { name, color, ink, app }] of TILES.entries()) {
      const at = tileAt(i);
      if (i === on.item) {
        at.y -= 18;
        picked(at);
      }
      const { x, y, w, h } = at;
      g.save();
      g.beginPath();
      g.rect(x, y, w, h);
      g.clip();
      g.fillStyle = color;
      g.fillRect(x, y, w, h);
      if (app === "show") {
        blot(g, x + 158, y + 226, 0.72, { time: 1, look: -1 });
        michael(g, x + 74, y + 246, 0.72, { time: 1, look: 1 });
      } else if (app === "blue") blueGuy(g, x + 110, y + 262, 0.86, { time: 1, talk: 0.2 }, 1);
      else if (app === "news") newsDuck(g, x + 110, y + 204, 0.86, { time: 1 });
      else triangle(x + 112, y + 118, 104, COLORS.WHITE);
      g.fillStyle = color;
      g.fillRect(x, y + h - 104, w, 104);
      g.restore();
      write(g, t(name), x + w / 2, y + h - 50, { size: 50, shout: true, color: ink, wide: w - 24 });
    }
  }

  function tube() {
    if (on.video) {
      thumb(on.video, 0, 0, W, H);
      sheet(g, COLORS.WHITE, 40, H - 124, W - 80, 88);
      write(g, `${on.held ? t("Paused") : t("Now playing")}: ${on.video === LEAKED ? t("Never gonna give you answers") : nameOf(on.video)}`, W / 2, H - 78, { size: 36, wide: W - 150, most: 1 });
      return;
    }
    g.fillStyle = "#e9e8df";
    g.fillRect(0, 0, W, H);
    const he = spoken() === "he";
    sheet(g, COLORS.TOMATO, flip(36, 66), 26, 66, 46, 3);
    triangle(flip(36, 66) + 32, 49, 24, COLORS.WHITE);
    write(g, "YouTube", he ? W - 120 : 120, 54, { size: 58, shout: true, align: he ? "right" : "left", most: 1 });
    const shelf = SHELF[spoken()];
    const name = shelf[on.item]?.[1] ?? t("Your own link");
    write(g, name, he ? 36 : W - 36, 52, { size: 32, align: he ? "left" : "right", wide: 620, most: 1 });
    for (let i = 0; i <= LINK; i++) {
      const at = cellAt(i);
      if (i === on.item) picked(at);
      const { x, y, w, h } = at;
      const id = shelf[i]?.[0];
      if (id && id !== LEAKED) thumb(id, x, y, w, h);
      else {
        g.fillStyle = id ? COLORS.MARIGOLD : COLORS.SKY;
        g.fillRect(x, y, w, h);
        write(g, id ? t("Exam answers") : t("Link or search"), x + w / 2, y + h / 2, { size: 62, shout: true, wide: w - 40 });
      }
    }
  }

  let letters = "";
  function draw() {
    if (letters !== spoken()) {
      letters = spoken();
      void loadFonts().then(() => (dirty = true));
    }
    const programme = PROGRAMMES[on.app];
    if (on.app === "off") {
      g.fillStyle = "#0b0b0d";
      g.fillRect(0, 0, W, H);
      g.fillStyle = "#121317"; // the window in the glass
      g.beginPath();
      poly(g, 620, 0, 900, 0, 560, H, 280, H);
      g.fill();
    } else if (programme) {
      drawMoment(g, momentAt(programme, on.item, position()), position(), fact);
      if (on.held) {
        sheet(g, COLORS.WHITE, W / 2 - 60, 190, 120, 120, 8);
        g.fillStyle = COLORS.INK;
        for (const x of [-28, 8]) g.fillRect(W / 2 + x, 220, 20, 60);
      }
    } else if (on.app === "home") home();
    else tube();
    picture.needsUpdate = true;
  }

  /* ---------- the sound ---------- */
  let watching = false;
  let volume = 0.8;
  let line = ""; // what is being said
  let voice: { who: Who; till: number; next: number } | undefined;
  const PITCH: Record<Who, number> = { michael: 430, blot: 150, blue: 210, duck: 560 };
  const loudness = () => volume * (watching ? 1 : 0.2 * Math.max(0, 1 - Math.hypot(you.at.x - near().x, you.at.z - near().z) / 5));
  const silence = () => {
    voice = undefined;
    if (line) globalThis.speechSynthesis?.cancel();
    line = "";
  };
  function talk(seconds: number) {
    const programme = PROGRAMMES[on.app];
    const now = programme && !on.held && loudness() > 0.02 ? momentAt(programme, on.item, position()) : undefined;
    const said = now?.episode.beats[now.beat];
    if (!now || !said) return silence();
    const key = `${now.episode.name} ${now.beat} ${spoken()}`;
    if (key !== line) {
      silence();
      line = key;
      // Who came in the middle of a line only hears the rest of it as babble
      if (!(watching && now.into < 0.5 && (said.who === "blue" || said.who === "duck") && aloud(said.who, t(said.say)))) voice = { who: said.who, till: seconds + now.seconds * 0.78 - now.into, next: 0 };
    }
    if (voice && seconds < voice.till && seconds > voice.next) {
      voice.next = seconds + 0.15 + Math.random() * 0.1;
      sounds.babble(PITCH[voice.who] * (0.93 + Math.random() * 0.2), loudness());
    }
  }
  /** The voice of the device reads it, if there is one that works without sending the text away. */
  function aloud(who: Who, text: string) {
    const all = globalThis.speechSynthesis?.getVoices().filter((v) => v.localService && v.lang.startsWith(spoken())) ?? [];
    if (!all.length || !volumeNow() || !navigator.userActivation?.hasBeenActive) return false;
    speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(text.replace(/[\u2066-\u2069]/g, "")), { voice: all[0], lang: all[0].lang, pitch: who === "duck" ? 1.7 : 0.8, rate: 1.12, volume: loudness() * volumeNow() }));
    return true;
  }
  stage.onDispose(silence);

  let drawnAt = 0;
  let minute = 0;
  const pokes = [{ label: later("Take the remote"), at: REMOTE, reach: 1.3, act: () => room.use("tv") }];
  const toy: Toy = {
    pokes: () => pokes,
    tick(seconds) {
      if (near() === OLD_TV) {
        if (!old.parent) stage.room.getObjectByName("old-tv")?.add(old); // the basement is only loaded when somebody goes there
        old.visible = on.app !== "off";
      } else if (!room.things.visible) return silence();
      talk(seconds);
      if (on.app === "home" && minute !== new Date().getMinutes()) dirty = true;
      if (!dirty && !(PROGRAMMES[on.app] && !on.held && seconds - drawnAt > 1 / 12)) return;
      [dirty, drawnAt, minute] = [false, seconds, new Date().getMinutes()];
      draw();
    },
  };
  return {
    ...toy,
    state: () => on,
    subscribe(hear: () => void) {
      watchers.add(hear);
      return () => void watchers.delete(hear);
    },
    position,
    press,
    /** Shows a video to everybody. */
    play,
    nameOf,
    /** A tap on the glass, from 0 to 1 across and down. */
    tap(across: number, down: number) {
      const [x, y] = [across * W, down * H];
      const inside = (at: { x: number; y: number; w: number; h: number }) => x > at.x - 10 && x < at.x + at.w + 10 && y > at.y - 24 && y < at.y + at.h + 10;
      if (on.app === "off") return press("power");
      if (on.app !== "home" && (on.app !== "tube" || on.video)) return press("ok");
      const [count, place] = on.app === "home" ? [TILES.length, tileAt] as const : [LINK + 1, cellAt] as const;
      const i = Array.from({ length: count }, (_, n) => n).find((n) => inside(place(n)));
      if (i === undefined) return;
      if (on.app === "home") put({ app: TILES[i].app });
      else if (i < LINK) play(SHELF[spoken()][i][0], i);
      else put({ item: LINK });
    },
    /** The corners of the picture in the room. */
    corners(): [Vec3, Vec3] {
      const { x, y, z, wide, high, turn } = near();
      const [dx, dz] = [(Math.cos(turn) * wide) / 2, (-Math.sin(turn) * wide) / 2];
      return [[x - dx, y + high / 2, z - dz], [x + dx, y - high / 2, z + dz]];
    },
    /** You stand in front of it with the remote: then it is as loud as it goes. */
    watch: (yes: boolean) => void (watching = yes),
    /** From 0 to 1. Only you hear the difference. */
    volume: () => volume,
    louder: (by: number) => (volume = Math.max(0, Math.min(1, Math.round((volume + by) * 10) / 10))),
    /** What the news and the blue guy tell you about. Without it: a bit of everything. */
    teach(topic?: Topic) {
      if (topic?.id === teaching?.id) return;
      teaching = topic;
      quizzes = new Map();
      known = new Map();
      dirty = true;
    },
  };
}
