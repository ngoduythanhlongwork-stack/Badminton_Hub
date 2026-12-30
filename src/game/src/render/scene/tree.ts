import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { seeded, toon } from "../look";
import type { Kit } from "./kit";
import { SUN } from "./light";
import type { Shade } from "./shade";

export interface TreeSpot {
  x: number;
  z: number;
  size: number;
  seed: number;
}

export interface Grove {
  /** Every tree's leaves and blossom in one mesh; the wind moves them on the graphics card. */
  crowns: THREE.Mesh;
  update: (time: number) => void;
  dispose: () => void;
}

/** Where a tree's trunk forks and its crown begins, in metres up, for a tree of size 1. */
export const CROWN_FOOT = 3;
const BARK = 0x7b5d47;
const WHITEWASH = 0xe2dccf;
const LEAVES = [0x2a6b3f, 0x4f9d49, 0xa3cf5c].map((c) => new THREE.Color(c));
const BLOSSOM = [0xb8281d, 0xe9432a, 0xff8347].map((c) => new THREE.Color(c));

const UP = new THREE.Vector3(0, 1, 0);
const q = new THREE.Quaternion();
type P3 = [number, number, number];

/** A limb between two points, thicker at `a` than at `b`. */
function limb(kit: Kit, a: P3, b: P3, ra: number, rb: number, sides = 7, color = BARK): void {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const g = new THREE.CylinderGeometry(rb, ra, from.distanceTo(to), sides, 1, true);
  g.applyQuaternion(q.setFromUnitVectors(UP, to.clone().sub(from).normalize()));
  kit.add(g, color, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
}

/**
 * The flame trees (phượng) of the yard: a bent trunk whitewashed at the foot and ringed by a low kerb, limbs
 * spreading to a wide flat crown of leaf masses, and red blossom lying over the top of it. Trunks, limbs and
 * kerbs go into `kit`; the crowns are one mesh of their own, coloured light above and dark below at its corners.
 */
export function buildGrove(kit: Kit, shade: Shade, spots: TreeSpot[], crownRadius: number): Grove {
  const parts: THREE.BufferGeometry[] = [];
  const sunward = SUN.clone().normalize();
  const tone = new THREE.Color();
  const n = new THREE.Vector3();

  /** A flattened ball of leaves or petals, shaded by which way each part of it faces and how high it sits. */
  const mass = (at: P3, r: number, squash: number, ramp: THREE.Color[], lift: number, phase: number, spin: number, detail = 1) => {
    const g = new THREE.IcosahedronGeometry(1, detail);
    // Round to the light however few faces it has.
    g.setAttribute("normal", g.attributes.position!.clone());
    const normal = g.attributes.normal!;
    const colors = new Float32Array(normal.count * 3);
    const sway = new Float32Array(normal.count).fill(phase);
    for (let i = 0; i < normal.count; i += 1) {
      n.fromBufferAttribute(normal, i);
      const t = Math.min(1, Math.max(0, 0.34 + 0.34 * n.y + 0.2 * n.dot(sunward) + lift));
      if (t < 0.5) tone.lerpColors(ramp[0]!, ramp[1]!, t * 2);
      else tone.lerpColors(ramp[1]!, ramp[2]!, t * 2 - 1);
      colors.set([tone.r, tone.g, tone.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.setAttribute("sway", new THREE.BufferAttribute(sway, 1));
    g.deleteAttribute("uv");
    g.rotateY(spin);
    g.scale(r, r * squash, r);
    g.translate(...at);
    parts.push(g);
  };

  for (const spot of spots) {
    const { x, z, size: s } = spot;
    const rnd = seeded(spot.seed);
    const reach = crownRadius * s;
    const fork: P3 = [x + (rnd() - 0.5) * 0.9 * s, CROWN_FOOT * s, z + (rnd() - 0.5) * 0.6 * s];
    const knee: P3 = [x + (fork[0] - x) * 0.2 + (rnd() - 0.5) * 0.3, 1.5 * s, z + (fork[2] - z) * 0.2 + (rnd() - 0.5) * 0.3];

    // The kerb round the bed, the earth in it, and the trunk: flared at the foot, whitewashed to a child's height.
    kit.add(new THREE.CylinderGeometry(1.22, 1.3, 0.24, 20), 0xd6cebd, [x, 0.12, z]);
    kit.add(new THREE.CylinderGeometry(1.04, 1.04, 0.03, 20), 0x7a5b43, [x, 0.245, z]);
    const washed: P3 = [x + (knee[0] - x) * 0.6, 1.15 * s, z + (knee[2] - z) * 0.6];
    kit.add(new THREE.CylinderGeometry(0.3 * s, 0.5 * s, 0.5, 10, 1, true), WHITEWASH, [x, 0.48, z]);
    limb(kit, [x, 0.7, z], washed, 0.3 * s, 0.27 * s, 10, WHITEWASH);
    limb(kit, washed, knee, 0.26 * s, 0.24 * s, 9);
    kit.add(new THREE.SphereGeometry(0.245 * s, 9, 6), BARK, knee);
    limb(kit, knee, fork, 0.24 * s, 0.2 * s, 9);
    kit.add(new THREE.SphereGeometry(0.22 * s, 9, 6), BARK, fork);
    shade.post(x, z, 0.26 * s, fork[1]);
    shade.contact(x, z, 2.9, 2.9, 0, 0.8);

    const middle: P3 = [fork[0], fork[1] + 1.55 * s, fork[2]];
    const phase = rnd() * 6;
    const leaves: Array<{ at: P3; r: number }> = [];
    // The crown is a shallow dome: one mass at the top, a ring round it, and a wider ring that droops at the rim.
    const rings: Array<{ count: number; out: number; up: number; r: number }> = [
      { count: 1, out: 0, up: 0.6, r: 0.33 },
      { count: 6, out: 0.4, up: 0.34, r: 0.29 },
      { count: 11, out: 0.75, up: -0.1, r: 0.23 },
    ];
    for (const ring of rings) {
      const turn = rnd() * 6;
      for (let i = 0; i < ring.count; i += 1) {
        const a = turn + (i / ring.count) * Math.PI * 2 + (rnd() - 0.5) * 0.35;
        const out = reach * ring.out * (0.9 + rnd() * 0.2);
        const r = reach * ring.r * (0.88 + rnd() * 0.24);
        const at: P3 = [middle[0] + Math.cos(a) * out, middle[1] + (ring.up + (rnd() - 0.5) * 0.22) * s, middle[2] + Math.sin(a) * out];
        leaves.push({ at, r });
        mass(at, r, 0.5, LEAVES, ring.up * 0.3, phase + rnd() * 1.5, rnd() * 6);
        // A limb out to every mass on the rim, bent upwards on the way, as an umbrella's ribs are.
        if (ring.out > 0.5 || i % 2 === 0) {
          const elbow: P3 = [fork[0] + (at[0] - fork[0]) * 0.5, fork[1] + (at[1] - fork[1]) * 0.5 + 0.35 * s, fork[2] + (at[2] - fork[2]) * 0.5];
          limb(kit, fork, elbow, 0.1 * s, 0.07 * s, 6);
          limb(kit, elbow, [at[0], at[1] - r * 0.2, at[2]], 0.07 * s, 0.035 * s, 6);
        }
      }
    }
    // Blossom: red caps lying on the leaf masses, and sprays of it hanging off the rim where it shows from below.
    for (const leaf of leaves) {
      const caps = 3 + Math.floor(rnd() * 3);
      for (let k = 0; k < caps; k += 1) {
        const a = rnd() * Math.PI * 2;
        const off = leaf.r * (0.1 + rnd() * 0.72);
        const r = leaf.r * (0.2 + rnd() * 0.2);
        mass([leaf.at[0] + Math.cos(a) * off, leaf.at[1] + leaf.r * (0.43 - 0.3 * (off / leaf.r) ** 2), leaf.at[2] + Math.sin(a) * off], r, 0.5, BLOSSOM, 0.06, phase + rnd() * 1.5, rnd() * 6, 0);
      }
      const outward = Math.hypot(leaf.at[0] - middle[0], leaf.at[2] - middle[2]);
      if (outward > reach * 0.6 && rnd() < 0.7) {
        const push = (leaf.r * 0.78) / outward;
        mass([leaf.at[0] + (leaf.at[0] - middle[0]) * push, leaf.at[1] - leaf.r * 0.12, leaf.at[2] + (leaf.at[2] - middle[2]) * push], leaf.r * (0.26 + rnd() * 0.14), 0.6, BLOSSOM, -0.05, phase + rnd() * 1.5, rnd() * 6, 0);
      }
    }
    shade.crown(middle[0], middle[2], middle[1], reach * 0.98, spot.seed);
  }

  const geometry = mergeGeometries(parts) ?? new THREE.BufferGeometry();
  for (const g of parts) g.dispose();
  const clock = { value: 0 };
  const material = toon(0xffffff, { rim: 0.2, rimColor: 0xffe0a0 });
  material.vertexColors = true;
  const lit = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    lit.call(material, shader, renderer);
    shader.uniforms.swayClock = clock;
    // Each mass rocks in its own time, more the higher it hangs, so the crown stirs instead of tilting as a block.
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "uniform float swayClock;\nattribute float sway;\nvoid main() {")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
	float swayReach = smoothstep( 2.0, 6.5, position.y );
	transformed.x += ( sin( swayClock * 0.9 + sway ) * 0.1 + sin( swayClock * 2.3 + sway * 3.7 ) * 0.03 ) * swayReach;
	transformed.z += cos( swayClock * 0.7 + sway * 1.9 ) * 0.07 * swayReach;
	transformed.y += sin( swayClock * 1.3 + sway * 2.3 ) * 0.04 * swayReach;`,
      );
  };
  material.customProgramCacheKey = () => "toon-rim-sway";
  const crowns = new THREE.Mesh(geometry, material);

  return {
    crowns,
    update(time) {
      clock.value = time % 3600;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
