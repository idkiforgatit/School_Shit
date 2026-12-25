import { useSyncExternalStore } from "react";
import { onSpeaker } from "../piano-sound";

/** Sounds to study by, made on the spot, so there is nothing to download. */

export type SoundId = "rain" | "waves" | "wind" | "fire" | "hum" | "piano";
export type Levels = Partial<Record<SoundId, number>>; // 0 to 100

let context: AudioContext | undefined;
let out: AudioNode | undefined; // keeps many sounds together from getting too loud
let playing: Map<SoundId, { level: GainNode; stop: () => void }> | undefined;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

/** A browser only lets a page make sound after a tap, so this waits for one. */
function audio() {
  context ??= onSpeaker(new AudioContext());
  out ??= new DynamicsCompressorNode(context, { threshold: -12 });
  out.connect(context.destination);
  void context.resume();
  return context;
}

/** A few seconds of sound that repeats without a click: the end fades into the start. */
function loop(c: AudioContext, seconds: number, make: () => number) {
  const [length, fade] = [Math.floor(seconds * c.sampleRate), Math.floor(c.sampleRate / 2)];
  const all = Float32Array.from({ length: length + fade }, make);
  const buffer = c.createBuffer(1, length, c.sampleRate);
  const wave = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) wave[i] = i < fade ? all[i] * Math.sqrt(i / fade) + all[length + i] * Math.sqrt(1 - i / fade) : all[i];
  const source = c.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
}

const white = () => Math.random() * 2 - 1;
/** Deep and soft, like a waterfall far away. */
const brown = () => {
  let last = 0;
  return () => (last = (last + 0.02 * white()) / 1.02) * 3.5;
};
/** Little snaps now and then. */
const crackle = () => {
  let loud = 0;
  return () => {
    if (Math.random() < 0.00025) loud = 0.3 + Math.random() * 0.7;
    loud *= 0.995;
    return loud * white();
  };
};

/** Four chords, as piano keys counted from the lowest C here. */
const CHORDS = [[0, 7, 12, 16, 19, 23], [-3, 9, 12, 16, 19, 24], [-7, 5, 12, 16, 17, 21], [-5, 7, 11, 14, 19, 23]];

function start(c: AudioContext, id: SoundId, to: AudioNode): () => void {
  const parts: AudioScheduledSourceNode[] = [];
  const filter = (type: BiquadFilterType, frequency: number, q = 0.7) => new BiquadFilterNode(c, { type, frequency, Q: q });
  const chain = (source: AudioScheduledSourceNode, ...nodes: AudioNode[]) => {
    [...nodes, to].reduce((from: AudioNode, next) => from.connect(next), source);
    source.start();
    parts.push(source);
  };
  /** Moves a setting slowly up and down. */
  const sway = (setting: AudioParam, seconds: number, far: number) => {
    const slow = new OscillatorNode(c, { frequency: 1 / seconds });
    slow.connect(new GainNode(c, { gain: far })).connect(setting);
    slow.start();
    parts.push(slow);
  };

  if (id === "rain") {
    chain(loop(c, 5, white), filter("highpass", 1100), filter("lowpass", 7500), new GainNode(c, { gain: 0.16 }));
    chain(loop(c, 7, brown()), filter("lowpass", 500), new GainNode(c, { gain: 0.3 }));
  } else if (id === "waves") {
    const [near, far] = [new GainNode(c, { gain: 0.5 }), new GainNode(c, { gain: 0.06 })];
    chain(loop(c, 8, brown()), filter("lowpass", 900), near);
    chain(loop(c, 6, white), filter("bandpass", 2200, 0.4), far);
    sway(near.gain, 9, 0.35);
    sway(far.gain, 9, 0.05);
  } else if (id === "wind") {
    const howl = filter("bandpass", 480, 1.6);
    chain(loop(c, 7, white), howl, new GainNode(c, { gain: 1.3 }));
    sway(howl.frequency, 13, 190);
    sway(howl.frequency, 5, 70);
  } else if (id === "fire") {
    chain(loop(c, 11, crackle()), filter("bandpass", 1900, 0.5), new GainNode(c, { gain: 1.1 }));
    chain(loop(c, 7, brown()), filter("lowpass", 320), new GainNode(c, { gain: 0.45 }));
  } else if (id === "hum") {
    chain(loop(c, 9, brown()), filter("lowpass", 190), new GainNode(c, { gain: 1 }));
  } else {
    const soft = filter("lowpass", 1500);
    soft.connect(to);
    let beat = 0;
    const note = () => {
      const chord = CHORDS[Math.floor(beat / 8) % CHORDS.length];
      const first = beat++ % 8 === 0;
      if (!first && Math.random() < 0.35) return;
      const key = first ? chord[0] : chord[1 + Math.floor(Math.random() * (chord.length - 1))];
      const hush = new GainNode(c, { gain: 0 });
      hush.gain.linearRampToValueAtTime(first ? 0.55 : 0.35, c.currentTime + 0.02);
      hush.gain.exponentialRampToValueAtTime(0.006, c.currentTime + 3.2);
      hush.connect(soft);
      for (const [type, times] of [["triangle", 1], ["sine", 2]] as const) {
        const tone = new OscillatorNode(c, { type, frequency: 130.8 * 2 ** (key / 12) * times });
        tone.connect(hush);
        tone.start();
        tone.stop(c.currentTime + 3.3);
      }
    };
    note();
    const timer = setInterval(note, 620);
    return () => clearInterval(timer);
  }
  return () => parts.forEach((part) => part.stop());
}

/** Starts, changes and stops sounds until they match. */
export function play(levels: Levels) {
  const c = audio();
  playing ??= new Map();
  for (const [id, percent = 0] of Object.entries(levels) as [SoundId, number][]) {
    let sound = playing.get(id);
    if (!sound && percent) {
      const level = new GainNode(c, { gain: 0 });
      level.connect(out!);
      sound = { level, stop: start(c, id, level) };
      playing.set(id, sound);
    }
    sound?.level.gain.setTargetAtTime((percent / 100) ** 2, c.currentTime, 0.15); // squared, because ears work that way
    if (sound && !percent) {
      setTimeout(sound.stop, 700);
      playing.delete(id);
    }
  }
  if (!playing.size) playing = undefined;
  tell();
}

export function silence() {
  playing?.forEach(({ level, stop }) => {
    level.gain.setTargetAtTime(0, context!.currentTime, 0.1);
    setTimeout(stop, 500);
  });
  playing = undefined;
  tell();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const useIsPlaying = () => useSyncExternalStore(subscribe, () => !!playing, () => false);

/** Three notes going up, for when the time is up. */
export function chime() {
  const c = audio();
  [659, 784, 1047].forEach((frequency, i) => {
    const at = c.currentTime + i * 0.18;
    const level = new GainNode(c, { gain: 0 });
    level.gain.setValueAtTime(0, at);
    level.gain.linearRampToValueAtTime(0.25, at + 0.02);
    level.gain.exponentialRampToValueAtTime(0.001, at + 1.2);
    const tone = new OscillatorNode(c, { type: "triangle", frequency });
    tone.connect(level).connect(out!);
    tone.start(at);
    tone.stop(at + 1.3);
  });
}
