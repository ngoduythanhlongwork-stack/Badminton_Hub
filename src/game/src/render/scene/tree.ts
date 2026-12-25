import * as THREE from "three";
import { PALETTE, seeded } from "../look";
import { createKit, type Kit } from "./kit";

export interface Tree {
  /** The leaves: one mesh, so the whole crown can sway. */
  crown: THREE.Mesh;
  update: (time: number) => void;
}

/**
 * A flame tree (phượng): a short leaning trunk, a wide flat crown and red blossom on top. The trunk and branches
 * go into the yard's `kit`; the crown is its own mesh.
 */
export function buildTree(kit: Kit, x: number, z: number, seed: number, size = 1): Tree {
  const rnd = seeded(seed);
  const lean = (rnd() - 0.5) * 0.5;
  const fork: [number, number, number] = [x + lean, 3.1 * size, z + (rnd() - 0.5) * 0.4];
  kit.add(new THREE.CylinderGeometry(0.2 * size, 0.33 * size, 0.6, 9), PALETTE.trunk, [x, 0.3, z]);
  kit.rod(0.2 * size, PALETTE.trunk, [x, 0.5, z], fork, 8);
  // A ring of whitewash round the foot of the trunk, as on every schoolyard tree.
  kit.add(new THREE.CylinderGeometry(0.27 * size, 0.32 * size, 0.9, 9), 0xf2efe6, [x, 0.55, z]);

  const leaves = createKit();
  const crownAt = new THREE.Vector3(fork[0], fork[1] + 1.5 * size, fork[2]);
  const branches = 5;
  for (let i = 0; i < branches; i += 1) {
    const a = (i / branches) * Math.PI * 2 + rnd();
    const reach = (2.2 + rnd() * 1.4) * size;
    const tip: [number, number, number] = [fork[0] + Math.cos(a) * reach, fork[1] + (1.0 + rnd() * 1.1) * size, fork[2] + Math.sin(a) * reach];
    kit.rod(0.09 * size, PALETTE.trunk, fork, tip, 6);
    // Leaf masses round the end of each branch, relative to the crown's own origin.
    for (let k = 0; k < 3; k += 1) {
      const r = (1.1 + rnd() * 0.7) * size;
      const at: [number, number, number] = [tip[0] - crownAt.x + (rnd() - 0.5) * 1.6 * size, tip[1] - crownAt.y + 0.3 + rnd() * 0.6, tip[2] - crownAt.z + (rnd() - 0.5) * 1.6 * size];
      leaves.add(new THREE.IcosahedronGeometry(r, 1), k === 0 ? PALETTE.leaf : PALETTE.leafLight, at, [rnd() * 3, rnd() * 3, 0], [1, 0.5, 1]);
      if (rnd() < 0.75) leaves.add(new THREE.IcosahedronGeometry(r * 0.5, 0), PALETTE.blossom, [at[0] + (rnd() - 0.5) * r, at[1] + r * 0.36, at[2] + (rnd() - 0.5) * r], [rnd() * 3, rnd() * 3, 0], [1, 0.4, 1]);
    }
  }
  leaves.add(new THREE.IcosahedronGeometry(1.9 * size, 1), PALETTE.leaf, [0, 0.4, 0], [0, 0, 0], [1.2, 0.5, 1.2]);
  const crown = leaves.build();
  crown.position.copy(crownAt);
  const phase = rnd() * 6;
  return {
    crown,
    update(time) {
      crown.rotation.z = Math.sin(time * 0.7 + phase) * 0.018;
      crown.rotation.x = Math.sin(time * 0.53 + phase * 2) * 0.014;
    },
  };
}
