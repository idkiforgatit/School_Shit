// You: WASD, the arrow keys and the thumb stick, the swings, and the seat or thing you could use.
import type { Place, Vec3 } from "./kit";
import { SWINGS } from "./plan";
import { later } from "./say";
import type { Stage } from "./stage";
import { SOFAS, type Thing, THINGS } from "./things";
import type { Poke } from "./toys";
import type { Solid } from "./walk";
import { beside, RUN, SWING_BAR, WALK, type Walker } from "./walker";

/** What you could do from here: use a seat or a thing, or anything else. */
export type Near = {
  label: string;
  /** Where its button floats. */
  at: Vec3;
  place?: Place;
  thing?: Thing;
  act?: () => void;
  /** How to do it, with keys and on a touch screen, for what isn't obvious. Then it all goes at the bottom of the screen. */
  hint?: [keys: string, touch: string];
};
type Seat = Near & { place: Place };

const REACH = 1;
const TOP = { Sofa: 1.05, Beanbag: 0.95, Desk: 0.95 } as Record<string, number>;

const KEYS: Record<string, [right: number, ahead: number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createPlayer(stage: Stage, walker: Walker, seats: Place[], solids: Solid[], isFree: (seat: Place) => boolean, pokes: () => Poke[]) {
  const listening = new AbortController();
  const { signal } = listening;
  const held = new Set<string>();
  const stick = { x: 0, y: 0 };
  addEventListener("keydown", (e) => {
    const typing = (e.target as Element | null)?.closest?.("input, textarea, select, [contenteditable]");
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing) return;
    held.add(e.code);
    if (e.code in KEYS) e.preventDefault();
  }, { signal });
  addEventListener("keyup", (e) => held.delete(e.code), { signal, capture: true }); // before the laptop keeps it to itself
  addEventListener("blur", () => held.clear(), { signal });

  const isSwing = (s?: Place) => SWINGS.some(({ x, z }) => s?.x === x && s.z === z);
  let spin = 0; // how fast your swing turns, in radians a second
  const jump = () => void (walker.jump(spin) && (spin = 0));
  const onSwing: Near = {
    label: later("Jump off"),
    at: [0, 0, 0],
    act: jump,
    hint: [later("hold W to swing higher"), later("Push up to swing higher")],
  };

  const things: Seat[] = THINGS.map((thing) => ({ ...thing, thing }));
  const sofas: Seat[] = SOFAS.map((thing) => ({ ...thing, thing }));
  const used = new Set(THINGS.map((thing) => thing.place));
  const chairs: Seat[] = seats
    .filter((s) => !used.has(s))
    .map((s) => ({ label: isSwing(s) ? later("Swing") : later("Sit"), place: s, at: [s.x, TOP[s.pose], s.z] }));
  const all = [...things, ...chairs].map((near) => ({ near, foot: beside(near.place, solids) }));

  /** What you push: right and ahead, a bit over 1 when keys and the stick add up. */
  function push() {
    let [right, ahead] = [stick.x, stick.y];
    for (const code of held) {
      right += KEYS[code]?.[0] ?? 0;
      ahead += KEYS[code]?.[1] ?? 0;
    }
    return [right, ahead];
  }

  return {
    jump,
    push,
    /** The thumb stick: right and ahead, each -1 to 1. */
    steer(x: number, y: number) {
      stick.x = x;
      stick.y = y;
    },
    /** The free seat or thing you could use from here. */
    near(): Near | undefined {
      if (walker.busy || walker.flying) return;
      if (isSwing(walker.seat)) return onSwing;
      let best: Near | undefined;
      let least = REACH;
      const { x, z } = walker.at;
      const { seat } = walker;
      for (const poke of pokes()) {
        if (seat && !poke.sitting) continue;
        const far = Math.hypot(poke.at[0] - x, poke.at[2] - z) / (poke.reach ?? 1.3);
        if (far < least) [least, best] = [far, poke];
      }
      if (seat) return [...things, ...sofas].find(({ place }) => place === seat) ?? best;
      for (const { near, foot } of all) {
        const far = Math.min(
          Math.hypot(foot.x - x, foot.z - z),
          Math.hypot(near.place.x - x, near.place.z - z),
          near.thing ? Math.hypot(near.at[0] - x, near.at[2] - z) - 0.4 : REACH, // big things can be reached from further
        );
        if (far < least && (near.thing?.many || isFree(near.place))) [least, best] = [far, near];
      }
      return best;
    },
    /** Call every frame. Returns whether you are walking by hand. */
    tick(delta: number) {
      const [right, ahead] = push();
      const hard = Math.min(1, Math.hypot(right, ahead));
      if (walker.seated && isSwing(walker.seat)) {
        const { at } = walker;
        const pull = 9.8 / (SWING_BAR - 0.4);
        const strong = 1 - (spin * spin * 0.5 + pull * (1 - Math.cos(at.sway))) / 2.9; // 0 when you are as high as it goes
        // Your legs always help the way you already go, so holding W is enough
        if (ahead > 0.2) spin += (spin > 0 ? 1 : -1) * Math.max(0, strong) * 1.7 * delta;
        spin -= (pull * Math.sin(at.sway) + spin * (ahead < -0.2 ? 1.6 : 0.1)) * delta;
        at.sway += spin * delta;
        walker.tick(delta);
        return false;
      }
      spin = 0;
      if (hard < 0.2) {
        walker.tick(delta);
        return false;
      }
      stage.follow((stick.x + Math.sign(right - stick.x) * 0.65) * delta * 1.2); // the camera comes along behind you
      const fast = held.has("ShiftLeft") || held.has("ShiftRight") || Math.hypot(stick.x, stick.y) > 0.92;
      // Ahead is away from the camera
      walker.tick(delta, { heading: Math.atan2(right, -ahead) + stage.yaw, speed: fast ? RUN : WALK * Math.max(0.5, hard) }, solids);
      return true;
    },
    dispose: () => listening.abort(),
  };
}
