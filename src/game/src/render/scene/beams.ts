import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Kit } from "./kit";

/** The frame of lamps hung over the court: how far out from the middle its sides are, and how high it hangs. */
export const RIG = { x: 5.4, z: 9, y: 10.6 } as const;
const STEEL = 0x2b3442;
const HOUSING = 0x151b25;

export interface Rig {
  /** The light in the air under the lamps. */
  beams: THREE.Mesh;
  update: (time: number, still: boolean) => void;
  dispose: () => void;
}

/** A length of lighting truss between two points at the same height: four chords and the bracing between them. */
function truss(kit: Kit, a: THREE.Vector3, b: THREE.Vector3, size: number): void {
  const along = b.clone().sub(a);
  const length = along.length();
  along.normalize();
  const across = new THREE.Vector3(-along.z, 0, along.x).multiplyScalar(size / 2);
  const corner = (at: THREE.Vector3, side: number, up: number): [number, number, number] => [at.x + across.x * side, at.y + (up * size) / 2, at.z + across.z * side];
  for (const side of [-1, 1]) for (const up of [-1, 1]) kit.rod(0.035, STEEL, corner(a, side, up), corner(b, side, up), 4);
  // Bracing on the two faces that are seen from the floor: underneath, and the side towards the court.
  const bays = Math.round(length / (size * 1.6));
  for (let i = 0; i < bays; i += 1) {
    const from = a.clone().addScaledVector(along, (length * i) / bays);
    const to = a.clone().addScaledVector(along, (length * (i + 1)) / bays);
    const flip = i % 2 === 0 ? 1 : -1;
    kit.rod(0.022, STEEL, corner(from, -flip, -1), corner(to, flip, -1), 4);
    kit.rod(0.022, STEEL, corner(from, -1, -flip), corner(to, -1, flip), 4);
    kit.rod(0.022, STEEL, corner(from, 1, -flip), corner(to, 1, flip), 4);
  }
}

const BEAM_VERTEX = /* glsl */ `
  varying vec3 vWorld;
  varying vec3 vFacing;
  varying float vDown;
  void main() {
    vec4 world = modelMatrix * vec4( position, 1.0 );
    vWorld = world.xyz;
    vFacing = mat3( modelMatrix ) * normal;
    vDown = uv.y;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;

/**
 * Light in the haze under a lamp: brightest by the lamp, gone before the floor so the court is not washed out, and
 * fading where the cone is seen edge-on, which is what makes a hollow shape read as a body of lit air.
 */
const BEAM_FRAGMENT = /* glsl */ `
  uniform vec3 tint;
  uniform float drift;
  varying vec3 vWorld;
  varying vec3 vFacing;
  varying float vDown;
  void main() {
    float square = abs( dot( normalize( vFacing ), normalize( cameraPosition - vWorld ) ) );
    float fall = pow( vDown, 1.4 ) * smoothstep( 0.0, 0.22, vDown );
    float air = 0.86 + 0.14 * sin( vWorld.y * 1.3 + vWorld.z * 0.5 + drift );
    gl_FragColor = vec4( tint * ( square * square * fall * air ), 1.0 );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/**
 * The lamps over the court. The truss and the lamp housings go into `far` (too high to throw a shadow worth
 * drawing), the lit faces of the lamps into `glow`. `roof` is the height the frame hangs from.
 */
export function buildRig(far: Kit, glow: Kit, roof: number): Rig {
  const y = RIG.y;
  const corners = [
    new THREE.Vector3(-RIG.x, y, -RIG.z),
    new THREE.Vector3(RIG.x, y, -RIG.z),
    new THREE.Vector3(RIG.x, y, RIG.z),
    new THREE.Vector3(-RIG.x, y, RIG.z),
  ];
  corners.forEach((c, i) => {
    truss(far, c, corners[(i + 1) % 4]!, 0.5);
    far.rod(0.04, STEEL, [c.x, y, c.z], [c.x, roof, c.z], 4);
  });
  for (const s of [-1, 1]) far.rod(0.04, STEEL, [s * RIG.x, y, 0], [s * RIG.x, roof, 0], 4);

  // Lamp heads under the frame, tipped in towards the court: a row down each side and a few across each end.
  const TIP = 0.5;
  const lamp = (x: number, z: number, turn: [number, number, number], face: [number, number, number]) => {
    far.add(new THREE.BoxGeometry(0.62, 0.3, 0.62), HOUSING, [x, y - 0.5, z], turn);
    glow.add(new THREE.BoxGeometry(0.5, 0.04, 0.5), 0xfff6e0, [x + face[0] * 0.16, y - 0.5 + face[1] * 0.16, z + face[2] * 0.16], turn);
  };
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i += 1) lamp(s * RIG.x, -7.5 + i * 2.5, [0, 0, -s * TIP], [-s * Math.sin(TIP), -Math.cos(TIP), 0]);
    for (let i = -1; i <= 1; i += 1) lamp(i * 2.7, s * RIG.z, [s * TIP, 0, 0], [0, -Math.cos(TIP), -s * Math.sin(TIP)]);
  }

  // The light itself: one cone to each pair of lamps, all of them one mesh.
  const up = new THREE.Vector3(0, 1, 0);
  const turn = new THREE.Quaternion();
  const cones: THREE.BufferGeometry[] = [];
  const cone = (top: THREE.Vector3, foot: THREE.Vector3) => {
    const axis = top.clone().sub(foot);
    const g = new THREE.CylinderGeometry(0.5, 3.3, axis.length(), 20, 1, true);
    g.applyQuaternion(turn.setFromUnitVectors(up, axis.clone().normalize()));
    cones.push(g.translate((top.x + foot.x) / 2, (top.y + foot.y) / 2, (top.z + foot.z) / 2));
  };
  for (const s of [-1, 1]) {
    for (const z of [-5, 5]) cone(new THREE.Vector3(s * RIG.x, y - 0.7, z), new THREE.Vector3(s * 1.2, 0, z * 0.8));
    // From the far end these come towards the camera, behind whoever plays there.
    for (const x of [-2.7, 2.7]) cone(new THREE.Vector3(x, y - 0.7, s * RIG.z), new THREE.Vector3(x * 0.5, 0, s * 3.6));
  }
  const geometry = mergeGeometries(cones) ?? new THREE.BufferGeometry();
  for (const g of cones) g.dispose();
  const material = new THREE.ShaderMaterial({
    uniforms: { tint: { value: new THREE.Color(0xdfeaff).multiplyScalar(0.07) }, drift: { value: 0 } },
    vertexShader: BEAM_VERTEX,
    fragmentShader: BEAM_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const beams = new THREE.Mesh(geometry, material);
  // After the net and the rings on the floor, so that it lies over them as air does.
  beams.renderOrder = 3;

  return {
    beams,
    update(time, still) {
      // The dust in the light drifts, slowly; not at all for a visitor who asked for less motion.
      material.uniforms.drift!.value = still ? 0 : (time * 0.3) % (Math.PI * 2);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
