// Voice chat in the browser: from your microphone into packets, and from the packets of friends to your speakers. What a packet is, is in public/sound/voice.js.
import { file } from "./file";
import { onSpeaker, playOn } from "./piano-sound";

const REST = 20_000; // ms that a muted microphone stays ready
const LOUDEST = 8; // times what a speaker can do: all friends shouting at once

/** What you chose in settings.tsx: which microphone ("" is the one of the device), without the noise round you, and how strong it and your friends are. */
const wishes = { mic: "", clean: true, strength: 1, voices: 1 };
const tuned = new Set<() => void>();
export function tuneVoice(to: Partial<typeof wishes>) {
  Object.assign(wishes, to);
  for (const tune of tuned) tune();
}
let meter: AnalyserNode | undefined;
/** How loud your microphone is right now, 0 to 1. */
export function micLevel() {
  if (!meter) return 0;
  const wave = new Float32Array(meter.fftSize);
  meter.getFloatTimeDomainData(wave);
  return Math.max(0, Math.min(1, 1 + Math.log10(Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length) + 1e-6) / 2.5));
}

export type SoundLine = Awaited<ReturnType<typeof openSoundLine>>;

/** Call it from a tap, or a phone stays silent. `send` gets your packets, `talking` hears when you start and stop. */
export async function openSoundLine(send: (packet: Uint8Array<ArrayBuffer>) => void, tell: { talking: (on: boolean) => void; lost: () => void }) {
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = "play-and-record"; // so the silent switch of an iPhone doesn't silence your friends
  const context = onSpeaker(new AudioContext({ latencyHint: "interactive" }));
  void context.resume();
  try {
    await context.audioWorklet.addModule(file("/sound/voice.js"));
  } catch (error) {
    void context.close();
    throw error;
  }
  // Many at once don't crackle. A compressor would do it too, but holds everything back for 6 ms
  const soft = (v: number) => (Math.abs(v) < 0.8 ? v : Math.sign(v) * (0.8 + 0.2 * Math.tanh((Math.abs(v) - 0.8) / 0.2)));
  const all = new WaveShaperNode(context, { curve: Float32Array.from({ length: 4097 }, (_, i) => soft((i / 2048 - 1) * LOUDEST)) });
  all.connect(context.destination);
  const voices = new GainNode(context, { gain: wishes.voices / LOUDEST });
  voices.connect(all);
  const ears = new Map<number, { ear: AudioWorkletNode; loud: GainNode; side: StereoPannerNode }>();
  let mic: { stream: MediaStream; source: MediaStreamAudioSourceNode; boost: GainNode; level: AnalyserNode; mouth: AudioWorkletNode; id: string; clean: boolean } | undefined;
  // Packets go past the page, see public/sound/line.js. What can't comes by here
  const line = new Worker(file("/sound/line.js"));
  line.onmessage = ({ data }: { data: { packet?: Uint8Array<ArrayBuffer>; heard?: ArrayBuffer } }) => {
    if (data.packet) send(data.packet);
    if (data.heard) hear(data.heard);
  };
  let linked = "";
  let wish = 0; // the last time you switched the microphone
  let resting: ReturnType<typeof setTimeout> | undefined;

  function stop() {
    clearTimeout(resting);
    mic?.stream.getTracks().forEach((track) => track.stop());
    for (const part of mic ? [mic.source, mic.boost, mic.mouth] : []) part.disconnect();
    if (meter === mic?.level) meter = undefined;
    mic = undefined;
    tell.talking(false);
  }
  /** Opens or closes the microphone. Off, it hears nothing at once, and a little later its light goes out too: switched on again before that, your first word isn't lost. */
  async function listen(on: boolean): Promise<void> {
    const mine = ++wish;
    clearTimeout(resting);
    const [track] = mic?.stream.getTracks() ?? [];
    if (track) {
      track.enabled = on;
      if (!on) resting = setTimeout(stop, REST);
      void context.resume();
      return;
    }
    if (!on) return;
    const { mic: id, clean } = wishes;
    const open = (deviceId?: ConstrainDOMString) => navigator.mediaDevices.getUserMedia({ audio: { deviceId, echoCancellation: true, noiseSuppression: clean, autoGainControl: true, channelCount: 1, latency: 0 } as MediaTrackConstraints });
    // Only asking nicely for one gives you the usual one in Chrome. When yours is unplugged you do get that
    const stream = await (id ? open({ exact: id }).catch((error) => (error.name === "OverconstrainedError" ? open() : Promise.reject(error))) : open());
    if (mine !== wish) return stream.getTracks().forEach((track) => track.stop()); // the question stayed open longer than you wanted it
    const [source, boost, level, mouth] = [context.createMediaStreamSource(stream), new GainNode(context, { gain: wishes.strength }), new AnalyserNode(context, { fftSize: 1024 }), new AudioWorkletNode(context, "mouth")];
    mic = { stream, source, boost, level, mouth, id, clean };
    meter = level;
    const way = new MessageChannel();
    mouth.port.postMessage({ out: way.port1 }, [way.port1]);
    line.postMessage({ mouth: way.port2 }, [way.port2]);
    mouth.port.onmessage = ({ data }: { data: { talking: boolean } }) => void (mic?.mouth === mouth && tell.talking(data.talking));
    source.connect(boost).connect(mouth).connect(all); // it is silent itself, but only runs when it leads somewhere
    boost.connect(level);
    stream.getTracks()[0].onended = () => {
      if (mic?.stream !== stream) return;
      stop();
      tell.lost(); // unplugged, or a phone call took it
    };
    void context.resume();
    void playOn(); // only now the browser tells which speakers there are
    tune(); // you may have chosen another one meanwhile
  }
  function tune() {
    voices.gain.setTargetAtTime(wishes.voices / LOUDEST, context.currentTime, 0.03);
    if (!mic) return;
    mic.boost.gain.setTargetAtTime(wishes.strength, context.currentTime, 0.03);
    if (mic.id === wishes.mic && mic.clean === wishes.clean) return;
    const on = mic.stream.getTracks()[0].enabled;
    stop();
    if (on) listen(true).catch(tell.lost);
  }
  tuned.add(tune);
  /** A packet from the server: who, and what they said. */
  function hear(data: ArrayBuffer) {
    const id = new Uint8Array(data)[0];
    let one = ears.get(id);
    if (!one) {
      one = { ear: new AudioWorkletNode(context, "ear", { numberOfInputs: 0, outputChannelCount: [1] }), loud: new GainNode(context, { gain: 0 }), side: new StereoPannerNode(context) };
      one.ear.connect(one.loud).connect(one.side).connect(voices);
      ears.set(id, one);
      const way = new MessageChannel();
      one.ear.port.postMessage({ from: way.port1 }, [way.port1]);
      line.postMessage({ ear: way.port2, id }, [way.port2]);
    }
    const packet = data.slice(1);
    one.ear.port.postMessage(packet, [packet]);
  }
  return {
    get blocked() {
      return context.state !== "running";
    },
    wake: () => context.resume(),
    listen,
    hear,
    /** Gives voices a line of their own to this room, or none while there is nobody to hear you. */
    link(room?: string, key?: string) {
      const url = room ? `${location.origin.replace(/^http/, "ws")}/api/friends/live?room=${encodeURIComponent(room)}` : "";
      if (linked === `${url} ${key}`) return;
      linked = `${url} ${key}`;
      line.postMessage({ to: url ? { url, key } : undefined });
    },
    /** How loud somebody is, and from which side they come, -1 to 1. */
    place(id: number, loud: number, side: number) {
      const one = ears.get(id);
      one?.loud.gain.setTargetAtTime(loud, context.currentTime, 0.06);
      one?.side.pan.setTargetAtTime(side, context.currentTime, 0.1);
    },
    /** Only these are still here. */
    keep(ids: number[]) {
      for (const [id, { ear, side }] of ears) {
        if (ids.includes(id)) continue;
        ear.disconnect();
        side.disconnect();
        ears.delete(id);
        line.postMessage({ gone: id });
      }
    },
    close() {
      tuned.delete(tune);
      wish++;
      stop();
      line.terminate();
      void context.close();
      if (session) session.type = "auto";
    },
  };
}

const TRY = 4000; // ms

/** Listens to you for a moment and plays it back as your friends would hear it. False when it heard nothing. */
export async function tryMic(step: (now: "listen" | "play") => void, signal: AbortSignal) {
  const wait = (ms: number) => new Promise<void>((done) => {
    setTimeout(done, ms);
    signal.addEventListener("abort", () => done(), { once: true });
  });
  const packets: Uint8Array<ArrayBuffer>[] = [];
  const line = await openSoundLine((packet) => packets.push(packet), { talking() {}, lost() {} });
  try {
    if (signal.aborted) return true;
    await line.listen(true);
    step("listen");
    await wait(TRY);
    await line.listen(false);
    if (signal.aborted) return true;
    if (!packets.length) return false;
    step("play");
    const start = performance.now();
    for (let i = 0; i < packets.length && !signal.aborted; await wait(10)) {
      for (; i < packets.length && i * 10 <= performance.now() - start; i++) line.hear(new Uint8Array([1, ...packets[i]]).buffer);
      line.place(1, 1, 0);
    }
    await wait(300);
    return true;
  } finally {
    line.close();
  }
}
