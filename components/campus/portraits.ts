// Everyone's face as a picture, drawn from their 3D model.
import * as T from "three";
import { buildPerson, disposeTree, loadPerson } from "./kit";
import type { Look } from "./people";

/** Draws each student's head once and returns the pictures as image URLs. */
export async function renderPortraits(looks: Look[]) {
  const model = await loadPerson();
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setSize(256, 256, false);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  scene.background = new T.Color("#a4596a");
  const key = new T.DirectionalLight("#ffe2c4", 2.6);
  key.position.set(2, 3, 4);
  scene.add(key, new T.HemisphereLight("#fff1e2", "#8a5a6a", 1.8));
  const camera = new T.PerspectiveCamera(26, 1, 0.1, 20);

  const pictures = looks.map((look) => {
    const person = buildPerson(model, look, true);
    person.pose("Stand");
    person.tick(0);
    person.group.rotation.y = 0.25;
    scene.add(person.group);
    // The chin sits 70% down, since class tiles cover the rest with a name
    const height = look.style === "bun" ? 0.74 : 0.62;
    const y = 1.405 + 0.2 * height;
    camera.position.set(0, y + 0.03, height / 0.4617);
    camera.lookAt(0, y, 0);
    renderer.render(scene, camera);
    const picture = renderer.domElement.toDataURL();
    scene.remove(person.group);
    disposeTree(person.group);
    return picture;
  });
  renderer.dispose();
  // Frees the WebGL context now; phones only allow a few at a time
  renderer.forceContextLoss();
  return pictures;
}
