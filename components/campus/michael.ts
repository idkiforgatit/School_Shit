// Michael, the AI teacher: a hamster with glasses. art/michael.py makes the shapes, this moves them.
import * as T from "three";
import { type GLTF, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Mood, Pose } from "./person";
import { file } from "./file";

let model: Promise<GLTF> | undefined;

export function loadMichael() {
  model ??= new GLTFLoader().loadAsync(file("/models/michael.glb")).catch((error) => {
    model = undefined; // so the next try loads again
    throw error;
  });
  return model;
}

// Shoulder to elbow and elbow to wrist, as in art/michael.py
const UPPER = 0.155;
const FORE = 0.15;

// Where the paws go and which way the elbows bend, for the arm on the +x side; the other one is its mirror image
const REST = new T.Vector3(0.105, 0.405, 0.365);
const TALK = new T.Vector3(0.235, 0.52, 0.36);
const POINT = new T.Vector3(0.6, 0.69, 0.1);
const WALK = new T.Vector3(0.45, 0.42, -0.04);
const FLAT = new T.Vector3(0.52, 0.24, 0.2); // under a heap of kids
const CHEER = new T.Vector3(0.42, 0.98, 0.12);
const ELBOW = new T.Vector3(1, -0.3, 0);
const ELBOW_POINTING = new T.Vector3(0, -1, -0.4);

/** How to turn an arm part, which hangs straight down in the file, so it points `along` and bends round `hinge`. */
const aim = (along: T.Vector3, hinge: T.Vector3) => {
  const up = along.clone().negate();
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(hinge, up, hinge.clone().cross(up)));
};

/** How high the first kid lies who has jumped on Michael, in metres. */
export const SQUASHED = 0.62;

/** Draws all parts of one material in one go. The parts stay as they are and move it, like bones. */
function join(group: T.Object3D) {
  const parts = new Map<T.Material, T.Mesh[]>();
  group.traverse((node) => {
    if (!(node instanceof T.Mesh)) return;
    parts.set(node.material, [...(parts.get(node.material) ?? []), node]);
    node.layers.disableAll(); // not drawn by itself any more
  });
  for (const [material, all] of parts) {
    const shapes = all.map(({ geometry }, i) => {
      const { count } = geometry.attributes.position;
      const [bones, weights] = [new Uint8Array(count * 4), new Uint8Array(count * 4)];
      for (let v = 0; v < count * 4; v += 4) [bones[v], weights[v]] = [i, 255];
      return geometry.clone().setAttribute("skinIndex", new T.BufferAttribute(bones, 4)).setAttribute("skinWeight", new T.BufferAttribute(weights, 4, true));
    });
    const mesh = new T.SkinnedMesh(mergeGeometries(shapes), material);
    mesh.name = material.name;
    mesh.castShadow = material.name !== "Shiny"; // the glasses would draw stripes over the face
    mesh.receiveShadow = true;
    mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 0.7, 0), 1.6); // whatever he does
    group.add(mesh);
    mesh.bind(new T.Skeleton(all as unknown as T.Bone[], all.map(() => new T.Matrix4())), new T.Matrix4());
  }
}

/** Michael stands on the origin and faces +z; about 1.3 m tall. */
export function buildMichael(source: GLTF, calm: boolean) {
  const group = source.scene.clone();
  join(group);
  const part = (name: string) => group.getObjectByName(name)!;
  const [body, torso, head, jaw, nose, brows, finger] = ["Body", "Torso", "Head", "Jaw", "Nose", "Brows", "Finger"].map(part);
  const sides = [1, -1].map((side) => {
    const [leg, arm, fore, ear, eye] = ["Leg", "Arm", "Fore", "Ear", "Eye"].map((name) => part(name + (side > 0 ? "L" : "R")));
    return { side, leg, arm, fore, ear, eye };
  });
  const glasses = head.children.find((c) => c instanceof T.Mesh && c.material.name === "Shiny")!;
  const home = Object.fromEntries([body, jaw, nose, brows, sides[0].leg].map((p) => [p.name, p.position.y]));

  /** Puts a paw at `paw`, with the elbow out towards `pole`. Both are in the space of the body. */
  function reach(arm: T.Object3D, fore: T.Object3D, paw: T.Vector3, pole: T.Vector3) {
    const to = paw.clone().sub(arm.position);
    const far = Math.min(to.length(), (UPPER + FORE) * 0.995);
    to.normalize();
    const out = pole.clone().addScaledVector(to, -pole.dot(to)).normalize();
    const hinge = to.clone().cross(out);
    const x = (UPPER ** 2 - FORE ** 2 + far ** 2) / (2 * far);
    const elbow = to.clone().multiplyScalar(x).addScaledVector(out, Math.sqrt(Math.max(0, UPPER ** 2 - x * x)));
    arm.quaternion.copy(aim(elbow.clone().normalize(), hinge));
    fore.quaternion.copy(aim(to.multiplyScalar(far).sub(elbow).normalize(), hinge)).premultiply(arm.quaternion.clone().invert());
  }

  // How much of each Michael is doing, 0 to 1
  let talk = 0;
  let point = 0;
  let walk = 0;
  let stride = 0; // half a turn is one step
  let fresh = true;
  let speed = 0; // of walking, in metres a second
  let pose: Pose = "Stand";
  let feeling: Mood = "plain";
  let flat = 0; // 1 is squashed like a cushion; it springs back, so for a moment it is less than 0
  let spring = 0;
  let cheer = 0;

  return {
    group,
    pose(name: Pose, fast = 0) {
      pose = name;
      speed = fast;
    },
    feel: (next: Mood) => void (feeling = next),
    /** Call every frame. */
    tick(seconds: number, delta: number, mood: "quiet" | "talking" | "pointing") {
      const k = calm || fresh ? 1 : 1 - Math.exp(-delta * 9);
      fresh = false;
      talk += (Number(mood !== "quiet") - talk) * k;
      point += (Number(mood === "pointing") - point) * k;
      walk += (Math.min(1, speed) - walk) * k;
      cheer += (Number(pose === "Cheer" || pose === "Jump") - cheer) * k;
      const under = Number(pose === "Under");
      if (calm) flat = under;
      else flat += (spring += ((under - flat) * 260 - spring * 13) * delta) * delta;
      stride += delta * speed * 5.5;
      const t = calm ? 0 : seconds;
      /** Goes up to 1 and back once in a while: `every` so many seconds, for `lasts` seconds. */
      const now = (every: number, lasts: number) => (t % every < lasts ? Math.sin((Math.PI * (t % every)) / lasts) : 0);

      // The waddle: the weight goes from foot to foot. With less motion only the feet move.
      const sway = calm ? 0 : walk;
      const swing = Math.sin(stride);
      const rock = Math.cos(stride) * sway;
      body.position.set(rock * -0.035, home.Body + Math.abs(rock) * 0.045, 0);
      body.rotation.set(walk * 0.1, swing * sway * -0.16 + point * 0.12, rock * 0.17 + Math.sin(t * 1.4) * 0.012);
      body.scale.set(1 + flat * 0.32, 1 - flat * 0.56, 1 + flat * 0.32);
      glasses.rotation.z = flat * 0.2;
      glasses.position.x = flat * 0.04; // they turn round the nose
      torso.scale.set(1 + Math.sin(t * 2) * 0.01, 1, 1 + Math.sin(t * 2) * 0.014);

      const glance = point * (0.5 + 0.5 * T.MathUtils.clamp(Math.sin(t * 0.9) * 3, -1, 1)); // to the board and back to the class
      head.rotation.set(
        Math.sin(t * 3.3) * 0.045 * talk - walk * 0.08,
        Math.sin(t * 0.6) * 0.14 * (1 - point) * (1 - walk) + glance * 0.5,
        Math.sin(t * 1.1) * 0.05 - rock * 0.1,
      );
      const open = Math.max(talk * Math.max(0, 0.5 + Math.sin(t * 11) * 0.5 + Math.sin(t * 6.7 + 1) * 0.35), { plain: 0, happy: 0.25, laugh: 0.7 + Math.sin(t * 15) * 0.25, ouch: 0.8, wow: 1, sleep: 0 }[feeling]);
      jaw.position.y = home.Jaw - open * 0.055;
      jaw.rotation.x = open * 0.1;
      brows.position.y = home.Brows + talk * Math.max(0, Math.sin(t * 1.7)) * 0.016 + { plain: 0, happy: 0.008, laugh: 0.012, ouch: -0.014, wow: 0.03, sleep: 0 }[feeling];
      nose.position.y = home.Nose + now(5.3, 0.7) * Math.sin(t * 38) * 0.006;
      finger.scale.y = 0.7 + point * (1 - walk) * 1.3;

      for (const { side, leg, arm, fore, ear, eye } of sides) {
        const ahead = swing * side; // 1 when this foot is in front
        const lifted = Math.max(0, Math.cos(stride) * side) * walk; // on its way to the front
        leg.position.y = home.LegL + lifted * 0.075;
        leg.position.z = ahead * 0.11 * walk;
        leg.rotation.x = lifted * -0.4; // toes up
        leg.position.x = side * (0.15 + flat * 0.2);
        leg.rotation.y = side * flat * 0.5;
        eye.scale.y = feeling === "ouch" ? 0.12 : feeling === "laugh" ? 0.35 : 1 - 0.9 * now(3.7, 0.17);
        ear.rotation.z = now(side > 0 ? 6.1 : 9.7, 0.3) * side * -0.4 - rock * 0.15;

        const pointing = side > 0 ? point : 0;
        const wave = new T.Vector3(Math.sin(t * 2.1 + side) * 0.05, Math.sin(t * 3.4 + side * 0.8) * 0.055, Math.cos(t * 2.7 + side) * 0.03);
        const paw = REST.clone().lerp(wave.add(TALK), talk);
        paw.lerp(POINT, pointing).lerp(WALK, walk).lerp(CHEER, cheer).lerp(FLAT, Math.min(1, Math.max(0, flat)));
        paw.y += Math.sin(t * 3.4) * 0.02 * pointing + ahead * 0.07 * sway;
        const pole = ELBOW.clone().lerp(ELBOW_POINTING, pointing);
        paw.x *= side;
        pole.x *= side;
        reach(arm, fore, paw, pole);
      }
    },
  };
}
