// Draws sounds as numbers: what rings, what hisses and what has a throat, on top of each other. Nothing in here needs a browser, so tests can measure it.

export const RATE = 32000; // samples a second: up to 16 kHz, more than the speaker of a phone gives
type Curve = readonly number[]; // what it goes through, at even steps
type Shape = { /** Seconds until it begins. */ at?: number; /** Seconds until it is at its loudest. */ attack?: number; /** Comes and goes, instead of dying out. */ swell?: boolean; /** Shakes: how often a second, and how deep, 0 to 1. */ flutter?: readonly [often: number, deep: number] };
export type Sketch = ReturnType<typeof sketch>;

const along = (curve: Curve, k: number) => {
  const x = Math.min(0.9999, Math.max(0, k)) * (curve.length - 1);
  const i = Math.floor(x);
  return curve.length === 1 ? curve[0] : curve[i] + (curve[i + 1] - curve[i]) * (x - i);
};

/** A filter that may move while it works. Gives what is below, round and above its frequency. */
function filter(q: number) {
  let [a, b] = [0, 0];
  let g = 0;
  const k = 1 / q;
  const out = { low: 0, band: 0, high: 0 };
  return {
    tune: (f: number) => void (g = Math.tan((Math.PI * Math.min(f, RATE * 0.45)) / RATE)),
    run(x: number) {
      const band = (a + g * (x - b)) / (1 + g * (g + k));
      const low = b + g * band;
      a = 2 * band - a;
      b = 2 * low - b;
      out.low = low;
      out.band = band * k;
      out.high = x - k * band - low;
      return out;
    },
  };
}

function sketch(out: Float32Array, random: () => number) {
  const loudness = (t: number, seconds: number, { attack = 0.001, swell, flutter }: Shape) =>
    (swell ? Math.sin(Math.PI * Math.min(1, t / seconds)) ** 1.5 : Math.min(1, t / attack) * Math.exp((-6.9 * Math.max(0, t - attack)) / seconds) * Math.min(1, (seconds - t) / 0.004)) *
    (flutter ? 1 - flutter[1] * (0.5 + 0.5 * Math.sin(t * flutter[0] * 2 * Math.PI)) : 1);
  /** Calls `make` for every sample from `at` on. */
  const each = (seconds: number, at: number, make: (t: number) => number) => {
    const first = Math.round(at * RATE);
    const last = Math.min(out.length, first + Math.round(seconds * RATE));
    for (let i = first; i < last; i++) out[i] += make((i - first) / RATE);
  };
  const s = {
    random,
    /** Between two numbers. */
    from: (a: number, b: number) => a + (b - a) * random(),
    /** One pure tone. */
    tone(pitch: number | Curve, loud: number, seconds: number, shape: Shape = {}) {
      const curve = typeof pitch === "number" ? [pitch] : pitch;
      let phase = 0;
      each(seconds, shape.at ?? 0, (t) => {
        phase += (2 * Math.PI * along(curve, t / seconds)) / RATE;
        return Math.sin(phase) * loud * loudness(t, seconds, shape);
      });
    },
    /** Something hard that was hit: each part of it rings at its own pitch, and the high ones die out first. */
    ring(parts: readonly (readonly [pitch: number, loud: number, seconds: number])[], loud = 1, shape: Shape = {}) {
      for (const [pitch, own, seconds] of parts) s.tone(pitch * s.from(0.995, 1.005), own * loud, seconds, shape);
    },
    /** Air: noise round a pitch. */
    air(pitch: number | Curve, loud: number, seconds: number, { q = 0.8, kind = "band", ...shape }: Shape & { q?: number; kind?: "low" | "band" | "high" } = {}) {
      const curve = typeof pitch === "number" ? [pitch] : pitch;
      const tone = filter(q);
      let n = 0;
      each(seconds, shape.at ?? 0, (t) => {
        if (n++ % 16 === 0) tone.tune(along(curve, t / seconds));
        return tone.run(random() * 2 - 1)[kind] * loud * loudness(t, seconds, shape);
      });
    },
    /** Many tiny cracks, most of them soft: paper, crumbs, bubbles, gravel. They get fewer when `fade`. */
    cracks(low: number, high: number, loud: number, seconds: number, count: number, { at = 0, long = 0.006, q = 2, fade = false } = {}) {
      for (let i = 0; i < count; i++) {
        const k = fade ? random() ** 2 : random();
        s.air(low * (high / low) ** random(), loud * (0.15 + 0.85 * random() ** 3), long * s.from(0.5, 1.8), { at: at + k * seconds, q, attack: 0.0004 });
      }
    },
    /** A throat: a buzz through a mouth that moves. `vowels` are the two or three pitches the mouth lets through. */
    voice(pitch: Curve, vowels: readonly Curve[], loud: number, seconds: number, { rough = 0, breath = 0.04, q = 7, ...shape }: Shape & { rough?: number; breath?: number; q?: number } = {}) {
      const mouth = vowels.map(() => filter(q));
      let [phase, wobble, soft, n] = [0, 0, 0, 0];
      each(seconds, shape.at ?? 0, (t) => {
        const k = t / seconds;
        if (n++ % 16 === 0) {
          vowels.forEach((curve, i) => mouth[i].tune(along(curve, k)));
          wobble += (random() * 2 - 1 - wobble) * 0.12;
        }
        phase += (along(pitch, k) * (1 + rough * wobble)) / RATE;
        soft += (2 * (phase % 1) - 1 - soft) * 0.35; // a real buzz isn't as sharp as a saw
        const air = soft + breath * (random() * 2 - 1);
        let sum = 0;
        for (let i = 0; i < mouth.length; i++) sum += mouth[i].run(air).band * (1 - i * 0.22);
        return sum * loud * loudness(t, seconds, shape);
      });
    },
  };
  return s;
}

/** How loud people hear it: the loudest 50 ms, with less of what is low, which nobody hears well and a phone can't play. */
export function heard(wave: Float32Array) {
  const window = Math.round(RATE * 0.05);
  let [low, sum, most] = [0, 0, 0];
  const squares = new Float32Array(wave.length);
  for (let i = 0; i < wave.length; i++) {
    low += (wave[i] - low) * 0.05; // about 260 Hz
    squares[i] = (wave[i] - 0.8 * low) ** 2;
    sum += squares[i] - (i >= window ? squares[i - window] : 0);
    most = Math.max(most, sum);
  }
  return Math.sqrt(most / window);
}

/** A sound of so many seconds that is as loud as you say, 1 being about as loud as somebody talking to you. The same `seed` gives the same one. */
export function bake(seconds: number, loud: number, seed: number, draw: (s: Sketch, variant: number) => void) {
  let state = (seed + 1) * 7919;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 5; i++) random();
  const out = new Float32Array(Math.round(seconds * RATE));
  draw(sketch(out, random), seed);
  const gain = (0.1 * loud) / Math.max(1e-6, heard(out));
  for (let i = 0; i < out.length; i++) out[i] = 0.95 * Math.tanh((out[i] * gain) / 0.95); // peaks get round instead of cut off
  return out;
}

/** Makes a sound that goes on for ever without a click: its end runs into its beginning. */
export function looped(wave: Float32Array, over = 0.5) {
  const n = Math.round(over * RATE);
  const out = wave.slice(0, wave.length - n);
  for (let i = 0; i < n; i++) out[i] = wave[i] * Math.sqrt(i / n) + wave[out.length + i] * Math.sqrt(1 - i / n);
  return out;
}

/** What a room answers to one clap, for one ear: a few walls first, then all of it, and the high part goes first. */
export function echo(seconds: number, dark: number, seed: number, rate = RATE) {
  let state = (seed + 1) * 7919;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const out = new Float32Array(Math.round(seconds * rate));
  let soft = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / out.length;
    soft += (random() * 2 - 1 - soft) * Math.max(0.03, (1 - dark) * (1 - t) ** 1.5) * (RATE / rate);
    out[i] = soft * Math.exp(-6.9 * t) * Math.min(1, i / (0.012 * rate));
  }
  for (let i = 0; i < 7; i++) out[Math.round((0.004 + 0.035 * random()) * rate * (0.5 + seconds * 0.5))] += (random() - 0.5) * 0.9 * (1 - i / 9);
  return out;
}
