import * as THREE from "three";

/** Where the late sun stands, seen from the middle of the court: low, to the left of the camera and behind it. */
export const SUN = new THREE.Vector3(-9.5, 10, 8);
/** How far a shadow reaches along the ground, in metres, for each metre of height that throws it. */
export const CAST = { x: -SUN.x / SUN.y, z: -SUN.z / SUN.y };
/** The colour of far-off air: the sky where it meets the rooftops, and what distance fades everything towards. */
export const HAZE = 0xf3dfc0;

const channels = (color: number): [number, number, number] => [(color >> 16) & 255, (color >> 8) & 255, color & 255];
const join = (r: number, g: number, b: number): number => (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);

/** `a` with `t` of `b` stirred in. */
export function mix(a: number, b: number, t: number): number {
  const [ar, ag, ab] = channels(a);
  const [br, bg, bb] = channels(b);
  return join(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
}

/** A colour seen through `amount` (0 to 1) of the afternoon's haze. */
export const hazed = (color: number, amount: number): number => mix(color, HAZE, amount);

/**
 * A colour where the sun does not reach: darker, and towards the blue of the sky that still lights it. Used on
 * what stands in shade all afternoon (the walls behind the arcade, a bench under a tree), so that no shadow has
 * to be worked out for it while the game runs.
 */
export function shaded(color: number, depth = 1): number {
  const [r, g, b] = channels(color);
  return join(r * (1 - 0.4 * depth), g * (1 - 0.36 * depth), b * (1 - 0.2 * depth));
}
