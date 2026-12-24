// Footsteps, the ball and the hoop. Made on the spot like the piano, so there is nothing to download.
import { speaker } from "./piano-sound";

let hiss: AudioBuffer | undefined;

/** A burst of noise round one pitch: how loud, and for how long. `pan` is from the left, -1, to the right, 1. */
function noise(pitch: number, loud: number, seconds: number, narrow = 1, type: BiquadFilterType = "bandpass", pan = 0) {
  // A browser only lets a page make sound after a first tap or key
  if (!navigator.userActivation?.hasBeenActive) return;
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
  if (!navigator.userActivation?.hasBeenActive) return;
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
  net: () => noise(2600, 0.22, 0.28, 0.6, "highpass"),
  /** A balloon. */
  pop() {
    noise(1500, 0.5, 0.07, 0.5);
    beep(420, 90, 0.25, 0.09);
  },
  whoosh: () => noise(900, 0.3, 0.22, 0.8),
  /** Paper on paper. */
  crumple() {
    noise(3200, 0.35, 0.16, 0.6, "highpass");
    noise(700, 0.4, 0.12);
  },
  wrong: () => beep(210, 150, 0.16, 0.28),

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
};
