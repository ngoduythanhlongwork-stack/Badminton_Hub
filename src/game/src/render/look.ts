import * as THREE from "three";

/** The yard's colours in one place, so the scene, the characters and the crowd stay in one key. */
export const PALETTE = {
  sky: 0xbfe0ee,
  skyLow: 0xf6e7c4,
  wall: 0xf0c85a,
  wallShade: 0xd9a93e,
  shutter: 0x2f7d5b,
  roof: 0xb5533c,
  concrete: 0xc9bfa8,
  court: 0x2e7d57,
  courtWorn: 0x3f8c66,
  line: 0xf6f1e1,
  trunk: 0x6b4a33,
  leaf: 0x3f8f4a,
  leafLight: 0x6fb35a,
  blossom: 0xe0452f,
  stone: 0xa9a59b,
  ink: 0x1b1f24,
  flag: 0xd8291c,
  star: 0xffd23c,
  uniformShirt: 0xf7f5ef,
  uniformTrousers: 0x2b3f73,
  scarf: 0xd8291c,
} as const;

let ramp: THREE.DataTexture | null = null;
/** Three flat bands of light instead of a smooth falloff: the comic-book look. */
function toonRamp(): THREE.DataTexture {
  if (ramp) return ramp;
  ramp = new THREE.DataTexture(new Uint8Array([150, 150, 150, 255, 205, 205, 205, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
  ramp.minFilter = THREE.NearestFilter;
  ramp.magFilter = THREE.NearestFilter;
  ramp.needsUpdate = true;
  return ramp;
}

export function toon(color: number, opts: { map?: THREE.Texture; side?: THREE.Side; transparent?: boolean; opacity?: number } = {}): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonRamp(), ...opts });
}

const OUTLINE = new THREE.MeshBasicMaterial({ color: PALETTE.ink, side: THREE.BackSide });
/**
 * A dark rim around a mesh: the same shape drawn inside-out and a little larger behind it.
 * `width` is in metres on a shape about one metre across; the copy is added as a child, so it follows the mesh.
 */
export function outline(mesh: THREE.Mesh, width = 0.012): THREE.Mesh {
  mesh.geometry.computeBoundingSphere();
  const r = mesh.geometry.boundingSphere?.radius ?? 1;
  const rim = new THREE.Mesh(mesh.geometry, OUTLINE);
  rim.scale.setScalar(1 + width / Math.max(0.05, r));
  rim.castShadow = false;
  rim.receiveShadow = false;
  mesh.add(rim);
  return rim;
}

/** A texture drawn with the 2D canvas, for everything that would otherwise need an image file. */
export function paint(width: number, height: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext("2d");
  if (c) draw(c, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/**
 * Sets the sign lettering on `c`: at `size` pixels, or smaller when `text` would be wider than `room`, so a long
 * name is never cut off or squeezed. Returns the width the text takes.
 */
export function fitLettering(c: CanvasRenderingContext2D, text: string, size: number, room: number): number {
  const set = (px: number) => {
    c.font = `700 ${px}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    return c.measureText(text).width;
  };
  const width = set(size);
  return width <= room ? width : set(Math.floor((size * room) / width));
}

export const hex = (color: number): string => `#${color.toString(16).padStart(6, "0")}`;

/** A repeatable stand-in for Math.random, so the yard looks the same on every visit. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
