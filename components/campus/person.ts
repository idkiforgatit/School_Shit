// The students. One file holds every part (art/person.py); getting dressed joins the chosen ones into a single mesh,
// with their colours in the vertices, so a person is one draw call. One unit is one metre.
import * as T from "three";
import { type GLTF, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createCape } from "./cape";
import { moves, PACE as GAITS } from "./dances";
import { type Emote, isEmote } from "./emotes";
import { COVERS, type Look, PRINTS } from "./people";
import { BLANK, BOTH, chain, FRONT, make, MORE, reach, sling, TIP } from "./worn";
import { file } from "./file";
import { createPet, type Spot } from "./pet";

export type Pose = "Stand" | "Sofa" | "Beanbag" | "Desk" | "Walk" | "Run" | "Jump" | "Dive" | "Pile" | "PileBack" | "Under" | "Cheer" | "Cart" | "Point" | Emote;
export type Place = { x: number; z: number; turn: number; pose: Pose };
export type Mood = "plain" | "happy" | "laugh" | "ouch" | "wow" | "sleep";
export type Person = ReturnType<typeof buildPerson>;

// How far one second of each clip walks, so feet don't slide
const PACE: Partial<Record<Pose, number>> = GAITS;
/** How high they sit: short and tall people sit on the same chair. */
const SEAT: Partial<Record<Pose, number>> = { Sofa: 0.44, Beanbag: 0.25, Desk: 0.46, Cart: 0.47 };
/** Where what is on their back is squashed. */
const LEANS: ReadonlySet<Pose> = new Set<Pose>(["Sofa", "Beanbag", "Desk", "Cart", "Sleep", "PileBack"]);
/** Air from the front, in metres a second, where the picture moves and they don't. */
const WIND: Partial<Record<Pose, number>> = { Cart: 4.5 };
const TALL = [0.94, 1, 1.055];
/** Larger than the file has them: a face has to show from the other end of a room. */
const HEAD = 1.15;
/** Slim to broad: how much wider and deeper the trunk is, and how much thicker arms and legs are. */
const WIDE = [[-0.065, -0.07, -0.08], [0, 0, 0], [0.085, 0.12, 0.12]];

/* ---------- what the file holds ---------- */

const SIZE = 2; // a coordinate of 1 in the file is this many metres
const TILES = 32;
export type Part = { count: number; position: Float32Array; normal: Float32Array; uv: Float32Array; paint: Uint8Array; print?: Float32Array; bones: Uint8Array; weights: Float32Array; index: Uint16Array };
type Kept = { parts: Record<string, Part>; slots: string[]; bones: { name: string; up: number; at: T.Vector3 }[]; material: T.MeshStandardMaterial; moves: T.AnimationClip[] };

let model: Promise<GLTF> | undefined;
const kept = new WeakMap<GLTF, Kept>();

export function loadPerson() {
  model ??= Promise.all([new GLTFLoader().loadAsync(file("/models/person.glb")), picture("shape"), picture("weave")]).then(
    ([source, shape, weave]) => {
      unpack(source, cloth(shape, weave));
      return source;
    },
    (error) => {
      model = undefined; // so the next try loads again
      throw error;
    },
  );
  return model;
}

async function picture(name: string) {
  const small = matchMedia("(pointer: coarse)").matches ? "-small" : ""; // for phones
  const reply = await fetch(file(`/textures/person-${name}${small}.webp`));
  if (!reply.ok) throw new Error(`person-${name}.webp: ${reply.status}`);
  return createImageBitmap(await reply.blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
}

export function unpack(source: GLTF, material: T.MeshStandardMaterial): Kept {
  const { slots: own, bones: names, parts: table } = source.scene.userData as { slots: string[]; bones: string[]; parts: Record<string, { mirror?: boolean; bone?: number; tiles?: number }> };
  source.scene.updateMatrixWorld(true);
  const bones = names.map((name) => {
    const node = source.scene.getObjectByName(name)!;
    return { name, up: names.indexOf(node.parent!.name), at: node.getWorldPosition(new T.Vector3()) };
  });
  bones.push({ name: "spin", up: names.indexOf("head"), at: new T.Vector3(0, 1.79, -0.014) }); // for a propeller
  bones.push({ name: "load", up: names.indexOf("chest"), at: new T.Vector3(0, 1.2, -LOAD) }); // for what they have on their back
  bones.push({ name: "still", up: -1, at: new T.Vector3() }); // for a cape, which finds its own way
  const slots = [...own, ...Object.keys(MORE)];
  const low = names.map((name) => /^(foreArm|hand|shin|foot)/.test(name));
  const other = names.map((name) => names.indexOf(name.replace(/[LR]$/, (side) => (side === "L" ? "R" : "L"))));

  const parts = Object.fromEntries(
    Object.entries(table).map(([name, { mirror, bone, tiles }]) => {
      const { attributes, index } = (source.scene.getObjectByName(`part_${name}`) as T.Mesh).geometry;
      const one = attributes.position.count;
      const count = mirror ? one * 2 : one;
      const read = (from: T.BufferAttribute | T.InterleavedBufferAttribute | undefined, size: number, scale = 1) => {
        const out = new Float32Array(count * size);
        if (from) for (let i = 0; i < count; i++) for (let k = 0; k < size; k++) out[i * size + k] = from.getComponent(i % one, k) * scale;
        return out;
      };
      const part: Part = {
        count,
        position: read(attributes.position as T.BufferAttribute, 3, SIZE),
        normal: read(attributes.normal as T.BufferAttribute, 3),
        uv: read(attributes.uv as T.BufferAttribute, 2, tiles ? TILES : 1),
        paint: Uint8Array.from(read(attributes._paint as T.BufferAttribute, 4)),
        bones: Uint8Array.from(read(attributes.skinIndex as T.BufferAttribute, 4)),
        weights: read(attributes.skinWeight as T.BufferAttribute, 4),
        index: new Uint16Array(index!.count * (mirror ? 2 : 1)),
      };
      if (attributes._print) part.print = read(attributes._print as T.BufferAttribute, 2);
      for (let i = 0; bone !== undefined && i < count; i++) {
        part.bones[i * 4] = bone;
        part.weights[i * 4] = 1;
      }
      part.index.set(index!.array);
      if (mirror) {
        for (let i = one; i < count; i++) {
          part.position[i * 3] *= -1;
          part.normal[i * 3] *= -1;
          for (let k = i * 4; k < i * 4 + 4; k++) part.bones[k] = other[part.bones[k]] < 0 ? part.bones[k] : other[part.bones[k]];
        }
        for (let t = 0; t < index!.count; t += 3) for (let k = 0; k < 3; k++) part.index[index!.count + t + k] = index!.getX(t + 2 - k) + one;
      }
      if (bone === undefined) finer(part, low);
      if (name === "jerseySleeves" || name === "jacketSleeves") {
        // Where a sleeve goes under the seam its edge looks into the body, and made the shoulder dark: it has to look out like the rest
        for (let i = 0; i < part.count * 3; i += 3) {
          const [x, y, z] = part.position.subarray(i, i + 3);
          if (y < 1.2 || Math.abs(x) > 0.18) continue;
          const away = new T.Vector3(x * 0.2, Math.max(0, y - 1.28), z).normalize();
          if (away.dot(new T.Vector3().fromArray(part.normal, i)) < 0.35) away.toArray(part.normal, i);
        }
      }
      return [name, part];
    }),
  );
  Object.assign(parts, make(parts, slots, (name) => bones.findIndex((b) => b.name === name)));
  const all = { parts, slots, bones, material, moves: moves(bones) };
  kept.set(source, all);
  return all;
}

/* ---------- what it is made of ---------- */

// Roughness, how deep the thread is, which tile of thread, how many tiles on a metre of the sheet (hair brings its own)
const KIND = {
  skin: [0.52, 0, 1, 1], hair: [0.42, 1, 4, 0], curl: [0.8, 1, 5, 0], knit: [0.95, 1.1, 0, 9], cotton: [0.92, 0.8, 1, 18], denim: [0.88, 1, 2, 18], leather: [0.5, 0.7, 3, 9], plain: [0.6, 0, 1, 1],
  eye: [0.1, 0, 1, 1], metal: [0.3, 0, 1, 1], glint: [0.1, 0, 1, 1], dull: [0.75, 0, 1, 1], gloss: [0.1, 0, 1, 1], sport: [0.55, 0.9, 1, 14],
} as const;
export type Kind = keyof typeof KIND;
const KINDS = Object.keys(KIND) as Kind[];
const id = (kind: Kind) => KINDS.indexOf(kind).toFixed(1);

const LOGO = 512;
const PRINTED = PRINTS.slice(1);
/** Words and numbers are on the back too. */
const BACK: readonly string[] = ["ten", "mfc", "sixseven", "yalla", "error", "aura", "chic"];
/** Pictures as lines (with how thick they are) and filled shapes. `cut` takes away again. */
const DRAWN: Record<string, [path: string, line?: number, cut?: boolean][]> = {
  mfc: [
    ["M168 192V122L192 160L216 122V192", 21], ["M248 192V122H284M248 156H278", 21], ["M344 132A32 36 0 1 0 344 182", 21],
    ["M256 372C200 334 168 304 168 268C168 236 192 220 216 220C238 220 250 232 256 246C262 232 274 220 296 220C320 220 344 236 344 268C344 304 312 334 256 372Z"],
    ["M150 284Q162 298 174 284T200 284T228 284T256 284T284 284T312 284T338 284T362 284", 25, true], ["M164 283Q174 297 187 283T210 283T233 283T256 283T279 283T302 283T325 283T348 283", 10], ["M172 318H340", 9, true],
    ["M200 248l-8 8M230 244l4 10M282 244l-4 10M312 248l8 8", 9, true],
  ],
  sixseven: [["M234 128C196 162 180 210 180 258", 42], ["M180 258a38 38 0 1 0 76 0a38 38 0 1 0 -76 0", 42], ["M284 146H342L306 296", 42]],
  yalla: [["M330 172H346V214", 22], ["M274 172L314 264M311 172V188C311 204 304 212 294 214M277 264V244C277 232 281 224 290 220", 20], ["M225 118V176H254V198C254 226 242 242 234 264M178 118V176H207V198C207 226 195 242 187 264", 20], ["M126 174H157V264M125 214V264", 20], ["M134 306C200 290 290 290 350 304", 13]],
  error: [["M198 218V124L162 186H214M340 218V124L304 186H356", 21], ["M258 129C239 129 234 148 234 171C234 194 239 213 258 213C277 213 282 194 282 171C282 148 277 129 258 129Z", 21]],
  penguin: [
    ["M232 298L292 146L312 182L328 162L372 298Z"], ["M270 202L284 214L296 200L310 218L324 204L338 196", 9, true], ["M140 306H372", 9],
    ["M200 174C176 174 169 194 173 208C148 236 148 280 168 302H218C236 278 236 236 218 210C224 190 220 174 200 174Z"], ["M218 186L242 196L217 204Z"], ["M204 224C224 244 226 274 212 296C196 276 194 246 204 224Z", 0, true], ["M206 192h.1", 9, true], ["M184 226C176 246 172 262 158 274", 9, true],
  ],
  cat: [
    ["M170 236L160 118C160 108 170 104 178 110L228 160Q256 154 284 160L334 110C342 104 352 108 352 118L342 236C356 262 350 290 326 308C290 332 222 332 186 308C162 290 156 262 170 236Z"], ["M178 136L182 190L212 166ZM334 136L330 190L300 166Z", 0, true],
    ["M196 232a22 22 0 1 0 44 0a22 22 0 1 0 -44 0M272 232a22 22 0 1 0 44 0a22 22 0 1 0 -44 0", 0, true], ["M227 226h.1M286 240h.1", 18], ["M246 260H266L256 270ZM256 270C256 288 236 290 230 280M256 270C256 288 276 290 282 280", 7, true], ["M250 292V304A8 8 0 0 0 266 304V290", 6, true], ["M140 256L188 264M142 290L190 282M372 256L324 264M370 290L322 282", 7, true],
  ],
  stonks: [["M166 304L212 238L250 274L318 176", 32], ["M276 142L352 132L344 208Z"], ["M276 142L352 132L344 208Z", 14], ["M150 130V340H360", 12]],
  michael: [
    ["M196 156a30 30 0 1 0 -44 34M316 156a30 30 0 1 1 44 34", 18], ["M240 146L228 112L248 128L257 102L268 128L286 114L274 146Z"], ["M256 138C190 138 158 176 160 226C140 250 146 300 190 312C214 330 298 330 322 312C366 300 372 250 352 226C354 176 322 138 256 138Z"],
    ["M176 222a34 34 0 1 0 68 0a34 34 0 1 0 -68 0M268 222a34 34 0 1 0 68 0a34 34 0 1 0 -68 0M244 218Q256 210 268 218", 10, true], ["M212 222h.1M300 222h.1", 26, true], ["M207 215h.1M295 215h.1", 9], ["M246 262H266L256 272ZM256 272V282M224 280Q240 294 256 282Q272 294 288 280", 6, true], ["M245 290H267V310H245ZM256 290V310", 5, true],
  ],
  aura: [["M150 298H362M150 322H362M150 346H290", 9]],
  chic: [["M160 342Q256 314 352 342", 9]],
  monday: [
    ["M256 116C196 116 162 150 162 194C162 240 202 264 256 264C310 264 350 240 350 194C350 150 316 116 256 116Z"], ["M192 160L240 184M320 160L272 184", 12, true], ["M222 204h.1M290 204h.1", 20, true], ["M212 242l15 -14 15 14 14 -14 15 14 14 -14 15 14", 8, true],
  ],
  dog: [
    ["M196 192C196 146 220 122 257 122C294 122 318 146 318 192C318 222 300 240 282 244H232C214 240 196 222 196 192Z"], ["M206 144C174 138 156 172 163 212C168 232 188 230 197 210ZM308 144C340 138 358 172 351 212C346 232 326 230 317 210Z"], ["M206 146C197 166 194 190 198 210M308 146C317 166 320 190 316 210", 7, true],
    ["M214 180H244A15 14 0 0 1 214 180ZM270 180H300A15 14 0 0 1 270 180Z", 0, true], ["M243 204H271L257 218ZM257 218V226Q248 236 236 229M257 226Q266 236 278 229", 6, true], ["M243 204H271L257 218Z", 0, true],
    ["M204 252H310C340 264 352 296 354 338H160C162 296 174 264 204 252Z"], ["M206 262Q257 284 308 262", 7, true], ["M172 312l14 -13 14 13 14 -13 14 13 14 -13 14 13 14 -13 14 13 14 -13 14 13 14 -13 14 13", 8, true], ["M166 328H348", 6, true],
  ],
  shark: [
    ["M138 214C166 168 226 152 278 164C312 172 332 194 332 214C322 244 278 260 228 258C184 256 152 242 138 214Z"], ["M222 162L256 108L276 166ZM320 210L368 160L357 211L370 256L320 226Z"], ["M190 198h.1", 17, true], ["M226 192Q236 208 228 226M244 190Q254 208 246 228", 7, true], ["M148 223L161 232L170 222L181 235L190 225L201 237L212 226", 6, true],
    ["M212 254V304M276 250V304", 19], ["M170 334C170 312 190 314 198 298H227V340H170ZM234 334C234 312 254 314 262 298H291V340H234Z"], ["M172 327H229M236 327H293", 6, true], ["M191 311l10 8M200 304l10 8M255 311l10 8M264 304l10 8", 5, true],
  ],
  blot: [
    ["M256 130C216 126 200 158 186 178C160 190 146 220 160 246C154 270 160 300 166 330C168 346 186 346 188 330C190 312 194 300 204 300C214 300 216 330 218 352C220 370 240 370 242 352C244 330 246 312 258 312C270 312 270 326 272 334C274 348 292 348 294 334C296 318 296 298 308 298C320 298 322 322 326 346C330 362 346 360 346 344C346 310 352 276 348 250C364 222 350 192 328 180C316 152 296 134 256 130Z"],
    ["M196 220C200 196 240 196 244 226C236 250 204 248 196 220ZM272 226C276 196 314 196 318 220C310 248 280 250 272 226Z", 0, true], ["M226 226h.1M290 226h.1", 16], ["M212 268Q258 292 304 268", 8, true], ["M172 146h.1M348 152h.1M150 184h.1", 17],
  ],
};

const BLACK = "'Arial Black', 'Helvetica Neue', Arial, sans-serif", BOOK = "Georgia, 'Times New Roman', serif";
/** Words on a print: how they are set, how high, and how wide they may get. */
const WORDS: Record<string, [text: string, font: string, y: number, most: number][]> = {
  ten: [["10", `900 184px ${BLACK}`, 236, 200]],
  error: [["homework", `900 40px ${BLACK}`, 280, 224], ["not found", `900 40px ${BLACK}`, 322, 224]],
  aura: [["define", `700 56px ${BOOK}`, 158, 200], ["aura", `900 118px ${BLACK}`, 226, 232]],
  chic: [["kinda", `italic 700 74px ${BOOK}`, 162, 200], ["chic", `italic 700 128px ${BOOK}`, 276, 230]],
  monday: [["grr, Monday", `900 42px ${BLACK}`, 312, 226]],
  dog: [["just chilling", `900 34px ${BLACK}`, 366, 210]],
};

/** The prints, white on black. A picture covers 0.6 m from the collar down; sleeves read its left edge. */
function logos() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = LOGO;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  const data = new Uint8Array(LOGO * LOGO * PRINTED.length);
  g.textAlign = "center";
  g.textBaseline = "middle";
  PRINTED.forEach((name, layer) => {
    g.fillStyle = "#000";
    g.fillRect(0, 0, LOGO, LOGO);
    g.fillStyle = g.strokeStyle = "#fff";
    if (name === "stripes") for (let y = 92; y < LOGO; y += 58) g.fillRect(0, y, LOGO, 26);
    if (name === "block") g.fillRect(0, 172, LOGO, 112);
    if (name === "bolt") {
      g.beginPath();
      for (const [x, y] of [[282, 118], [196, 236], [246, 236], [216, 336], [322, 202], [266, 202], [304, 118]]) g.lineTo(x, y);
      g.fill();
    }
    if (name === "smile") {
      g.lineWidth = 15;
      g.lineCap = "round";
      g.beginPath();
      g.arc(256, 222, 76, 0, 7);
      g.stroke();
      g.beginPath();
      g.arc(256, 226, 42, 0.25, Math.PI - 0.25);
      g.stroke();
      for (const x of [230, 282]) {
        g.beginPath();
        g.ellipse(x, 200, 9, 14, 0, 0, 7);
        g.fill();
      }
    }
    g.lineCap = g.lineJoin = "round";
    for (const [path, line, cut] of DRAWN[name] ?? []) {
      g.fillStyle = g.strokeStyle = cut ? "#000" : "#fff";
      g.lineWidth = line ?? 0;
      if (line) g.stroke(new Path2D(path));
      else g.fill(new Path2D(path));
    }
    g.fillStyle = "#fff";
    for (const [text, font, y, most] of WORDS[name] ?? []) {
      g.font = font;
      g.fillText(text, 256, y, most);
    }
    const pixels = g.getImageData(0, 0, LOGO, LOGO).data;
    for (let i = 0; i < LOGO * LOGO; i++) data[layer * LOGO * LOGO + i] = pixels[i * 4];
  });
  const texture = new T.DataArrayTexture(data, LOGO, LOGO, PRINTED.length);
  texture.format = T.RedFormat;
  return texture;
}

function threads(from: ImageBitmap) {
  const canvas = document.createElement("canvas");
  const side = (canvas.width = from.width);
  canvas.height = from.height;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(from, 0, 0);
  const texture = new T.DataArrayTexture(new Uint8Array(g.getImageData(0, 0, side, from.height).data), side, side, from.height / side);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  return texture;
}

/** One material for everybody. */
function cloth(shape: ImageBitmap, weave: ImageBitmap) {
  const sheet = new T.Texture(shape as unknown as HTMLImageElement);
  sheet.flipY = false;
  const [thread, logo] = [threads(weave), logos()];
  for (const map of [sheet, thread, logo]) {
    map.minFilter = T.LinearMipmapLinearFilter;
    map.magFilter = T.LinearFilter;
    map.generateMipmaps = true;
    map.anisotropy = 4;
    map.needsUpdate = true;
  }
  const material = new T.MeshStandardMaterial({ roughness: 1, metalness: 1 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { sheet: { value: sheet }, thread: { value: thread }, logo: { value: logo } });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 spot; attribute vec4 paint; attribute vec3 ink; attribute vec3 print;\nvarying vec2 vSpot; varying vec3 vPaint, vInk, vPrint; flat varying float vKind;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = spot; vPaint = paint.rgb; vKind = paint.a * 255.; vInk = ink; vPrint = print;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform sampler2D sheet; uniform highp sampler2DArray thread, logo;
varying vec2 vSpot; varying vec3 vPaint, vInk, vPrint; flat varying float vKind;
const vec4 KIND[${KINDS.length}] = vec4[](${KINDS.map((k) => `vec4(${KIND[k].map((v) => v.toFixed(3)).join()})`).join()});
const vec2 SHEET = vec2(4.551, 5.12); // metres of cloth that the sheet is wide and high
bool is(float kind) { return abs(vKind - kind) < .5; }
mat3 frame(vec3 at, vec3 n, vec2 uv) {
  vec3 q0 = dFdx(at), q1 = dFdy(at); vec2 s = dFdx(uv), t = dFdy(uv);
  vec3 a = cross(q1, n), b = cross(n, q0);
  vec3 u = a * s.x + b * t.x, v = a * s.y + b * t.y;
  float far = max(dot(u, u), dot(v, v)), k = far == 0. ? 0. : inversesqrt(far);
  return mat3(u * k, v * k, n);
}`,
      )
      .replace(
        "#include <color_fragment>",
        `vec4 kind = KIND[int(vKind + .5)];
bool own = kind.z > 3.5;
vec3 relief = texture2D(sheet, own ? vec2(${BLANK}) : vSpot).rgb;
vec3 fibre = texture(thread, vec3(own ? vSpot : vSpot * SHEET * kind.w, kind.z)).rgb;
bool skin = is(${id("skin")});
float open = .6 + .4 * relief.b; // never quite dark, or the seams of white clothes look dirty
diffuseColor.rgb = pow(mix(vPaint, vInk, texture(logo, vPrint).r * step(-.5, vPrint.z)), vec3(2.2));
diffuseColor.rgb *= mix(1., fibre.b * 2., min(1., kind.y));`,
      )
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = kind.x;")
      .replace("#include <metalnessmap_fragment>", `float metalnessFactor = is(${id("metal")}) ? .6 : 0.;`)
      .replace(
        "#include <normal_fragment_maps>",
        `vec2 lean = (relief.rg * 2. - 1.) * smoothstep(.15, .7, relief.b) + (fibre.rg * 2. - 1.) * kind.y;
normal = normalize(frame(-vViewPosition, normal, own ? vSpot : vSpot * SHEET) * vec3(lean, sqrt(max(.04, 1. - min(.96, dot(lean, lean))))));`,
      )
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\nif (is(${id("glint")})) totalEmissiveRadiance += vec3(.7);`)
      .replace(
        "#include <aomap_fragment>",
        `float edge = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.);
// Light goes a little way into skin, so its shadows are warm; cloth and hair have fluff that shines at the edge
vec3 dim = skin ? pow(vec3(open), vec3(.55, .95, 1.05)) : vec3(open);
reflectedLight.indirectDiffuse *= dim * (1. + edge * (kind.x > .7 ? 1.1 : skin ? .5 : 0.));
reflectedLight.directDiffuse *= mix(vec3(1.), dim, .45);
reflectedLight.indirectSpecular *= open * (skin ? .7 : 1.);
reflectedLight.directSpecular *= open;`,
      );
  };
  return material;
}

/* ---------- getting dressed ---------- */

export type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const mix = (a: Rgb, b: Rgb, k: number) => a.map((v, i) => v + (b[i] - v) * k) as Rgb;
const dark = (a: Rgb, k: number) => a.map((v) => v * k) as Rgb;
const WHITE: Rgb = [250, 246, 240];

/** Straps that go with what hangs on them. */
const OWN: Partial<Record<Look["extra"], Rgb>> = { sax: [66, 60, 74], chocolate: MORE.choco[0], croissant: [222, 160, 96], bigburger: MORE.red[0] };

/** The colour and the kind of everything a part can be made of. */
export function paints(look: Look): Record<string, [Rgb, Kind]> {
  const skin = rgb(look.skin), hair = rgb(look.hair), top = rgb(look.top), second = rgb(look.second), pants = rgb(look.pants), hat = look.hat === "frog" ? MORE.green[0] : rgb(look.hatColor), extra = OWN[look.extra] ?? rgb(look.extraColor), eyes = rgb(look.eyes);
  const tops: Kind = look.wear === "sweater" ? "knit" : look.wear === "jersey" ? "sport" : "cotton";
  const legs: Kind = look.legs === "jeans" || look.wear === "overalls" ? "denim" : "cotton";
  const hats: Kind = look.hat === "beanie" || look.hat === "kippah" || look.hat === "frog" ? "knit" : look.hat === "crown" ? "metal" : look.hat === "headphones" ? "plain" : "cotton";
  const things: Kind = look.extra === "scarf" ? "knit" : look.extra === "backpack" ? "denim" : look.extra === "wings" || look.extra in OWN ? "dull" : "cotton";
  const flush = look.face === "rosy" ? 1 : 0.5; // redder than the skin itself, whatever its colour
  const red = (g: number, b: number): Rgb => [Math.min(255, skin[0] * 1.08), skin[1] * g, skin[2] * b];
  return {
    skin: [skin, "skin"], lip: [dark(red(0.66, 0.72), 0.93), "skin"], blush: [mix(skin, red(0.62, 0.7), flush), "skin"], freckle: [mix(dark(skin, 0.6), [130, 60, 20], 0.35), "skin"],
    hair: [hair, "hair"], hairDark: [dark(hair, 0.62), "hair"], curl: [hair, "curl"], curlDark: [dark(hair, 0.62), "curl"], veil: [hair, "cotton"], brow: [dark(hair, 0.72), "dull"], lash: [mix(dark(hair, 0.3), [26, 16, 18], 0.7), "dull"],
    top: [top, tops], second: [second, look.wear === "jacket" ? "leather" : tops], trim: [look.wear === "jacket" ? dark(second, 0.92) : dark(top, 0.88), look.wear === "jacket" ? "knit" : "cotton"],
    pants: [pants, legs], cuff: [mix(pants, WHITE, look.legs === "jeans" ? 0.28 : 0.1), legs], sports: [[46, 50, 70], "knit"], shoe: [rgb(look.shoes), look.feet === "hightops" ? "denim" : "leather"], sole: [[240, 234, 222], "plain"], lace: [WHITE, "cotton"], sock: [[242, 238, 230], "knit"],
    hat: [hat, hats], hatDark: [dark(hat, 0.76), hats], extra: [extra, things], extraDark: [dark(extra, 0.68), things],
    iris: [mix(eyes, [255, 220, 170], 0.18), "eye"], irisDark: [dark(eyes, 0.36), "eye"], white: [[244, 241, 238], "eye"], black: [[27, 26, 31], "plain"], glint: [[255, 255, 255], "glint"], lens: [[22, 20, 28], "gloss"],
    gold: [[226, 178, 78], "metal"], steel: [[196, 201, 208], "metal"], leather: [[120, 78, 48], "leather"], mouth: [mix(dark(skin, 0.28), [92, 28, 34], 0.45), "dull"], teeth: [[248, 244, 236], "eye"], tongue: [[206, 92, 98], "skin"], plaster: [[92, 178, 198], "plain"], nail: [mix(skin, WHITE, 0.3), "skin"],
    ...MORE,
  };
}

/** Which parts a look is made of. */
export function choose(look: Look): string[] {
  const { wear, legs, feet, hat, extra, style } = look;
  const bare = legs === "shorts" || legs === "skirt";
  const covered = COVERS.includes(hat); // then nobody sees the rest of the head
  return [
    "head", ...(covered ? [] : ["eyes", "brows", "mouth"]), ...(style === "headscarf" ? ["veil"] : covered ? [] : [style]),
    ...(wear === "tee" || wear === "jersey" || wear === "overalls" ? ["arm"] : ["hand"]),
    ...({ tee: ["tee", "teeCollar"], hoodie: ["hoodie", "hoodieCords"], sweater: ["sweater", "sweaterCollar"], jersey: ["jersey", "jerseySleeves", "jerseyCollar"], jacket: ["jacket", "jacketSleeves", "jacketBands", "jacketCollar", "jacketStuds"], overalls: ["teeUnder", "teeCollar", "bib", "bibBuckles"] }[wear]),
    legs, ...(legs === "joggers" ? ["joggerStripes"] : []), ...(bare ? ["limb"] : []), ...(legs === "skirt" ? ["sports"] : []), // shorts under every skirt
    feet, `${feet}Sole`, `${feet}Laces`, ...(feet === "sneakers" || (bare && feet === "hightops") ? ["sock"] : []),
    ...({ none: [], cap: ["cap"], beanie: ["beanie", "beanieBall"], bucket: ["bucket"], kippah: ["kippah"], headphones: ["headphones", "headphonesPads"], crown: ["crown", "crownGems"], burger: ["burger"], cone: ["cone"], duck: ["duck"], propeller: ["cap", "propeller"], frog: ["beanie", "frog"], bluehead: ["bluehead"], raccoon: ["raccoon"], loaf: ["loaf"], tv: ["tv"], lights: ["lights"], plunger: ["plunger"] }[hat]),
    ...(look.glasses === "none" || covered ? [] : [look.glasses]), ...(look.face === "plain" || look.face === "rosy" || covered ? [] : [look.face]),
    ...({ none: [], backpack: ["backpack", "backpackStrap"], scarf: ["scarf"], cape: ["cape", "capeClasp"], chain: ["chain"], wings: ["wings"], ring: ["ring"], sax: ["sax", "sling"], chocolate: ["chocolate", "backpackStrap"], croissant: ["croissant", "sling"], bigburger: ["bigburger", "backpackStrap"] }[extra]),
  ];
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const out: Rgb = [0, 0, 0]; // where the point that is being fitted goes
const put = (x: number, y: number, z: number) => {
  out[0] = x;
  out[1] = y;
  out[2] = z;
};

/** Moves a point out of an egg, to its surface. */
function clear(x: number, y: number, z: number, rx: number, ry: number, rz: number) {
  const [a, b, c] = [out[0] - x, out[1] - y, out[2] - z];
  const far = Math.hypot(a / rx, b / ry, c / rz);
  if (far < 1 && far > 0.05) put(x + a / far, y + b / far, z + c / far);
}

/** Hair at the back hangs behind what bulges there: so wide to either side, from this height down, so far from the middle. */
function hang(wide: number, top: number, deep: number) {
  const much = smooth(top + 0.03, top - 0.02, out[1]) * smooth(wide + 0.035, wide - 0.005, Math.abs(out[0])) * smooth(0.03, -0.03, out[2]);
  const to = -deep + (out[2] + 0.1) * 0.15; // the locks stay in their order
  if (much && out[2] > to) out[2] += (to - out[2]) * much;
}

/** What is on their back, and how far from the middle it was made. It moves to the top that they wear. */
const LOAD = 0.112;
const LOADS: Record<string, number> = { backpack: 0.133, wings: LOAD, sax: LOAD, chocolate: LOAD, croissant: LOAD, bigburger: LOAD };

/** Where a hat ends on the head, by z. */
const BRIM: Partial<Record<Look["hat"], [height: number, slope: number]>> = { cap: [1.628, 0.1], beanie: [1.61, 0.16], bucket: [1.63, 0.05], burger: [1.69, -Math.tan(TIP)], cone: [1.675, 0], duck: [1.69, 0], propeller: [1.628, 0.1], frog: [1.61, 0.16], raccoon: [1.695, 0], loaf: [1.695, 0], lights: [1.69, 0], plunger: [1.69, 0] };

/** Cuts the triangles that go round an elbow or a knee into smaller ones. A big one turns over when the joint bends, and there you look into the sleeve.
 * `low` tells which bones are below the joint. */
function finer(part: Part, low: boolean[]) {
  /** How much of a corner goes with what is below the joint. */
  const weigh = (v: number, bones: ArrayLike<number>, weights: ArrayLike<number>) => {
    let sum = 0;
    for (let k = v * 4; k < v * 4 + 4; k++) if (low[bones[k]]) sum += weights[k];
    return sum;
  };
  const below = Array.from({ length: part.count }, (_, v) => weigh(v, part.bones, part.weights));
  if (!below.some((k) => k > 0.3) || !below.some((k) => k < 0.7)) return; // most parts don't bend
  const [position, normal, uv, print, paint, bones, weights] = [part.position, part.normal, part.uv, part.print ?? [], part.paint, part.bones, part.weights].map((list) => Array.from(list));
  let index: ArrayLike<number> = part.index;
  for (let round = 0; round < 2; round++) {
    const halves = new Map<number, number>();
    const next: number[] = [];
    /** The point halfway a long edge with the joint between its ends. */
    const half = (a: number, b: number) => {
      if (Math.abs(below[a] - below[b]) < 0.35 || Math.hypot(position[a * 3] - position[b * 3], position[a * 3 + 1] - position[b * 3 + 1], position[a * 3 + 2] - position[b * 3 + 2]) < 0.045) return -1;
      const edge = Math.min(a, b) * 65536 + Math.max(a, b);
      const made = halves.get(edge);
      if (made !== undefined) return made;
      const v = position.length / 3;
      halves.set(edge, v);
      for (const [list, size] of [[position, 3], [normal, 3], [uv, 2], [print, 2]] as const) for (let k = 0; list.length && k < size; k++) list.push((list[a * size + k] + list[b * size + k]) / 2);
      paint.push(paint[a * 4], paint[a * 4 + 1], (paint[a * 4 + 2] + paint[b * 4 + 2]) >> 1, (paint[a * 4 + 3] + paint[b * 4 + 3]) >> 1);
      const pulls = new Map<number, number>(); // in 255ths, which have to add up: a corner that lacks one lies 4 mm lower
      for (const c of [a, b]) for (let k = c * 4; k < c * 4 + 4; k++) pulls.set(bones[k], (pulls.get(bones[k]) ?? 0) + Math.round(weights[k] * 255));
      const four = [...pulls].sort(([i, x], [j, y]) => y - x || i - j).slice(0, 4).map(([bone, pull]) => [bone, pull >> 1]);
      four[0][1] += 255 - four.reduce((sum, [, pull]) => sum + pull, 0);
      for (let k = 0; k < 4; k++) {
        bones.push(four[k]?.[0] ?? 0);
        weights.push((four[k]?.[1] ?? 0) / 255);
      }
      below.push(weigh(v, bones, weights));
      return v;
    };
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [index[t], index[t + 1], index[t + 2]];
      const [ab, bc, ca] = [half(a, b), half(b, c), half(c, a)];
      if (ab < 0 && bc < 0 && ca < 0) next.push(a, b, c);
      else if (ab >= 0 && bc >= 0 && ca >= 0) next.push(a, ab, ca, ab, b, bc, bc, c, ca, ab, bc, ca);
      else {
        // Round the triangle with the new points in it, cut into a fan from one of them
        const ring = [a, ab, b, bc, c, ca].filter((v) => v >= 0);
        const from = ring.findIndex((v) => v === ab || v === bc || v === ca);
        for (let k = 1; k < ring.length - 1; k++) next.push(ring[from], ring[(from + k) % ring.length], ring[(from + k + 1) % ring.length]);
      }
    }
    if (!halves.size) return;
    Object.assign(part, {
      count: position.length / 3, position: Float32Array.from(position), normal: Float32Array.from(normal), uv: Float32Array.from(uv), paint: Uint8Array.from(paint),
      print: part.print && Float32Array.from(print), bones: Uint8Array.from(bones), weights: Float32Array.from(weights), index: Uint16Array.from(next),
    });
    index = next;
  }
}

const BLOCK = 0.035; // metres
/** Adds the same triangles once more behind `end`, made of a quarter of the corners: enough for a shadow. Gives the new end. */
function coarsen(index: T.TypedArray, end: number, position: T.TypedArray, bones: T.TypedArray) {
  const first = new Map<number, number>(); // corner in each block of space, for each bone
  const at = (v: number) => (Math.round(v / BLOCK) + 64) & 127; // 7 bits each, and 6 for the bone: small numbers are quick to look up
  const to = new Uint16Array(position.length / 3);
  for (let v = 0; v < to.length; v++) {
    const block = (((((at(position[v * 3]) << 7) | at(position[v * 3 + 1])) << 7) | at(position[v * 3 + 2])) << 6) | bones[v * 4];
    if (!first.has(block)) first.set(block, v);
    to[v] = first.get(block)!;
  }
  let next = end;
  for (let t = 0; t < end; t += 3) {
    const [a, b, c] = [to[index[t]], to[index[t + 1]], to[index[t + 2]]];
    if (a === b || b === c || a === c) continue;
    index[next++] = a;
    index[next++] = b;
    index[next++] = c;
  }
  return next;
}

/** Hair and a headscarf make room for hats, hoods and scarves. */
function press(look: Look, veil: boolean) {
  const brim = BRIM[look.hat];
  if (brim) {
    const under = brim[0] + brim[1] * out[2] + 0.004 - out[1];
    const [a, b, c] = [out[0], out[1] - 1.606, out[2] + 0.014];
    const far = Math.hypot(a / 0.133, b / 0.14, c / 0.143);
    const most = 0.985 + 0.75 * smooth(0, 0.19, under) + 7 * Math.max(0, under - 0.1);
    if (far > most) put((a / far) * most, 1.606 + (b / far) * most, -0.014 + (c / far) * most);
    const wide = Math.hypot(out[0], out[2] + 0.014);
    if (look.hat === "bucket" && wide > 0.13) out[1] = Math.min(out[1], 1.61 - 0.7 * (wide - 0.14)); // below the brim
  } else if (look.hat === "crown") {
    const near = smooth(1.52, 1.64, out[1]);
    const far = Math.hypot(out[0] / 0.965, out[2] + 0.014);
    const most = 0.137 + (1 - near) * 0.12 + Math.max(0, out[1] - 1.7) * 0.5;
    if (near > 0 && far > most) put((out[0] * most) / far, out[1], -0.014 + ((out[2] + 0.014) * most) / far);
  } else if (look.hat === "headphones") {
    const beside = smooth(0.016, 0.036, Math.abs(out[2] + 0.012));
    const [a, b] = [out[0], out[1] - 1.602];
    const far = Math.hypot(a / 0.137, b / 0.157);
    const most = 0.955 + beside * 0.9 + (b < 0 ? 1 : 0);
    if (far > most) put((a / far) * most, 1.602 + (b / far) * most, out[2]);
    const cup = smooth(0.062, 0.036, Math.hypot(out[1] - 1.541, out[2] + 0.012));
    const side = 0.112 + (1 - cup) * 0.12;
    if (cup > 0 && Math.abs(out[0]) > side) out[0] = Math.sign(out[0]) * side;
  }
  if (veil) {
    if (COVERS.includes(look.hat) && out[1] > 1.43) put(out[0] * 0.86, out[1], -0.014 + (out[2] + 0.014) * 0.9);
    return;
  }
  const loose = look.style === "long" || look.style === "wavy"; // the others end at the neck, or hang from higher up
  if (look.wear === "hoodie") {
    if (loose) hang(0.125, 1.425, 0.19);
    else clear(0, 1.335, -0.1, 0.14, 0.092, 0.104);
  }
  if (look.extra === "scarf") {
    clear(0, 1.383, -0.01, 0.158, 0.064, 0.152);
    if (loose) hang(0.15, 1.46, 0.164);
  }
  if (look.extra === "cape" && out[1] < 1.43) {
    clear(0, 1.385, -0.014, 0.11, 0.06, 0.105);
    if (loose) hang(0.15, 1.42, 0.148);
    else if (out[2] < 0.03) out[2] -= 0.03 * smooth(1.43, 1.36, out[1]) * smooth(0.03, -0.03, out[2]);
  }
  if (loose && look.extra === "wings") hang(0.13, 1.4, 0.166);
  if (loose && look.extra === "sax") hang(0.17, 1.42, 0.205);
  if (loose && look.extra === "chocolate") hang(0.14, 1.41, look.wear === "hoodie" ? 0.265 : 0.197);
  if (look.extra === "backpack" || look.extra === "bigburger" || look.extra === "croissant") {
    const over = 1.35 - out[1];
    if (out[2] > 0) out[2] += 0.012 * smooth(1.42, 1.34, out[1]);
    else if (over > 0 && Math.abs(out[0]) < 0.19) put(out[0] * (1 - 0.3 * smooth(0, 0.1, over)), 1.35 - 0.02 * smooth(0, 0.04, over) - 0.12 * over, Math.min(out[2], -0.12) - 0.45 * over); // it lies on top
  }
}

const TILT = 0.42; // how far back a kippah sits in the file

/** How far the hair under a kippah lifts it. */
function lift(hair: Part, tilt: number) {
  const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
  let most = 0;
  for (let i = 0; i < hair.count; i++) {
    const [x, y, z] = [hair.position[i * 3], hair.position[i * 3 + 1] - 1.606, hair.position[i * 3 + 2] + 0.014];
    const far = Math.hypot(x, z * c + y * s);
    if (far < 0.075) most = Math.max(most, y * c - z * s - Math.sqrt(1 - (far / 0.142) ** 2) * 0.1415);
  }
  return Math.min(most + 0.003, 0.11);
}

/* ---------- a person ---------- */

/** The mouth: how far open, how much of a smile, how round. The eyes: how far shut from above and from below. The brows: how high, how cross. */
const MOODS: Record<Mood, { open: number; smile: number; round: number; shut: number; squint: number; brow: number; frown: number }> = {
  plain: { open: 0, smile: 0.2, round: 0, shut: 0, squint: 0, brow: 0, frown: 0 },
  happy: { open: 0.3, smile: 1, round: 0, shut: 0, squint: 0.2, brow: 0.3, frown: 0 },
  laugh: { open: 0.95, smile: 1.1, round: 0, shut: 0, squint: 0.94, brow: 0.7, frown: -0.3 },
  ouch: { open: 0.4, smile: -0.7, round: 0.1, shut: 0.48, squint: 0.46, brow: -0.6, frown: 1 },
  wow: { open: 0.75, smile: 0, round: 1, shut: -0.05, squint: -0.04, brow: 1.4, frown: -0.4 },
  sleep: { open: 0.12, smile: 0.3, round: 0.5, shut: 0.95, squint: 0, brow: -0.3, frown: 0 },
};
const EYE = 0.0564; // how high an open eye is

/** A student. The origin is the floor under them; they face +z. `phase` keeps people from moving in step. */
export function buildPerson(source: GLTF, look: Look, calm: boolean, phase = 0) {
  const { parts, slots, bones: plan, material, moves: danced } = kept.get(source)!;
  const group = new T.Group(); // the app moves and squeezes this one, so size is on the one inside
  const frame = new T.Group();
  group.add(frame);
  const rig = new T.Group();
  rig.visible = false; // three.js needn't look through 42 bones for something to draw
  frame.add(rig);
  const bones = plan.map(({ name }) => Object.assign(new T.Bone(), { name }));
  plan.forEach(({ up }, i) => (up < 0 ? rig : bones[up]).add(bones[i]));
  const bone = (name: string) => bones[plan.findIndex((b) => b.name === name)];
  const skeleton = new T.Skeleton(bones, plan.map(() => new T.Matrix4()));
  const mesh = new T.SkinnedMesh(new T.BufferGeometry(), material);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 2); // whatever the pose
  let [fine, coarse] = [0, 0]; // how many corners of triangles there are of either, one after the other
  mesh.onBeforeShadow = () => mesh.geometry.setDrawRange(fine, coarse);
  mesh.onAfterShadow = () => mesh.geometry.setDrawRange(0, fine);
  frame.add(mesh);
  mesh.bind(skeleton, new T.Matrix4());
  // The bones move only in tick(), and are worked out there as seen from `rig`: who isn't ticked costs next to nothing
  mesh.bindMode = T.DetachedBindMode;
  const flex = skeleton.update.bind(skeleton);
  skeleton.update = rig.updateMatrixWorld = () => {};
  function bend() {
    rig.matrixWorld.identity();
    for (const bone of rig.children) bone.updateMatrixWorld(true);
    flex();
  }

  const mixer = new T.AnimationMixer(frame);
  const clips = Object.fromEntries([...source.animations, ...danced].map((c) => [c.name, mixer.clipAction(c)]));
  for (const clip of Object.values(clips)) {
    clip.play().setEffectiveWeight(0);
    clip.time = (phase * 1.3) % clip.getClip().duration;
  }
  const { Wave, HandUp, Hold, Bite, ...poses } = clips;
  let current: Pose = "Stand";
  let fresh = true;
  let last = 0;
  let seat = 0;
  let mood = MOODS.plain;
  let laughing = false;
  let talking = false;
  let spoke = 0;
  const now = { ...MOODS.plain };
  const joints = plan.map(({ at }) => at.clone());
  bone("hips").position.copy(joints[plan.findIndex(({ name }) => name === "hips")]);
  let cape: ReturnType<typeof createCape> | undefined; // made when they first put one on
  let capeAt = 0; // where its corners are
  let restless = true; // something about how they stand is new
  const moved = new T.Vector3();
  let pet: ReturnType<typeof createPet> | undefined; // the cat that lives on them
  const high = { head: 1.75, left: 1.36, right: 1.36 }; // what it stands on there
  /** Where the cat's feet are: on the hair or the hat, on a shoulder, or on the floor. */
  function perch(spot: Spot, to: T.Vector3, turn: T.Quaternion) {
    if (spot === "floor") return void (to.set(0, -frame.position.y / frame.scale.y, 0), turn.identity());
    const i = plan.findIndex(({ name }) => name === (spot === "head" ? "head" : "chest"));
    bones[i].matrixWorld.decompose(to, turn, moved);
    const side = spot === "head" ? 0 : (spot === "left" ? 1 : -1) * (0.195 + 0.15 * WIDE[look.wide][0]);
    to.set(side, high[spot], spot === "head" ? -0.02 : -0.01).sub(joints[i]).applyMatrix4(bones[i].matrixWorld);
  }

  function dress(next: Look) {
    // Broad and slim people: every bone widens what hangs on it
    const [wide, deep, thick] = WIDE[next.wide];
    const shape = plan.map(({ name, at }) => {
      const m = new T.Matrix4();
      if (/^(hips|spine|chest|cape|load)/.test(name)) return m.makeScale(1 + wide, 1, 1 + deep);
      if (/^clav/.test(name)) return m.makeTranslation(Math.sign(at.x) * 0.1 * wide, 0, 0);
      if (!/^(upperArm|foreArm|hand|thumb|point|fist|thigh|shin|foot|toe)/.test(name)) return m;
      const side = Math.sign(at.x);
      const arm = !/^(thigh|shin|foot|toe)/.test(name);
      const shift = new T.Vector3(side * (arm ? 0.168 : 0.09) * wide, 0, 0);
      const k = /^(upperArm|thigh)/.test(name) ? thick : /^(foreArm|shin)/.test(name) ? thick * 0.6 : 0;
      const along = arm ? new T.Vector3(side * 0.656, -0.755, 0) : new T.Vector3(0, -1, 0);
      const { x, y, z } = along;
      m.set(1 + k - k * x * x, -k * x * y, -k * x * z, 0, -k * x * y, 1 + k - k * y * y, -k * y * z, 0, -k * x * z, -k * y * z, 1 + k - k * z * z, 0, 0, 0, 0, 1);
      const middle = arm ? new T.Vector3(side * 0.168, 1.318, -0.005) : new T.Vector3(side * 0.1, 0.4, 0);
      return m.setPosition(middle.clone().add(shift).sub(middle.clone().applyMatrix4(m)));
    });
    plan.forEach(({ at, up }, i) => {
      joints[i].copy(at).applyMatrix4(shape[i]);
      if (up >= 0) bones[i].position.copy(joints[i]).sub(joints[up]); // the hips are where the pose has them: a clip only writes what changes
      skeleton.boneInverses[i].makeTranslation(-joints[i].x, -joints[i].y, -joints[i].z);
    });
    frame.scale.setScalar(TALL[next.tall]);
    bone("head").scale.setScalar(HEAD * TALL[next.tall] ** -0.5); // heads differ less than bodies
    if (next.extra === "cape") (cape ??= createCape(plan.map(({ name }) => name), bones, joints, group, frame, calm)).fit(parts, next.wear, next.legs === "skirt", shape[plan.findIndex(({ name }) => name === "chest")]);
    fill(next, shape);
    if (next.pet === "none") pet = void pet?.group.removeFromParent();
    else if (pet) pet.wear(next.pet);
    else frame.add((pet = createPet(next.pet, phase, calm, perch)).group);
    look = next;
    restless = true;
  }

  function fill(next: Look, shape: T.Matrix4[]) {
    const worn = choose(next);
    const its = (name: string) => plan.findIndex((b) => b.name === name);
    const [cloak, clasp] = next.extra === "cape" ? cape!.parts(slots, its("still")) : [];
    const tops = worn.filter((name) => TOPS.has(name)).map((name) => parts[name]);
    const made: Record<string, Part | undefined> = { cape: cloak, capeClasp: clasp, chain: next.extra === "chain" ? chain(next.style === "headscarf" ? [...tops, parts.veil] : tops, slots, its("chest")) : undefined, sling: worn.includes("sling") ? sling(tops, slots, its("chest")) : undefined };
    const back = next.extra in LOADS ? reach(tops, new T.Vector3(0, 1.2, 0), new T.Vector3(0, 0, -1)) : 0;
    const front = next.extra === "scarf" ? reach(tops, new T.Vector3(0.06, 1.1, 0), FRONT) : 0;
    const names = worn.map((name) => [name, made[name] ?? parts[name]] as const);
    if (next.pet !== "none") {
      const flat = (hair: boolean) => names.flatMap(([name, part]) => (hair || (name !== next.style && name !== "veil") ? [part] : []));
      const over = (parts: Part[], x: number, y: number) => y + reach(parts, new T.Vector3(x, y, -0.014), new T.Vector3(0, 1, 0));
      high.head = over(flat(!BRIM[next.hat]), 0, 1.6) - (next.hat === "none" ? 0.03 : 0.006); // hair gives way, and falls off to where its paws are
      [high.left, high.right] = [1, -1].map((s) => Math.max(1.34, over(flat(false), s * 0.195, 1.27)));
    }
    const count = names.reduce((sum, [, part]) => sum + part.count, 0);
    const triangles = names.reduce((sum, [, part]) => sum + part.index.length, 0);
    let geometry = mesh.geometry;
    if (!geometry.index || geometry.index.count < triangles * 2 || geometry.attributes.position.count < count) {
      // Room for most looks, so that a change of clothes only writes into the same buffers
      geometry.dispose();
      const room = Math.max(count, 11000);
      geometry = mesh.geometry = new T.BufferGeometry();
      geometry.setAttribute("position", new T.BufferAttribute(new Float32Array(room * 3), 3));
      geometry.setAttribute("normal", new T.BufferAttribute(new Int8Array(room * 4), 4, true));
      geometry.setAttribute("spot", new T.BufferAttribute(new Float32Array(room * 2), 2));
      geometry.setAttribute("paint", new T.BufferAttribute(new Uint8Array(room * 4), 4, true));
      geometry.setAttribute("ink", new T.BufferAttribute(new Uint8Array(room * 4), 4, true));
      geometry.setAttribute("print", new T.BufferAttribute(new Float32Array(room * 3), 3));
      geometry.setAttribute("skinIndex", new T.BufferAttribute(new Uint8Array(room * 4), 4));
      geometry.setAttribute("skinWeight", new T.BufferAttribute(new Uint8Array(room * 4), 4, true));
      geometry.setIndex(new T.BufferAttribute(new Uint16Array(Math.max(triangles, 46000) * 2), 1));
    }
    const to = geometry.attributes as Record<string, T.BufferAttribute>;
    const [position, normal, spot, paint, ink, print, skinIndex, skinWeight] = ["position", "normal", "spot", "paint", "ink", "print", "skinIndex", "skinWeight"].map((name) => to[name].array);
    const index = geometry.index!.array;

    const colors = paints(next);
    const table = slots.map((slot) => colors[slot]);
    const second = rgb(next.second);
    const layer = PRINTED.indexOf(next.print);
    const tilt = next.style === "bun" ? -0.12 : 0.3;
    const up = next.hat === "kippah" ? lift(parts[next.style === "headscarf" ? "veil" : next.style], tilt) : 0;
    const covered = COVERS.includes(next.hat);
    const shaft = next.feet === "boots" ? 0.205 : next.feet === "hightops" && next.legs === "joggers" ? 0.16 : 0; // what trousers are tucked into
    const point = new T.Vector3();
    const sum = new T.Vector3();
    let [at, end] = [0, 0];

    for (const [name, part] of names) {
      const hair = name === next.style || name === "veil";
      const trousers = name === next.legs && name !== "shorts" && name !== "skirt";
      const start = at;
      if (part === cloak) capeAt = at;
      for (let i = 0; i < part.count; i++, at++) {
        out[0] = part.position[i * 3];
        out[1] = part.position[i * 3 + 1];
        out[2] = part.position[i * 3 + 2];
        const nx = part.normal[i * 3];
        let [ny, nz] = [part.normal[i * 3 + 1], part.normal[i * 3 + 2]];
        if (hair) press(next, name === "veil");
        else if (name === "kippah") {
          const [c, s] = [Math.cos(TILT - tilt), Math.sin(TILT - tilt)];
          const [y, z] = [out[1] - 1.606, out[2] + 0.014];
          out[1] = 1.606 + y * c - z * s + up * Math.cos(tilt);
          out[2] = -0.014 + y * s + z * c - up * Math.sin(tilt);
          [ny, nz] = [ny * c - nz * s, ny * s + nz * c];
        } else if (name === "head" && (next.style === "headscarf" || covered)) {
          out[0] = Math.max(-0.1, Math.min(0.1, out[0])); // the ears
          if (covered && out[1] > 1.42) out[2] = -0.014 + (out[2] + 0.014) * 0.84;
        }
        else if (trousers && shaft && out[1] < shaft + 0.03) {
          const [x, z] = [Math.sign(out[0]) * 0.102, -0.026 - 0.1 * (out[1] - 0.1)];
          const far = Math.hypot(out[0] - x, out[2] - z);
          const most = 0.036 + 0.05 * smooth(shaft - 0.012, shaft + 0.03, out[1]);
          if (far > most) put(x + ((out[0] - x) * most) / far, out[1], z + ((out[2] - z) * most) / far);
        } else if (name in LOADS) {
          out[2] += LOADS[name] - back;
          if (next.wear === "hoodie") out[2] -= name === "wings" ? 0.062 * smooth(1.19, 1.27, out[1]) * smooth(0.2, 0.12, Math.abs(out[0])) : name === "backpack" ? 0 : 0.22 * Math.max(0, out[1] - 0.95); // round the hood, or leaning on it
        } else if (name === "backpackStrap" && next.extra !== "backpack" && out[1] < 1.19 && out[2] < 0) {
          const k = smooth(0, -0.14, out[2]); // its lower ends go to the middle of what isn't as low as a backpack
          put(out[0] * (1 - 0.2 * k), out[1] + 0.19 * k, Math.max(out[2], -0.128));
        } else if (name === "scarf" && out[2] > 0.1) out[2] -= (0.141 - front) * smooth(1.34, 1.22, out[1]); // its end lies on the chest
        else if (STRAIGHT.has(name) && next.style === "headscarf") out[2] = Math.max(out[2], 0.075); // what goes to the ears is under it
        else if (name === "skirt" && out[1] > 0.79) {
          const k = 1 - 0.09 * smooth(0.79, 0.86, out[1]);
          put(out[0] * k, out[1], out[2] * k);
        }
        if (next.wide !== 1) {
          sum.set(0, 0, 0);
          for (let k = i * 4; k < i * 4 + 4; k++) if (part.weights[k]) sum.addScaledVector(point.fromArray(out).applyMatrix4(shape[part.bones[k]]), part.weights[k]);
          sum.toArray(out);
        }
        position.set(out, at * 3);
        normal[at * 4] = nx * 127;
        normal[at * 4 + 1] = ny * 127;
        normal[at * 4 + 2] = nz * 127;
        const [a, b, k, shade] = part.paint.subarray(i * 4, i * 4 + 4);
        const [one, two] = [table[a], table[b]];
        for (let c = 0; c < 3; c++) paint[at * 4 + c] = (one[0][c] + ((two[0][c] - one[0][c]) * k) / 255) * (0.35 + (0.65 * shade) / 255);
        paint[at * 4 + 3] = KINDS.indexOf(one[1]);
        if (name === "head" && out[1] < 1.392 && out[2] < -0.03) {
          paint.set(table[slots.indexOf("top")][0], at * 4); // a V-neck is open at the back too: there you see what is under it
          paint[at * 4 + 3] = KINDS.indexOf("dull");
        }
        ink.set(second, at * 4);
        const own = KIND[one[1]][2] > 3.5 || part === cloak;
        spot[at * 2] = own || part.uv[i * 2] <= 1 && !TILED.has(name) ? part.uv[i * 2] : BLANK;
        spot[at * 2 + 1] = own || part.uv[i * 2 + 1] <= 1 && !TILED.has(name) ? part.uv[i * 2 + 1] : BLANK;
        // A number is on the back too; pictures are only in front
        const seen = part.print && layer >= 0 && (layer < 2 || nz > 0 || (BACK.includes(next.print) && part.print[i * 2] > 0));
        print[at * 3] = seen ? (nz > 0 || layer < 2 ? part.print![i * 2] : 1 - part.print![i * 2]) : 0;
        print[at * 3 + 1] = seen ? part.print![i * 2 + 1] : 0;
        print[at * 3 + 2] = seen ? layer : -1;
      }
      if (name in LOADS) for (let k = start * 4; k < at * 4; k++) skinIndex[k] = its("load");
      else skinIndex.set(part.bones, start * 4);
      for (let k = 0; k < part.count * 4; k++) skinWeight[start * 4 + k] = Math.round(part.weights[k] * 255);
      // Without what nobody sees: hair under a hat, trousers in a boot
      const brim = hair ? BRIM[next.hat] : undefined;
      const hidden = (v: number) => {
        const y = position[(start + v) * 3 + 1];
        if (brim && slots[part.paint[v * 4]] === "second") return true; // a hair tie
        if (brim) return y > brim[0] + brim[1] * position[(start + v) * 3 + 2] + 0.02;
        if (trousers && shaft) return y < shaft - 0.03;
        return false;
      };
      for (let t = 0; t < part.index.length; t += 3) {
        const [a, b, c] = [part.index[t], part.index[t + 1], part.index[t + 2]];
        if (hidden(a) && hidden(b) && hidden(c)) continue;
        index[end++] = start + a;
        index[end++] = start + b;
        index[end++] = start + c;
      }
    }
    fine = end;
    end = coarsen(index, end, position, skinIndex);
    coarse = end - fine;
    for (const attribute of [...Object.values(to), geometry.index!]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, attribute === geometry.index ? end : at * attribute.itemSize);
      attribute.needsUpdate = true;
    }
    geometry.setDrawRange(0, fine);
  }
  dress(look);

  const face = Object.fromEntries(["jaw", "lipTop", "lipL", "lipR", "lidL", "lidR", "lowL", "lowR", "browL", "browR", "eyeL", "eyeR"].map((name) => [name, { bone: bone(name), rest: bone(name).position.clone() }]));
  const arms = BOTH.map((s) => ({ s, bone: bone(s > 0 ? "upperArmL" : "upperArmR"), was: new T.Quaternion() }));
  const away = new T.Quaternion();
  const [footL, footR, spin, load] = [bone("footL"), bone("footR"), bone("spin"), bone("load")];

  const place = (name: string, x: number, y: number, z: number) => face[name].bone.position.copy(face[name].rest).add(moved.set(x, y, z));

  /** The face: a mood, words, blinking, and eyes that look about. */
  function live(seconds: number, k: number) {
    for (const key of Object.keys(now) as (keyof typeof now)[]) now[key] += (mood[key] - now[key]) * k;
    const t = seconds + phase * 1.7;
    const ha = laughing && !calm ? Math.sin(t * 21) * 0.5 + 0.5 : 0.5;
    spoke += (Number(talking) - spoke) * k;
    const word = calm ? 0.4 : Math.abs(Math.sin(t * 8.3) * 0.7 + Math.sin(t * 13.1 + 1) * 0.5) * (0.6 + 0.4 * Math.sin(t * 2.1));
    const open = COVERS.includes(look.hat) ? 0 : now.open * (laughing ? 0.8 + 0.4 * ha : 1) + spoke * word * 0.62;
    const round = now.round + spoke * Math.max(0, Math.sin(t * 5.7)) * 0.5;
    const smile = now.smile * (1 - 0.5 * spoke);
    place("jaw", 0, -0.026 * open, -0.0076 * open);
    place("lipTop", 0, 0.004 * round, 0.0035 * round);
    const blink = !calm && t % 4 < 0.16 ? Math.sin(((t % 4) / 0.16) * Math.PI) : 0;
    const shut = Math.min(Math.max(now.shut, blink), 0.95 - now.squint);
    const [lookX, lookY] = calm ? [0, 0] : [0.0032 * Math.sin(Math.floor(t / 2.3) * 12.9) * smooth(0, 0.1, (t / 2.3) % 1), 0.0016 * Math.sin(Math.floor(t / 2.3) * 78.2)];
    for (const [side, s] of [["L", 1], ["R", -1]] as const) {
      place(`lip${side}`, s * (0.005 * smile - 0.011 * round), 0.0095 * smile, -0.0012 * Math.abs(smile));
      place(`eye${side}`, lookX, lookY, 0);
      place(`lid${side}`, lookX, lookY - EYE * shut, 0);
      place(`low${side}`, lookX, lookY + EYE * now.squint, 0);
      place(`brow${side}`, 0, 0.0075 * now.brow, 0);
      face[`brow${side}`].bone.rotation.z = s * 0.3 * now.frown;
    }
  }
  live(0, 1);

  return {
    group,
    head: bone("head"),
    dress,
    /** What the body does from now on. `speed` is for walking, in metres a second; `moment` is how far into the clip it starts, from 0 to 1. */
    pose(name: Pose, speed = 0, moment?: number) {
      // A move starts at its beginning. One that stands still does so where you see what it is
      if (clips[name] && (moment !== undefined || (name !== current && isEmote(name)))) clips[name].time = clips[name].getClip().duration * (moment ?? (calm ? 0.35 : 0));
      if (name !== current && PACE[name] && PACE[current]) clips[name].time = (clips[current].time / clips[current].getClip().duration) * clips[name].getClip().duration; // on the same foot
      restless ||= name !== current || moment !== undefined;
      current = name in poses ? name : "Stand";
      const pace = PACE[current];
      if (pace) clips[current].timeScale = Math.max(0.45, speed / pace / TALL[look.tall]);
    },
    feel(next: Mood) {
      mood = MOODS[next] ?? MOODS.plain;
      laughing = next === "laugh";
    },
    /** Moves the mouth while they say something. */
    talk(on: boolean) {
      talking = on;
    },
    /** Call every frame. `arm` lays a wave, a raised hand, or an arm that carries or eats something over the pose. */
    tick(seconds: number, arm?: "Wave" | "HandUp" | "Hold" | "Bite") {
      const delta = Math.min(0.25, seconds - last);
      last = seconds;
      const k = calm || fresh ? 1 : 1 - Math.exp(-delta * 10);
      fresh = false;
      for (const [name, clip] of Object.entries(poses)) clip.weight += (Number(name === current) - clip.weight) * k;
      for (const [name, clip] of [["Wave", Wave], ["HandUp", HandUp], ["Hold", Hold], ["Bite", Bite]] as const) {
        // Clips share a bone by weight, and the poses add up to 1: this makes the arm count for `up` of it
        const up = clip.weight / (1 + clip.weight);
        const next = Math.min(0.98, up + (Number(name === arm) - up) * k);
        clip.weight = next / (1 - next);
      }
      for (const clip of Object.values(clips)) {
        clip.enabled = clip.weight >= 0.002;
        clip.setEffectiveWeight(clip.enabled ? clip.weight : 0);
      }
      for (const { bone, was } of arms) bone.quaternion.copy(was); // the mixer only writes what has changed
      mixer.update(calm && !PACE[current] ? 0 : delta);
      for (const { s, bone, was } of arms) {
        was.copy(bone.quaternion);
        // Arms that hang down go over a swim ring
        if (look.extra === "ring") bone.quaternion.premultiply(away.setFromAxisAngle(FRONT, -0.45 * s * Math.min(0, moved.set(s * 0.656, -0.755, 0).applyQuaternion(was).y)));
      }
      // Short and tall people sit equally high; their shins make up for it
      seat += ((SEAT[current] ?? 0) - seat) * k;
      load.scale.z += ((LEANS.has(current) ? 0.35 : 1) - load.scale.z) * k;
      const size = TALL[look.tall];
      const higher = seat * (1 - size);
      frame.position.y = higher;
      for (const foot of [footL, footR]) foot.position.y = joints[plan.findIndex((b) => b.name === foot.name)].y - joints[plan.findIndex((b) => b.name === foot.parent!.name)].y - higher / size;
      if (!calm) spin.rotation.y = seconds * 9;
      live(seconds, k);
      bend();
      if (look.extra === "cape") {
        cape!.tick(delta, WIND[current] ?? 0, restless);
        const { position, normal } = mesh.geometry.attributes as Record<string, T.BufferAttribute>;
        cape!.write(position.array, normal.array, capeAt);
        for (const attribute of [position, normal]) {
          if (!attribute.updateRanges.length) attribute.addUpdateRange(capeAt * attribute.itemSize, cape!.count * attribute.itemSize);
          attribute.needsUpdate = true;
        }
      }
      pet?.tick(seconds, SITS.has(current) || current === "Stand", current === "Stand" && !arm);
      restless = false;
    },
    /** Their cat says something. */
    meow: () => pet?.meow(),
    /** Which step of a walk or a run they are at: it changes when a foot comes down. */
    get step() {
      return PACE[current] ? Math.floor((clips[current].time / clips[current].getClip().duration) * 2) : 0;
    },
    /** Whether there is a cat on them. */
    get pet() {
      return Boolean(pet);
    },
  };
}

/** Quiet enough for a cat to climb about on them. */
const SITS = new Set<string>(["Sofa", "Beanbag", "Desk"]);
/** What a chain lies on. */
const TOPS = new Set(["tee", "hoodie", "sweater", "jersey", "jacket", "teeUnder", "bib"]);
/** Glasses with straight bars to the ears. */
const STRAIGHT = new Set(["pixel", "heart", "googly"]);
/** Parts without a place on the sheet. */
const TILED = new Set(["head", "eyes", "brows", "mouth", "freckles", "plaster", "round", "square", "sun", "hoodieCords"]);
