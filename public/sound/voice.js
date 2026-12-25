// Voices, in the browser's sound thread: "mouth" makes small packets of what the microphone hears, "ear" plays those of one friend.
// 24,000 samples a second in 4 bits each (IMA ADPCM, 96 kbit/s): that works in every browser, also in an iPhone that can't make Opus.
const RATE = 24000;
const FRAME = 240; // samples in a packet, 10 ms
const HEAD = 3; // bytes in front of them: where the decoder has to be, so every packet can be played by itself
const RING = 32768;
const STEPS = Array.from({ length: 89 }, (_, i) => Math.min(32767, Math.round(7 * 1.1 ** i)));
const MOVES = [-1, -1, -1, -1, 2, 4, 6, 8];

/** Reads one of the 4 bits numbers into the state. The other end does exactly the same. */
function follow(state, code) {
  const step = STEPS[state.index];
  const by = ((2 * (code & 7) + 1) * step) >> 3;
  state.value = Math.max(-32768, Math.min(32767, state.value + (code & 8 ? -by : by)));
  state.index = Math.max(0, Math.min(88, state.index + MOVES[code & 7]));
  return state.value;
}

function encode(samples, state, last) {
  const out = new Uint8Array(HEAD + FRAME / 2);
  out[0] = state.index | (last ? 128 : 0);
  out[1] = state.value & 255;
  out[2] = (state.value >> 8) & 255;
  for (let i = 0; i < FRAME; i++) {
    const off = Math.max(-1, Math.min(1, samples[i])) * 32767 - state.value;
    const code = Math.min(7, Math.floor((Math.abs(off) * 4) / STEPS[state.index])) | (off < 0 ? 8 : 0);
    follow(state, code);
    out[HEAD + (i >> 1)] |= i & 1 ? code << 4 : code;
  }
  return out;
}

/** Sound that is written at one speed and read at another. `step` is how many samples go by for each one that is read. */
class Tape {
  constructor(step) {
    this.ring = new Float32Array(RING);
    this.cut = Math.min(1, 1 / step) * 0.96;
    this.half = Math.ceil(8 / this.cut);
    this.kernels = [];
    this.end = 0;
    this.at = 0;
  }
  write(sample) {
    this.ring[this.end++ & (RING - 1)] = sample;
  }
  get left() {
    return this.end - this.at - this.half;
  }
  read(step) {
    const whole = Math.floor(this.at);
    const part = Math.floor((this.at - whole) * 256);
    const { half, cut } = this;
    const kernel = (this.kernels[part] ??= Float32Array.from({ length: 2 * half }, (_, j) => {
      const x = j - half + 1 - part / 256;
      const a = Math.PI * cut * x;
      return cut * (a ? Math.sin(a) / a : 1) * (0.5 + 0.5 * Math.cos((Math.PI * x) / (half + 1)));
    }));
    let sum = 0;
    for (let j = 0, i = whole - half + 1; j < kernel.length; j++, i++) if (i >= 0) sum += kernel[j] * this.ring[i & (RING - 1)];
    this.at += step;
    return sum;
  }
}

/** Sends packets to the `out` it gets, only while you talk, so silence costs nothing. The page hears when that starts and stops. */
class Mouth extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / RATE;
    this.tape = new Tape(this.step);
    this.frame = new Float32Array(FRAME);
    this.before = new Float32Array(FRAME); // so the start of a word isn't missing
    this.n = 0;
    this.state = { value: 0, index: 0 };
    this.floor = 0.01; // how loud the room is
    this.open = 0; // packets until it closes
    this.port.onmessage = ({ data }) => void (this.out = data.out);
  }
  process([input]) {
    const sound = input[0];
    if (!sound) return true;
    for (const sample of sound) this.tape.write(sample);
    while (this.tape.left > this.step) {
      this.frame[this.n++] = this.tape.read(this.step);
      if (this.n === FRAME) this.full();
    }
    return true;
  }
  full() {
    this.n = 0;
    const loud = Math.sqrt(this.frame.reduce((sum, v) => sum + v * v, 0) / FRAME);
    this.floor = Math.min(loud + 1e-4, this.floor * 1.0015);
    const was = this.open;
    if (loud > Math.min(0.02, Math.max(0.004, this.floor * 3))) this.open = 40;
    else if (this.open) this.open--;
    if (this.open && !was) this.send(this.before);
    if (was || this.open) this.send(this.frame, !this.open);
    if (Boolean(was) !== Boolean(this.open)) this.port.postMessage({ talking: Boolean(this.open) });
    [this.frame, this.before] = [this.before, this.frame];
  }
  send(samples, last = false) {
    const packet = encode(samples, this.state, last);
    this.out?.postMessage(packet, [packet.buffer]);
  }
}

/** Plays packets as smoothly as they allow: a bit later on a line that stutters, and never later than it has to be. */
class Ear extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = RATE / sampleRate;
    this.tape = new Tape(this.step);
    this.wait = 0.018; // seconds to have ready before it starts
    this.least = Infinity; // that was ready lately
    this.since = 0; // seconds that counts
    this.hurry = 0; // seconds to catch up
    this.on = false;
    this.last = true;
    this.gain = 0;
    const take = ({ data }) => (data.from ? void (data.from.onmessage = take) : this.take(new Uint8Array(data))); // from the page, or straight from the line
    this.port.onmessage = take;
  }
  take(packet) {
    if (packet.length !== HEAD + FRAME / 2) return;
    const state = { index: Math.min(88, packet[0] & 127), value: ((packet[1] | (packet[2] << 8)) << 16) >> 16 };
    this.last = packet[0] > 127;
    for (let i = 0; i < FRAME; i++) this.tape.write(follow(state, i & 1 ? packet[HEAD + (i >> 1)] >> 4 : packet[HEAD + (i >> 1)] & 15) / 32768);
    // Everything that was stuck came at once: go on with the newest
    if (this.tape.left > (this.wait + 0.2) * RATE) this.tape.at = this.tape.end - this.tape.half - this.wait * RATE;
  }
  process(_, [[out]]) {
    const ready = this.tape.left / RATE;
    const block = out.length / sampleRate;
    if (!this.on && ready > (this.last ? 0 : this.wait)) this.on = true;
    if (this.on && ready <= block) {
      this.on = false;
      this.hurry = 0;
      if (this.last) this.tape.at = this.tape.end; // they stopped talking
      else {
        this.wait = Math.min(0.25, this.wait + 0.015);
        [this.least, this.since] = [Infinity, -4]; // careful for a while
      }
    }
    if (this.on && !this.last) {
      // What was never needed in two seconds only makes them later: play a bit faster until most of it is gone
      if (this.since >= 0) this.least = Math.min(this.least, ready);
      if ((this.since += block) > 2) {
        const spare = Math.max(0, this.least - 0.01) * 0.7;
        this.hurry = Math.max(this.hurry, spare);
        this.wait = Math.max(0.012, this.wait - spare);
        [this.least, this.since] = [Infinity, 0];
      }
      this.hurry = Math.max(this.hurry, ready - this.wait - 0.05); // held up, and then all at once
    }
    const step = this.step * (this.hurry > 0 ? 1.03 : 1);
    if (this.on) this.hurry -= 0.03 * block;
    for (let i = 0; i < out.length; i++) {
      this.gain += ((this.on ? 1 : 0) - this.gain) * 0.02; // no clicks
      out[i] = this.on ? this.tape.read(step) * this.gain : 0;
    }
    return true;
  }
}

registerProcessor("mouth", Mouth);
registerProcessor("ear", Ear);
