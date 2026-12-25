// Voice chat in the browser: from your microphone into packets, and from the packets of friends to your speakers. What a packet is, is in public/sound/voice.js.
import { file } from "./file";

const REST = 20_000; // ms that a muted microphone stays ready

export type SoundLine = Awaited<ReturnType<typeof openSoundLine>>;

/** Call it from a tap, or a phone stays silent. `send` gets your packets, `talking` hears when you start and stop. */
export async function openSoundLine(send: (packet: Uint8Array<ArrayBuffer>) => void, tell: { talking: (on: boolean) => void; lost: () => void }) {
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = "play-and-record"; // so the silent switch of an iPhone doesn't silence your friends
  const context = new AudioContext({ latencyHint: "interactive" });
  void context.resume();
  try {
    await context.audioWorklet.addModule(file("/sound/voice.js"));
  } catch (error) {
    void context.close();
    throw error;
  }
  const all = new DynamicsCompressorNode(context, { threshold: -12, ratio: 8 }); // many at once don't crackle
  all.connect(context.destination);
  const ears = new Map<number, { ear: AudioWorkletNode; loud: GainNode; side: StereoPannerNode }>();
  let mic: { stream: MediaStream; source: MediaStreamAudioSourceNode; mouth: AudioWorkletNode } | undefined;
  let wish = 0; // the last time you switched the microphone
  let resting: ReturnType<typeof setTimeout> | undefined;

  function stop() {
    clearTimeout(resting);
    mic?.stream.getTracks().forEach((track) => track.stop());
    mic?.source.disconnect();
    mic?.mouth.disconnect();
    mic = undefined;
    tell.talking(false);
  }
  return {
    get blocked() {
      return context.state !== "running";
    },
    wake: () => context.resume(),
    /** Opens or closes the microphone. Off, it hears nothing at once, and a little later its light goes out too: switched on again before that, your first word isn't lost. */
    async listen(on: boolean) {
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
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      if (mine !== wish) return stream.getTracks().forEach((track) => track.stop()); // the question stayed open longer than you wanted it
      const [source, mouth] = [context.createMediaStreamSource(stream), new AudioWorkletNode(context, "mouth")];
      mic = { stream, source, mouth };
      let was = false;
      mouth.port.onmessage = ({ data }: { data: { packet: Uint8Array<ArrayBuffer>; talking: boolean } }) => {
        if (mic?.mouth !== mouth) return;
        send(data.packet);
        if (was !== data.talking) tell.talking((was = data.talking));
      };
      source.connect(mouth).connect(all); // it is silent itself, but only runs when it leads somewhere
      stream.getTracks()[0].onended = () => {
        if (mic?.stream !== stream) return;
        stop();
        tell.lost(); // unplugged, or a phone call took it
      };
      void context.resume();
    },
    /** A packet from the server: who, and what they said. */
    hear(data: ArrayBuffer) {
      const id = new Uint8Array(data)[0];
      let one = ears.get(id);
      if (!one) {
        one = { ear: new AudioWorkletNode(context, "ear", { numberOfInputs: 0, outputChannelCount: [1] }), loud: new GainNode(context, { gain: 0 }), side: new StereoPannerNode(context) };
        one.ear.connect(one.loud).connect(one.side).connect(all);
        ears.set(id, one);
      }
      const packet = data.slice(1);
      one.ear.port.postMessage(packet, [packet]);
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
      }
    },
    close() {
      wish++;
      stop();
      void context.close();
      if (session) session.type = "auto";
    },
  };
}
