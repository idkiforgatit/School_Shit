// Footsteps, the ball and the hoop. Made on the spot like the piano, so there is nothing to download.
import { speaker } from "./piano-sound";

let hiss: AudioBuffer | undefined;

/** A burst of noise round one pitch: how loud, and for how long. */
function noise(pitch: number, loud: number, seconds: number, narrow = 1, type: BiquadFilterType = "bandpass") {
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
  source.connect(tone).connect(volume).connect(to);
  source.start(now, Math.random() * 0.2, seconds);
}

/** A pitch that drops, or rings. */
function beep(from: number, till: number, loud: number, seconds: number) {
  if (!navigator.userActivation?.hasBeenActive) return;
  const { audio, to } = speaker();
  const now = audio.currentTime;
  const tone = new OscillatorNode(audio, { frequency: from });
  const volume = new GainNode(audio, { gain: loud });
  tone.frequency.exponentialRampToValueAtTime(till, now + seconds);
  volume.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  tone.connect(volume).connect(to);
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
};
