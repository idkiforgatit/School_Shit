// Cloth: cushions, curtains, blankets and rugs.
import * as T from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { add, ball, type Paint, rod, type Vec3 } from "./kit";

/** A box blown up from inside. `shape` is how square it is along each side: 2 is round, 8 nearly a box. */
export function cushion(to: T.Object3D, [w, h, d]: Vec3, paint: Paint, at: Vec3, shape: Vec3 = [6, 3.4, 6], detail = 4) {
  const geometry = new T.IcosahedronGeometry(1, detail);
  const { position, normal } = geometry.attributes;
  const half = [w / 2, h / 2, d / 2];
  const point = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    const way = point.fromBufferAttribute(position, i).toArray();
    let [low, high] = [0, 2]; // how far out the cloth is that way
    for (let k = 0; k < 20; k++) {
      const s = (low + high) / 2;
      if (way.reduce((sum, v, a) => sum + Math.abs(v * s) ** shape[a], 0) > 1) high = s;
      else low = s;
    }
    const spot = way.map((v) => v * low);
    position.setXYZ(i, spot[0] * half[0], spot[1] * half[1], spot[2] * half[2]);
    point.fromArray(spot.map((v, a) => (Math.sign(v) * shape[a] * Math.abs(v) ** (shape[a] - 1)) / half[a])).normalize();
    normal.setXYZ(i, point.x, point.y, point.z);
  }
  return add(to, geometry, paint, at);
}

/** A loose cushion with thin edges. */
export const pillow = (to: T.Object3D, size: number, paint: Paint, at: Vec3) => cushion(to, [size, size, size * 0.42], paint, at, [5, 5, 1.7], 4);

/** A piece of cloth, seen from both sides: `spot` tells where each part of it hangs, 0 to 1 across and down. `size` is in metres. */
export function cloth(to: T.Object3D, paint: Paint, [across, down]: [number, number], size: [number, number], spot: (u: number, v: number) => Vec3) {
  const front = new T.PlaneGeometry(1, 1, across, down);
  const { position, uv } = front.attributes;
  for (let i = 0; i < position.count; i++) {
    const [u, v] = [uv.getX(i), 1 - uv.getY(i)];
    position.setXYZ(i, ...spot(u, v));
    uv.setXY(i, u * size[0], v * size[1]);
  }
  front.computeVertexNormals();
  front.userData.metres = true;
  const back = front.clone();
  back.setIndex([...front.index!.array].reverse());
  const { normal } = back.attributes;
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
  add(to, front, paint, [0, 0, 0]);
  add(to, back, paint, [0, 0, 0]);
}

/** Curtains at both sides of a window, down to the floor. */
export function curtains(wall: T.Object3D, x: number, width: number, high: number) {
  const top = high + 0.08;
  rod(wall, 0.016, width + 1.15, "metal #b8894a", [x, top, 0.15]).rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) {
    ball(wall, 0.034, "metal #b8894a", [x + s * (width / 2 + 0.59), top, 0.15]);
    cloth(wall, "fabric #3f9298", [40, 6], [1.3, high], (u, v) => {
      const fold = u * 7 * Math.PI * 2;
      const loose = 0.55 + 0.45 * v; // held together at the top
      return [
        x + s * (width / 2 + 0.02 + u * (0.44 + 0.05 * v)) + Math.cos(fold * 0.5 + v * 2) * 0.012 * v,
        top + 0.01 - v * (top - 0.02),
        0.15 + (Math.sin(fold) * 0.036 + Math.sin(fold * 0.43 + 1.3) * 0.02) * loose,
      ];
    });
  }
}

/** A round rug, `y` metres thick. Its underside is in the floor, so that it doesn't count as something standing there (light.ts). */
export function rug(to: T.Object3D, radius: number, paint: Paint, [x, y, z]: Vec3, squash = 1) {
  const r = rod(to, radius, y + 0.05, paint, [x, (y - 0.05) / 2, z], radius - 0.006);
  r.scale.z = squash;
  r.castShadow = false;
  return r;
}

/** A beanbag shaped for the "Beanbag" pose: a dip to sit in and a high back at -z. */
export function beanbag(to: T.Object3D, paint: Paint) {
  const round = new T.IcosahedronGeometry(1, 7);
  round.deleteAttribute("uv");
  round.deleteAttribute("normal");
  const geometry = mergeVertices(round);
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const [px, py, pz] = [position.getX(i), position.getY(i), position.getZ(i)];
    const z = pz * 0.52 - 0.14;
    const top = 0.25 + Math.max(0, -0.2 - z) * 1.35 + Math.max(0, Math.abs(px) - 0.45) * 0.22;
    const y = top * (py > 0 ? 0.42 + 0.58 * py : 0.42 * (1 + py));
    // Folds that run up the sides, and it sags where it stands
    const a = Math.atan2(pz, px);
    const side = 1 - Math.abs(py);
    const fold = 1 + side * (0.018 * Math.sin(a * 9 + py * 3) + 0.012 * Math.sin(a * 5 - py * 6)) + 0.05 * Math.exp(-(((py + 0.45) / 0.3) ** 2));
    position.setXYZ(i, px * 0.5 * fold, y, z * fold);
  }
  geometry.computeVertexNormals();
  return add(to, geometry, paint, [0, 0, 0]);
}
