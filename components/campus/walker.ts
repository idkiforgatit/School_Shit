// Moves one person: walking, jumping, following a route, sitting down and getting up. You, your friends and Michael all use it.
import type * as T from "three";
import { angleTo, type Place, type Pose } from "./kit";
import { route, type Solid, type Spot2, walk } from "./walk";

export const WALK = 1.8; // metres a second
export const RUN = 3.9;
const SIT_SECONDS = 0.35;
const JUMP = 4.3; // metres a second, straight up
const FALL = 14; // stronger than real gravity: a jump that hangs in the air feels like the moon
/** How far the bar of a swing is above the ground: somebody on it turns round that. */
export const SWING_BAR = 2.5;

type Spot3 = Spot2 & { turn: number };
type Body = { group: T.Object3D; pose: (name: Pose, speed?: number) => void };
export type Walker = ReturnType<typeof createWalker>;

/** Where you stand up: in front of a sofa, behind a stool at a desk. */
export function beside(s: Place, solids: Solid[]): Spot2 {
  if (s.pose === "Stand") return s;
  const step = s.pose === "Desk" ? -0.62 : 0.8;
  return walk(s, Math.sin(s.turn) * step, Math.cos(s.turn) * step, solids);
}

export function createWalker(body: Body, start: Place, solids: Solid[], calm: boolean) {
  /** `y` is how high a jump is now, and `sway` how far a swing has turned, in radians. */
  const at = { x: start.x, z: start.z, turn: start.turn, y: 0, sway: 0 };
  let seat: Place | undefined = start.pose === "Stand" ? undefined : start;
  let glide: { from: Spot3; to: Spot3; k: number } | undefined; // on the way into or out of a seat
  let path: Spot2[] = [];
  let goal: Place | undefined; // the seat at the end of the path
  let pace = WALK;
  let speed = 0;
  let rise = 0; // up or down while in the air
  let drift = { x: 0, z: 0 }; // what a swing gave you when you jumped off
  let below: Solid[] = []; // what you jumped off: it can't stop you
  let landed = 1; // 0 when you touch the ground, 1 when you stand straight again
  let lean = 0;
  let show: { pose: Pose; turn: number } | undefined; // a move on the spot, turned to who should see it
  body.pose(start.pose);

  function sit(place: Place) {
    seat = place.pose === "Stand" ? undefined : place;
    glide = { from: { ...at }, to: place, k: 0 };
    goal = show = undefined;
    path = [];
    speed = rise = at.y = at.sway = 0;
    body.pose(place.pose);
  }
  function getUp() {
    if (!seat) return;
    glide = { from: { ...at }, to: { ...beside(seat, solids), turn: at.turn }, k: 0 };
    seat = undefined;
    at.sway = 0;
    body.pose("Stand");
  }

  return {
    at,
    sit,
    /** Puts you exactly there: somebody else moves you now. */
    put(to: Spot3 & { y: number; sway?: number }, pose: Pose, fast = 0) {
      seat = glide = goal = show = undefined;
      path = [];
      speed = rise = lean = 0;
      landed = 1;
      Object.assign(at, { x: to.x, z: to.z, turn: to.turn, y: to.y, sway: to.sway ?? 0 });
      body.pose(pose, fast);
      body.group.position.set(at.x, at.y + SWING_BAR * (1 - Math.cos(at.sway)), at.z - SWING_BAR * Math.sin(at.sway));
      body.group.rotation.set(at.sway, at.turn, 0);
      body.group.scale.y = 1;
    },
    /** The seat you are in, or on your way to. */
    get seat() {
      return seat ?? goal;
    },
    /** Sitting still. */
    get seated() {
      return Boolean(seat && !glide);
    },
    get flying() {
      return at.y > 0 || rise > 0;
    },
    /** Does a move on the spot, until you walk off or call it without one. Out of a seat first. */
    emote(pose?: Pose, turn = at.turn) {
      if (pose) {
        path = [];
        goal = undefined;
        getUp();
      }
      show = pose && { pose, turn };
    },
    /** The move you are doing. */
    get emoting() {
      return show?.pose;
    },
    /** Off the ground, or out of a seat. From a swing you fly on the way it was going: `spin` is how fast it turned. */
    jump(spin = 0) {
      if (glide || at.y > 0) return false;
      if (seat && !at.sway) return void getUp();
      rise = JUMP;
      if (seat) {
        const { sway } = at;
        below = solids.filter((s) => at.x > s.x0 && at.x < s.x1 && at.z > s.z0 && at.z < s.z1);
        at.z -= SWING_BAR * Math.sin(sway);
        at.y = SWING_BAR * (1 - Math.cos(sway));
        at.sway = 0;
        drift = { x: 0, z: -SWING_BAR * spin * Math.cos(sway) };
        rise += Math.max(0, SWING_BAR * spin * Math.sin(sway));
        seat = undefined;
      }
      return true;
    },
    /** Following a route, or getting in or out of a seat. */
    get busy() {
      return path.length > 0 || Boolean(glide);
    },
    /** Goes to a spot, or to a place and takes that pose there. False if there is no way. */
    go(to: Spot2 | Place, fast = false) {
      const place = "pose" in to ? to : undefined;
      const way = route(seat ? beside(seat, solids) : at, place ? beside(place, solids) : to, solids);
      if (!way) return false;
      getUp();
      path = way;
      goal = place;
      pace = fast ? RUN : WALK;
      return true;
    },
    /** Call every frame. `steer` is walking by hand, and ends any route. `blocks` is what stops you then. */
    tick(delta: number, steer?: { heading: number; speed: number }, blocks = solids) {
      if (steer) {
        path = [];
        goal = undefined;
        if (!glide) getUp();
      }
      if (glide) {
        glide.k = calm ? 1 : Math.min(1, glide.k + delta / SIT_SECONDS);
        const k = glide.k * glide.k * (3 - 2 * glide.k);
        at.x = glide.from.x + (glide.to.x - glide.from.x) * k;
        at.z = glide.from.z + (glide.to.z - glide.from.z) * k;
        at.turn = angleTo(glide.from.turn, glide.to.turn, k);
        if (glide.k === 1) glide = undefined;
      } else if (!seat) {
        const facing = at.turn;
        if (steer || path.length || at.y > 0 || rise > 0) show = undefined;
        if (show) at.turn = angleTo(at.turn, show.turn, Math.min(1, delta * 8));
        const wanted = steer?.speed ?? (path.length ? pace : 0);
        speed += (wanted - speed) * Math.min(1, delta * 10);
        if (steer) {
          at.turn = angleTo(at.turn, steer.heading, Math.min(1, delta * 12));
          const next = walk(at, Math.sin(steer.heading) * speed * delta, Math.cos(steer.heading) * speed * delta, blocks);
          speed = Math.min(speed, Math.hypot(next.x - at.x, next.z - at.z) / delta + 0.4); // blocked: slow down
          at.x = next.x;
          at.z = next.z;
        } else if (path.length) {
          for (let step = speed * delta; step > 0 && path.length; ) {
            const [dx, dz] = [path[0].x - at.x, path[0].z - at.z];
            const far = Math.hypot(dx, dz);
            const part = far > step ? step / far : 1;
            if (far > 0.01) at.turn = angleTo(at.turn, Math.atan2(dx, dz), Math.min(1, delta * 10));
            at.x += dx * part;
            at.z += dz * part;
            step -= far;
            if (part === 1) path.shift();
          }
          if (!path.length && goal) sit(goal);
        }
        if (at.y > 0 || rise > 0) {
          at.y += rise * delta;
          rise -= FALL * delta;
          if (drift.x || drift.z) Object.assign(at, walk(at, drift.x * delta, drift.z * delta, blocks.filter((s) => !below.includes(s))));
          if (at.y <= 0) {
            at.y = rise = landed = 0;
            drift = { x: 0, z: 0 };
          }
        }
        // Into a bend you lean, like on a bike
        const bend = Math.atan2(Math.sin(at.turn - facing), Math.cos(at.turn - facing)) / delta;
        lean += (Math.max(-0.14, Math.min(0.14, bend * speed * -0.012)) - lean) * Math.min(1, delta * 8);
        // ponytail: the model has no jump of its own, so in the air it runs in slow motion
        if (!glide) body.pose(at.y > 0 || speed > 2.6 ? "Run" : speed > 0.5 ? "Walk" : (show?.pose ?? "Stand"), at.y > 0 ? 0.1 : speed);
      } else lean = 0;
      body.group.position.set(at.x, at.y + SWING_BAR * (1 - Math.cos(at.sway)), at.z - SWING_BAR * Math.sin(at.sway));
      body.group.rotation.set(at.sway, at.turn, calm ? 0 : lean);
      if (landed < 1) {
        landed = calm ? 1 : Math.min(1, landed + delta * 5);
        body.group.scale.y = 1 - 0.09 * Math.sin(Math.PI * landed);
      }
    },
  };
}
