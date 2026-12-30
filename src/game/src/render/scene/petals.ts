import * as THREE from "three";
import { seeded } from "../look";
import { CROWN_FOOT, type TreeSpot } from "./tree";

export interface Petals {
  mesh: THREE.Mesh;
  /** `time` in seconds; with `still` the petals are put away, since they are nothing but motion. */
  update: (time: number, still: boolean) => void;
  dispose: () => void;
}

/**
 * Red petals coming down from the flame trees and drifting across the yard on the wind. All of them are one
 * shape drawn many times, and the falling is worked out on the graphics card from the clock alone.
 */
export function buildPetals(trees: TreeSpot[], count = 54): Petals {
  const rnd = seeded(61);
  const geometry = new THREE.InstancedBufferGeometry();
  // One petal: a small kite, a little cupped.
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-0.05, 0, 0, 0, 0.012, 0.032, 0.05, 0, 0, 0, 0.012, -0.032]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const start = new Float32Array(count * 4);
  const move = new Float32Array(count * 3);
  const tint = new Float32Array(count * 3);
  const color = new THREE.Color();
  for (let i = 0; i < count; i += 1) {
    const tree = trees[i % trees.length]!;
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd()) * tree.size * 3.6;
    // Where it lets go, how high, and how far into its fall it is when the clock starts.
    start.set([tree.x + Math.cos(a) * d, CROWN_FOOT * tree.size + rnd() * 1.4, tree.z + Math.sin(a) * d, rnd()], i * 4);
    // Falls a second, how far it wanders from its line, how fast it turns over.
    move.set([5 + rnd() * 4, 0.25 + rnd() * 0.5, 2.2 + rnd() * 2.6], i * 3);
    color.set(rnd() < 0.3 ? 0xff7a42 : 0xe8472c);
    tint.set([color.r, color.g, color.b], i * 3);
  }
  geometry.setAttribute("petalStart", new THREE.InstancedBufferAttribute(start, 4));
  geometry.setAttribute("petalMove", new THREE.InstancedBufferAttribute(move, 3));
  geometry.setAttribute("color", new THREE.InstancedBufferAttribute(tint, 3));
  geometry.instanceCount = count;

  const clock = { value: 0 };
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.petalClock = clock;
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "uniform float petalClock;\nattribute vec4 petalStart;\nattribute vec3 petalMove;\nvoid main() {")
      .replace(
        "#include <begin_vertex>",
        `float fallen = fract( petalStart.w + petalClock / petalMove.x );
	float turn = petalClock * petalMove.z + petalStart.w * 40.0;
	vec3 petal = position * smoothstep( 0.0, 0.04, fallen ) * ( 1.0 - smoothstep( 0.96, 1.0, fallen ) );
	float c1 = cos( turn ); float s1 = sin( turn );
	petal = vec3( petal.x, petal.y * c1 - petal.z * s1, petal.y * s1 + petal.z * c1 );
	float c2 = cos( turn * 0.61 ); float s2 = sin( turn * 0.61 );
	petal = vec3( petal.x * c2 + petal.z * s2, petal.y, petal.z * c2 - petal.x * s2 );
	vec3 transformed = petal + vec3(
		petalStart.x + 5.0 * fallen + sin( turn * 0.31 ) * petalMove.y,
		petalStart.y * ( 1.0 - fallen ) + 0.03,
		petalStart.z - 2.2 * fallen + cos( turn * 0.23 ) * petalMove.y );`,
      );
  };
  material.customProgramCacheKey = () => "petals";
  const mesh = new THREE.Mesh(geometry, material);
  // They are wherever the clock puts them, which the shape's own bounds know nothing of.
  mesh.frustumCulled = false;
  return {
    mesh,
    update(time, still) {
      mesh.visible = !still;
      clock.value = time % 3600;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
