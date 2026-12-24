// Cloth: cushions, rugs, and whatever hangs.
import * as T from "three";
import { add, type Paint, rod, type Vec3 } from "./kit";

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

/** A round rug, `y` metres thick. Its underside is in the floor, so that it doesn't count as something standing there (light.ts). */
export function rug(to: T.Object3D, radius: number, paint: Paint, [x, y, z]: Vec3, squash = 1) {
  const r = rod(to, radius, y + 0.05, paint, [x, (y - 0.05) / 2, z], radius - 0.006);
  r.scale.z = squash;
  r.castShadow = false;
  return r;
}
