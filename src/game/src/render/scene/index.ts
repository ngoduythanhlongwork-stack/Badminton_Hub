import * as THREE from "three";
import type { End } from "../../sim/court";
import type { Reaction } from "../../sim/reaction";
import type { Venue } from "../../venue";
import { buildArena } from "./arena";
import { buildCrowd } from "./crowd";
import { createKit } from "./kit";
import { HAZE, SUN } from "./light";
import { buildPetals } from "./petals";
import { buildSchool } from "./school";
import { createShade } from "./shade";
import { buildSky } from "./sky";
import { buildGrove, type TreeSpot } from "./tree";
import { buildYard } from "./yard";

export interface Stage {
  /** Shows the score beside the court: in chalk in the yard, in lights in the hall. */
  chalk: (a: number, b: number) => void;
  /** A point was won by the player standing at `end`: those watching take it each in their own way. */
  react: (r: Reaction, end: End) => void;
  /**
   * `time` is wall-clock seconds, so the yard lives on while the match is paused. `still` stops all idle motion.
   * `tension` is 0 to 1: how far into a long rally the match is. Given the camera, a stage may leave out what the
   * picture does not show.
   */
  update: (time: number, shuttle: { x: number; z: number }, still: boolean, tension: number, camera?: THREE.Camera) => void;
  /** Turns the sun's shadows on or off; off is the fallback for a slow device. */
  setShadows: (on: boolean) => void;
  dispose: () => void;
}

/** The flame trees. A crown is about `CROWN_RADIUS * size` metres across its half-width. */
export const CROWN_RADIUS = 4.2;
/**
 * Three stand on the side the sun comes from, so their shade lies across the benches and the ground in front of
 * the school and stops short of the court; two stand against the far wall.
 */
export const TREES: TreeSpot[] = [
  { x: -11.5, z: -8.6, size: 1.1, seed: 3 },
  { x: -13.2, z: 1.6, size: 0.95, seed: 15 },
  { x: -14.4, z: 12.6, size: 0.9, seed: 27 },
  { x: 12.2, z: 8.2, size: 1.0, seed: 8 },
  { x: 13.0, z: -7.5, size: 0.9, seed: 21 },
];

/** Builds the place the match is played in into `scene`. */
export function buildStage(scene: THREE.Scene, anisotropy: number, venue: Venue = "yard"): Stage {
  return venue === "arena" ? buildArena(scene, anisotropy) : buildSchoolyard(scene, anisotropy);
}

/** The schoolyard: sky, light, ground, court, school block, trees, furniture and pupils. */
function buildSchoolyard(scene: THREE.Scene, anisotropy: number): Stage {
  const root = new THREE.Group();
  scene.add(root);

  // Late afternoon: the dome carries the sky, and distance fades into the same warm haze it ends in.
  const sky = buildSky();
  scene.background = new THREE.Color(HAZE);
  scene.fog = new THREE.Fog(HAZE, 26, 135);

  // A warm low sun, and blue from the sky in whatever it does not reach.
  const fill = new THREE.HemisphereLight(0xdde6ff, 0xc9a67c, 1.28);
  const sun = new THREE.DirectionalLight(0xffd9a2, 2.05);
  // The lights are on every layer. The glow is drawn with the camera looking at one layer only, and a light the
  // camera does not see is a change of lighting to three: every lit material would be set up again each frame.
  fill.layers.enableAll();
  sun.layers.enableAll();
  sun.position.copy(SUN).multiplyScalar(1.6);
  // Only the players and the pupils throw a shadow that is worked out: everything that stands still has its
  // shadow painted on the ground. So the map need only reach from bench to bench.
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const cam = sun.shadow.camera;
  cam.left = -11;
  cam.right = 11;
  cam.top = 12;
  cam.bottom = -12;
  cam.near = 1;
  cam.far = 50;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  // Not quite black: the sky fills them in.
  sun.shadow.intensity = 0.82;
  root.add(fill, sun, sun.target);

  const kit = createKit();
  const shade = createShade();
  const grove = buildGrove(kit, shade, TREES, CROWN_RADIUS);
  const school = buildSchool(kit, shade);
  const yard = buildYard(kit, shade, TREES, CROWN_RADIUS, anisotropy);
  const solid = kit.build();
  const crowd = buildCrowd(school.seats, shade.under);
  const petals = buildPetals(TREES);
  root.add(sky.group, yard.group, school.group, solid, crowd.group, grove.crowns, petals.mesh);

  return {
    chalk: school.chalk,
    react: (r) => crowd.react(r),
    update(time, shuttle, still, tension) {
      school.update(time, still);
      crowd.update(time, shuttle, still, tension);
      petals.update(time, still);
      if (!still) grove.update(time);
    },
    setShadows(on) {
      sun.castShadow = on;
    },
    dispose() {
      sky.dispose();
      yard.dispose();
      school.dispose();
      crowd.dispose();
      grove.dispose();
      petals.dispose();
      solid.geometry.dispose();
      (solid.material as THREE.Material).dispose();
      // The light owns its shadow map.
      sun.dispose();
      scene.background = null;
      scene.fog = null;
      root.removeFromParent();
    },
  };
}
