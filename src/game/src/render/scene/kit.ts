import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { toon } from "../look";

/**
 * Collects many plain-coloured shapes and turns them into one mesh. Every shape carries its colour on its corners,
 * so a whole building, its shutters and its roof are drawn in a single call however many pieces they are made of.
 */
export interface Kit {
  /** Adds a shape; the geometry is consumed. `at` places it, `turn` is a rotation in radians about x, y, z. */
  add: (geometry: THREE.BufferGeometry, color: number, at?: [number, number, number], turn?: [number, number, number], scale?: [number, number, number]) => void;
  /** A box standing on `y`: `x`, `z` are its centre on the ground. */
  box: (w: number, h: number, d: number, color: number, x: number, y: number, z: number, ry?: number) => void;
  /** An upright cylinder standing on `y`. */
  post: (r: number, h: number, color: number, x: number, y: number, z: number, sides?: number) => void;
  /** A rod of radius `r` between two points. */
  rod: (r: number, color: number, a: [number, number, number], b: [number, number, number], sides?: number) => void;
  /** With `material`, the mesh wears that one (it must use vertex colours) and the caller looks after it; otherwise it gets its own. */
  build: (opts?: { castShadow?: boolean; receiveShadow?: boolean; material?: THREE.Material }) => THREE.Mesh;
}

const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const p = new THREE.Vector3();
const s = new THREE.Vector3();
const c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

export function createKit(): Kit {
  const parts: THREE.BufferGeometry[] = [];
  const add: Kit["add"] = (geometry, color, at = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1]) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    m.compose(p.set(...at), q.setFromEuler(e.set(...turn)), s.set(...scale));
    g.applyMatrix4(m);
    const count = g.attributes.position!.count;
    const colors = new Float32Array(count * 3);
    c.set(color);
    for (let i = 0; i < count; i += 1) {
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.deleteAttribute("uv");
    parts.push(g);
  };
  return {
    add,
    box: (w, h, d, color, x, y, z, ry = 0) => add(new THREE.BoxGeometry(w, h, d), color, [x, y + h / 2, z], [0, ry, 0]),
    post: (r, h, color, x, y, z, sides = 10) => add(new THREE.CylinderGeometry(r, r, h, sides), color, [x, y + h / 2, z]),
    rod(r, color, a, b, sides = 6) {
      const from = new THREE.Vector3(...a);
      const to = new THREE.Vector3(...b);
      const g = new THREE.CylinderGeometry(r, r, from.distanceTo(to), sides);
      g.applyQuaternion(q.setFromUnitVectors(UP, to.clone().sub(from).normalize()));
      add(g, color, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
    },
    build({ castShadow = false, receiveShadow = false, material } = {}) {
      const merged = mergeGeometries(parts) ?? new THREE.BufferGeometry();
      for (const g of parts) g.dispose();
      parts.length = 0;
      let skin = material;
      if (!skin) {
        const own = toon(0xffffff);
        own.vertexColors = true;
        skin = own;
      }
      const mesh = new THREE.Mesh(merged, skin);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      return mesh;
    },
  };
}
