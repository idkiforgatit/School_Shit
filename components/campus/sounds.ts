// Everything the game sounds like, drawn by synth.ts, so there is nothing to download. Each sound is made once, in a few versions, so that no two steps are the same.
import { speaker } from "./piano-sound";
import { bake, echo, looped, RATE, type Sketch } from "./synth";

/** How long, how loud (1 is somebody talking to you), how many versions, and what it is made of. */
type Recipe = [seconds: number, loud: number, versions: number, draw: (s: Sketch, version: number) => void];

/** Something of thin steel. */
const SHEET = [[148, 0.7, 0.3], [233, 0.9, 0.45], [371, 0.7, 0.5], [518, 0.55, 0.42], [764, 0.5, 0.38], [1093, 0.4, 0.3], [1487, 0.32, 0.26], [2210, 0.25, 0.2], [3140, 0.16, 0.13], [4420, 0.1, 0.08]] as const;
/** A bar with a pipe under it, and one of steel. */
const marimba = (s: Sketch, pitch: number, at: number, loud = 1, long = 0.5) => {
  s.ring([[pitch, 1, long], [pitch * 3.93, 0.22, long * 0.22], [pitch * 9.4, 0.06, 0.05]], loud, { at, attack: 0.002 });
  s.air(1800, 0.12 * loud, 0.015, { at, q: 0.7 });
};
const bell = (s: Sketch, pitch: number, at: number, loud = 1, long = 1.1) => {
  s.ring([[pitch, 1, long], [pitch * 1.003, 0.5, long * 0.9], [pitch * 2.76, 0.32, long * 0.45], [pitch * 5.4, 0.12, long * 0.2]], loud, { at, attack: 0.0015 });
};
const crumple = (s: Sketch) => {
  s.cracks(1300, 7000, 0.9, 0.3, 75, { long: 0.007, q: 1.4 });
  s.air([1500, 3400, 1900], 0.16, 0.36, { swell: true, q: 0.6 });
  s.air(420, 0.25, 0.12, { q: 0.8, attack: 0.02 });
};

const RECIPES = {
  /* Feet. The heel, and then the ball of the foot */
  wood: [0.22, 0.3, 5, (s) => {
    const at = s.from(0.045, 0.06);
    s.ring([[s.from(92, 108), 1, 0.09], [s.from(205, 235), 0.55, 0.06], [s.from(430, 500), 0.25, 0.035]]);
    s.air(s.from(900, 1300), 0.35, 0.022, { q: 0.8 });
    s.ring([[s.from(130, 150), 0.35, 0.05], [s.from(330, 370), 0.16, 0.03]], 1, { at });
    s.air(s.from(1600, 2300), 0.16, 0.03, { at, q: 0.7, attack: 0.004 });
  }],
  tile: [0.2, 0.32, 5, (s) => {
    const at = s.from(0.04, 0.055);
    s.ring([[s.from(118, 132), 0.6, 0.05], [s.from(900, 1080), 0.22, 0.025], [s.from(2100, 2500), 0.16, 0.016]]);
    s.air(s.from(1800, 2500), 0.55, 0.018, { q: 0.9 });
    s.air(s.from(2600, 3600), 0.22, 0.04, { at, q: 0.8, attack: 0.005 });
  }],
  concrete: [0.22, 0.28, 5, (s) => {
    const at = s.from(0.045, 0.06);
    s.ring([[s.from(84, 98), 1, 0.055]]);
    s.air(s.from(620, 820), 0.6, 0.03, { q: 0.7 });
    s.cracks(1800, 5200, 0.35, 0.07, 9, { at, long: 0.005 });
    s.air(s.from(1500, 2100), 0.2, 0.05, { at, q: 0.6, attack: 0.008 });
  }],
  grass: [0.3, 0.22, 5, (s) => {
    s.air([300, 180], 0.7, 0.07, { kind: "low", attack: 0.006 });
    s.cracks(1300, 4200, 0.5, 0.15, 30, { long: 0.008, q: 1.1 });
    s.air([1500, 2400, 1400], 0.3, 0.2, { swell: true, q: 0.6 });
  }],
  earth: [0.28, 0.3, 5, (s) => {
    s.ring([[s.from(70, 84), 1, 0.07]]);
    s.air([520, 300], 0.8, 0.06, { kind: "low", attack: 0.004 });
    s.cracks(900, 4200, 0.75, 0.14, 22, { at: 0.012, long: 0.007, q: 1.6 });
  }],
  /** Back on the ground after a jump. */
  land: [0.3, 0.6, 3, (s) => {
    s.tone([120, 52], 1, 0.13, { attack: 0.003 });
    s.air([700, 260], 0.8, 0.09, { kind: "low" });
    s.air(1700, 0.3, 0.03, { at: 0.012 });
    s.air([1200, 2400], 0.1, 0.16, { swell: true, q: 0.6, at: 0.03 }); // clothes
  }],

  /* The yard */
  bounce: [0.3, 0.65, 3, (s) => {
    s.tone([150, 88], 1, 0.13, { attack: 0.002 });
    s.ring([[s.from(180, 195), 0.6, 0.1], [s.from(305, 330), 0.3, 0.07], [s.from(615, 650), 0.2, 0.075], [s.from(1180, 1260), 0.08, 0.04]]);
    s.air(1500, 0.5, 0.012, { q: 0.6 });
  }],
  rim: [1, 0.5, 2, (s) => {
    s.ring([[412, 0.7, 0.5], [676, 0.9, 0.75], [1131, 0.6, 0.6], [1668, 0.4, 0.42], [2391, 0.28, 0.3], [3520, 0.14, 0.16]]);
    s.air(2200, 0.5, 0.012);
    s.cracks(1800, 5200, 0.14, 0.25, 9, { at: 0.03, long: 0.012, q: 5 }); // the chain of the net
  }],
  clap: [0.16, 0.6, 4, (s) => {
    for (const at of [0, s.from(0.004, 0.008), s.from(0.011, 0.016)]) s.air(s.from(1000, 1700), 0.7, 0.03, { at, q: 1.1 });
    s.air(2600, 0.2, 0.07, { at: 0.012, q: 0.7 });
  }],
  net: [0.5, 0.45, 2, (s) => {
    s.air([1700, 4200, 2600], 0.8, 0.3, { swell: true, q: 0.7, flutter: [38, 0.5] });
    s.cracks(2500, 6500, 0.3, 0.22, 16, { at: 0.08 });
  }],
  pop: [0.25, 0.9, 3, (s) => {
    s.air(2600, 1, 0.012, { kind: "low", attack: 0.0003 });
    s.tone([620, 150], 0.7, 0.05, { attack: 0.0005 });
    s.air([2400, 700], 0.3, 0.1, { at: 0.004, q: 0.6 });
    s.cracks(1500, 4500, 0.12, 0.12, 7, { at: 0.05 }); // the pieces come down
  }],
  whoosh: [0.4, 0.5, 3, (s) => {
    s.air([380, s.from(1300, 1700), 520], 1, 0.32, { swell: true, q: 1.3 });
    s.air([1400, 3600, 1500], 0.3, 0.3, { swell: true, q: 0.7, at: 0.015 });
  }],
  thump: [0.45, 0.8, 3, (s) => {
    s.tone([118, 46], 1, 0.17, { attack: 0.002 });
    s.air([560, 220], 0.9, 0.1, { kind: "low" });
    s.air([1500, 900], 0.28, 0.12, { at: 0.01, q: 0.6 }); // clothes on clothes
  }],
  oof: [0.32, 0.4, 3, (s) => s.voice([s.from(205, 235), 200, 150], [[560, 430], [920, 720], [2500, 2300]], 1, 0.24, { swell: true, breath: 0.35, rough: 0.05 })],

  /* Paper, cloth and small things */
  crumple: [0.45, 0.5, 5, crumple],
  rustle: [0.5, 0.35, 3, (s) => {
    s.air([1300, 3200, 1500], 0.6, 0.42, { swell: true, q: 0.5, flutter: [17, 0.6] });
    s.cracks(2200, 7000, 0.3, 0.34, 28);
  }],
  poof: [0.5, 0.55, 3, (s) => {
    s.air([420, 160], 1, 0.16, { kind: "low", attack: 0.008 });
    s.air([900, 2600, 1100], 0.14, 0.4, { swell: true, q: 0.5, at: 0.02 }); // the air goes out
  }],
  dice: [0.9, 0.45, 3, (s) => {
    for (let i = 0, at = 0, gap = 0.12; i < 9; i++, at += gap * s.from(0.7, 1.2), gap *= 0.8) {
      s.ring([[s.from(1900, 2500), 0.6, 0.022], [s.from(3600, 4600), 0.35, 0.012], [s.from(290, 350), 0.35, 0.03]], 1 - i / 11, { at, attack: 0.0004 });
      s.air(3000, 0.25 * (1 - i / 11), 0.006, { at });
    }
  }],
  ball: [0.12, 0.5, 4, (s) => {
    s.ring([[s.from(1180, 1290), 1, 0.045], [s.from(2700, 3000), 0.4, 0.022], [s.from(5600, 6300), 0.2, 0.012], [310, 0.3, 0.03]], 1, { attack: 0.0004 });
    s.air(3500, 0.3, 0.005);
  }],
  bat: [0.12, 0.5, 4, (s) => {
    s.ring([[s.from(690, 760), 1, 0.05], [s.from(1650, 1850), 0.35, 0.025], [260, 0.5, 0.04]], 1, { attack: 0.0006 });
    s.air(1500, 0.4, 0.012, { q: 0.6 });
  }],
  thunk: [0.25, 0.55, 3, (s) => {
    s.ring([[s.from(150, 170), 1, 0.1], [s.from(390, 430), 0.5, 0.06], [s.from(820, 900), 0.25, 0.03]]);
    s.air(1900, 0.6, 0.012);
  }],
  click: [0.08, 0.35, 3, (s) => {
    s.ring([[1750, 0.5, 0.014], [3150, 0.4, 0.008]], 1, { attack: 0.0004 });
    s.ring([[1300, 0.7, 0.02], [2600, 0.4, 0.01], [340, 0.4, 0.02]], 1, { at: 0.016, attack: 0.0004 });
  }],
  /** A button on the screen. */
  tap: [0.07, 0.13, 3, (s) => {
    s.tone([s.from(560, 600), 420], 1, 0.045, { attack: 0.002 });
    s.air(2400, 0.16, 0.008);
  }],
  creak: [1.1, 0.4, 3, (s) => {
    const [low, high] = [s.from(24, 32), s.from(62, 84)];
    s.voice([low, high * 0.6, high, low * 1.3, low], [[430, 520, 470], [1080, 1240, 1130], [2300, 2500, 2350]], 1, 0.95, { swell: true, rough: 0.8, breath: 0.02, q: 11, flutter: [5, 0.4] });
  }],

  /* Notes */
  wrong: [0.7, 0.5, 1, (s) => {
    marimba(s, 311, 0, 1, 0.4);
    marimba(s, 233, 0.15, 1.1, 0.5);
  }],
  jingle: [1.3, 0.5, 1, (s) => [784, 988, 1175, 1568].forEach((pitch, i) => {
    bell(s, pitch, i * 0.075, 0.6 + i * 0.1, i === 3 ? 0.95 : 0.6);
    marimba(s, pitch / 2, i * 0.075, 0.5, 0.35);
  })],
  tada: [1.7, 0.65, 1, (s) => {
    const horns = (notes: number[], at: number, long: number) => notes.forEach((pitch) => [-1.5, 1.5].forEach((off) => s.voice([pitch * 0.97 + off, pitch + off, pitch + off, pitch + off], [[500, 1500, 1100, 700], [900, 2600, 2000, 1200]], 0.4, long, { at, attack: 0.03, q: 0.9, breath: 0.02 })));
    horns([262, 392, 523], 0, 0.34);
    horns([349, 440, 523], 0.17, 0.34);
    horns([392, 523, 659, 784], 0.36, 1.2);
    bell(s, 1568, 0.38, 0.3, 1.1);
    s.air([5200, 8000], 0.16, 0.7, { at: 0.36, kind: "high", q: 0.6 }); // a cymbal
  }],
  ding: [1.7, 0.5, 1, (s) => {
    bell(s, 1175, 0, 1, 1.6);
    s.air(2600, 0.3, 0.008);
  }],

  /* The hunt */
  heart: [0.55, 0.75, 1, (s) => {
    for (const [at, loud, pitch] of [[0, 1, 62], [0.2, 0.7, 54]]) {
      s.tone([pitch * 1.4, pitch], loud, 0.17, { at, attack: 0.008 });
      s.tone([pitch * 3.4, pitch * 2.2], loud * 0.45, 0.1, { at, attack: 0.004 });
      s.air([460, 200], loud * 0.4, 0.06, { at, kind: "low" }); // for the speaker of a phone
    }
  }],
  squelch: [0.4, 0.6, 4, (s) => {
    s.tone([105, 52], 0.8, 0.11, { attack: 0.004 });
    s.air([350, s.from(900, 1400), 420], 0.9, 0.17, { q: 5, attack: 0.01, flutter: [s.from(28, 45), 0.7] });
    for (let i = 0; i < 5; i++) {
      const pitch = s.from(380, 900);
      s.tone([pitch, pitch * s.from(1.5, 2.2)], 0.35, s.from(0.02, 0.045), { at: s.from(0.05, 0.24), attack: 0.004 });
    }
  }],
  breath: [1.3, 0.35, 3, (s) => {
    s.air([420, 760, 380], 1, 1.1, { swell: true, q: 2.6 });
    s.air([1500, 2300, 1300], 0.35, 1.1, { swell: true, q: 1.8 });
    s.voice([38, 46, 34], [[300, 420, 280], [820, 980, 760]], 0.5, 1.1, { swell: true, rough: 1.2, breath: 0.6, q: 4 });
  }],
  growl: [1.35, 0.75, 3, (s) => {
    const pitch = s.from(56, 66);
    for (const off of [1, 1.06]) s.voice([pitch * off, pitch * 1.25 * off, pitch * 0.72 * off], [[260, 520, 300], [680, 1150, 720], [1900, 2300, 1800]], 0.8, 1.25, { swell: true, rough: 1.1, breath: 0.4, q: 4, flutter: [s.from(19, 26), 0.55] });
    s.tone([48, 40], 0.7, 1.2, { swell: true });
  }],
  screech: [1.7, 0.5, 2, (s) => {
    s.voice([480, 860, 660, 270], [[800, 1300, 1000, 600], [1700, 2300, 1900, 1300], [2700, 3100, 2700, 2100]], 1, 1.6, { attack: 0.015, rough: 0.9, breath: 0.5, q: 5, flutter: [47, 0.45] });
    s.voice([310, 560, 420, 160], [[700, 1100, 600], [1700, 2200, 1500]], 0.6, 1.5, { attack: 0.03, rough: 1, q: 4 });
    s.air([3200, 1700], 0.2, 0.7, { q: 0.7 }); // it hisses where it burns
  }],
  clang: [1, 0.75, 4, (s) => {
    s.ring(SHEET.map(([pitch, loud, seconds]) => [pitch * s.from(0.94, 1.06), loud * s.from(0.6, 1.2), seconds * s.from(0.8, 1.4)] as const));
    s.tone([130, 70], 0.8, 0.1, { attack: 0.001 });
    s.air(2400, 0.7, 0.02, { q: 0.6 });
    for (let i = 0; i < 4; i++) s.ring([[s.from(900, 1300), 0.2, 0.05], [s.from(2300, 3000), 0.14, 0.03]], 1 - i * 0.2, { at: s.from(0.05, 0.09) + i * s.from(0.04, 0.06) }); // the latch
  }],
  powerCut: [2.2, 0.8, 1, (s) => {
    s.ring([[210, 1, 0.12], [640, 0.6, 0.1], [1480, 0.4, 0.07]]);
    s.air(2000, 0.9, 0.02);
    s.ring([[160, 0.9, 0.16], [430, 0.4, 0.1]], 1, { at: 0.07 });
    s.voice([120, 96, 58, 30, 18], [[900, 600, 300, 160], [1900, 1200, 600, 300]], 0.8, 1.9, { at: 0.08, attack: 0.02, q: 1.2 });
    s.cracks(2500, 7000, 0.35, 0.4, 12, { at: 0.02, fade: true }); // sparks
  }],
  lampOn: [0.9, 0.35, 2, (s) => {
    for (const at of [0, 0.09, 0.24]) s.ring([[1500, 0.5, 0.04], [2600, 0.3, 0.03]], at ? 0.7 : 1, { at });
    s.voice([100, 100], [[700, 600], [1900, 1700]], 0.35, 0.6, { at: 0.25, attack: 0.03, q: 2 });
  }],

  /* The railway */
  clack: [0.35, 0.4, 3, (s) => {
    for (const [at, loud] of [[0, 1], [0.075, 0.8]]) {
      s.ring([[s.from(330, 350), 0.6, 0.09], [s.from(760, 800), 0.5, 0.08], [s.from(1690, 1780), 0.3, 0.06], [s.from(2900, 3100), 0.12, 0.03]], loud, { at });
      s.tone([110, 74], 0.9 * loud, 0.07, { at });
      s.air(1700, 0.4 * loud, 0.01, { at });
    }
  }],

  /* Cats */
  purr: [2.6, 0.4, 1, (s) => {
    // In, and out a little lower
    for (const [from, till, rate, loud] of [[0, 1.05, 27, 0.75], [1.2, 2.45, 24, 1]]) for (let at = from; at < till; at += (1 / rate) * s.from(0.94, 1.06)) {
      const k = Math.sin((Math.PI * (at - from)) / (till - from)) ** 0.6;
      s.air([s.from(280, 340), 170], loud * k, 0.034, { at, q: 1.6, attack: 0.004 });
      s.air(s.from(850, 1100), 0.22 * loud * k, 0.02, { at, q: 1.2, attack: 0.003 });
    }
  }],
  meow: [0.95, 0.55, 5, (s, i) => {
    const high = [1, 1.1, 0.9, 1.18, 0.96][i];
    const long = [0.7, 0.55, 0.85, 0.4, 0.75][i];
    const pitch = [430, 610, 700, 680, 590, 440].map((p) => p * high);
    // m, ee, a, oo
    s.voice(pitch, [[350, 420, 800, 980, 760, 420], [900, 2350, 2150, 1700, 1250, 850], [2700, 3300, 3200, 3000, 2800, 2600]], 1, long, { attack: 0.07, swell: true, rough: 0.06, breath: 0.12, q: 6 });
  }],

  /* The kitchen */
  crunch: [0.4, 0.6, 4, (s) => {
    s.cracks(900, 5200, 1, 0.26, 26, { long: 0.012, q: 1.8, fade: true });
    s.air([700, 420], 0.4, 0.07, { kind: "low" });
  }],
  munch: [0.6, 0.4, 3, (s) => {
    for (const at of [0, 0.17, 0.36]) {
      s.air([420, s.from(650, 850), 380], 0.8, 0.11, { at, q: 2.2, attack: 0.012 });
      s.cracks(1200, 3200, 0.22, 0.08, 7, { at });
    }
  }],
  slurp: [0.7, 0.45, 2, (s) => s.air([700, 1300, 2500, 3300], 1, 0.6, { q: 5, attack: 0.05, swell: true, flutter: [31, 0.85] })],
  splat: [0.4, 0.6, 3, (s) => {
    s.tone([170, 62], 0.8, 0.09, { attack: 0.002 });
    s.air([1300, 420], 1, 0.12, { q: 0.8 });
    s.air([700, 1200, 500], 0.4, 0.14, { at: 0.03, q: 4, flutter: [36, 0.7] });
  }],
  collapse: [1.1, 0.85, 1, (s) => {
    for (const [i, at] of [0, 0.09, 0.2, 0.28, 0.42, 0.6].entries()) {
      s.tone([170 - i * 10, 55], 0.8 - i * 0.09, 0.12, { at, attack: 0.002 });
      s.air([s.from(1100, 1700), 380], 0.9 - i * 0.12, 0.15, { at, q: 0.8 });
      s.air([600, 1200, 500], 0.3, 0.12, { at: at + 0.03, q: 4, flutter: [33, 0.7] });
    }
  }],
  door: [0.45, 0.45, 3, (s) => {
    s.air([500, 1100], 0.35, 0.06, { q: 1.4, attack: 0.02 }); // the rubber lets go
    s.tone([108, 66], 1, 0.13, { at: 0.05, attack: 0.003 });
    s.air([600, 260], 0.7, 0.08, { at: 0.05, kind: "low" });
    s.ring([[s.from(2100, 2500), 0.12, 0.12], [s.from(2900, 3400), 0.1, 0.09]], 1, { at: 0.075 }); // bottles
  }],
  hum: [0.72, 0.2, 1, (s) => {
    for (const [pitch, loud] of [[100, 0.8], [200, 0.5], [300, 0.25], [400, 0.14]]) s.tone(pitch, loud, 0.7, { swell: true });
    s.air(900, 0.35, 0.7, { swell: true, q: 0.6 });
  }],
  bang: [1.6, 1.25, 1, (s) => {
    s.air([5000, 700, 160], 1, 1.2, { kind: "low", attack: 0.001 });
    s.tone([110, 34], 1.1, 0.6, { attack: 0.002 });
    s.air(3200, 0.8, 0.02);
    s.cracks(700, 4200, 0.35, 0.9, 30, { at: 0.12, long: 0.014, fade: true });
  }],
  whistle: [1.4, 0.35, 1, (s) => {
    s.tone([740, 1090, 1150, 1160], 0.7, 1.2, { swell: true, flutter: [23, 0.35] });
    s.tone([1480, 2180, 2300, 2320], 0.14, 1.2, { swell: true, flutter: [23, 0.35] });
    s.air([1700, 2600, 2900], 0.4, 1.25, { swell: true, q: 1.4 });
  }],
  clunk: [0.7, 0.65, 2, (s) => {
    s.tone([170, 90], 1, 0.1, { attack: 0.002 });
    s.ring([[372, 0.6, 0.16], [810, 0.5, 0.14], [1520, 0.35, 0.1], [2740, 0.2, 0.07]]);
    s.ring([[640, 0.4, 0.12], [1190, 0.3, 0.09], [2300, 0.18, 0.05]], 0.8, { at: 0.13 });
    s.ring([[640, 0.4, 0.08], [1190, 0.3, 0.06]], 0.4, { at: 0.22 });
  }],
  fizz: [1.1, 0.25, 2, (s) => {
    s.air(2200, 0.5, 0.014); // psst
    s.air([2600, 4200], 0.8, 0.9, { attack: 0.01, q: 0.6 });
    s.cracks(2600, 6000, 0.5, 0.9, 70, { fade: true, long: 0.004 });
  }],
  alarm: [0.8, 0.26, 1, (s) => {
    for (const at of [0, 0.3]) s.ring([[1245, 1, 0.45], [2490, 0.2, 0.3]], 1, { at, attack: 0.008 });
  }],
  /** One syllable of somebody on TV, at 160 Hz. */
  babble: [0.13, 0.17, 6, (s, i) => s.voice([172, 160, 146], [[[300, 420], [700, 640], [480, 560], [320, 300], [620, 400], [420, 680]][i], [[2200, 1900], [1200, 1300], [1800, 1100], [850, 1500], [1050, 2000], [900, 1250]][i], [2600]], 1, 0.11, { attack: 0.012, breath: 0.08 })],

  /* What lives there by itself */
  bird: [1.5, 0.12, 6, (s, i) => {
    if (i < 3) for (let n = 0, at = 0; n < 4 + i * 2; n++, at += s.from(0.09, 0.2)) {
      const pitch = s.from(1900, 2700);
      s.tone([pitch, pitch * s.from(1.1, 1.35), pitch * s.from(0.8, 1.05)], s.from(0.5, 1), s.from(0.05, 0.12), { at, swell: true });
    }
    else if (i < 5) for (let n = 0; n < 2 + (i - 3); n++) s.tone(n % 2 ? [2050, 2000] : [2600, 2540], 1, 0.2, { at: n * 0.24, swell: true }); // a tit
    else for (let n = 0; n < 9; n++) s.tone([2300, 3000, 2400], 0.4 + n * 0.06, 0.04, { at: n * 0.055, swell: true });
  }],
  cricket: [0.9, 0.04, 2, (s) => {
    for (const from of [0, 0.42]) for (let n = 0; n < 4; n++) s.tone(s.from(3150, 3200), 1, 0.03, { at: from + n * 0.045, swell: true });
  }],
  drip: [0.25, 0.22, 4, (s) => {
    const pitch = s.from(700, 1250);
    s.air(4200, 0.15, 0.004);
    s.tone([pitch, pitch * 1.25, pitch * 1.9], 1, 0.07, { at: 0.012, attack: 0.004 });
  }],
  pipe: [0.8, 0.07, 3, (s) => {
    for (let n = 0; n < 3; n++) s.ring([[s.from(300, 340), 1, 0.3], [s.from(840, 900), 0.4, 0.18], [1700, 0.15, 0.1]], 1 - n * 0.28, { at: n * s.from(0.1, 0.18) });
  }],
  settle: [0.6, 0.06, 3, (s) => s.voice([30, 52, 34], [[380, 460], [960, 1080]], 1, 0.4, { swell: true, rough: 0.8, q: 10 })],
} satisfies Record<string, Recipe>;
type Name = keyof typeof RECIPES;
export const NAMES = Object.keys(RECIPES) as Name[];
/** One version of a sound, as numbers. */
export function baked(name: Name, version: number) {
  const [seconds, loud, , draw] = RECIPES[name] as Recipe;
  return bake(seconds, loud, version, draw);
}
export const versionsOf = (name: Name) => RECIPES[name][2];

const ready = new Map<Name, AudioBuffer[]>();
const buffer = (audio: AudioContext, wave: Float32Array<ArrayBuffer>) => {
  const made = audio.createBuffer(1, wave.length, RATE);
  made.copyToChannel(wave, 0);
  return made;
};
function versions(name: Name) {
  let made = ready.get(name);
  if (!made) {
    const { audio } = speaker();
    ready.set(name, (made = Array.from({ length: versionsOf(name) }, (_, i) => buffer(audio, baked(name, i)))));
  }
  return made;
}
let warming = false;
/** Makes all sounds, one at a time, so that the first of each doesn't stop the picture. */
function warm() {
  if (warming) return;
  warming = true;
  const names = [...NAMES];
  const next = () => {
    const name = names.shift();
    if (!name) return;
    versions(name);
    setTimeout(next, 60);
  };
  setTimeout(next, 200);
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
  const all = versions(name);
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

  /* The kitchen (kitchen.ts, burger.ts). `loud` as above. */
  crunch: near("crunch"),
  /** Something soft. */
  munch: near("munch"),
  slurp: near("slurp"),
  /** A layer on the burger, or all of them on the floor. */
  splat: (loud: number, all = false) => play(all ? "collapse" : "splat", loud),
  /** It is about to fall. */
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
      on ??= start();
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
