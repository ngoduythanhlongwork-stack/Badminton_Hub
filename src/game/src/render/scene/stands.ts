import * as THREE from "three";
import type { Side } from "../../sim/court";
import type { Reaction } from "../../sim/reaction";
import { seeded, toon } from "../look";
import { cheerSeconds, swell } from "./crowd";
import { createKit, type Kit } from "./kit";

/**
 * One bank of seats. `front` is the middle of its first row on the floor plan, `out` the way the rows climb away
 * from the court, `halfLength` half its length along the court.
 */
export interface Bank {
  front: { x: number; z: number };
  out: { x: number; z: number };
  halfLength: number;
  rows: number;
}

/** A tier: how deep a row is, how much higher than the one in front, and how high the first row's floor is. */
export const TIER = { depth: 0.85, rise: 0.48, first: 1.15, seat: 0.56 } as const;
/** Every so many seats there is a stairway instead. */
const AISLE_EVERY = 14;
/** The share of seats that are taken. */
const FULL = 0.93;

const SHIRTS = [0x8f3b3b, 0x355a8c, 0x3f7a57, 0x8a6a2f, 0x6b4a86, 0x9a9a9a, 0x2d3440, 0xb5653a, 0x3e8c93, 0xc7c2b4];
/** A few in the game's own yellow, so the stands are not all one grey. */
const BRIGHT = 0xf2c230;
const SKIN = [0xe9b98a, 0xd9a273, 0xe3ad80, 0xc98f62];

/** How a spectator cheers: on their feet with both arms up, clapping, or waving. */
type Style = 0 | 1 | 2;
/** Arms on the lap, clapping in front, and straight up, as a turn of the arms about the shoulders. */
const ARMS_REST = -0.3;
const ARMS_CLAP = -1.65;
const ARMS_UP = -2.8;
/** Height of the shoulders over the row's floor. */
const SHOULDER = 0.93;
/** Seconds after a point by which the last spectator has sat down again, whatever the point was. */
const SETTLED = 7.5;

interface Fan {
  x: number;
  y: number;
  z: number;
  turn: number;
  size: number;
  backs: Side;
  style: Style;
  delay: number;
  pace: number;
}

export interface Stands {
  group: THREE.Group;
  /** Everybody in the hall, for counting. */
  fans: ReadonlyArray<Readonly<Fan>>;
  /** Where a fan's arms are now, as a turn about the shoulders, and how far off the seat they are. For tests. */
  pose: (index: number) => { arms: number; lift: number };
  react: (r: Reaction) => void;
  /** With a camera, a bank that is nowhere in its picture is left out of the drawing. */
  update: (time: number, still: boolean, camera?: THREE.Camera) => void;
  dispose: () => void;
}

/** 0 to 1 and back; held at the middle for a visitor who asked for less motion. */
const beat = (still: boolean, angle: number): number => (still ? 0.5 : 0.5 + 0.5 * Math.sin(angle));
/** How far over the row's floor a spectator on their feet with their arms up reaches, and how far to either side. */
const REACH = { up: 2.2, out: 0.5 } as const;

/** The shapes of one spectator, each made once and drawn many times. White takes the colour given to each copy. */
function shape(build: (k: Kit) => void): THREE.BufferGeometry {
  const k = createKit();
  build(k);
  const mesh = k.build();
  (mesh.material as THREE.Material).dispose();
  return mesh.geometry;
}

/**
 * The people in the stands: a few hundred to a bank, each a body, a head and a pair of arms, drawn as three meshes
 * per bank however many they are. Half back each player. Seen from the court they are a few pixels high, so they
 * have no faces and no legs: the row in front hides those.
 */
export function buildStands(banks: Bank[], seed = 97): Stands {
  const group = new THREE.Group();
  const rnd = seeded(seed);
  const torsoGeo = shape((k) => {
    // Six sides and a lid: at this distance shoulders are a flat top.
    k.add(new THREE.CylinderGeometry(0.13, 0.17, 0.54, 6), 0xffffff, [0, 0.72, 0], [0, 0, 0], [1, 1, 0.72]);
  });
  const headGeo = shape((k) => {
    k.add(new THREE.SphereGeometry(0.105, 6, 3), 0xffffff, [0, 1.13, 0]);
    // Hair: dark whatever the skin it is multiplied with.
    k.add(new THREE.SphereGeometry(0.113, 6, 2, 0, Math.PI * 2, 0, Math.PI * 0.5), 0x2a2420, [0, 1.14, -0.012], [-0.3, 0, 0]);
  });
  // Hinged at the shoulders: the origin of this shape is the line between them.
  const armsGeo = shape((k) => {
    for (const s of [-1, 1]) k.box(0.07, 0.42, 0.07, 0xffffff, s * 0.2, -0.42, 0);
  });
  const material = toon(0xffffff);
  material.vertexColors = true;

  const fans: Fan[] = [];
  const body = new THREE.Object3D();
  const parts: Array<{ from: number; count: number; box: THREE.Box3; torso: THREE.InstancedMesh; head: THREE.InstancedMesh; arms: THREE.InstancedMesh }> = [];
  const color = new THREE.Color();

  for (const bank of banks) {
    const along = { x: -bank.out.z, z: bank.out.x };
    const turn = Math.atan2(-bank.out.x, -bank.out.z);
    const from = fans.length;
    const seats = Math.floor((bank.halfLength * 2) / TIER.seat);
    const tints: Array<{ shirt: number; skin: number }> = [];
    for (let row = 0; row < bank.rows; row += 1) {
      for (let seat = 0; seat < seats; seat += 1) {
        // The draws are made for every seat, taken or not, so adding a row does not reshuffle the others.
        const taken = rnd() < FULL;
        const shirt = rnd() < 0.1 ? BRIGHT : SHIRTS[Math.floor(rnd() * SHIRTS.length)]!;
        const skin = SKIN[Math.floor(rnd() * SKIN.length)]!;
        const size = 0.9 + rnd() * 0.18;
        const backs: Side = rnd() < 0.5 ? "A" : "B";
        const style = Math.floor(rnd() * 3) as Style;
        const delay = 0.05 + rnd() * 0.55;
        const pace = 4 + rnd() * 1.6;
        if (!taken || seat % AISLE_EVERY === AISLE_EVERY - 1) continue;
        const back = row * TIER.depth + 0.5;
        const side = -bank.halfLength + (seat + 0.5) * TIER.seat;
        fans.push({
          x: bank.front.x + bank.out.x * back + along.x * side,
          y: TIER.first + row * TIER.rise,
          z: bank.front.z + bank.out.z * back + along.z * side,
          turn,
          size,
          backs,
          style,
          delay,
          pace,
        });
        tints.push({ shirt, skin });
      }
    }
    const count = fans.length - from;
    const torso = new THREE.InstancedMesh(torsoGeo, material, count);
    const head = new THREE.InstancedMesh(headGeo, material, count);
    const arms = new THREE.InstancedMesh(armsGeo, material, count);
    tints.forEach((t, i) => {
      // The stands are out of the lights: every colour is taken down, so the court stays the brightest thing.
      torso.setColorAt(i, color.set(t.shirt).multiplyScalar(0.62));
      arms.setColorAt(i, color.set(t.shirt).multiplyScalar(0.7));
      head.setColorAt(i, color.set(t.skin).multiplyScalar(0.7));
    });
    const box = new THREE.Box3();
    for (let i = from; i < fans.length; i += 1) box.expandByPoint(body.position.set(fans[i]!.x, fans[i]!.y, fans[i]!.z));
    box.min.x -= REACH.out;
    box.min.z -= REACH.out;
    box.max.x += REACH.out;
    box.max.z += REACH.out;
    box.max.y += REACH.up;
    for (const mesh of [torso, head, arms]) {
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // Three would test one sphere round the whole bank, and the camera stands inside the sphere of the bank behind
      // it. The bank's box is tested against the picture in `update` instead.
      mesh.frustumCulled = false;
      group.add(mesh);
    }
    parts.push({ from, count, box, torso, head, arms });
  }

  const poses = fans.map(() => ({ arms: ARMS_REST, lift: 0 }));
  const picture = new THREE.Frustum();
  const seen = new THREE.Matrix4();
  const hinge = new THREE.Matrix4();
  const arm = new THREE.Matrix4();
  let reaction: { r: Reaction; at: number } | null = null;
  let clock = 0;
  /** Nothing has moved since the last drawing, so the next one can be skipped. */
  let atRest = false;

  const place = (time: number, still: boolean) => {
    for (const part of parts) {
      for (let i = 0; i < part.count; i += 1) {
        const f = fans[part.from + i]!;
        const p = poses[part.from + i]!;
        let arms = ARMS_REST;
        let lift = 0;
        if (reaction) {
          const r = reaction.r;
          const t = time - reaction.at - f.delay;
          /** This spectator's own time, for whatever they do over and over. */
          const own = t * f.pace;
          if (r.to === f.backs) {
            const up = swell(t, cheerSeconds(r) + 0.6, 0.2, 0.45);
            // A small point is clapped. From a good one upwards people leave their seats.
            const style: Style = r.final ? (f.style === 1 ? 0 : f.style) : r.heat < 0.4 ? 1 : f.style;
            if (style === 0) {
              arms = ARMS_REST + (ARMS_UP - ARMS_REST) * up;
              lift = up * (0.22 + (still ? 0 : Math.abs(beat(still, own) * 2 - 1) * (0.06 + 0.1 * r.heat)));
            } else if (style === 2) {
              arms = ARMS_REST + (ARMS_UP + 0.35 * beat(still, own * 1.6) - ARMS_REST) * up;
              lift = up * 0.22;
            } else {
              arms = ARMS_REST + (ARMS_CLAP - 0.3 * beat(still, own * 5) - ARMS_REST) * up;
            }
          } else if (r.final || (r.kind === "winner" && r.heat >= 0.6)) {
            // The other half of the hall gives a rally like that its due.
            const up = swell(t - 0.5, r.final ? 3.4 : 1.8, 0.25, 0.4);
            arms = ARMS_REST + (ARMS_CLAP - 0.3 * beat(still, own * 4.5) - ARMS_REST) * up;
          }
        }
        p.arms = arms;
        p.lift = lift;
        body.position.set(f.x, f.y + lift, f.z);
        body.rotation.set(0, f.turn, 0);
        body.scale.setScalar(f.size);
        body.updateMatrix();
        part.torso.setMatrixAt(i, body.matrix);
        part.head.setMatrixAt(i, body.matrix);
        hinge.makeRotationX(arms).setPosition(0, SHOULDER, 0);
        part.arms.setMatrixAt(i, arm.multiplyMatrices(body.matrix, hinge));
      }
      for (const mesh of [part.torso, part.head, part.arms]) mesh.instanceMatrix.needsUpdate = true;
    }
  };
  place(0, true);
  atRest = true;

  return {
    group,
    fans,
    pose: (index) => ({ ...poses[index]! }),
    react(r) {
      reaction = { r, at: clock };
      atRest = false;
    },
    update(time, still, camera) {
      clock = time;
      if (camera) {
        // The bank behind the camera is a third of the hall, and on a tall screen none of them may be in the picture.
        picture.setFromProjectionMatrix(seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
        for (const part of parts) {
          const shown = picture.intersectsBox(part.box);
          for (const mesh of [part.torso, part.head, part.arms]) mesh.visible = shown;
        }
      }
      if (atRest) return;
      place(time, still);
      if (!reaction || time - reaction.at > SETTLED) {
        reaction = null;
        atRest = true;
      }
    },
    dispose() {
      for (const part of parts) for (const mesh of [part.torso, part.head, part.arms]) mesh.dispose();
      for (const g of [torsoGeo, headGeo, armsGeo]) g.dispose();
      material.dispose();
    },
  };
}
