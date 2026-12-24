import { Box3, Ray, Vector3 } from "three";
import type { Solid } from "./walk";

export const NEAR = 0.04;
const CLEARANCE = 0.15; // space for the near plane, window frames and wall trim

export function volume({ x0, x1, z0, z1 }: Solid, bottom: number, top: number) {
  return new Box3(new Vector3(x0, bottom, z0), new Vector3(x1, top, z1));
}

/** Retract immediately at an obstacle. Only ease the return to the requested zoom. */
export function createCameraBoom(obstacles: Box3[]) {
  const ray = new Ray();
  const hit = new Vector3();
  const padded = new Box3();
  let distance = Infinity;

  return (position: Vector3, player: Vector3, delta: number, calm: boolean) => {
    ray.origin.copy(player);
    ray.direction.subVectors(position, player);
    const wanted = ray.direction.length();
    if (wanted < 1e-6) return wanted;
    ray.direction.divideScalar(wanted);
    let limit = wanted;
    for (const box of obstacles) {
      padded.copy(box).expandByScalar(CLEARANCE);
      // A moving door or a tree canopy can already overlap the pivot.
      if (padded.containsPoint(player)) {
        if (box.containsPoint(player) || !ray.intersectBox(box, hit)) continue;
        limit = Math.min(limit, Math.max(0, player.distanceTo(hit) - CLEARANCE));
      } else if (ray.intersectBox(padded, hit)) {
        limit = Math.min(limit, player.distanceTo(hit));
      }
    }
    distance = calm || limit <= distance ? limit : limit - (limit - distance) * Math.exp(-delta * 8);
    if (distance < wanted) ray.at(distance, position);
    return distance;
  };
}
