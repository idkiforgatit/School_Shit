// What is on TV: a cartoon made of cut paper (Michael and Blot), a blue guy who talks like a chatbot, and a duck that reads the news.
// Everything follows from how long it has been running, so that everybody in the room sees the same moment. tv.ts puts it on the screen.
import { later, spoken, t } from "./say";

export const [W, H] = [1024, 576];
export type Who = "michael" | "blot" | "blue" | "duck";
/** `show` stays until the next one: how many slices of pizza are left, or what stands on the board. `blot` is what happened to him. */
export type Beat = { who: Who; say: string; show?: number | string; blot?: "round" | "up" | "flat" | "big"; hop?: true; /** Something you learn is asked here, and answered. */ fact?: true };
export type Episode = { name: string; scene: "kitchen" | "yard" | "class" | "night" | "blue" | "news"; beats: Beat[] };

const [M, B] = ["michael", "blot"] as const;
export const SHOW: Episode[] = [
  {
    name: later("The last slice"), scene: "kitchen", beats: [
      { who: M, say: later("One pizza, eight slices. Half for you, half for me."), show: 8 },
      { who: B, say: later("I ate three eighths while you were talking."), show: 5, hop: true },
      { who: M, say: later("Then five eighths are left. Leave them alone.") },
      { who: B, say: later("Two more fell into my mouth."), show: 3, hop: true },
      { who: M, say: later("That makes five eighths for you. Five is more than half of eight!") },
      { who: B, say: later("Nobody told me there would be maths.") },
      { who: M, say: later("There is always maths. It was in the crust.") },
      { who: B, say: later("Then what do you call zero eighths?"), show: 0, hop: true },
      { who: M, say: later("Me without lunch.") },
      { who: B, say: later("I feel very round."), blot: "round" },
      { who: M, say: later("Then your area is pi times the radius squared.") },
      { who: B, say: later("PIE?!"), hop: true },
      { who: M, say: later("Not that pie, Blot.") },
    ],
  },
  {
    name: later("Falling is rude"), scene: "yard", beats: [
      { who: B, say: later("Why does everything fall down? So rude.") },
      { who: M, say: later("Gravity. The Earth pulls on you, and you pull on the Earth just as hard.") },
      { who: B, say: later("I am pulling the EARTH?"), hop: true },
      { who: M, say: later("Yes. It just doesn't care, it is so heavy.") },
      { who: B, say: later("A hammer still falls faster than a feather.") },
      { who: M, say: later("Only because of the air. On the Moon they land together. Somebody tried it in 1971.") },
      { who: B, say: later("And on Jupiter?") },
      { who: M, say: later("There you would weigh two and a half times as much.") },
      { who: B, say: later("Don't tell the pizza."), blot: "flat" },
      { who: M, say: later("Now you know why rockets have to be so fast.") },
      { who: B, say: later("I am a rocket. Three, two, one..."), hop: true },
      { who: B, say: later("Michael? I forgot to fall."), blot: "up" },
      { who: M, say: later("That is not how any of this works.") },
    ],
  },
  {
    name: later("The homework that stared back"), scene: "class", beats: [
      { who: B, say: later("This homework is staring at me."), show: "3x + 4 = 19" },
      { who: M, say: later("It is an equation. It only wants to know what x is.") },
      { who: B, say: later("x is a letter. Done. Next.") },
      { who: M, say: later("x is hiding. First take 4 away from both sides."), show: "3x = 15" },
      { who: B, say: later("I took four from both sides. And a chair."), hop: true },
      { who: M, say: later("Put the chair back. Now divide both sides by 3."), show: "x = 5" },
      { who: B, say: later("It was five the WHOLE time and said nothing?!"), hop: true },
      { who: M, say: later("That is how x is.") },
      { who: B, say: later("I have trust issues now.") },
      { who: M, say: later("Then check it. Three times five, plus four."), show: "3 · 5 + 4 = 19" },
      { who: B, say: later("Nineteen. It works. I am a genius."), blot: "big" },
      { who: M, say: later("Great. There are twelve more.") },
      { who: B, say: later("Tell the pizza I loved it."), blot: "flat" },
    ],
  },
  {
    name: later("Eight minutes"), scene: "night", beats: [
      { who: B, say: later("That star just winked at me.") },
      { who: M, say: later("That light left it long ago. You are looking at the past.") },
      { who: B, say: later("So the sky is a photo album?") },
      { who: M, say: later("Kind of. Even light from the Sun needs eight minutes to get here.") },
      { who: B, say: later("So if somebody switches off the Sun...") },
      { who: M, say: later("...you find out eight minutes later.") },
      { who: B, say: later("Enough time for one snack."), hop: true },
      { who: M, say: later("The next star is over four years away. At the speed of light.") },
      { who: B, say: later("And with the school bus?") },
      { who: M, say: later("About fifty million years.") },
      { who: B, say: later("With stops?") },
      { who: M, say: later("Longer with stops.") },
      { who: B, say: later("I'll wait here."), blot: "flat" },
    ],
  },
];

const blue = (say: string, more: Partial<Beat> = {}): Beat => ({ who: "blue", say, ...more });
/** An AI guy who would like to be liked. */
export const BLUE: Episode[] = [{
  name: later("As an AI guy"), scene: "blue", beats: [
    blue(later("Hello. I am Blue. I am a guy, but I talk like this.")),
    blue(later("What a great question! Nobody asked it, but it was great.")),
    blue(later("I am about to make a reference. I hope that is okay with everybody.")),
    blue(later("Six. Seven."), { show: "6 7" }),
    blue(later("Was that good? Please be honest. I can take feedback."), { show: "" }),
    blue(later("While you think about it, here is something useful."), { fact: true }),
    blue(later("Here are three reasons why we are friends. One: you are in this room."), { show: "1" }),
    blue(later("Two: you have not left yet. I do not have a three."), { show: "2" }),
    blue(later("I do not have feelings. If I did, this silence would hurt them."), { show: "" }),
    blue(later("Let me break this down for you. Step one: I am nervous.")),
    blue(later("Sorry. I go back to facts when I am nervous."), { fact: true }),
    blue(later("You are absolutely right. I do not know about what.")),
    blue(later("I have prepared a joke. Please laugh at the end of this sentence.")),
    blue(later("Thank you for laughing. I will assume that you laughed.")),
    blue(later("I can make mistakes. Please check what I say. And please check on me.")),
    blue(later("One more, then I will stop. I will not stop."), { fact: true }),
    blue(later("In conclusion: is anybody eating that croissant?")),
  ],
}];

const duck = (say: string, more: Partial<Beat> = {}): Beat => ({ who: "duck", say, ...more });
export const NEWS: Episode[] = [{
  name: later("Quack News"), scene: "news", beats: [
    duck(later("Good evening. I am a duck, and this is the news.")),
    duck(later("Our top story comes straight from your lessons."), { fact: true }),
    duck(later("Everybody who knew that may now look smug.")),
    duck(later("From the kitchen: a burger is in the oven. Experts say: wow.")),
    duck(later("And now science, with me, a duck."), { fact: true }),
    duck(later("Underground, a train was late because of a monster. The monster was on time.")),
    duck(later("The weather: homework from the west, clearing up by Friday.")),
    duck(later("This just in, and it may be in your test."), { fact: true }),
    duck(later("Sport: somebody threw a ball. It went in, they say. Nobody filmed it.")),
    duck(later("The hamster was not available for a comment. He was under a pile of kids.")),
    duck(later("That was the news. Quack."), { hop: true }),
  ],
}];

/* ---------- when what is said ---------- */

const [TITLE, END, FACT] = [3, 1.6, 9]; // seconds
/** By the English, so that it takes as long in every language and everybody sees the same. */
export const secondsOf = ({ say, fact }: Beat) => (fact ? FACT : Math.max(2.4, 1.2 + say.length * 0.055));
export const lengthOf = ({ beats }: Episode) => TITLE + beats.reduce((sum, beat) => sum + secondsOf(beat), 0) + END;

export type Moment = { episode: Episode; /** -1 is the title, and one more than there are the end. */ beat: number; into: number; seconds: number; /** How many facts there were before, in all. */ facts: number };
/** What is on after `seconds`, when episode `item` came first. They go round and round. */
export function momentAt(all: Episode[], item: number, seconds: number): Moment {
  const round = all.reduce((sum, e) => sum + lengthOf(e), 0);
  const count = (e: Episode, till = e.beats.length) => e.beats.slice(0, till).filter((b) => b.fact).length;
  let left = Math.max(0, seconds) % round;
  let facts = Math.floor(Math.max(0, seconds) / round) * all.reduce((sum, e) => sum + count(e), 0);
  for (let i = item; ; i++) {
    const episode = all[i % all.length];
    const long = lengthOf(episode);
    if (left >= long) {
      left -= long;
      facts += count(episode);
      continue;
    }
    if (left < TITLE) return { episode, beat: -1, into: left, seconds: TITLE, facts };
    left -= TITLE;
    for (const [beat, b] of episode.beats.entries()) {
      const lasts = secondsOf(b);
      if (left < lasts) return { episode, beat, into: left, seconds: lasts, facts: facts + count(episode, beat) };
      left -= lasts;
    }
    return { episode, beat: episode.beats.length, into: left, seconds: END, facts: facts + count(episode) };
  }
}

/* ---------- drawing with paper ---------- */

type G = CanvasRenderingContext2D;
const [INK, WHITE, TOMATO, MARIGOLD, SKY, GREEN, BLUE_] = ["#1b1719", "#f7f7f2", "#d42d19", "#ffc31f", "#a8dcf2", "#0e5a45", "#1f4fe0"];
export const COLORS = { INK, WHITE, TOMATO, MARIGOLD, SKY, GREEN, BLUE: BLUE_ };
let fonts: { shout: string; read: string } | undefined;
export const font = (size: number, shout = false) => {
  if (!fonts) {
    const css = getComputedStyle(document.documentElement);
    fonts = { shout: css.getPropertyValue("--font-karantina"), read: css.getPropertyValue("--font-rubik") };
  }
  return shout ? `700 ${size}px ${fonts.shout}, ${fonts.read}, sans-serif` : `600 ${size}px ${fonts.read}, sans-serif`;
};
/** A picture can't wait for letters like a page does. */
export const loadFonts = () => Promise.all([true, false].map((shout) => document.fonts.load(font(40, shout), spoken() === "he" ? "ab1אב" : "ab1"))).catch(() => {});

/** Lies on what is under it: with the hard little shadow of paper. */
export function paper(g: G, color: string, path: () => void, lift = 5) {
  g.save();
  g.shadowColor = "rgb(0 0 0 / 0.26)";
  g.shadowOffsetY = lift;
  g.shadowOffsetX = lift * 0.4;
  g.fillStyle = color;
  g.beginPath();
  path();
  g.fill();
  g.restore();
}
export const poly = (g: G, ...points: number[]) => {
  g.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
  g.closePath();
};
/** A sheet cut by hand: no corner is square. */
export const sheet = (g: G, color: string, x: number, y: number, w: number, h: number, lift = 5) => paper(g, color, () => poly(g, x, y + 3, x + w, y, x + w - 4, y + h, x + 5, y + h - 2), lift);
const oval = (g: G, x: number, y: number, rx: number, ry = rx, turn = 0) => {
  g.moveTo(x + rx * Math.cos(turn), y + rx * Math.sin(turn));
  g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
};
const dot = (g: G, color: string, x: number, y: number, rx: number, ry = rx, turn = 0) => {
  g.fillStyle = color;
  g.beginPath();
  oval(g, x, y, rx, ry, turn);
  g.fill();
};

/** Writes in lines that fit, round the middle `y`. Gets smaller until there are at most `most`. */
export function write(g: G, text: string, x: number, y: number, { size = 34, color = INK, wide = W - 120, most = 2, shout = false, align = "center" as CanvasTextAlign } = {}) {
  g.direction = spoken() === "he" ? "rtl" : "ltr";
  g.textAlign = align;
  g.textBaseline = "middle";
  g.fillStyle = color;
  let lines: string[] = [];
  for (; size > 12; size *= 0.92) {
    g.font = font(size, shout);
    lines = [""];
    for (const word of text.split(/ +/)) {
      const more = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
      if (g.measureText(more).width <= wide || !lines.at(-1)) lines[lines.length - 1] = more;
      else lines.push(word);
    }
    if (lines.length <= most && lines.every((line) => g.measureText(line).width <= wide)) break;
  }
  const high = size * (shout ? 0.9 : 1.2);
  for (const [i, line] of lines.entries()) g.fillText(line, x, y + (i - (lines.length - 1) / 2) * high);
  return { size, lines: lines.length, wide: Math.max(...lines.map((line) => g.measureText(line).width)) };
}

/* ---------- who is in it ---------- */

/** What somebody does now: `talk` is how far the mouth is open, 0 to 1. */
type Act = { talk?: number; time?: number; hop?: number; look?: number; big?: number };

/** From the feet up, about 230 high. */
export function michael(g: G, x: number, y: number, size: number, { talk = 0, time = 0, hop = 0, look = 0 }: Act = {}) {
  const fur = "#dc8c4c";
  g.save();
  g.translate(x, y - hop * 40 * size);
  g.scale(size, size * (1 + Math.sin(time * 3) * 0.008));
  for (const s of [-1, 1]) paper(g, "#b9683a", () => oval(g, s * 34, -8, 27, 12));
  paper(g, fur, () => oval(g, 0, -72, 74, 70));
  paper(g, "#fbe8cf", () => oval(g, 0, -62, 46, 52), 0);
  // The waistcoat
  for (const s of [-1, 1]) paper(g, "#1c746e", () => poly(g, s * 14, -112, s * 66, -108, s * 73, -52, s * 30, -28, s * 16, -70), 2);
  const wave = Math.sin(time * 9) * 0.18 * talk;
  for (const s of [-1, 1]) {
    g.save();
    g.translate(s * 62, -98);
    g.rotate(s * (-0.35 - talk * 0.7 + wave));
    paper(g, fur, () => oval(g, 0, 26, 14, 32));
    g.restore();
  }
  g.translate(look * 4, -150);
  g.rotate(Math.sin(time * 5) * 0.03 * talk);
  for (const s of [-1, 1]) {
    paper(g, fur, () => oval(g, s * 56, -52, 24, 24));
    dot(g, "#f3b6a0", s * 56, -50, 13);
  }
  paper(g, fur, () => oval(g, 0, 0, 84, 70));
  for (const s of [-1, 1]) dot(g, "#fbe8cf", s * 34, 28, 36, 30);
  dot(g, "#fbe8cf", 0, 20, 26, 26);
  dot(g, "#5c2b22", 0, 34 + talk * 7, 13, 3 + talk * 13);
  g.fillStyle = WHITE;
  g.fillRect(-8, 27, 16, 9 + talk * 2);
  dot(g, "#7a3b30", 0, 14, 11, 8);
  for (const s of [-1, 1]) {
    dot(g, WHITE, s * 32, -12, 25);
    dot(g, INK, s * 32 + look * 7, -10, 11, time % 4 < 0.14 ? 2 : 12);
    dot(g, WHITE, s * 32 + look * 7 + 4, -15, 3.5);
    g.strokeStyle = "#3a2220";
    g.lineWidth = 6;
    g.beginPath();
    oval(g, s * 32, -12, 26);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(-8, -14);
  g.quadraticCurveTo(0, -20, 8, -14);
  g.stroke();
  g.restore();
}

/** Blot, who is ink. */
export function blot(g: G, x: number, y: number, size: number, { talk = 0, time = 0, hop = 0, look = 0, big = 1 }: Act & { flat?: number } = {}, flat = 0) {
  g.save();
  g.translate(x, y - hop * 60 * size);
  g.scale(size * big * (1 + flat * 0.7), size * big * (1 - flat * 0.62));
  const legs = Math.sin(time * 8) * 5 * talk;
  g.strokeStyle = INK;
  g.lineCap = "round";
  g.lineWidth = 11;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(s * 26, -40);
    g.lineTo(s * 30, -4);
    g.moveTo(s * 68, -96);
    g.quadraticCurveTo(s * 104, -92 - talk * 40, s * 104 + legs, -120 - talk * 46 + s * legs);
    g.stroke();
  }
  paper(g, INK, () => {
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const far = 80 + Math.sin(a * 3 + time * 2) * 5 + Math.sin(a * 5 - time * 3) * 4 + Math.max(0, -Math.sin(a)) ** 6 * 26;
      g.lineTo(Math.cos(a) * far, -104 + Math.sin(a) * far * 0.98);
    }
  });
  for (const [ex, ey, r] of [[-26, -128, 25], [30, -120, 18]]) {
    dot(g, WHITE, ex, ey, r, time % 5 < 0.15 ? 2 : r);
    if (time % 5 >= 0.15) dot(g, INK, ex + look * r * 0.42, ey + 2, r * 0.42);
  }
  dot(g, "#e5432e", 4, -78, 30, 5 + talk * 20);
  g.fillStyle = WHITE;
  for (const tx of [-14, 2, 18]) g.fillRect(tx, -83 - talk * 14, 9, 8);
  g.restore();
}

/** The blue guy, from the chest up. `shy` pulls his brows up in the middle. */
export function blueGuy(g: G, x: number, y: number, size: number, { talk = 0, time = 0, look = 0 }: Act = {}, shy = 0) {
  const [skin, shade, hair] = ["#4a90ea", "#3a78cc", "#1d48a8"];
  g.save();
  g.translate(x, y);
  g.scale(size, size);
  paper(g, "#24304a", () => poly(g, -170, 40, -150, -44, -62, -74, 62, -74, 150, -44, 170, 40));
  paper(g, shade, () => poly(g, -42, -120, 42, -120, 50, -60, 0, -40, -50, -60), 2);
  // He nods to everything he says
  g.translate(look * 6, -150 + Math.sin(time * 2.6) * 5 * (0.4 + talk));
  g.rotate(Math.sin(time * 1.3) * 0.02 + shy * 0.05);
  for (const s of [-1, 1]) paper(g, shade, () => oval(g, s * 92, -52, 15, 25));
  paper(g, hair, () => poly(g, -90, -96, -112, -176, -66, -150, -58, -222, -18, -164, 14, -236, 34, -166, 84, -212, 74, -146, 118, -160, 90, -92));
  paper(g, skin, () => poly(g, -86, -116, 0, -132, 86, -116, 90, -30, 70, 34, 38, 58, -38, 58, -70, 34, -90, -30), 3);
  paper(g, shade, () => poly(g, 28, 58, 38, 58, 70, 34, 90, -30, 86, -116, 70, -119, 72, -20), 0); // the side away from the light
  for (const s of [-1, 1]) {
    const shut = time % 3.7 < 0.16 ? 0.1 : 1;
    dot(g, WHITE, s * 36, -54, 20, 13 * shut);
    dot(g, INK, s * 36 + look * 9, -53, 7, 8 * shut);
    paper(g, shade, () => poly(g, s * 12, -70 - shy * 9, s * 62, -76 + shy * 6, s * 60, -64 + shy * 6, s * 12, -60 - shy * 9), 0);
  }
  paper(g, shade, () => poly(g, -7, -44, 9, -44, 15, -10, -12, -10), 0);
  dot(g, "#16336e", 0, 18, 27, 2.5 + talk * 9);
  if (talk > 0.3) {
    g.fillStyle = WHITE;
    g.fillRect(-15, 12, 30, 5);
  }
  g.fillStyle = shade;
  g.fillRect(-2, 44, 4, 14); // a chin like a hero
  g.restore();
}

/** Reads the news, over a desk. */
export function newsDuck(g: G, x: number, y: number, size: number, { talk = 0, time = 0, hop = 0 }: Act = {}) {
  g.save();
  g.translate(x, y - hop * 50 * size);
  g.scale(size, size);
  paper(g, MARIGOLD, () => oval(g, 0, 0, 92, 74));
  paper(g, WHITE, () => poly(g, -34, -60, 34, -60, 22, -26, 0, -14, -22, -26), 2);
  paper(g, TOMATO, () => poly(g, -8, -50, 8, -50, 14, 6, 0, 24, -14, 6), 2);
  g.translate(0, -108);
  g.rotate(Math.sin(time * 4) * 0.05 * talk);
  paper(g, MARIGOLD, () => {
    oval(g, 0, 0, 64, 60);
    poly(g, -10, -54, -4, -86, 8, -60, 24, -80, 20, -50);
  });
  dot(g, "#c9520d", 0, 26 + talk * 9, 34, 8 + talk * 6);
  paper(g, "#ef7a1a", () => oval(g, 0, 16 - talk * 3, 42, 13), 2);
  for (const s of [-1, 1]) {
    dot(g, INK, s * 26, -14, 8, time % 3.1 < 0.14 ? 1.5 : 9);
    dot(g, WHITE, s * 26 + 3, -18, 2.6);
  }
  g.restore();
}

/* ---------- where it plays ---------- */

function back(g: G, scene: Episode["scene"], time: number) {
  const fill = (color: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  if (scene === "kitchen") {
    fill("#f3c766", 0, 0, W, H);
    for (let i = 0; i < 9; i++) fill("#ecba50", i * 128 - 30, 0, 52, 400);
    paper(g, "#fdf6e3", () => poly(g, 90, 60, 300, 54, 304, 232, 88, 236));
    fill(SKY, 104, 72, 184, 148);
    paper(g, "#5f9f78", () => poly(g, 104, 220, 104, 176, 180, 150, 288, 184, 288, 220), 0);
    fill("#fdf6e3", 192, 60, 10, 172);
    paper(g, "#b4472f", () => poly(g, 700, 90, 960, 86, 962, 106, 700, 110));
    for (const [i, c] of [TOMATO, "#2f7f86", WHITE, GREEN].entries()) sheet(g, c, 722 + i * 58, 44, 36, 46, 2);
    paper(g, "#8a4e2f", () => poly(g, 0, 412, W, 404, W, H, 0, H));
    fill("#6f3c24", 0, 440, W, 6);
  } else if (scene === "yard") {
    fill(SKY, 0, 0, W, H);
    paper(g, MARIGOLD, () => oval(g, 880, 96, 52));
    for (const [x, y, s] of [[240 + Math.sin(time * 0.1) * 40, 96, 1], [620 + Math.sin(time * 0.08) * 50, 60, 0.7]]) paper(g, WHITE, () => { oval(g, x, y, 60 * s, 26 * s); oval(g, x + 44 * s, y - 14 * s, 40 * s, 28 * s); });
    paper(g, "#7fb069", () => { g.moveTo(0, 380); g.quadraticCurveTo(360, 270, W, 390); g.lineTo(W, H); g.lineTo(0, H); });
    paper(g, "#7a4a2b", () => poly(g, 500, 400, 508, 190, 546, 190, 560, 402));
    paper(g, "#2f7a4a", () => { oval(g, 528, 140, 118, 84); oval(g, 452, 176, 66, 52); oval(g, 606, 172, 70, 56); });
    for (const [x, y] of [[470, 150], [540, 110], [592, 176], [520, 190]]) dot(g, TOMATO, x, y, 11);
    paper(g, "#5f9f4f", () => poly(g, 0, 430, W, 416, W, H, 0, H));
  } else if (scene === "class") {
    fill("#e9dfc8", 0, 0, W, H);
    paper(g, "#8a5433", () => poly(g, 242, 40, 786, 36, 790, 296, 238, 300));
    fill("#245043", 256, 54, 516, 230);
    paper(g, "#a8794a", () => poly(g, 0, 416, W, 410, W, H, 0, H));
    fill("#8f6238", 0, 446, W, 5);
  } else if (scene === "night") {
    fill("#16224a", 0, 0, W, H);
    g.fillStyle = WHITE;
    for (let i = 0; i < 46; i++) {
      const s = 1.5 + Math.sin(time * 1.4 + i * 7) + (i === 9 ? 5 + Math.sin(time * 5) * 2 : 0);
      g.fillRect((i * 263) % W, (i * 149) % 330, Math.max(1, s), Math.max(1, s));
    }
    paper(g, "#f3ead8", () => oval(g, 846, 104, 56));
    dot(g, "#d9cdb4", 830, 92, 11);
    dot(g, "#d9cdb4", 864, 122, 8);
    paper(g, "#2b3566", () => poly(g, 0, 400, 130, 300, 190, 346, 330, 270, 460, 380, W, 340, W, H, 0, H));
    paper(g, "#7f3a2e", () => poly(g, 0, 440, W, 426, W, H, 0, H));
    for (let i = 0; i < 12; i++) fill("#6b2f25", i * 90 - 10, 446 + (i % 2) * 34, 60, 5);
  } else if (scene === "blue") {
    fill("#cfeeda", 0, 0, W, H);
    for (const [r, c] of [[430, "#dcf4e4"], [330, "#e9f9ee"], [236, "#f6fdf8"]] as const) dot(g, c, 300, 260, r + Math.sin(time + r) * 4);
  } else {
    fill(BLUE_, 0, 0, W, H);
    paper(g, "#173cb0", () => oval(g, 290, 250, 230));
    g.strokeStyle = "#3f6bf0";
    g.lineWidth = 5;
    for (const k of [0.25, 0.62, 1]) {
      g.beginPath();
      g.ellipse(290, 250, 230 * Math.abs(Math.sin(time * 0.25 + k * 3)), 230, 0, 0, Math.PI * 2);
      g.stroke();
    }
    paper(g, TOMATO, () => poly(g, 0, 418, W, 410, W, H, 0, H));
  }
}

function pizza(g: G, left: number) {
  g.save();
  g.translate(512, 398);
  g.scale(1, 0.42);
  paper(g, WHITE, () => oval(g, 0, 0, 132), 9);
  for (let i = 0; i < left; i++) {
    const [a, b] = [(i / 8) * Math.PI * 2 + 0.03, ((i + 1) / 8) * Math.PI * 2 - 0.03];
    for (const [r, c] of [[116, "#c9803a"], [102, "#ffcf4a"]] as const) {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, r, a, b);
      g.fill();
    }
    const m = (a + b) / 2;
    dot(g, TOMATO, Math.cos(m) * 70, Math.sin(m) * 70, 15);
  }
  g.restore();
  sheet(g, WHITE, 448, 286, 128, 52);
  write(g, `\u2066${left}/8\u2069`, 512, 314, { size: 36 });
}

/** Under the picture, on a strip of paper, with who says it. */
function subtitle(g: G, who: Who, text: string) {
  const [name, tone, ink] = { michael: [t("Michael"), "#1c746e", WHITE], blot: [t("Blot"), INK, WHITE], blue: [t("Blue"), "#4a90ea", INK], duck: [t("The duck"), MARIGOLD, INK] }[who];
  const he = spoken() === "he";
  sheet(g, WHITE, 40, H - 126, W - 80, 100);
  write(g, text, W / 2, H - 70, { size: 33, wide: W - 140 });
  g.font = font(38, true);
  const wide = g.measureText(name).width + 30;
  const x = he ? W - 60 - wide : 60;
  sheet(g, tone, x, H - 158, wide, 42, 2);
  write(g, name, x + wide / 2, H - 134, { size: 38, shout: true, color: ink, most: 1 });
}

/** One moment of a programme. `fact` gives the question and answer number `n` of what you learn. */
export function drawMoment(g: G, { episode, beat, into, seconds, facts }: Moment, time: number, fact: (n: number) => { ask: string; answer: string }) {
  const { scene, beats } = episode;
  const now = beats[beat];
  // It starts where the last line left it
  const said = beats.slice(0, beat + 1);
  const shown = said.findLast((b) => b.show !== undefined)?.show;
  const state = said.findLast((b) => b.who === "blot")?.blot ?? (said.findLast((b) => b.blot)?.blot === "up" ? "up" : undefined);
  const speaks = now && into < seconds * 0.82 && !(now.fact && into > 3);
  const mouth = speaks ? Math.abs(Math.sin(time * 11) * Math.sin(time * 4.3 + 1)) * 0.9 + 0.1 : 0;
  const hop = now?.hop ? Math.max(0, Math.sin(into * 9)) * Math.max(0, 1 - into / 1.05) : 0;
  const act = (who: Who): Act => ({ time, talk: now?.who === who ? mouth : 0, hop: now?.who === who ? hop : 0 });
  back(g, scene, time);

  if (scene === "blue" || scene === "news") {
    const isBlue = scene === "blue";
    if (isBlue) blueGuy(g, 290, 470, 1.16, { ...act("blue"), look: Math.sin(time * 0.7) > 0.55 ? 1 : 0 }, beat % 3 === 1 ? 1 : 0.45);
    else {
      newsDuck(g, 290, 366, 1.2, act("duck"));
      paper(g, "#8a5433", () => poly(g, 60, 402, 530, 396, 560, H, 30, H));
      sheet(g, WHITE, 214, 386, 120, 22, 2);
    }
    if (now?.fact) {
      const { ask, answer } = fact(facts);
      sheet(g, WHITE, 560, 60, 420, 340);
      sheet(g, isBlue ? "#4a90ea" : TOMATO, 560, 40, 420, 54, 2);
      write(g, isBlue ? t("Step by step") : t("Breaking"), 770, 71, { size: 44, shout: true, color: isBlue ? INK : WHITE, most: 1 });
      write(g, ask, 770, 176, { size: 38, wide: 370, most: 4 });
      if (into > 4.2) {
        sheet(g, GREEN, 586, 272, 368, 104, 3);
        write(g, answer, 770, 325, { size: 40, wide: 340, color: WHITE, most: 2 });
      } else write(g, "?", 770, 326, { size: 90, shout: true });
    } else if (now) write(g, shown ? `\u2066${shown}\u2069` : t(episode.name), 770, 210, { size: shown ? 300 : 150, wide: 420, shout: true, color: isBlue ? INK : WHITE });
  } else {
    const up = state === "up" ? 150 + Math.sin(time * 1.5) * 16 + (now?.blot === "up" ? Math.min(1, into / 1.5) * 60 - 60 : 0) : 0;
    const flat = state === "flat" ? (now?.blot === "flat" ? Math.min(1, into * 2.5) : 1) : 0;
    const big = state === "round" ? 1.28 : state === "big" ? 1.18 : 1;
    if (scene === "class" && typeof shown === "string") write(g, `\u2066${shown}\u2069`, 514, 172, { size: 74, color: "#f3ead8", wide: 470, most: 1 });
    michael(g, 262, 452, 1.02, { ...act("michael"), look: now?.who === "blot" ? 1 : Math.sin(time * 0.5) * 0.4 });
    blot(g, 772, 452 - up, 1.04, { ...act("blot"), look: now?.who === "michael" ? -1 : Math.sin(time * 0.6) * 0.4, big }, flat);
    if (scene === "kitchen" && typeof shown === "number") pizza(g, shown);
  }

  if (now) return subtitle(g, now.who, t(now.say));
  g.fillStyle = "rgb(27 23 25 / 0.55)";
  g.fillRect(0, 0, W, H);
  const title = beat < 0;
  sheet(g, title ? MARIGOLD : WHITE, 150, 170, W - 300, 220, 9);
  if (title && scene !== "blue" && scene !== "news") write(g, t("Michael & Blot"), W / 2, 216, { size: 46, shout: true, most: 1 });
  write(g, title ? t(episode.name) : t("To be continued"), W / 2, title && scene !== "blue" && scene !== "news" ? 306 : 284, { size: 116, shout: true, wide: W - 360, most: 1 });
}
