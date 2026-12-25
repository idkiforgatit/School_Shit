// Food in 3D: each kind with what goes on top, bitten as far as it is eaten, and pictures of it for the menu.
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { onPaper } from "./kit";
import { prop, propPaint } from "./props";
import { BITES, type Done, type Food, FOODS, type Held, RECIPES, right, SPOON } from "./recipes";
import { flat } from "./surface";

/** From the plate up, and how much higher each makes it. They are modelled over a metre wide. */
const BURGER = [["bun-bottom", 0.18], ["lettuce", 0.05], ["tomato", 0.085], ["patty", 0.155], ["cheese", 0.035], ["bun-top", 0.45]] as const;
const SMALL = 0.18;
function burger() {
  let high = 0;
  return mergeGeometries(BURGER.map(([name, more], n) => {
    const layer = piece(name).clone();
    // Its middle lies on the one below, its corners hang down
    const { position } = layer.attributes;
    let low = 9;
    for (let i = 0; i < position.count; i++) if (Math.hypot(position.getX(i), position.getZ(i)) < 0.3) low = Math.min(low, position.getY(i));
    layer.translate(0, high - low + (name === "cheese" ? 0.025 : 0), 0).rotateY(n * 1.3); // or the meat sticks through the cheese
    high += more;
    return layer;
  })).scale(SMALL, SMALL, SMALL);
}

const named = new Map<string, T.BufferGeometry>();
/** The shape of a prop of this set, as loose triangles. */
export function piece(name: string): T.BufferGeometry {
  let shape = named.get(name);
  if (!shape && name === "burger") named.set(name, (shape = burger()));
  if (!shape && name === "burger-top") named.set(name, (shape = piece("flag").clone().translate(0, BURGER.reduce((sum, [, more]) => sum + more, -0.3), 0).scale(SMALL, SMALL, SMALL)));
  if (!shape) {
    named.set(name, (shape = prop(new T.Group(), `food/${name}`, [0, 0, 0]).geometry.toNonIndexed()));
    // The cut side of the bun came out grey
    const { normal, color } = shape.attributes;
    if (name === "bun-bottom") for (let i = 0; i < normal.count; i++) if (normal.getY(i) > 0.6) color.setXYZ(i, 1.45, 1.2, 0.8);
  }
  return shape;
}

/**
 * A bite. `to` tells a point as [how far along the way you eat, and two more], `from` turns that back, and `limit` says how far
 * along there is something left. What is beyond that is pressed flat onto it, which closes the hole, and gets the colour of crumbs.
 */
export type Cut = {
  to: (p: T.Vector3, out: T.Vector4) => void;
  from: (at: T.Vector4, out: T.Vector3) => void;
  limit: (v: number, w: number) => number;
  /** Where on the picture of crumbs (0 to 1 both ways) something is. */
  crumb: (v: number, w: number) => [number, number];
  /** Triangles near the hole get no longer than this, so that it is round. */
  fine: number;
};

const NAMES = ["position", "normal", "color", "surface"] as const;
type Corner = { data: number[]; at: T.Vector4; over: number }; // position, normal, colour and surface, three of each

export function bitten(shape: T.BufferGeometry, cut: Cut, color: string) {
  const { r, g, b } = new T.Color(color);
  const swatch = piece("crumb").attributes.surface;
  let [u0, u1, v0, v1] = [1, 0, 1, 0];
  for (let i = 0; i < swatch.count; i++) [u0, u1, v0, v1] = [Math.min(u0, swatch.getX(i)), Math.max(u1, swatch.getX(i)), Math.min(v0, swatch.getY(i)), Math.max(v1, swatch.getY(i))];
  const from = NAMES.map((name) => shape.attributes[name].array);
  const out: Record<(typeof NAMES)[number], number[]> = { position: [], normal: [], color: [], surface: [] };
  const [p, q, e1, e2] = [new T.Vector3(), new T.Vector4(), new T.Vector3(), new T.Vector3()];
  const placed = (data: number[]): Corner => {
    const at = new T.Vector4();
    cut.to(p.fromArray(data), at);
    return { data, at, over: at.x - cut.limit(at.y, at.z) };
  };
  const between = (a: Corner, z: Corner, k: number) => placed(a.data.map((v, i) => v + (z.data[i] - v) * k));
  const give = (data: number[]) => NAMES.forEach((name, k) => out[name].push(data[k * 3], data[k * 3 + 1], data[k * 3 + 2]));
  const onto = ({ at }: Corner, end: number, move = 0, side = 0) => {
    q.set(0, at.y + move, at.z + side, end);
    q.x = cut.limit(q.y, q.z);
    cut.from(q, p);
    return p;
  };
  /** `end` is the `w` of the whole triangle: a ring has two ends, and what lies between them goes to one. */
  const press = (corner: Corner, end: number) => {
    const spot = onto(corner, end).toArray();
    e1.copy(onto(corner, end, 2e-3)).sub(p.fromArray(spot));
    e2.copy(onto(corner, end, 0, 2e-3)).sub(p.fromArray(spot));
    e1.cross(e2).normalize();
    // Away from what is left: the way it was eaten from
    q.copy(corner.at).setX(cut.limit(corner.at.y, corner.at.z) + 0.01).setW(end);
    cut.from(q, e2);
    if (e2.sub(p.fromArray(spot)).dot(e1) < 0) e1.negate();
    const [u, v] = cut.crumb(corner.at.y, corner.at.z).map((k) => Math.min(1, Math.max(0, k)));
    give([...spot, e1.x, e1.y, e1.z, r, g, b, u0 + (u1 - u0) * u, v0 + (v1 - v0) * v, 0]);
  };
  function triangle(a: Corner, b: Corner, c: Corner, deep: number) {
    const all = [a, b, c];
    const near = Math.max(a.over, b.over, c.over) > -cut.fine;
    if (!near) return all.forEach(({ data }) => give(data));
    // Longest side first, until it is small enough
    const long = all.map((from, i) => all[(i + 1) % 3].data.slice(0, 3).reduce((sum, v, k) => sum + (v - from.data[k]) ** 2, 0));
    const most = long.indexOf(Math.max(...long));
    if (deep < 7 && long[most] > cut.fine ** 2) {
      const [x, y, z] = [all[most], all[(most + 1) % 3], all[(most + 2) % 3]];
      const half = between(x, y, 0.5);
      triangle(x, half, z, deep + 1);
      return triangle(half, y, z, deep + 1);
    }
    const [stays, goes]: Corner[][] = [[], []];
    all.forEach((from, i) => {
      const to = all[(i + 1) % 3];
      (from.over > 0 ? goes : stays).push(from);
      if (from.over > 0 !== to.over > 0) {
        const edge = between(from, to, from.over / (from.over - to.over));
        stays.push(edge);
        goes.push(edge);
      }
    });
    for (let i = 2; i < stays.length; i++) for (const corner of [stays[0], stays[i - 1], stays[i]]) give(corner.data);
    for (let i = 2; i < goes.length; i++) for (const corner of [goes[0], goes[i - 1], goes[i]]) press(corner, goes[0].at.w);
  }
  const corner = (i: number) => placed(from.flatMap((list) => [list[i * 3], list[i * 3 + 1], list[i * 3 + 2]]));
  for (let i = 0; i < shape.attributes.position.count; i += 3) triangle(corner(i), corner(i + 1), corner(i + 2), 0);

  const done = new T.BufferGeometry();
  for (const name of NAMES) done.setAttribute(name, new T.Float32BufferAttribute(out[name], 3));
  const finish = new Uint8Array((out.position.length / 3) * 4);
  for (let i = 0; i < finish.length; i += 4) finish.set([128, 128, 0, 0], i);
  done.setAttribute("finish", new T.BufferAttribute(finish, 4, true));
  return done;
}

/** Your teeth: a row of arcs, 0 to 1. */
const teeth = (along: number, wide: number) => {
  const f = (((along / wide) % 1) + 1) % 1;
  return 1 - (2 * f - 1) ** 2;
};

/** How to eat it, from the side of +x, after so many bites. */
function cutOf({ cut }: Food, shape: T.BufferGeometry, bites: number): Cut {
  shape.computeBoundingBox();
  const { min, max } = shape.boundingBox!;
  const [wide, deep] = [max.x - min.x, max.z - min.z];
  const crumb: Cut["crumb"] = (v, w) => [0.5 + w / 0.34, 0.1 + v / 0.34];
  if (cut === "ring") {
    // A ring gets shorter from both ends at once
    const middle = (max.x - min.x) * 0.33;
    const open = [0, 0.75, 1.35, 1.95, 2.5][bites];
    const heart = (min.y + max.y) / 2;
    return {
      to({ x, y, z }, out) {
        const along = (Math.PI - Math.abs(Math.atan2(z, x))) * middle;
        const shut = Math.max(0, 1 - Math.max(0, along - (Math.PI - open) * middle) / 0.03); // what is gone shrinks to the middle, or the ends would be open
        return out.set(along, heart + (y - heart) * shut, (Math.hypot(x, z) - middle) * shut, z < 0 ? -1 : 1);
      },
      from: (at, out) => out.set(Math.cos(Math.PI - at.x / middle) * (at.z + middle), at.y, Math.sin(Math.PI - at.x / middle) * (at.z + middle) * at.w),
      limit: (v, w) => (Math.PI - open) * middle + 0.02 * (Math.min(1, (w / (middle * 0.5)) ** 2) - 0.6) + 0.004 * teeth(v + w, 0.013),
      crumb, fine: 0.02,
    };
  }
  const left = max.x - (wide * (bites + 0.25)) / (BITES + 0.45);
  const mouth = Math.min(0.085, deep / Math.max(1, Math.round(deep / 0.085)));
  return {
    to: ({ x, y, z }, out) => out.set(x, y, z, 0),
    from: (at, out) => out.set(at.x, at.y, at.z),
    limit: (v, w) => left - 0.032 * teeth(w + bites * 0.021, mouth) + 0.006 * teeth(w, 0.014) + 0.012 * Math.cos(v * 40),
    crumb, fine: 0.02,
  };
}

const made = new Map<string, T.BufferGeometry>();
/** What it looks like: nothing on top when it went wrong, and shorter the more is eaten. */
export function foodShape({ what, bites, flaws, done }: Held) {
  const food = FOODS[what - 1];
  const topped = done !== "burnt" && right(flaws) > 1;
  const spoon = Boolean(flaws & SPOON);
  const drink = !food.crumb;
  const key = [what, topped, spoon, drink ? 0 : bites].join();
  let shape = made.get(key);
  if (shape) return shape;
  if (food.cut === "heap") {
    const wide = bites ? 0.86 - bites * 0.02 : 1; // or it sticks out of the side
    const heap = piece("popcorn-heap").clone().scale(wide, 1 - bites * 0.17, wide).translate(0, 0.092, 0);
    shape = mergeGeometries([piece("popcorn-cup"), heap]);
  } else {
    const plain = piece(food.prop);
    shape = topped && RECIPES.includes(food) ? mergeGeometries([plain, piece(`${food.prop}-top`)]) : plain;
    if (bites && !drink) shape = bitten(shape, cutOf(food, plain, bites), food.crumb);
  }
  if (spoon) {
    const { max, min } = new T.Box3().setFromBufferAttribute(piece(food.cut === "heap" ? "popcorn-cup" : food.prop).attributes.position as T.BufferAttribute);
    shape = mergeGeometries([shape, piece("spoon").clone().rotateZ(0.6).translate(min.x * 0.35, max.y * 0.3, min.z * 0.2)]);
  }
  made.set(key, shape);
  return shape;
}

const paints = new WeakMap<T.Material, Record<string, T.MeshStandardMaterial>>();
/** How brown it is, from 0 for dough to 2 for coal, as a tint over its colours. */
export function roast(paint: T.MeshStandardMaterial, brown: number, light = 1) {
  if (brown < 1) paint.color.setRGB(1.5, 1.75, 2.6).lerp(WHITE, brown);
  else paint.color.copy(WHITE).lerp(COAL, Math.min(1, (brown - 1) * 1.05));
  paint.color.multiplyScalar(light);
  paint.emissive.setRGB(0.3, 0.23, 0.14).multiplyScalar(Math.max(0, 1 - brown) * 0.8); // dough is pale all over, whatever its colours are once it is done
}
const WHITE = new T.Color(1, 1, 1);
const COAL = new T.Color(0.035, 0.03, 0.03);
/** A paint for food that can have a tint of its own, in the light of `inside`. */
export function foodPaint(inside: T.Material, name: string) {
  const made = paints.get(inside) ?? {};
  paints.set(inside, made);
  return (made[name] ??= propPaint("food", Object.create(inside)) as T.MeshStandardMaterial);
}
/** The paint for how it turned out. `perfect` shines. */
export function paintOf(inside: T.Material, done: Done, perfect: boolean) {
  const paint = foodPaint(inside, `${done} ${perfect}`);
  roast(paint, done === "raw" ? 0.15 : done === "golden" ? 1 : 2);
  paint.roughness = perfect ? 0.75 : 1;
  return paint;
}
const SIDE = 224;
let drawn: Promise<string[]> | undefined;
/** Pictures of the recipes, as image addresses. */
export const pictures = () => (drawn ??= draw().catch((error) => ((drawn = undefined), Promise.reject(error))));
async function draw() {
  const map = await flat("food-color-small", T.SRGBColorSpace);
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(SIDE, SIDE, false);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  const key = new T.DirectionalLight("#fff0dc", 3.4);
  key.position.set(-2, 4, 3);
  const rim = new T.DirectionalLight("#ffe2c8", 1.4);
  rim.position.set(3, 2, -2);
  scene.add(key, rim, new T.HemisphereLight("#fff8ee", "#c9a48a", 2.2));
  const camera = new T.PerspectiveCamera(24, 1, 0.01, 20);
  const paint = new T.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.5 });
  const urls: string[] = [];
  for (const [i, { prop }] of RECIPES.entries()) {
    const [shape, size] = [foodShape({ what: i + 1, bites: 0, flaws: 0, done: "golden" }), piece(prop === "popcorn" ? "popcorn-cup" : prop)];
    const own = shape.clone();
    const { surface } = own.attributes;
    own.setAttribute("uv", new T.BufferAttribute(Float32Array.from({ length: surface.count * 2 }, (_, i) => surface.getComponent(i >> 1, i & 1)), 2));
    const mesh = new T.Mesh(own, paint);
    mesh.rotation.y = -0.5;
    scene.add(mesh);
    size.computeBoundingBox(); // without what goes on top, which has specks far out
    const { min, max } = size.boundingBox!;
    const [middle, long] = [min.clone().add(max).multiplyScalar(0.5), max.clone().sub(min)];
    const pitch = long.y > long.x * 0.6 ? 0.32 : 0.75;
    const wide = Math.max(long.x, long.z) * 1.12;
    const away = (Math.max(wide, long.y * Math.cos(pitch) + wide * Math.sin(pitch)) * 1.12) / (2 * Math.tan((12 * Math.PI) / 180));
    middle.x = middle.z = 0; // it is turned
    camera.position.set(0, middle.y + Math.sin(pitch) * away, Math.cos(pitch) * away);
    camera.lookAt(middle);
    renderer.render(scene, camera);
    urls.push(renderer.domElement.toDataURL("image/webp", 0.85));
    scene.remove(mesh);
    own.dispose();
    await new Promise((next) => setTimeout(next)); // the game goes on in between
  }
  paint.dispose();
  map.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return urls;
}

export type Bits = ReturnType<typeof createBits>;
/** What flies about: crumbs and popcorn, and puffs of steam and smoke. Two draw calls, and none while nothing does. */
export function createBits(to: T.Object3D, inside: T.Material, calm: boolean) {
  const many = <M extends T.Material>(geometry: T.BufferGeometry, material: M, count: number) => {
    const mesh = new T.InstancedMesh(geometry, material, count);
    mesh.setColorAt(0, new T.Color());
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.userData.ground = true;
    to.add(mesh);
    return { mesh, all: Array.from({ length: count }, () => ({ at: new T.Vector3(), speed: new T.Vector3(), size: 0, age: 9, long: 1, spin: 0 })), next: 0 };
  };
  const soft = document.createElement("canvas");
  soft.width = soft.height = 64;
  const g = onPaper(soft);
  const round = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, alpha] of [[0, 0.5], [0.5, 0.24], [1, 0]]) round.addColorStop(at, `rgba(255,255,255,${alpha})`);
  g.fillStyle = round;
  g.fillRect(0, 0, 64, 64);
  const crumbs = many(piece("kernel"), foodPaint(inside, "bits"), 90);
  const puffs = many(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: new T.CanvasTexture(soft), transparent: true, depthWrite: false }), 40);
  puffs.mesh.renderOrder = 2;
  const color = new T.Color();
  const place = new T.Object3D();
  const spread = (by: number) => (Math.random() - 0.5) * by;
  function one(pool: typeof crumbs | typeof puffs, tint: string) {
    const i = (pool.next = (pool.next + 1) % pool.all.length);
    pool.mesh.setColorAt(i, color.set(tint));
    pool.mesh.instanceColor!.needsUpdate = true;
    pool.mesh.visible = true;
    return pool.all[i];
  }
  function move(pool: typeof crumbs | typeof puffs, step: (o: (typeof crumbs.all)[number]) => number) {
    if (!pool.mesh.visible) return;
    let some = false;
    for (const [i, o] of pool.all.entries()) {
      const size = o.age < o.long ? step(o) : 0;
      some ||= size > 0;
      place.position.copy(o.at);
      place.scale.setScalar(size);
      place.updateMatrix();
      pool.mesh.setMatrixAt(i, place.matrix);
    }
    pool.mesh.instanceMatrix.needsUpdate = true;
    pool.mesh.visible = some;
  }
  return {
    /** `size` 1 is a whole popcorn. */
    crumbs(at: { x: number; y: number; z: number }, tint: string, count: number, size = 0.3, hard = 1) {
      for (let i = 0; i < (calm ? count / 3 : count); i++) {
        const o = one(crumbs, tint);
        o.at.set(at.x + spread(0.06), at.y + spread(0.04), at.z + spread(0.06));
        o.speed.set(spread(1.6), 0.5 + Math.random() * 1.6, spread(1.6)).multiplyScalar(hard);
        Object.assign(o, { size: size * (0.6 + Math.random() * 0.8), age: 0, long: 1.1 + Math.random() * 0.9, spin: spread(20) });
      }
    },
    puff(at: { x: number; y: number; z: number }, tint: string, size = 0.2, up = 0.35) {
      const o = one(puffs, tint);
      o.at.set(at.x + spread(size * 0.4), at.y, at.z + spread(size * 0.4));
      o.speed.set(spread(0.12), up * (0.7 + Math.random() * 0.6), spread(0.12));
      Object.assign(o, { size, age: 0, long: 1.5 + Math.random() * 0.8, spin: 0 });
    },
    tick(delta: number, camera: T.Camera) {
      move(crumbs, (o) => {
        o.age += delta;
        o.speed.y -= 7 * delta;
        o.at.addScaledVector(o.speed, delta);
        if (o.at.y < 0.015) {
          o.at.y = 0.015;
          o.speed.set(o.speed.x * 0.4, -o.speed.y * 0.3, o.speed.z * 0.4);
          o.spin *= 0.3;
        }
        place.rotation.set(o.age * o.spin, o.age * o.spin * 0.7, 0);
        return o.size * Math.min(1, (o.long - o.age) * 4);
      });
      move(puffs, (o) => {
        o.age += delta;
        o.at.addScaledVector(o.speed, delta);
        place.quaternion.copy(camera.quaternion);
        const k = o.age / o.long;
        return o.size * (0.5 + k * 1.6) * Math.min(1, k * 6) * (1 - k ** 3);
      });
    },
  };
}
