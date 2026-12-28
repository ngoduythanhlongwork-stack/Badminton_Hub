import * as THREE from "three";
import type { End } from "../../sim/court";
import type { Reaction } from "../../sim/reaction";
import type { Venue } from "../../venue";
import { hex, paint, PALETTE } from "../look";
import { buildArena } from "./arena";
import { buildCrowd } from "./crowd";
import { createKit } from "./kit";
import { buildSchool } from "./school";
import { buildTree } from "./tree";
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
export const TREES: Array<{ x: number; z: number; size: number; seed: number }> = [
  { x: -10.2, z: -8.4, size: 1.15, seed: 3 },
  { x: 11.4, z: 7.6, size: 1.0, seed: 8 },
  { x: -12.4, z: 10.2, size: 0.9, seed: 15 },
  { x: 12.6, z: -6.5, size: 0.85, seed: 21 },
];

/** Builds the place the match is played in into `scene`. */
export function buildStage(scene: THREE.Scene, anisotropy: number, venue: Venue = "yard"): Stage {
  return venue === "arena" ? buildArena(scene, anisotropy) : buildSchoolyard(scene, anisotropy);
}

/** The schoolyard: sky, light, ground, court, school block, trees, furniture and pupils. */
function buildSchoolyard(scene: THREE.Scene, anisotropy: number): Stage {
  const root = new THREE.Group();
  scene.add(root);

  // Late-afternoon sky: blue overhead, warm and pale towards the rooftops.
  const sky = paint(4, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#8ec5e6");
    g.addColorStop(0.45, hex(PALETTE.sky));
    g.addColorStop(0.8, hex(PALETTE.skyLow));
    g.addColorStop(1, hex(PALETTE.skyLow));
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
  scene.background = sky;
  scene.fog = new THREE.Fog(PALETTE.skyLow, 46, 120);

  const fill = new THREE.HemisphereLight(0xfff4dc, 0x9c8f78, 1.15);
  const sun = new THREE.DirectionalLight(0xffe3b3, 2.1);
  sun.position.set(-10, 15, 8);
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
  root.add(fill, sun, sun.target);

  const kit = createKit();
  const yard = buildYard(kit, TREES.map((t) => ({ x: t.x + 1.4, z: t.z - 1.0, r: CROWN_RADIUS * t.size })), anisotropy);
  const school = buildSchool(kit);
  const trees = TREES.map((t) => buildTree(kit, t.x, t.z, t.seed, t.size));
  const solid = kit.build({ castShadow: true, receiveShadow: true });
  const crowd = buildCrowd(school.seats);
  root.add(yard.group, school.group, solid, crowd.group, ...trees.map((t) => t.crown));

  return {
    chalk: school.chalk,
    react: (r) => crowd.react(r),
    update(time, shuttle, still, tension) {
      school.update(time, still);
      crowd.update(time, shuttle, still, tension);
      if (!still) for (const t of trees) t.update(time);
    },
    setShadows(on) {
      sun.castShadow = on;
    },
    dispose() {
      yard.dispose();
      school.dispose();
      crowd.dispose();
      for (const t of trees) {
        t.crown.geometry.dispose();
        (t.crown.material as THREE.Material).dispose();
      }
      solid.geometry.dispose();
      (solid.material as THREE.Material).dispose();
      sky.dispose();
      // The light owns its shadow map.
      sun.dispose();
      scene.background = null;
      scene.fog = null;
      root.removeFromParent();
    },
  };
}
