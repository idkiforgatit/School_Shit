// Footsteps, the ball and the hoop. Made on the spot like the piano, so there is nothing to download.
import { speaker } from "./piano-sound";

let hiss: AudioBuffer | undefined;

/** A burst of noise round one pitch: how loud, and for how long. `pan` is from the left, -1, to the right, 1. */
function noise(pitch: number, loud: number, seconds: number, narrow = 1, type: BiquadFilterType = "bandpass", pan = 0) {
  // A browser only lets a page make sound after a first tap or key
  if (!loud || !navigator.userActivation?.hasBeenActive) return;
  const { audio, to } = speaker();
  if (audio.state === "suspended") void audio.resume();
  if (!hiss) {
    hiss = audio.createBuffer(1, audio.sampleRate / 2, audio.sampleRate);
    const data = hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const now = audio.currentTime;
  const source = new AudioBufferSourceNode(audio, { buffer: hiss, playbackRate: 0.9 + Math.random() * 0.2 });
  const tone = new BiquadFilterNode(audio, { type, frequency: pitch, Q: narrow });
  const volume = new GainNode(audio, { gain: loud });
  volume.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  source.connect(tone).connect(volume).connect(new StereoPannerNode(audio, { pan })).connect(to);
  source.start(now, Math.random() * 0.2, seconds);
}

/** A pitch that drops, or rings, `wait` seconds from now. A `rough` one growls. */
function beep(from: number, till: number, loud: number, seconds: number, wait = 0, pan = 0, rough = false) {
  if (!loud || !navigator.userActivation?.hasBeenActive) return;
  const { audio, to } = speaker();
  const now = audio.currentTime + wait;
  const tone = new OscillatorNode(audio, { frequency: from, type: rough ? "sawtooth" : "sine" });
  const volume = new GainNode(audio, { gain: 0 });
  tone.frequency.setValueAtTime(from, now);
  tone.frequency.exponentialRampToValueAtTime(till, now + seconds);
  volume.gain.setValueAtTime(loud, now);
  volume.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  tone.connect(volume).connect(new StereoPannerNode(audio, { pan })).connect(to);
  tone.start(now);
  tone.stop(now + seconds);
}

export const sounds = {
  step: (grass: boolean, hard = 1) => (grass ? noise(420, 0.09 * hard, 0.09, 0.7) : noise(760, 0.12 * hard, 0.05, 1.6)),
  /** `hard` is the speed it hit with. */
  bounce(hard: number) {
    const loud = Math.min(1, hard / 6);
    beep(170, 72, 0.3 * loud, 0.13);
    noise(900, 0.06 * loud, 0.03);
  },
  ring() {
    beep(640, 610, 0.08, 0.3);
    beep(1130, 1100, 0.05, 0.22);
  },
  clap: () => noise(1300, 0.2, 0.06, 0.8),
  net: () => noise(2600, 0.22, 0.28, 0.6, "highpass"),
  /** A balloon. */
  pop() {
    noise(1500, 0.5, 0.07, 0.5);
    beep(420, 90, 0.25, 0.09);
  },
  whoosh: (loud = 1) => noise(900, 0.3 * loud, 0.22, 0.8),
  /** Paper on paper. */
  crumple() {
    noise(3200, 0.35, 0.16, 0.6, "highpass");
    noise(700, 0.4, 0.12);
  },
  /** Somebody lands on somebody. The higher the heap, `up` from 0 to 1, the higher the "oof". */
  thump(up: number) {
    beep(130, 44, 0.5, 0.16);
    noise(320, 0.5, 0.12, 0.8);
    noise(1100, 0.18, 0.07); // for the speaker of a phone
    beep(230 + up * 160, 130 + up * 90, 0.12, 0.2, 0.05, 0, true);
  },
  wrong: () => beep(210, 150, 0.16, 0.28),
  /** One syllable of somebody on TV. */
  babble(pitch: number, loud: number) {
    beep(pitch, pitch * 0.82, 0.05 * loud, 0.085, 0, 0, true);
    beep(pitch * 2, pitch * 1.7, 0.04 * loud, 0.07);
  },

  /* The hunt. `loud`, 0 to 1, is how near Blot is, and `pan` which side it is on. */
  heart(loud: number) {
    beep(66, 40, 0.5 * loud, 0.13);
    beep(58, 36, 0.34 * loud, 0.15, 0.2);
    // The same again, high enough for the speaker of a phone
    beep(520, 260, 0.2 * loud, 0.06);
    beep(460, 230, 0.14 * loud, 0.06, 0.2);
  },
  /** One of its feet, wet. */
  squelch(loud: number, pan: number) {
    noise(240, 0.5 * loud, 0.14, 1.2, "bandpass", pan);
    beep(90, 48, 0.3 * loud, 0.12, 0, pan);
    noise(900, 0.5 * loud, 0.12, 0.8, "bandpass", pan); // for phones
  },
  breath: (loud: number, pan: number) => noise(520, 0.22 * loud, 0.9, 2.4, "bandpass", pan),
  growl(loud: number, pan: number) {
    beep(84, 46, 0.2 * loud, 0.9, 0, pan, true);
    beep(88.5, 51, 0.16 * loud, 0.8, 0.04, pan, true);
  },
  /** One wheel after the other over the gap between two rails. */
  clack(loud: number) {
    for (const wait of [0, 0.07]) beep(240, 120, 0.09 * loud, 0.05, wait);
    noise(1400, 0.1 * loud, 0.05, 2);
  },
  /** The cart rolling. Call what you get every frame with how fast, 0 to 1, and once with -1 to end it. */
  rumble() {
    let on: { source: AudioBufferSourceNode; tone: BiquadFilterNode; volume: GainNode } | undefined;
    return (fast: number) => {
      if (fast < 0) return void on?.source.stop();
      if (!navigator.userActivation?.hasBeenActive) return;
      const { audio, to } = speaker();
      if (!on) {
        const buffer = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0, low = 0; i < data.length; i++) data[i] = (low += (Math.random() * 2 - 1 - low) * 0.12) * 2.2;
        on = { source: new AudioBufferSourceNode(audio, { buffer, loop: true }), tone: new BiquadFilterNode(audio, { type: "lowpass" }), volume: new GainNode(audio, { gain: 0 }) };
        on.source.connect(on.tone).connect(on.volume).connect(to);
        on.source.start();
      }
      on.tone.frequency.setTargetAtTime(180 + 900 * fast, audio.currentTime, 0.1);
      on.source.playbackRate.setTargetAtTime(0.6 + 0.8 * fast, audio.currentTime, 0.1);
      on.volume.gain.setTargetAtTime(0.4 * Math.sqrt(fast), audio.currentTime, 0.1);
    };
  },
  /** Burned by a right answer. */
  screech(pan: number) {
    beep(1250, 260, 0.13, 0.7, 0, pan, true);
    beep(930, 180, 0.12, 0.8, 0.05, pan, true);
    noise(2400, 0.3, 0.6, 0.8, "bandpass", pan);
  },
  /** A locker door: shut, or shaken. */
  clang(hard: number) {
    noise(1900, 0.3 * hard, 0.1, 3);
    beep(310, 180, 0.16 * hard, 0.25);
    beep(733, 700, 0.05 * hard, 0.35);
  },
  /** The lever of the fuse box, and all that hums dying down. */
  powerCut() {
    noise(1200, 0.5, 0.06);
    beep(140, 40, 0.3, 0.1);
    beep(120, 28, 0.16, 1.6, 0.08, 0, true);
  },
  lampOn() {
    noise(3000, 0.12, 0.04, 4);
    beep(120, 121, 0.07, 0.8, 0.05, 0, true);
  },

  /* What you touch in the lounge (pokes.ts). `loud`, 0 to 1, is how near it is. */
  click(loud: number) {
    noise(2600, 0.2 * loud, 0.03, 3);
    beep(1100, 700, 0.05 * loud, 0.03);
  },
  purr(loud: number) {
    for (let i = 0; i < 40; i++) beep(118, 92, 0.13 * loud * (0.5 + 0.5 * Math.abs(Math.sin(i / 7))), 0.03, i * 0.045, 0, true);
  },
  /** A saw through a mouth that opens and shuts. */
  meow(loud: number) {
    if (!loud || !navigator.userActivation?.hasBeenActive) return;
    const { audio, to } = speaker();
    const [now, long, high] = [audio.currentTime, 0.55 + Math.random() * 0.2, 0.92 + Math.random() * 0.2];
    const curve = (param: AudioParam, points: [part: number, value: number][]) => points.forEach(([part, value], i) => (i ? param.exponentialRampToValueAtTime(value, now + part * long) : param.setValueAtTime(value, now)));
    const tone = new OscillatorNode(audio, { type: "sawtooth" });
    const mouth = new BiquadFilterNode(audio, { type: "bandpass", Q: 2.2 });
    const volume = new GainNode(audio);
    curve(tone.frequency, [[0, 520 * high], [0.25, 760 * high], [0.6, 690 * high], [1, 430 * high]]);
    curve(mouth.frequency, [[0, 700], [0.3, 2100], [0.6, 1500], [1, 600]]);
    curve(volume.gain, [[0, 0.001], [0.15, 0.5 * loud], [0.6, 0.4 * loud], [1, 0.001]]);
    tone.connect(mouth).connect(volume).connect(to);
    tone.start(now);
    tone.stop(now + long);
  },
  rustle(loud: number) {
    noise(3600, 0.24 * loud, 0.2, 0.6, "highpass");
    noise(1200, 0.2 * loud, 0.3, 0.7);
  },
  poof(loud: number) {
    noise(420, 0.7 * loud, 0.2, 0.6);
    noise(1500, 0.14 * loud, 0.1);
  },
  dice(loud: number) {
    for (const wait of [0, 0.08, 0.14, 0.26, 0.33, 0.52]) beep(1500 - wait * 700, 900, 0.09 * loud, 0.035, wait);
  },
  /** A table tennis ball: on the bat it is lower. */
  tick(loud: number, bat: boolean) {
    beep(bat ? 760 : 1250, bat ? 560 : 1050, 0.2 * loud, 0.05);
    noise(bat ? 1100 : 2400, 0.1 * loud, 0.03);
  },
  thunk(loud: number) {
    beep(230, 90, 0.3 * loud, 0.08);
    noise(1700, 0.24 * loud, 0.04);
  },
  jingle(loud: number) {
    for (const [i, pitch] of [523, 659, 784, 1047].entries()) beep(pitch, pitch, 0.07 * loud, 0.16, i * 0.09);
  },

  /* The kitchen (kitchen.ts, burger.ts). `loud` as above. */
  crunch(loud: number) {
    for (let i = 0; i < 7; i++) setTimeout(() => noise(2200 + Math.random() * 2600, 0.34 * loud * (1 - i / 9), 0.035, 0.9), i * 28 + Math.random() * 16);
  },
  /** Something soft. */
  munch(loud: number) {
    for (const wait of [0, 130, 270]) setTimeout(() => noise(520 + Math.random() * 200, 0.3 * loud, 0.09, 1.2), wait);
  },
  slurp(loud: number) {
    for (let i = 0; i < 9; i++) setTimeout(() => noise(900 + i * 190, 0.16 * loud, 0.06, 5), i * 42);
  },
  /** A layer on the burger, or all of them on the floor. */
  splat(loud: number, all = false) {
    beep(all ? 130 : 190, 52, 0.4 * loud, all ? 0.3 : 0.14);
    noise(all ? 420 : 700, 0.6 * loud, all ? 0.45 : 0.16, 0.6);
  },
  /** It is about to fall. */
  creak(loud: number) {
    for (let i = 0; i < 6; i++) beep(150 + i * 22, 130 + i * 26, 0.08 * loud, 0.09, i * 0.13, 0, true);
  },
  tada(loud: number) {
    for (const [wait, pitch] of [[0, 523], [0, 659], [0.16, 659], [0.16, 784], [0.32, 1047], [0.32, 784]]) beep(pitch, pitch, 0.1 * loud, wait ? 0.6 : 0.15, wait);
  },
  ding(loud: number) {
    beep(2093, 2080, 0.16 * loud, 0.9);
    beep(4180, 4150, 0.05 * loud, 0.5);
  },
  /** A door of the oven or the fridge. */
  door(loud: number) {
    noise(300, 0.4 * loud, 0.12, 0.8);
    beep(110, 70, 0.2 * loud, 0.1);
  },
  /** Half a second of the microwave. */
  hum(loud: number) {
    beep(120, 119, 0.07 * loud, 0.6);
    beep(241, 240, 0.04 * loud, 0.6);
  },
  bang(loud: number) {
    noise(260, 1 * loud, 0.5, 0.5);
    beep(120, 34, 0.6 * loud, 0.4);
  },
  whistle(loud: number) {
    beep(1500, 2300, 0.06 * loud, 1.1);
    noise(3800, 0.1 * loud, 0.9, 0.8);
  },
  /** A can lands in the machine. */
  clunk(loud: number) {
    beep(310, 150, 0.36 * loud, 0.12);
    beep(820, 700, 0.12 * loud, 0.1, 0.03);
    noise(1100, 0.4 * loud, 0.08);
  },
  fizz: (loud: number) => noise(5200, 0.3 * loud, 0.6, 0.5, "highpass"),
  /** Something burns. */
  alarm(loud: number) {
    for (const wait of [0, 0.22, 0.44]) beep(2900, 2890, 0.06 * loud, 0.13, wait);
  },
};
