// What you see and hear of the hunt: the dark school, your torch, the lamps, Blot, and the view out of a locker. The rules are in hunt.ts.
import * as T from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { buildBlot, DOOR } from "./blot";
import type { createBuilding } from "./building";
import { type Sight, sightOf } from "./flight";
import { between, createHunt, type News } from "./hunt";
import { disposeTree, drawn, type Place } from "./kit";
import { strike } from "./piano-sound";
import { HALL, HIDES, HOUSE, LOCKER, TALL, wallSolids } from "./plan";
import type { Near } from "./player";
import type { Question } from "./questions";
import { later } from "./say";
import { sounds } from "./sounds";
import type { Stage, View } from "./stage";
import { pieceOf } from "./still";
import { type Solid, walk } from "./walk";
import type { Walker } from "./walker";

export type Haunt = ReturnType<typeof createHaunt>;

const HALL_LAMP = 3; // burns at the start: that is where you are
const EYE = 1.45; // how high your eyes are in a locker
const SIDE = 1.05; // how far round you the camera goes while Blot has you, in radians
const AWAY = 9; // you hear it from this near, in metres
const clamp = T.MathUtils.clamp;

export function createHaunt(
  stage: Stage, building: ReturnType<typeof createBuilding>, solids: Solid[], you: Walker, source: GLTF,
  next: () => Question, skill: number, tell: (news: News) => void,
) {
  const { room, camera, calm } = stage;
  const { lamps } = building;
  const homes = lamps.map(({ at }) => new T.Vector3(at[0], at[1], at[2])); // by day the lights themselves are at the windows
  const walls = wallSolids();
  const hunt = createHunt({
    next, skill, solids, walls, hides: HIDES,
    lamps: lamps.map(({ at }) => ({ x: at[0], z: at[2] })), lit: HALL_LAMP, start: { x: you.at.x, z: you.at.z },
  });
  const { blot } = hunt;
  const all = new T.Group();
  const monster = buildBlot(source, calm);
  all.add(monster.group);

  const torch = new T.SpotLight("#ffeccb", 46, 17, 0.46, 0.75);
  torch.castShadow = !stage.light;
  torch.shadow.mapSize.set(1024, 1024);
  torch.shadow.bias = -0.002;
  torch.shadow.camera.near = 0.3;
  all.add(torch, torch.target);

  // The ceiling, which the building leaves out so you can look in. Only seen from below
  const ceiling = new T.Mesh(new T.PlaneGeometry(HOUSE.x1 - HOUSE.x0, HOUSE.z1 - HOUSE.z0), new T.MeshStandardMaterial({ color: "#4a3a3c", roughness: 1 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set((HOUSE.x0 + HOUSE.x1) / 2, TALL - 0.02, 0);
  all.add(ceiling);

  // What glows: the lit lamps and the light that Blot spat out
  const halo = drawn(128, 128, (g) => {
    const round = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, strong] of [[0, 1], [0.12, 0.75], [0.35, 0.2], [1, 0]]) round.addColorStop(at, `rgba(255,214,140,${strong})`);
    g.fillStyle = round;
    g.fillRect(0, 0, 128, 128);
  });
  const glow = (size: number) => {
    const sprite = new T.Sprite(new T.SpriteMaterial({ map: halo, blending: T.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
    sprite.scale.setScalar(size);
    all.add(sprite);
    return sprite;
  };
  const halos = lamps.map(({ at }) => {
    const sprite = glow(1.5);
    sprite.position.set(at[0], at[1], at[2]);
    return sprite;
  });
  const orb = new T.Mesh(new T.SphereGeometry(0.075, 16, 12), new T.MeshBasicMaterial({ color: "#fff3cf", toneMapped: false }));
  const ring = glow(1.1);
  all.add(orb);

  // The door of the locker, from inside: you look out between its slits
  const door = new T.Mesh(
    new T.PlaneGeometry(1.5, 1.5),
    new T.MeshBasicMaterial({ transparent: true, depthTest: false, fog: false, map: drawn(1024, 1024, (g) => {
      g.fillStyle = "#0a080a";
      g.fillRect(0, 0, 1024, 1024);
      for (let i = 0; i < 6; i++) {
        const y = 318 + i * 62;
        g.clearRect(150, y, 724, 40);
        const edge = g.createLinearGradient(0, y + 40, 0, y + 52);
        edge.addColorStop(0, "#5d5458");
        edge.addColorStop(1, "#0a080a");
        g.fillStyle = edge;
        g.fillRect(150, y + 40, 724, 12);
      }
    }) }),
  );
  door.renderOrder = 9;
  door.visible = false;
  all.add(door);
  room.add(all);

  const power = lamps.map((_, i) => Number(i === HALL_LAMP));
  const since = lamps.map(() => -9);
  building.cutPower(power);
  // Boards and screens don't look at the lamps, so they are darkened by hand
  const screens = new Map<T.MeshBasicMaterial, T.Color>();
  room.traverse((node) => {
    if (!(node instanceof T.Mesh) || !(node.material instanceof T.MeshBasicMaterial) || node.material.toneMapped || !node.material.depthWrite) return;
    const { x, z } = pieceOf(node)?.at ?? node.getWorldPosition(new T.Vector3());
    if ((x || z) && x > HOUSE.x0 && x < HOUSE.x1 && z > HOUSE.z0 && z < HOUSE.z1 && !all.getObjectById(node.id)) screens.set(node.material, node.material.color.clone());
  });
  for (const { color } of screens.keys()) color.multiplyScalar(0.07);
  function lightsBack() {
    for (const [material, color] of screens) material.color.copy(color);
    building.cutPower(); // last: it knows the colours of its own bulbs
  }
  stage.yaw = 0; // along the hall
  sounds.powerCut();

  const face = new T.Vector3();
  const spot = new T.Vector3();
  const way = new T.Vector3(Math.sin(you.at.turn), 0, Math.cos(you.at.turn));
  let hidden: number | undefined; // the locker you are in
  let inside = false; // your eyes are at its slits
  let gaze = 0; // where you look out of it, off straight ahead
  let reach = 0;
  let shake = 0;
  let beside = 1; // which side of you the camera stands on while Blot has you
  let now = 0;
  let beat = 0; // when your heart beats again
  let breath = 0;
  let slid = 0; // metres since its last footstep
  let good = 0; // right answers in a row
  let belly = false; // it runs with the light still in it
  let burned = -9; // when a right answer burned it
  let rattle = 0; // when it shakes a wrong locker again
  let shown: { key: string; near: Near } | undefined;

  /** The same object until something changes, or the screen would be drawn again every frame. */
  function same(key: string, near: Omit<Near, "at"> & Partial<Near>) {
    if (shown?.key !== key) shown = { key, near: { at: [0, 0, 0], ...near } };
    return shown.near;
  }

  /** How far Blot is, and on which side, for what you hear. */
  function hear() {
    const [dx, dz] = [blot.x - you.at.x, blot.z - you.at.z];
    const far = Math.hypot(dx, dz);
    const yaw = Math.atan2(camera.position.x - you.at.x, camera.position.z - you.at.z);
    const side = hidden === undefined ? dx * Math.cos(yaw) - dz * Math.sin(yaw) : dx * -Math.cos(HIDES[hidden].turn) + dz * Math.sin(HIDES[hidden].turn);
    return { far, loud: blot.mode === "gone" ? 0 : clamp(1 - far / AWAY, 0, 1), pan: clamp(side / Math.max(1.5, far), -0.9, 0.9) };
  }

  /** In front of a locker, to the side that has room: Blot may stand right before it. */
  function outside(hide: Place): Place {
    const [x, z] = [Math.sin(hide.turn), Math.cos(hide.turn)];
    const near = Math.hypot(blot.x - hide.x, blot.z - hide.z) < 2;
    const from = { x: hide.x + x * 0.62, z: hide.z + z * 0.62 };
    const spots = (near ? [1, -1] : [0]).map((side) => walk(from, z * side + x * 0.25, -x * side + z * 0.25, solids));
    const best = spots.sort((a, b) => Math.hypot(b.x - blot.x, b.z - blot.z) - Math.hypot(a.x - blot.x, a.z - blot.z))[0];
    return { ...best, turn: hide.turn, pose: "Stand" };
  }

  function react(news: News) {
    const { pan } = hear();
    if (news.kind === "seen") sounds.growl(0.8, pan);
    else if (news.kind === "ask") {
      sounds.growl(1, pan);
      if (hunt.hidden !== undefined) sounds.clang(0.6);
      // Where the room is, not the wall
      const at = Math.atan2(blot.x - you.at.x, blot.z - you.at.z) + Math.PI;
      const [x0, x1] = you.at.x < HALL.x0 ? [HOUSE.x0, HALL.x0] : you.at.x < HALL.x1 ? [HALL.x0, HALL.x1] : [HALL.x1, HOUSE.x1];
      const outside = (side: number) => {
        const [x, z] = [you.at.x + Math.sin(at + side * SIDE) * 3, you.at.z + Math.cos(at + side * SIDE) * 3];
        return Math.max(0, x0 - x, x - x1) + Math.max(0, HOUSE.z0 - z, z - HOUSE.z1);
      };
      beside = outside(1) <= outside(-1) ? 1 : -1;
    } else if (news.kind === "wrong") {
      good = 0;
      shake = 1;
      sounds.clang(1);
      sounds.growl(1, pan);
    } else if (news.kind === "hurt") {
      good = 0;
      shake = 1;
      sounds.crumple();
      sounds.wrong();
      sounds.growl(1, pan);
    } else if (news.kind === "right") {
      sounds.screech(pan);
      strike(Math.min(24, 7 + good++ * 2))(); // one note higher each time
      if (news.light) {
        burned = now;
        orb.position.set(blot.x, 1.2, blot.z);
      }
      belly = news.light && !hunt.light;
    } else if (news.kind === "picked") strike(16)();
    else if (news.kind === "dropped") sounds.ring();
    else if (news.kind === "lamp") {
      since[news.lamp] = now;
      sounds.lampOn();
      for (const [i, note] of [12, 16, 19].entries()) setTimeout(() => strike(note)(), i * 110);
    } else if (news.kind === "over") {
      if (!news.won) return sounds.powerCut();
      lightsBack();
      for (const [i, note] of [7, 12, 16, 19, 24].entries()) setTimeout(() => strike(note)(), 300 + i * 120);
    }
  }

  return {
    hunt,
    blot,
    /** Whether you can walk now. */
    get free() {
      return hidden === undefined && !hunt.held && !hunt.over;
    },
    /** You look through your own eyes. */
    get inside() {
      return inside;
    },
    /** The locker to get into or out of. */
    near(): Near | undefined {
      if (hunt.over || hunt.held || you.busy) return;
      if (hidden !== undefined) {
        if (hunt.asking) return;
        const how = blot.mode === "gone" || blot.mode === "flee" ? later("It's away for a moment") : later("It is listening");
        return same(how, { label: later("Come out"), act: hunt.leave, hint: [how, how] });
      }
      let best = -1;
      let least = 9;
      HIDES.forEach((hide, i) => {
        const far = Math.hypot(hide.x + Math.sin(hide.turn) * 0.6 - you.at.x, hide.z + Math.cos(hide.turn) * 0.6 - you.at.z);
        const cost = far + (hunt.free(i) ? 0 : 2);
        if (far < 1.25 && cost < least) [least, best] = [cost, i];
      });
      const hide = HIDES[best];
      if (!hide) return;
      const free = hunt.free(best);
      return same(`${best} ${free}`, {
        label: free ? later("Hide") : later("It watches this one"),
        at: [hide.x + Math.sin(hide.turn) * 0.24, 1.5, hide.z + Math.cos(hide.turn) * 0.24],
        act: free ? () => hunt.hide(best) : undefined,
      });
    },
    /** The one place that matters now, on the picture: the light, a dark lamp for it, or a locker. */
    goal(): { label: string; on: Sight } | undefined {
      if (hunt.over || hunt.asking || hidden !== undefined) return;
      const nearest = <P extends { x: number; z: number }>(spots: P[]) => spots.sort((a, b) => Math.hypot(a.x - you.at.x, a.z - you.at.z) - Math.hypot(b.x - you.at.x, b.z - you.at.z))[0];
      if (hunt.light) return { label: later("Light"), on: sightOf(stage, { ...hunt.light, y: 0.6 }) };
      if (hunt.carrying) {
        const lamp = nearest(lamps.flatMap(({ at: [x, y, z] }, i) => (hunt.lit[i] ? [] : [{ x, y, z }])));
        return lamp && { label: later("Dark lamp"), on: sightOf(stage, lamp) };
      }
      const hide = nearest(HIDES.filter((_, i) => hunt.free(i)).map(({ x, z }) => ({ x, y: 1.9, z })));
      return hide && { label: later("Locker"), on: sightOf(stage, hide) };
    },
    /** Which side Blot comes from, while it is near and you can't see it. For those who play without sound. */
    threat(): Sight | undefined {
      if (hunt.over || hunt.held || hidden !== undefined || blot.up < 0.5 || blot.mode === "gone" || blot.mode === "flee" || hear().far > (blot.mode === "chase" ? 14 : AWAY)) return;
      const on = sightOf(stage, { x: blot.x, y: 1.5, z: blot.z });
      // On the picture you see it yourself, unless a wall is in the way
      return on.edge === undefined && !(between(you.at, blot, walls) && between(camera.position, blot, walls)) ? undefined : on;
    },
    /** Every frame, once you have moved. Gives what the camera shows, unless it just follows you. */
    tick(seconds: number, delta: number, pace: number): View | undefined {
      now = seconds;
      const [wasX, wasZ] = [blot.x, blot.z];
      for (const news of hunt.tick(delta, { x: you.at.x, z: you.at.z, pace })) {
        react(news);
        tell(news);
      }
      if (hunt.hidden !== hidden) {
        sounds.clang(0.5);
        you.sit(hunt.hidden === undefined ? outside(HIDES[hidden!]) : HIDES[hunt.hidden]);
        hidden = hunt.hidden;
        gaze = 0;
      }
      inside = hidden !== undefined && !you.busy;

      // Blot
      const ask = hunt.asking;
      reach += (Number(ask?.where === "locker") - reach) * Math.min(1, delta * 5);
      monster.group.visible = blot.up > 0.01;
      // At a locker it stands so far off that its face comes to the slits
      const at = hidden === undefined ? blot : HIDES[hidden];
      const off = (DOOR + LOCKER.deep / 2 - Math.hypot(blot.x - at.x, blot.z - at.z)) * reach * Number(hidden !== undefined);
      monster.group.position.set(blot.x + Math.sin(at.turn) * off, 0, blot.z + Math.cos(at.turn) * off);
      monster.group.rotation.y = blot.turn;
      monster.tick(seconds, delta, { mode: blot.mode, speed: blot.speed, up: blot.up, reach, small: hunt.over === "won" });
      face.set(blot.x + Math.sin(blot.turn) * 0.45, reach > 0.5 ? 1.5 : 1.75, blot.z + Math.cos(blot.turn) * 0.45);

      // What you hear
      const { far, loud, pan } = hear();
      slid += Math.hypot(blot.x - wasX, blot.z - wasZ);
      if (slid > (blot.speed > 2.4 ? 1.3 : 0.8)) {
        slid = 0;
        sounds.squelch(loud, pan);
      }
      // At a wrong locker it stands still and shakes the door. You are next
      if (hidden === undefined || blot.mode !== "lurk" || blot.up < 1 || Math.hypot(blot.x - wasX, blot.z - wasZ) > 0.002) rattle = seconds + 0.3;
      else if (seconds > rattle) {
        rattle = seconds + 0.7;
        sounds.clang(0.3 + 0.5 * loud);
      }
      if (!hunt.over && loud && seconds > beat) {
        beat = seconds + Math.min(0.5 + far * 0.08, ask ? 0.28 + (0.9 * ask.left) / ask.of : 9); // faster as your time runs out
        sounds.heart(0.35 + loud * 0.65);
      }
      if (loud > 0.35 && !hunt.over && seconds > breath) {
        breath = seconds + 2.2;
        sounds.breath(loud, pan);
      }

      // The lamps. The light that isn't back in one borrows the bulb of a dark one
      const spare = hunt.lit.indexOf(false);
      if (hunt.light || hunt.over) belly = false;
      const loose = hunt.light ?? (hunt.carrying ? you.at : belly ? blot : undefined);
      lamps.forEach(({ light, at }, i) => {
        const age = seconds - since[i];
        const blink = calm || age > 0.5 || (age > 0.1 && age < 0.2) ? 1 : 0.15;
        const near = Math.hypot(blot.x - at[0], blot.z - at[2]);
        const afraid = blot.up && blot.mode !== "gone" ? clamp(1 - near / 4.5, 0, 1) * (calm ? 0.4 : 0.45 + 0.2 * Math.sin(seconds * 8 + i)) : 0; // it dims what it comes near
        const wanted = hunt.over === "lost" ? 0 : hunt.lit[i] ? (1 - afraid) * blink * 0.6 : 0;
        const borrowed = i === spare && Boolean(loose);
        power[i] = borrowed ? 0.26 + (calm ? 0 : 2.4 * Math.max(0, 1 - (now - burned) * 1.6)) : age < 0.5 ? wanted : power[i] + (wanted - power[i]) * Math.min(1, delta * 6);
        if (hunt.over !== "won") light.position.copy(borrowed ? orb.position : homes[i]);
        if (!borrowed && !hunt.lit[i]) power[i] = 0;
        halos[i].material.opacity = borrowed ? 0 : power[i];
      });
      orb.visible = ring.visible = Boolean(loose);
      if (loose) {
        const bob = calm ? 0 : Math.sin(seconds * 2.4) * 0.05;
        if (hunt.light) spot.set(loose.x, 0.55 + bob, loose.z);
        else if (belly) spot.set(blot.x, 0.2 + blot.up, blot.z);
        else spot.set(loose.x + Math.cos(you.at.turn) * 0.42, 1.38 + bob, loose.z - Math.sin(you.at.turn) * 0.42);
        orb.position.lerp(spot, calm ? 1 : Math.min(1, delta * (belly ? 20 : 6)));
        ring.position.copy(orb.position);
      }

      // Your torch goes where you look
      const heading = inside ? HIDES[hidden!].turn + gaze : ask ? Math.atan2(blot.x - you.at.x, blot.z - you.at.z) : you.at.turn;
      way.lerp(spot.set(Math.sin(heading), 0, Math.cos(heading)), Math.min(1, delta * 9)).normalize();
      torch.position.set(you.at.x + way.x * 0.3, inside ? EYE - 0.1 : 1.15, you.at.z + way.z * 0.3);
      torch.target.position.set(you.at.x + way.x * 5, inside ? EYE : 0.85, you.at.z + way.z * 5);
      if (hunt.held) {
        // From beside the camera, so that you see what has you
        const from = Math.atan2(blot.x - you.at.x, blot.z - you.at.z) + Math.PI + SIDE * beside;
        const [x, z] = [(you.at.x + blot.x) / 2, (you.at.z + blot.z) / 2];
        torch.position.set(x + Math.sin(from) * 1.6, 2.4, z + Math.cos(from) * 1.6);
        torch.target.position.set(x, 1.1, z);
      }
      torch.intensity = hunt.held ? 16 : hunt.over ? 0 : (inside ? 20 : 46) * (blot.up ? clamp((far / 4) ** 2, 0.05, 1) : 1); // up close it would only be white

      door.visible = inside;
      shake = Math.max(0, shake - delta * 2);
      const jolt = calm ? 0 : shake * 0.05;
      if (inside) {
        const { x, z, turn } = HIDES[hidden!];
        // You keep an eye on it as far as the slits let you
        const off = Math.atan2(blot.x - x, blot.z - z) - turn;
        const wanted = far < AWAY && blot.up > 0.2 ? clamp(Math.atan2(Math.sin(off), Math.cos(off)), -0.25, 0.25) : 0;
        gaze += (wanted - gaze) * (calm ? 1 : Math.min(1, delta * 3));
        const [out, across] = [new T.Vector3(Math.sin(turn), 0, Math.cos(turn)), Math.sin(seconds * 47) * jolt];
        const eye = new T.Vector3(x - out.x * 0.12, EYE + Math.sin(seconds * 39) * jolt, z - out.z * 0.12);
        door.position.copy(eye).addScaledVector(out, 0.42).setY(EYE - 0.06 + across);
        door.rotation.y = turn + Math.PI;
        const look = turn + gaze;
        return { x: eye.x + Math.sin(look) * 3, y: EYE - (stage.tall ? 0.55 : 0.4), z: eye.z + Math.cos(look) * 3, width: 1, height: 1, eye: [eye.x, eye.y, eye.z] };
      }
      if (hunt.held || ask) {
        // Over your shoulder, up at it
        const at = Math.atan2(blot.x - you.at.x, blot.z - you.at.z);
        return { x: (you.at.x + blot.x) / 2, y: 1.3 + jolt, z: (you.at.z + blot.z) / 2, width: 1.9, height: 2.6, pitch: 0.02, yaw: at + Math.PI + SIDE * beside, ease: 7 };
      }
      if (blot.mode === "chase") return { x: you.at.x, y: 1.3, z: you.at.z, width: stage.tall ? 4.2 : 4.6, height: stage.tall ? 5 : 6.4, ease: 4 }; // far enough back to see what is behind you
      if (hunt.over) return { x: blot.up ? blot.x : you.at.x, y: hunt.over === "won" ? 0.5 : 1.3, z: blot.up ? blot.z : you.at.z, width: 2.4, height: 2.6, pitch: 0.16, yaw: stage.yaw, ease: 3 };
    },
    dispose() {
      if (hidden !== undefined) you.sit(outside(HIDES[hidden])); // not inside a shut locker
      room.remove(all);
      halo.dispose();
      torch.dispose();
      disposeTree(all);
      lightsBack();
    },
  };
}
