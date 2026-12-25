// People as pictures, drawn from their 3D model: faces for calls and lists, clothes for the wardrobe.
import * as T from "three";
import { ABOUT, type Emote, isEmote } from "./emotes";
import { buildMichael, loadMichael } from "./michael";
import { buildPerson, loadPerson } from "./person";
import { type Look, OUTFITS } from "./people";

type Move = "Wave" | Emote;
/** Who sits for a picture. Of Michael there is only the face. With a move it is them doing it. */
export type Sitter = Look | "michael" | { look: Look; move: Move };
type Part = "face" | "top" | "legs" | "feet" | "extra" | "body";

// What you see of it: how high the middle is, how much fits, turned how far, from how far above
const FRAMES: Record<Part, [middle: number, height: number, turn: number, pitch: number]> = {
  face: [1.605, 0.74, 0.28, 0.02],
  top: [1.12, 0.88, 0.32, 0.06],
  legs: [0.5, 1.16, 0.5, 0.08],
  feet: [0.12, 0.44, 0.95, 0.4],
  extra: [1.12, 1.24, 0.3, 0.05], // from the knees up
  body: [0.905, 1.9, 0.35, 0.03],
};
/** The same for the moves, at which moment of the clip you see best what it is, and how far to the right that is. */
const MOVES: Record<Move, [middle: number, height: number, turn: number, pitch: number, moment?: number, x?: number]> = {
  Wave: [1.22, 1.36, 0.2, 0.03],
  SixSeven: [1.22, 1.36, 0.25, 0.1, 0.25],
  Dance: [1.22, 1.36, 0.2, 0.05, 0.25],
  Floss: [1.22, 1.36, 0.1, 0.05, 0.02],
  Griddy: [1.22, 1.36, 0.3, 0.05, 0.8],
  Dab: [1.22, 1.42, 0.1, 0.05, 0.5, -0.07],
  Clap: [1.22, 1.36, 0.45, 0.1, 0.35],
  Heart: [1.22, 1.36, 0.1, 0.03, 0.25],
  Laugh: [1.22, 1.36, 0.35, 0.05, 0.25],
  Facepalm: [1.22, 1.36, 0.3, 0.03, 0.2],
  Shrug: [1.22, 1.36, 0.1, 0.05, 0.5],
  PushUps: [0.42, 1.8, 1.25, 0.12, 0, 0.16],
  Flip: [1.68, 1.6, 1.2, 0, 0.48, -0.08],
  Sleep: [0.17, 1.85, 1.3, 0.5, 0, 0.02],
  AsAnAI: [1.22, 1.36, 0.1, 0.03, 0.1],
  Sup: [1.22, 1.36, 0.1, 0.03, 0.25],
  Sax: [1.18, 1.36, 0.5, 0.05, 0.875],
};
/** Hats that stand higher than any hair, and how much more has to fit on a body for them. */
const TOWERS: Partial<Record<Look["hat"], number>> = { burger: 0.12, cone: 0.3, duck: 0.18, propeller: 0.08, frog: 0.08, bluehead: 0.12, raccoon: 0.2, loaf: 0.16, tv: 0.2, lights: 0.32, plunger: 0.34 };
const HAMSTER_FRAME: (typeof FRAMES)[Part] = [1.05, 0.98, 0.28, 0.02];
/** The paper behind them. It goes by skin and hair, so somebody has the same one everywhere, whatever they put on. */
const PAPERS = ["#ff93ba", "#a8dcf2", "#ffc31f", "#8fd6b4"];
const paperOf = ({ skin, hair }: Look) => PAPERS[([...(skin + hair)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) >> 1) & 3];
const SIDE = 256;
const FAR = 1 / (2 * Math.tan(T.MathUtils.degToRad(13)));

async function open() {
  const [model, hamster] = await Promise.all([loadPerson(), loadMichael()]);
  const person = buildPerson(model, OUTFITS[0], true);
  const michael = buildMichael(hamster, true);
  michael.tick(0, 1, "quiet");
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setSize(SIDE, SIDE, false);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  scene.background = new T.Color();
  const key = new T.DirectionalLight("#ffe9d2", 2.7);
  key.position.set(2, 3, 4);
  const rim = new T.DirectionalLight("#ffd9c0", 1.6);
  rim.position.set(-3, 2.5, -3);
  scene.add(key, rim, new T.HemisphereLight("#fff4e8", "#8a5a6a", 1.9), person.group, michael.group);
  const camera = new T.PerspectiveCamera(26, 1, 0.1, 20);
  return { person, michael, renderer, scene, camera };
}
let studio: ReturnType<typeof open> | undefined; // stays: the wardrobe draws again with every tap

/** One picture of each look, as image addresses. A face has room for every hat and hair. */
export async function renderPortraits(looks: Sitter[], part: Part = "face") {
  if (!looks.length) return [];
  studio ??= open();
  studio.catch(() => (studio = undefined)); // so the next try loads again
  const { person, michael, renderer, scene, camera } = await studio;
  const urls: string[] = [];
  let since = performance.now();
  for (const sitter of looks) {
    // A whole class at the door is a lot to draw: the game goes on in between
    if (performance.now() - since > 12) {
      await new Promise((next) => setTimeout(next, 20));
      since = performance.now();
    }
    const move = typeof sitter === "object" && "move" in sitter ? sitter.move : undefined;
    const look = sitter === "michael" ? undefined : "move" in sitter ? sitter.look : sitter;
    const [usual, fits, turn, pitch, moment, x = 0] = move ? MOVES[move] : look ? FRAMES[part] : HAMSTER_FRAME;
    const tower = ((look && TOWERS[look.hat]) ?? 0) + (look && look.pet !== "none" ? 0.3 : 0);
    const more = move || part === "body" ? tower : part === "face" ? Math.max(0, tower - 0.12) : 0;
    const [middle, height] = [usual + more / 2, fits + more];
    (scene.background as T.Color).set(look ? paperOf(look) : "#a8dcf2");
    michael.group.visible = !(person.group.visible = !!look);
    if (look) person.dress(look);
    else michael.group.rotation.y = turn;
    if (move && isEmote(move)) {
      person.pose(move, 0, moment);
      person.feel(ABOUT[move].mood);
    }
    person.tick(0, move === "Wave" ? move : undefined);
    // Faces and tops fill the picture on everybody; the others show how tall they are
    const up = part === "face" && look && !move ? person.head.getWorldPosition(new T.Vector3()).y - 1.4204 : 0;
    // What hangs on a back is seen from behind
    person.group.rotation.y = look && !move && part === "extra" && ["backpack", "cape", "wings", "sax", "chocolate", "croissant", "bigburger"].includes(look.extra) ? 2.35 : turn;
    camera.position.set(x, middle + up + Math.sin(pitch) * height * FAR, Math.cos(pitch) * height * FAR);
    camera.lookAt(x, middle + up, 0);
    renderer.render(scene, camera);
    person.pose("Stand");
    person.feel("plain");
    urls.push(renderer.domElement.toDataURL("image/jpeg", 0.9));
  }
  return urls;
}
