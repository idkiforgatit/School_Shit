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

const FADE = 120; // samples, 5 ms: one bit of sound goes over into another in so many
const WAVE = [60, 360]; // samples in one wave of a voice, 400 to 67 Hz
const SPAN = 2.5; // ms in one of the 100 drawers for how late packets come

/**
 * Plays what a friend says as soon as their line allows. It counts how late packets come, and stays only as far behind as nearly all of them need.
 * When one is missing it hums on for a moment, and when they come in a heap it leaves out single waves of the voice until it has caught up.
 */
class Ear extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = RATE / sampleRate;
    this.tape = new Tape(this.step);
    this.time = 0; // all these in seconds
    this.due = 0; // when the last packet would have come on a line without hiccups
    this.late = new Float32Array(100);
    this.late[5] = 1;
    this.want = 0.018; // how far behind that it should play
    this.have = 0; // and does
    this.go = 0; // when to start
    this.leave = 0; // from where on the tape something may be left out again
    this.hummed = 0; // samples, just now
    this.wave = 0; // how long the wave was that it hums
    this.on = false;
    this.last = true;
    this.gain = 0;
    const take = ({ data }) => (data.from ? void (data.from.onmessage = take) : this.take(new Uint8Array(data))); // from the page, or straight from the line
    this.port.onmessage = take;
  }
  take(packet) {
    if (packet.length !== HEAD + FRAME / 2) return;
    this.plan();
    const state = { index: Math.min(88, packet[0] & 127), value: ((packet[1] | (packet[2] << 8)) << 16) >> 16 };
    this.last = packet[0] > 127;
    const { tape, wave } = this;
    for (let i = 0; i < FRAME; i++) {
      const real = follow(state, i & 1 ? packet[HEAD + (i >> 1)] >> 4 : packet[HEAD + (i >> 1)] & 15) / 32768;
      const k = this.hummed && i < FADE ? i / FADE : 1;
      tape.write(k < 1 ? real * k + tape.ring[(tape.end - wave) & (RING - 1)] * (1 - k) : real);
    }
    this.hummed = 0;
    const spare = Math.floor(tape.left - this.want * RATE);
    if (spare > RATE / 4) this.skip(spare); // far too much at once: go on with the newest
  }
  /** A packet is here: how late is it, and how far behind should we be? */
  plan() {
    const { time, late } = this;
    this.due = this.last ? time : Math.min(time, this.due + FRAME / RATE);
    const by = time - this.due;
    this.due += by * 0.0005; // two clocks never run quite the same
    for (let i = 0; i < 100; i++) late[i] *= 0.998;
    late[Math.min(99, Math.floor((by * 1000) / SPAN))] += 0.002;
    let [drawer, sum] = [0, late[0]];
    while (sum < 0.97 && drawer < 99) sum += late[++drawer];
    this.want = ((drawer + 1) * SPAN + 1) / 1000;
    this.have = Math.max(0, this.tape.left) / RATE + by;
    if (!this.on) this.go = time + this.want - this.have;
  }
  /** After how many samples the sound from there on repeats itself best, and how well: 1 is exactly. `way` is where to look, 1 ahead and -1 back. */
  repeat(from, way) {
    const { ring } = this.tape;
    let [wave, like, own] = [WAVE[1], -1, 0];
    for (let i = 0; i < FADE; i += 2) own += ring[(from + i) & (RING - 1)] ** 2;
    if (own < 1e-4) return { wave, like: 1 }; // too quiet to hear
    for (let to = WAVE[0]; to <= WAVE[1]; to += 2) {
      let [both, other] = [0, 1e-9];
      for (let i = 0; i < FADE; i += 2) {
        const v = ring[(from + way * to + i) & (RING - 1)];
        both += ring[(from + i) & (RING - 1)] * v;
        other += v * v;
      }
      const now = both / Math.sqrt(own * other);
      if (now > like) [wave, like] = [to, now];
    }
    return { wave, like };
  }
  /** Leaves out so many samples, without a click. */
  skip(many) {
    const { tape } = this;
    const from = Math.floor(tape.at);
    for (let i = -tape.half - 1; i < FADE; i++) {
      const [k, to] = [Math.max(0, i / FADE), (from + many + i) & (RING - 1)];
      tape.ring[to] = tape.ring[(from + i) & (RING - 1)] * (1 - k) + tape.ring[to] * k;
    }
    tape.at += many;
    this.have -= many / RATE;
    this.leave = tape.at + 2 * FADE;
  }
  process(_, [[out]]) {
    const { tape } = this;
    const need = out.length * this.step + 1;
    this.time += out.length / sampleRate;
    if (!this.on && tape.left > need && (this.last || this.time >= this.go)) this.on = true;
    if (this.on && tape.left <= need) {
      if (this.last) [this.on, tape.at] = [false, tape.end]; // they stopped talking
      else if (this.hummed > 1200) this.on = false; // 50 ms are enough
      else {
        if (!this.hummed) this.wave = this.repeat(tape.end - FADE, -1).wave;
        for (; tape.left <= need; this.hummed++) tape.write(tape.ring[(tape.end - this.wave) & (RING - 1)] * 0.9985);
      }
    }
    const over = this.have - this.want;
    if (this.on && over > 0.002 && tape.at > this.leave && tape.left > WAVE[1] + FADE + need) {
      const { wave, like } = this.repeat(Math.floor(tape.at), 1);
      if (like > (over > 0.05 ? 0.3 : 0.7)) this.skip(wave);
      else this.leave = tape.at + FADE;
    }
    for (let i = 0; i < out.length; i++) {
      this.gain += ((this.on ? 1 : 0) - this.gain) * 0.02; // no clicks
      out[i] = this.on ? tape.read(this.step) * this.gain : 0;
    }
    return true;
  }
}

registerProcessor("mouth", Mouth);
registerProcessor("ear", Ear);
