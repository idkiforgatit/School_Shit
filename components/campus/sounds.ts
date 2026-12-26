// Plays what sound-recipes.ts draws. Each sound is made once, in a few versions, so that no two steps are the same.
import { speaker } from "./piano-sound";
import { baked, type Name, type Recipe, versionsOf } from "./sound-recipes";
import { bake, echo, looped, RATE } from "./synth";

const ready = new Map<Name, AudioBuffer[]>();
const buffer = (audio: AudioContext, wave: Float32Array<ArrayBuffer>) => {
  const made = audio.createBuffer(1, wave.length, RATE);
  made.copyToChannel(wave, 0);
  return made;
};
function versions(name: Name, waves = Array.from({ length: versionsOf(name) }, (_, i) => baked(name, i))) {
  const made = waves.map((wave) => buffer(speaker().audio, wave));
  ready.set(name, made);
  return made;
}
let warming: Worker | undefined;
/** Has all sounds made, so that the first of each doesn't stop the picture. */
function warm() {
  if (warming) return;
  warming = new Worker(new URL("./sound-worker.ts", import.meta.url), { type: "module" });
  warming.onmessage = ({ data }: { data: { name: Name; waves: Float32Array<ArrayBuffer>[] } }) => void (ready.has(data.name) || versions(data.name, data.waves));
}

/** A browser only lets a page make sound after a first tap or key. */
const may = () => Boolean(navigator.userActivation?.hasBeenActive);
const last = new Map<Name, number>();
/** `loud` from 0 to 1 is how near it is, more is harder. `pan` is from the left, -1, to the right, 1. */
function play(name: Name, loud = 1, { pan = 0, rate = 1, vary = 0.04, wait = 0 } = {}) {
  if (!(loud > 0.004) || !may()) return;
  const { audio, to } = speaker();
  if (audio.state === "suspended") void audio.resume();
  warm();
  const all = ready.get(name) ?? versions(name);
  // Never the same one twice running
  const i = all.length < 2 ? 0 : ((last.get(name) ?? 0) + 1 + Math.floor(Math.random() * (all.length - 1))) % all.length;
  last.set(name, i);
  const source = new AudioBufferSourceNode(audio, { buffer: all[i], playbackRate: rate * (1 + (Math.random() * 2 - 1) * vary) });
  // Far away the high part gets lost first
  let end: AudioNode = source;
  if (loud < 0.7) end = end.connect(new BiquadFilterNode(audio, { type: "lowpass", frequency: 900 + 14000 * loud ** 1.3, Q: 0.3 }));
  end = end.connect(new GainNode(audio, { gain: loud }));
  if (pan) end = end.connect(new StereoPannerNode(audio, { pan: Math.max(-1, Math.min(1, pan)) }));
  end.connect(to);
  source.start(audio.currentTime + wait);
}

/** What you walk on. */
export type Ground = "wood" | "tile" | "concrete" | "grass" | "earth";
const near = (name: Name, much = 1) => (loud = 1) => play(name, loud * much);
const side = (name: Name) => (loud: number, pan: number) => play(name, loud, { pan });

export const sounds = {
  /** One foot. `hard` is 1 for walking. */
  step: (on: Ground, hard = 1) => play(on, hard, { vary: 0.08 }),
  land: near("land"),
  tap: near("tap"),
  /** `hard` is the speed it hit with. */
  bounce: (hard: number) => play("bounce", Math.min(1, hard / 6), { rate: 0.92 + Math.min(1, hard / 6) * 0.12 }),
  ring: () => play("rim"),
  clap: near("clap"),
  net: near("net"),
  /** A balloon. */
  pop: near("pop"),
  whoosh: near("whoosh"),
  /** Paper on paper. */
  crumple: () => play("crumple", 1, { vary: 0.12 }),
  /** Somebody lands on somebody. The higher the heap, `up` from 0 to 1, the higher the "oof". */
  thump(up: number) {
    play("thump");
    play("oof", 1, { rate: 0.9 + up * 0.6, wait: 0.05 });
  },
  wrong: () => play("wrong", 1, { vary: 0 }),
  /** One syllable of somebody on TV. */
  babble: (pitch: number, loud: number) => play("babble", loud, { rate: Math.max(0.6, Math.min(1.7, pitch / 160)) }),

  /* The hunt. `loud`, 0 to 1, is how near Blot is, and `pan` which side it is on. */
  heart: near("heart"),
  /** One of its feet, wet. */
  squelch: side("squelch"),
  breath: side("breath"),
  growl: side("growl"),
  /** One wheel after the other over the gap between two rails. */
  clack: near("clack"),
  /** The cart rolling. Call what you get every frame with how fast, 0 to 1, and once with -1 to end it. */
  rumble() {
    let on: { sources: AudioBufferSourceNode[]; tone: BiquadFilterNode; volume: GainNode; iron: GainNode } | undefined;
    return (fast: number) => {
      if (fast < 0) return void on?.sources.forEach((source) => source.stop());
      if (!may()) return;
      const { audio, to } = speaker();
      if (!on) {
        const loop = (loud: number, draw: Recipe[3]) => new AudioBufferSourceNode(audio, { buffer: buffer(audio, looped(bake(3, loud, 1, draw))), loop: true });
        const wheels = loop(0.6, (s) => {
          s.air(90, 1, 3, { kind: "low", attack: 0.01, swell: false, flutter: [7, 0.35] });
          for (let at = 0; at < 3; at += 0.25) s.air(s.from(120, 190), 0.8, 0.5, { at, q: 1.4, swell: true });
          for (let at = 0; at < 3; at += 0.25) s.air(s.from(380, 520), 0.35, 0.5, { at, q: 2, swell: true });
        });
        const rails = loop(0.14, (s) => {
          for (let at = 0; at < 3; at += 0.25) for (const pitch of [1240, 1870, 2660]) s.air(pitch * s.from(0.99, 1.01), 0.5, 0.5, { at, q: 26, swell: true });
        });
        on = { sources: [wheels, rails], tone: new BiquadFilterNode(audio, { type: "lowpass" }), volume: new GainNode(audio, { gain: 0 }), iron: new GainNode(audio, { gain: 0 }) };
        wheels.connect(on.tone).connect(on.volume).connect(to);
        rails.connect(on.iron).connect(to);
        on.sources.forEach((source) => source.start());
      }
      const now = audio.currentTime;
      on.tone.frequency.setTargetAtTime(220 + 1500 * fast, now, 0.1);
      on.sources.forEach((source) => source.playbackRate.setTargetAtTime(0.65 + 0.7 * fast, now, 0.1));
      on.volume.gain.setTargetAtTime(Math.sqrt(fast), now, 0.1);
      on.iron.gain.setTargetAtTime(fast * fast, now, 0.2);
    };
  },
  /** Burned by a right answer. */
  screech: (pan: number) => play("screech", 1, { pan }),
  /** A locker door: shut, or shaken. */
  clang: (hard: number) => play("clang", hard, { vary: 0.08 }),
  /** The lever of the fuse box, and all that hums dying down. */
  powerCut: () => play("powerCut", 1, { vary: 0 }),
  lampOn: near("lampOn"),

  /* What you touch in the lounge (pokes.ts). `loud`, 0 to 1, is how near it is. */
  click: near("click"),
  purr: near("purr"),
  meow: near("meow", 1.5),
  rustle: near("rustle"),
  poof: near("poof"),
  dice: near("dice"),
  /** A table tennis ball: on the bat it is lower. */
  tick: (loud: number, bat: boolean) => play(bat ? "bat" : "ball", loud),
  thunk: near("thunk"),
  jingle: (loud: number) => play("jingle", loud, { vary: 0 }),

  /* The kitchen (kitchen.ts). `loud` as above. */
  crunch: near("crunch"),
  /** Something soft. */
  munch: near("munch"),
  slurp: near("slurp"),
  /** Old wood. */
  creak: near("creak"),
  tada: (loud: number) => play("tada", loud, { vary: 0 }),
  ding: (loud: number) => play("ding", loud, { vary: 0 }),
  /** A door of the oven or the fridge. */
  door: near("door"),
  /** Half a second of the microwave. */
  hum: (loud: number) => play("hum", loud, { vary: 0 }),
  bang: near("bang"),
  whistle: near("whistle"),
  /** A can lands in the machine. */
  clunk: near("clunk"),
  fizz: near("fizz"),
  /** Something burns. */
  alarm: (loud: number) => play("alarm", loud, { vary: 0 }),
};

/* ---------- where you are ---------- */

type Air = {
  /** The echo: seconds, how dark, and how much of it. */
  room: [seconds: number, dark: number, much: number];
  /** The air you hear when nothing happens: how high, how loud, and how much it comes and goes. */
  air: [pitch: number, loud: number, gusts: number];
  /** Lamps and pipes. */
  hum: number;
  /** What sounds by itself, by day and by night, and how many seconds apart. */
  life: [day: Name[], night: Name[], from: number, till: number];
};
const PLACES = {
  yard: { room: [0.5, 0.5, 0.05], air: [620, 0.075, 0.65], hum: 0, life: [["bird"], ["cricket"], 5, 16] },
  lounge: { room: [0.45, 0.35, 0.16], air: [260, 0.03, 0.15], hum: 0, life: [["bird", "settle", "settle"], ["settle", "cricket"], 14, 34] },
  hall: { room: [1.2, 0.3, 0.34], air: [320, 0.032, 0.2], hum: 0, life: [["settle", "pipe"], ["settle", "pipe"], 14, 34] },
  class: { room: [0.65, 0.3, 0.24], air: [280, 0.026, 0.15], hum: 0, life: [["bird", "settle"], ["settle", "pipe"], 16, 40] },
  basement: { room: [0.8, 0.45, 0.26], air: [170, 0.05, 0.1], hum: 0.08, life: [["pipe", "drip", "settle"], ["pipe", "drip", "settle"], 10, 26] },
  rails: { room: [2.4, 0.5, 0.5], air: [230, 0.075, 0.5], hum: 0.1, life: [["drip", "drip", "pipe"], ["drip", "drip", "pipe"], 5, 14] },
  secret: { room: [1.3, 0.55, 0.42], air: [190, 0.055, 0.4], hum: 0, life: [["drip"], ["drip"], 5, 14] },
} satisfies Record<string, Air>;
export type Setting = keyof typeof PLACES;
/** The least seconds between two things that sound by themselves. */
export const REST = Math.min(...Object.values(PLACES).map((place) => place.life[2]));

let nature = true;
/** The wind, the birds and the pipes, on or off: see settings.tsx. */
export function setNature(on: boolean) {
  nature = on;
  dispatchEvent(new Event("nature"));
}

/** The sound of the place itself. Call `tick` every frame with where you are. */
export function createAtmosphere() {
  let on: { air: GainNode; gust: GainNode; tone: BiquadFilterNode; hum: GainNode; all: GainNode; stop: () => void } | undefined;
  const rooms = new Map<Setting, { into: GainNode; much: GainNode }>();
  let place: Setting | undefined;
  let [next, gust] = [3, 0];
  // No wind while you look at another page, or when you turned it off
  const loud = () => Number(!document.hidden && nature);
  const hide = () => void on?.all.gain.setTargetAtTime(loud(), speaker().audio.currentTime, 0.1);
  addEventListener("nature", hide);
  document.addEventListener("visibilitychange", hide);

  function start() {
    const { audio, dry } = speaker();
    const [air, gust, hum, all] = [0, 1, 0, loud()].map((gain) => new GainNode(audio, { gain }));
    const tone = new BiquadFilterNode(audio, { type: "lowpass", frequency: 300, Q: 0.4 });
    const hiss = new AudioBufferSourceNode(audio, { buffer: buffer(audio, looped(bake(6, 1, 3, (s) => s.air(500, 1, 6, { kind: "low", q: 0.5, attack: 0.01, flutter: [0.33, 0.2] })))), loop: true });
    const lamps = new AudioBufferSourceNode(audio, { buffer: buffer(audio, bake(1, 0.1, 4, (s) => [100, 200, 300, 500].forEach((pitch, i) => s.tone(pitch, 1 / (i + 1) ** 1.3, 1e6)))), loop: true });
    hiss.connect(tone).connect(gust).connect(air).connect(all);
    lamps.connect(hum).connect(all);
    all.connect(dry);
    hiss.start();
    lamps.start();
    return { air, gust, tone, hum, all, stop: () => [hiss, lamps].forEach((source) => source.stop()) };
  }

  return {
    tick(where: Setting, delta: number, night: boolean) {
      if (!may()) return;
      if (!on) return void (on = start()); // the echo in the next frame, or both together stop the picture
      const { audio, to, dry } = speaker();
      const now = audio.currentTime;
      const { room, air, hum, life } = PLACES[where] as Air;
      if (place !== where) {
        place = where;
        // Every place has its own echo, made the first time you are there. Only the one you are in gets something to answer
        if (!rooms.has(where)) {
          const answer = audio.createBuffer(2, Math.round(room[0] * audio.sampleRate), audio.sampleRate); // a convolver takes no other rate
          for (const ear of [0, 1]) answer.copyToChannel(echo(room[0], room[1], ear + 2, audio.sampleRate), ear);
          const [into, much] = [new GainNode(audio, { gain: 0 }), new GainNode(audio, { gain: room[2] })];
          to.connect(into).connect(new ConvolverNode(audio, { buffer: answer })).connect(much).connect(dry);
          rooms.set(where, { into, much });
        }
        for (const [name, { into }] of rooms) into.gain.setTargetAtTime(Number(name === where), now, 0.15);
        on.air.gain.setTargetAtTime(air[1] * 1.5, now, 0.5);
        on.tone.frequency.setTargetAtTime(air[0], now, 0.5);
        on.hum.gain.setTargetAtTime(hum, now, 0.5);
      }
      if ((gust -= delta) < 0) {
        gust = 1.5 + Math.random() * 3;
        on.gust.gain.setTargetAtTime(1 - air[2] * Math.random(), now, 1.1);
      }
      if (nature && (next -= delta) < 0) {
        const [day, dark, from, till] = life;
        next = from + Math.random() * (till - from);
        const names = night ? dark : day;
        const name = names[Math.floor(Math.random() * names.length)];
        // Birds that you hear indoors are outside
        play(name, where !== "yard" && (name === "bird" || name === "cricket") ? 0.3 : 0.45 + Math.random() * 0.55, { pan: Math.random() * 1.6 - 0.8, vary: 0.08 });
      }
    },
    dispose() {
      document.removeEventListener("visibilitychange", hide);
      removeEventListener("nature", hide);
      on?.stop();
      for (const { into, much } of rooms.values()) {
        speaker().to.disconnect(into);
        much.disconnect();
      }
      on = undefined;
      rooms.clear();
    },
  };
}
