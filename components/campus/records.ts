// The music of the record player and the guitar next to it. Made on the spot like the piano: no recordings to download.
import { speaker } from "./piano-sound";
import { later } from "./say";

const RATE = 22050;
const pitch = (note: number) => 261.63 * 2 ** (note / 12); // counted from middle C

/** A plucked string: noise that runs round and gets softer (Karplus-Strong). */
function string(note: number, seconds: number, dull = 0.5) {
  const out = new Float32Array(RATE * seconds);
  const long = RATE / pitch(note);
  const loop = Float32Array.from({ length: Math.round(long) }, () => Math.random() * 2 - 1);
  for (let k = 0; k < 2; k++) for (let i = 0; i < loop.length; i++) loop[i] = (loop[i] + loop[(i + 1) % loop.length]) / 2;
  for (let i = 0; i < out.length; i++) {
    const k = i % loop.length;
    out[i] = loop[k];
    loop[k] = 0.996 * (loop[k] * (1 - dull) + loop[(k + 1) % loop.length] * dull);
  }
  return out;
}

/** Four chords, over and over. `loud` is how near you are, 0 to 1. */
const CHORDS = [[-15, -8, -3, 0, 4, 9], [-19, -12, -7, 0, 4, 5], [-12, -8, -5, 0, 4, 7], [-17, -13, -10, -5, -1, 7]]; // Am, F, C, G
const strings = new Map<number, AudioBuffer>();
export function strum(which: number, loud: number) {
  if (!navigator.userActivation?.hasBeenActive || loud < 0.02) return;
  const { audio, to } = speaker();
  if (audio.state === "suspended") void audio.resume();
  const volume = new GainNode(audio, { gain: 0.15 * loud });
  volume.connect(to);
  for (const [i, note] of CHORDS[which % CHORDS.length].entries()) {
    let buffer = strings.get(note);
    if (!buffer) {
      strings.set(note, (buffer = audio.createBuffer(1, RATE * 2.4, RATE)));
      buffer.copyToChannel(string(note, 2.4), 0);
    }
    const source = new AudioBufferSourceNode(audio, { buffer });
    source.connect(volume);
    source.start(audio.currentTime + i * 0.028);
  }
}

/* ---------- three records ---------- */

type Player = {
  /** When a step begins, in seconds. A step is an eighth. */
  at: (step: number) => number;
  keys: (at: number, note: number, long: number, loud?: number) => void;
  bass: (at: number, note: number, long: number) => void;
  pluck: (at: number, note: number, loud?: number) => void;
  bell: (at: number, note: number, loud?: number) => void;
  drum: (at: number, what: "kick" | "snare" | "hat", loud?: number) => void;
};
type Song = { name: string; /** Eighths a minute. */ fast: number; /** How late every second one comes. */ lazy: number; steps: number; play: (p: Player) => void };

const _ = undefined;
const SONGS: Song[] = [
  {
    name: later("Homework Can Wait"), fast: 152, lazy: 0.2, steps: 64,
    play({ at, keys, bass, pluck, drum }) {
      const chords = [[-22, 2, 5, 9, 12], [-17, -1, 2, 5, 9], [-24, -1, 2, 4, 7], [-15, 1, 4, 7, 10]];
      const tune = [16, _, _, 14, 12, _, 9, _, _, _, 11, _, 14, _, _, _, 12, _, _, 11, 7, _, 4, _, _, _, 7, 9, 10, _, 13, _, 16, _, 17, 16, 14, _, 12, _, 11, _, _, 9, 7, _, 5, _, 4, _, _, 7, 11, _, 9, _, 13, _, 10, _, 7, _, 4, _];
      for (let bar = 0; bar < 8; bar++) {
        const [low, ...chord] = chords[bar % 4];
        const from = bar * 8;
        for (const note of chord) for (const [step, long] of [[0, 2.2], [5, 0.9]]) keys(at(from + step), note, long, step ? 0.6 : 1);
        for (const [step, up, long] of [[0, 0, 0.9], [3, 0, 0.35], [5, 7, 0.5], [7, 12, 0.3]]) bass(at(from + step), low + up, long);
        for (const step of [0, 5]) drum(at(from + step), "kick");
        for (const step of [2, 6]) drum(at(from + step), "snare", 0.7);
        for (let step = 0; step < 8; step++) drum(at(from + step), "hat", step % 2 ? 0.35 : 0.6);
      }
      tune.forEach((note, step) => note !== undefined && pluck(at(step), note, 0.7));
    },
  },
  {
    name: later("Surfing on a Monday"), fast: 320, lazy: 0, steps: 128,
    play({ at, bass, pluck, keys, drum }) {
      // Steps of the scale, down from A: A minor, G, F and E
      const note = (step: number) => -15 + 12 * Math.floor(step / 7) + [0, 2, 3, 5, 7, 8, 10][((step % 7) + 7) % 7];
      const riffs = [[0, 0, 7, 7, 6, 7, 4, 4], [0, 0, 4, 4, 5, 4, 2, 2], [7, 7, 7, 7, 9, 9, 8, 8], [7, 9, 8, 7, 4, 4, 2, 4]];
      for (let bar = 0; bar < 16; bar++) {
        const root = -(Math.floor(bar / 2) % 4);
        const sharp = (step: number) => note(root + step) + Number(root === -3 && step % 7 === 2); // or E would be minor
        const from = bar * 8;
        for (let step = 0; step < 8; step++) {
          bass(at(from + step), sharp(step % 4 === 3 ? 4 : 0) - 12, 0.15);
          pluck(at(from + step), sharp(riffs[(bar % 2) + (bar < 8 ? 0 : 2)][step]) + 12, 0.8);
        }
        if (bar % 2 === 0) for (const step of [0, 2, 4]) keys(at(from), sharp(step) + 12, 1.2, 0.5);
        for (const step of [0, 4]) drum(at(from + step), "kick");
        for (const step of [2, 3, 6]) drum(at(from + step), "snare", step === 3 ? 0.4 : 0.8);
        for (let step = 0; step < 8; step += 2) drum(at(from + step), "hat", 0.6);
      }
    },
  },
  {
    name: later("The Hamster Waltz"), fast: 276, lazy: 0, steps: 96,
    play({ at, bass, bell, keys, drum }) {
      const C = [-12, 0, 4, 7], G = [-17, -1, 2, 5], F = [-19, 0, 5, 9], A = [-15, 0, 4, 9];
      const tune = [[16, 19, 16], [14, 17, 14], [12, _, 16], [19], [21, 19, 17], [16, 14, 12], [14, 16, 14], [7], [16, 19, 16], [14, 17, 14], [12, 16, 19], [21], [24, 23, 21], [19, 16, 12], [14, 11, 14], [12]];
      for (const [bar, [low, ...chord]] of [C, G, C, C, F, C, G, G, C, G, C, A, F, C, G, C].entries()) {
        const from = bar * 6;
        bass(at(from), low - (low > -14 ? 12 : 0), 0.4);
        for (const step of [2, 4]) for (const note of chord) keys(at(from + step), note, 0.16, 0.7);
        for (const step of [2, 4]) drum(at(from + step), "hat", 0.5);
        tune[bar].forEach((note, i) => note !== undefined && bell(at(from + i * 2), note, i ? 0.7 : 1));
        if (bar % 4 === 3) for (const [i, note] of [7, 12, 16].entries()) bell(at(from + 3 + i), note + 12, 0.35);
      }
    },
  },
];
export const RECORDS = SONGS.map(({ name }) => name);

/** Works a song out, off the main thread. */
async function press({ fast, lazy, steps, play }: Song) {
  const beat = 60 / fast;
  const long = steps * beat;
  const audio = new OfflineAudioContext(1, Math.round((long + 2) * RATE), RATE); // what still rings at the end goes over its beginning
  const all = new BiquadFilterNode(audio, { type: "lowpass", frequency: 5200 });
  all.connect(audio.destination);
  const hiss = audio.createBuffer(1, RATE, RATE);
  hiss.copyToChannel(Float32Array.from({ length: RATE }, () => Math.random() * 2 - 1), 0);
  const fade = (at: number, loud: number, seconds: number) => {
    const volume = new GainNode(audio, { gain: 0 });
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(loud, at + 0.006);
    volume.gain.exponentialRampToValueAtTime(0.0004, at + seconds);
    volume.connect(all);
    return volume;
  };
  const wave = (at: number, frequency: number, to: AudioNode, seconds: number, type: OscillatorType = "sine") => {
    const one = new OscillatorNode(audio, { frequency, type });
    one.connect(to);
    one.start(at);
    one.stop(at + seconds);
    return one;
  };
  const ready = new Map<number, AudioBuffer>();
  play({
    at: (step) => (step + (step % 2 ? lazy : 0)) * beat,
    keys(at, note, seconds, loud = 1) {
      wave(at, pitch(note), fade(at, 0.075 * loud, seconds + 0.25), seconds + 0.25);
      wave(at, pitch(note) * 2, fade(at, 0.022 * loud, seconds * 0.6 + 0.1), seconds + 0.1);
    },
    bass: (at, note, seconds) => void wave(at, pitch(note), fade(at, 0.24, seconds + 0.12), seconds + 0.12, "triangle"),
    pluck(at, note, loud = 1) {
      let buffer = ready.get(note);
      if (!buffer) {
        ready.set(note, (buffer = audio.createBuffer(1, RATE * 1.2, RATE)));
        buffer.copyToChannel(string(note, 1.2, 0.35), 0);
      }
      const source = new AudioBufferSourceNode(audio, { buffer });
      source.connect(new GainNode(audio, { gain: 0.3 * loud })).connect(all);
      source.start(at);
    },
    bell(at, note, loud = 1) {
      wave(at, pitch(note + 12), fade(at, 0.12 * loud, 1.1), 1.1);
      wave(at, pitch(note + 12) * 4.02, fade(at, 0.025 * loud, 0.3), 0.3);
    },
    drum(at, what, loud = 1) {
      if (what === "kick") return void wave(at, 120, fade(at, 0.5 * loud, 0.2), 0.2).frequency.exponentialRampToValueAtTime(44, at + 0.12);
      const source = new AudioBufferSourceNode(audio, { buffer: hiss });
      const seconds = what === "hat" ? 0.045 : 0.15;
      source.connect(new BiquadFilterNode(audio, { type: what === "hat" ? "highpass" : "bandpass", frequency: what === "hat" ? 5000 : 1700, Q: 0.6 })).connect(fade(at, (what === "hat" ? 0.09 : 0.24) * loud, seconds));
      source.start(at, (at * 7.3) % 0.7, seconds);
    },
  });
  const raw = (await audio.startRendering()).getChannelData(0);
  const count = Math.round(long * RATE);
  const loop = raw.slice(0, count);
  for (let i = count; i < raw.length; i++) loop[i - count] += raw[i];
  const level = 0.085 / Math.sqrt(loop.reduce((sum, x) => sum + x * x, 0) / count); // no record is louder than another
  for (let i = 0; i < count; i++) loop[i] *= level;
  // Dust in the groove, as many specks a turn
  for (let i = 0; i < long * 9; i++) {
    const [at, loud] = [Math.floor(Math.random() * (count - 9)), 0.02 + Math.random() ** 4 * 0.09];
    for (let k = 0; k < 8; k++) loop[at + k] += (Math.random() * 2 - 1) * loud * (1 - k / 8);
  }
  for (let i = 0; i < count; i++) loop[i] += (Math.random() - 0.5) * 0.004;
  return loop;
}

/** Plays records, one at a time. Call `tick` with what is on (0 is nothing), since how many seconds, and how loud, 0 to 1. */
export function recordPlayer() {
  const pressed = new Map<number, AudioBuffer | "soon">();
  let on: { song: number; source: AudioBufferSourceNode; volume: GainNode; loud: number } | undefined;
  function stop() {
    if (!on) return;
    const { source, volume } = on;
    const now = source.context.currentTime;
    // It runs down when you take the needle off
    source.playbackRate.setValueAtTime(1, now);
    source.playbackRate.linearRampToValueAtTime(0.4, now + 0.45);
    volume.gain.setTargetAtTime(0, now + 0.1, 0.1);
    source.stop(now + 0.6);
    on = undefined;
  }
  return {
    stop,
    tick(song: number, since: number, loud: number) {
      if (on && on.song !== song) stop();
      if (!SONGS[song - 1]) return;
      if (!on) {
        if (loud < 0.01 || !navigator.userActivation?.hasBeenActive) return;
        const buffer = pressed.get(song);
        const { audio, to } = speaker();
        if (!buffer) {
          pressed.set(song, "soon");
          void press(SONGS[song - 1]).then((loop) => {
            const made = audio.createBuffer(1, loop.length, RATE);
            made.copyToChannel(loop, 0);
            pressed.set(song, made);
          });
        }
        if (!buffer || buffer === "soon" || since < 0.7) return; // the needle first has to get there
        if (audio.state === "suspended") void audio.resume();
        const source = new AudioBufferSourceNode(audio, { buffer, loop: true });
        const volume = new GainNode(audio, { gain: 0 });
        source.connect(volume).connect(to);
        source.start(0, (since - 0.7) % buffer.duration); // everybody hears the same bar
        on = { song, source, volume, loud: 0 };
      }
      if (Math.abs(on.loud - loud) < 0.01) return;
      on.loud = loud;
      on.volume.gain.setTargetAtTime(loud * 0.55, on.source.context.currentTime, 0.12);
    },
  };
}
