// The sound of the piano, made on the spot: no recordings to download.

let out: { audio: AudioContext; to: GainNode; dry: AudioNode; wave: PeriodicWave; all: GainNode } | undefined;
let volume = 1;

/** How loud all of the game is, 0 to 1. Not the voices of your friends, or the laptop. */
export function setVolume(to: number) {
  volume = to;
  out?.all.gain.setTargetAtTime(to, out.audio.currentTime, 0.02);
}

export const volumeNow = () => volume;

/* Which speaker, for everything that makes sound: the game, voices and the laptop */
type Line = AudioContext & { setSinkId?: (id: string) => Promise<void> }; // newer than its types here
const lines = new Set<Line>();
let chosen = "";

/** Plays on the speaker with this id, "" being the one of the device. Again without an id when there may be other speakers: one that is unplugged is left, and found back. */
export async function playOn(id = chosen) {
  chosen = id;
  const there = id && (await navigator.mediaDevices?.enumerateDevices().catch(() => []))?.some((device) => device.kind === "audiooutput" && device.deviceId === id);
  if (chosen !== id) return;
  for (const line of lines) {
    if (line.state === "closed") lines.delete(line);
    else line.setSinkId?.(there ? id : "").catch(() => {});
  }
}

/** Makes it play on the speaker you chose. */
export function onSpeaker(line: AudioContext) {
  if (!lines.size) navigator.mediaDevices?.addEventListener("devicechange", () => void playOn());
  lines.add(line);
  if (chosen) void playOn();
  return line;
}

/** Where every sound of the game goes: `to`, which also has the echo of where you are (createAtmosphere), or `dry` past that. */
export function speaker() {
  if (out) return out;
  const audio = onSpeaker(new AudioContext({ latencyHint: "interactive" }));
  const limiter = new DynamicsCompressorNode(audio, { threshold: -14, ratio: 8 }); // so chords don't crackle
  const all = new GainNode(audio, { gain: volume });
  limiter.connect(all).connect(audio.destination);
  const to = new GainNode(audio);
  to.connect(limiter);
  const loud = [0, 1, 0.52, 0.3, 0.17, 0.11, 0.07, 0.03, 0.02]; // how strong each overtone of a string is
  const wave = audio.createPeriodicWave(new Float32Array(loud.length), new Float32Array(loud));
  return (out = { audio, to, dry: limiter, wave, all });
}

/** Strikes a note, counted from middle C. Returns how to let go. */
export function strike(note: number) {
  const { audio, to, wave } = speaker();
  if (audio.state === "suspended") void audio.resume();
  const now = audio.currentTime;
  const frequency = 261.63 * 2 ** (note / 12);
  const rings = 3.4 * 2 ** (-note / 18); // high strings die out sooner

  // The strike is bright and then turns soft
  const tone = new BiquadFilterNode(audio, { type: "lowpass", frequency: Math.min(9000, frequency * 9) });
  tone.frequency.exponentialRampToValueAtTime(frequency * 2.2, now + rings * 0.5);
  const volume = new GainNode(audio, { gain: 0 });
  volume.gain.linearRampToValueAtTime(0.2, now + 0.004);
  volume.gain.exponentialRampToValueAtTime(0.075, now + 0.35);
  volume.gain.exponentialRampToValueAtTime(0.0005, now + rings);
  tone.connect(volume).connect(to);

  // Two strings a hair apart, like in a real one
  const strings = [-2.5, 2.5].map((detune) => {
    const string = new OscillatorNode(audio, { frequency, detune });
    string.setPeriodicWave(wave);
    string.connect(tone);
    string.start(now);
    string.stop(now + rings);
    return string;
  });

  return () => {
    const end = audio.currentTime;
    if (end >= now + rings) return;
    if (volume.gain.cancelAndHoldAtTime) volume.gain.cancelAndHoldAtTime(end);
    else volume.gain.cancelScheduledValues(end); // Firefox
    volume.gain.setTargetAtTime(0, end, 0.07);
    for (const string of strings) string.stop(end + 0.5);
  };
}
