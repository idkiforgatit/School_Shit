// Michael, the AI teacher: a hamster with glasses. art/michael.py makes the shapes, this moves them.
import * as T from "three";
import { type GLTF, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

let model: Promise<GLTF> | undefined;

export function loadMichael() {
  model ??= new GLTFLoader().loadAsync("/models/michael.glb").catch((error) => {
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
const ELBOW = new T.Vector3(1, -0.3, 0);
const ELBOW_POINTING = new T.Vector3(0, -1, -0.4);

/** How to turn an arm part, which hangs straight down in the file, so it points `along` and bends round `hinge`. */
const aim = (along: T.Vector3, hinge: T.Vector3) => {
  const up = along.clone().negate();
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(hinge, up, hinge.clone().cross(up)));
};

/** Michael stands on the origin and faces +z; about 1.3 m tall. */
export function buildMichael(source: GLTF, calm: boolean) {
  const group = source.scene.clone();
  group.traverse((node) => {
    if (!(node instanceof T.Mesh)) return;
    node.castShadow = node.material.name !== "Shiny"; // the glasses would draw stripes over the face
    node.receiveShadow = true;
  });
  const part = (name: string) => group.getObjectByName(name)!;
  const [body, torso, head, jaw, nose, brows, finger] = ["Body", "Torso", "Head", "Jaw", "Nose", "Brows", "Finger"].map(part);
  const sides = [1, -1].map((side) => {
    const [leg, arm, fore, ear, eye] = ["Leg", "Arm", "Fore", "Ear", "Eye"].map((name) => part(name + (side > 0 ? "L" : "R")));
    return { side, leg, arm, fore, ear, eye };
  });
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

  return {
    group,
    /** Call every frame. `speed` is walking speed in metres a second, 0 when standing. */
    tick(seconds: number, delta: number, mood: "quiet" | "talking" | "pointing", speed: number) {
      const k = calm || fresh ? 1 : 1 - Math.exp(-delta * 9);
      fresh = false;
      talk += (Number(mood !== "quiet") - talk) * k;
      point += (Number(mood === "pointing") - point) * k;
      walk += (Math.min(1, speed) - walk) * k;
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
      torso.scale.set(1 + Math.sin(t * 2) * 0.01, 1, 1 + Math.sin(t * 2) * 0.014);

      const glance = point * (0.5 + 0.5 * T.MathUtils.clamp(Math.sin(t * 0.9) * 3, -1, 1)); // to the board and back to the class
      head.rotation.set(
        Math.sin(t * 3.3) * 0.045 * talk - walk * 0.08,
        Math.sin(t * 0.6) * 0.14 * (1 - point) * (1 - walk) + glance * 0.5,
        Math.sin(t * 1.1) * 0.05 - rock * 0.1,
      );
      const open = talk * Math.max(0, 0.5 + Math.sin(t * 11) * 0.5 + Math.sin(t * 6.7 + 1) * 0.35);
      jaw.position.y = home.Jaw - open * 0.055;
      jaw.rotation.x = open * 0.1;
      brows.position.y = home.Brows + talk * Math.max(0, Math.sin(t * 1.7)) * 0.016;
      nose.position.y = home.Nose + now(5.3, 0.7) * Math.sin(t * 38) * 0.006;
      finger.scale.y = 0.7 + point * (1 - walk) * 1.3;

      for (const { side, leg, arm, fore, ear, eye } of sides) {
        const ahead = swing * side; // 1 when this foot is in front
        const lifted = Math.max(0, Math.cos(stride) * side) * walk; // on its way to the front
        leg.position.y = home.LegL + lifted * 0.075;
        leg.position.z = ahead * 0.11 * walk;
        leg.rotation.x = lifted * -0.4; // toes up
        eye.scale.y = 1 - 0.9 * now(3.7, 0.17);
        ear.rotation.z = now(side > 0 ? 6.1 : 9.7, 0.3) * side * -0.4 - rock * 0.15;

        const pointing = side > 0 ? point : 0;
        const wave = new T.Vector3(Math.sin(t * 2.1 + side) * 0.05, Math.sin(t * 3.4 + side * 0.8) * 0.055, Math.cos(t * 2.7 + side) * 0.03);
        const paw = REST.clone().lerp(wave.add(TALK), talk);
        paw.lerp(POINT, pointing).lerp(WALK, walk);
        paw.y += Math.sin(t * 3.4) * 0.02 * pointing + ahead * 0.07 * sway;
        const pole = ELBOW.clone().lerp(ELBOW_POINTING, pointing);
        paw.x *= side;
        pole.x *= side;
        reach(arm, fore, paw, pole);
      }
    },
  };
}
