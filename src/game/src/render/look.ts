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

/** Things on this layer give light: they are drawn a second time for the glow round them (`post.ts`). */
export const GLOW_LAYER = 1;
/** Things on this layer stand in front of lights: the glow does not shine through them. For a few large, near things only. */
export const SHADE_LAYER = 2;

let ramp: THREE.DataTexture | null = null;
/**
 * How light falls off across a surface: a shaded side and a lit side with a short, soft step between them, and a
 * gentle rise on the lit side so that a round shape still reads as round. The comic-book look without hard bands,
 * which showed every facet of a low shape.
 */
function toonRamp(): THREE.DataTexture {
  if (ramp) return ramp;
  const n = 64;
  const data = new Uint8Array(n * 4);
  const step = (a: number, b: number, t: number) => {
    const c = Math.min(1, Math.max(0, (t - a) / (b - a)));
    return c * c * (3 - 2 * c);
  };
  for (let i = 0; i < n; i += 1) {
    // The shader looks this up at (N·L + 1) / 2, so the edge of the shadow is at the middle.
    const t = i / (n - 1);
    const v = 0.6 + 0.06 * step(0, 0.44, t) + 0.23 * step(0.44, 0.58, t) + 0.11 * step(0.58, 1, t);
    const b = Math.round(v * 255);
    data.set([b, b, b, 255], i * 4);
  }
  ramp = new THREE.DataTexture(data, n, 1, THREE.RGBAFormat);
  ramp.minFilter = THREE.LinearFilter;
  ramp.magFilter = THREE.LinearFilter;
  ramp.needsUpdate = true;
  return ramp;
}

export interface ToonOptions {
  map?: THREE.Texture;
  side?: THREE.Side;
  transparent?: boolean;
  opacity?: number;
  /** A line of light along the edges that face away from the camera, 0 to 1: it lifts a figure off what is behind it. */
  rim?: number;
  /** The colour of that light; the sky's, where the place has one. */
  rimColor?: number;
}

export function toon(color: number, opts: ToonOptions = {}): THREE.MeshToonMaterial {
  const { rim = 0, rimColor = 0xfff3dc, ...rest } = opts;
  const material = new THREE.MeshToonMaterial({ color, gradientMap: toonRamp(), ...rest });
  if (rim > 0) {
    const tint = new THREE.Color(rimColor).multiplyScalar(rim);
    material.onBeforeCompile = (shader) => {
      shader.uniforms.rimTint = { value: tint };
      shader.fragmentShader = shader.fragmentShader
        .replace("void main() {", "uniform vec3 rimTint;\nvoid main() {")
        .replace(
          "#include <opaque_fragment>",
          `float rimEdge = 1.0 - saturate( dot( normalize( normal ), normalize( vViewPosition ) ) );
	outgoingLight += rimTint * rimEdge * rimEdge * rimEdge * ( 0.4 + 0.6 * saturate( normal.y * 0.5 + 0.6 ) );
	#include <opaque_fragment>`,
        );
    };
    material.customProgramCacheKey = () => "toon-rim";
  }
  return material;
}

const outlines = new Map<number, THREE.MeshBasicMaterial>();
/** The ink for a rim of the given width: the shape drawn inside-out, pushed out along its own surface. */
function ink(width: number): THREE.MeshBasicMaterial {
  const key = Math.round(width * 10000);
  let material = outlines.get(key);
  if (!material) {
    // It leaves no mark on the depth of the picture, so the shapes drawn after it cover it wherever they overlap.
    material = new THREE.MeshBasicMaterial({ color: PALETTE.ink, side: THREE.BackSide, depthWrite: false });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.inkWidth = { value: width };
      // The line keeps about the same width on screen: a little over a pixel from behind the baseline, where a
      // line as thin as the close-up's would vanish, and never so wide that it swallows a far-off figure.
      shader.vertexShader = shader.vertexShader
        .replace("void main() {", "uniform float inkWidth;\nvoid main() {")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
	float inkFar = -( modelViewMatrix * vec4( position, 1.0 ) ).z;
	transformed += normalize( normal ) * clamp( inkFar * 0.0012, inkWidth * 0.6, inkWidth * 2.2 );`,
        );
    };
    material.customProgramCacheKey = () => "ink";
    outlines.set(key, material);
  }
  return material;
}

/**
 * A dark rim around a mesh: the same shape drawn inside-out behind it, every point pushed out along the surface,
 * so the line is the same width all the way round whatever the shape. `width` is in metres and is the width seen
 * from about six metres; nearer the line thins, farther it thickens, within limits. It needs smooth normals: a
 * hard corner would open a gap. The copy is added as a child, so it follows the mesh. It is drawn after the place
 * and before the figure (give the mesh itself a `renderOrder` of 2), so no line is left where two parts overlap.
 */
export function outline(mesh: THREE.Mesh, width = 0.008): THREE.Mesh {
  const rim = new THREE.Mesh(mesh.geometry, ink(width));
  rim.castShadow = false;
  rim.receiveShadow = false;
  rim.renderOrder = 1;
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
