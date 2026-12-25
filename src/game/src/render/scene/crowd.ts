import * as THREE from "three";
import type { Side } from "../../sim/court";
import type { Reaction } from "../../sim/reaction";
import { PALETTE, seeded } from "../look";
import { createKit } from "./kit";

/** How a pupil cheers: jumping with both arms up, clapping, waving, or punching the air. */
type Style = "jump" | "clap" | "wave" | "pump";
const STYLES: Style[] = ["jump", "clap", "wave", "pump"];

interface Pupil {
  group: THREE.Group;
  head: THREE.Mesh;
  arms: THREE.Mesh;
  backs: Side;
  seated: boolean;
  phase: number;
  /** The way the pupil faces, as a turn about y. */
  turn: number;
  baseY: number;
  style: Style;
  /** Seconds this pupil takes to take a point in. */
  delay: number;
  /** How fast this pupil bounces, claps and waves, in radians a second. */
  pace: number;
}

export interface Crowd {
  group: THREE.Group;
  /** A point was won: those backing the winner cheer, each in their own way, and the others hold their heads. */
  react: (r: Reaction) => void;
  /** `time` runs always; `shuttle` is where heads turn; `tension` is 0 to 1 and grows with a long rally. */
  update: (time: number, shuttle: { x: number; z: number }, still: boolean, tension: number) => void;
  dispose: () => void;
}

const SKIN = [0xe9b98a, 0xd9a273, 0xe3ad80];
/** Arms straight up, as a turn of the arms about the shoulders. */
const ARMS_UP = -2.7;
/** Hands in front of the face, for clapping: lower, and from across the court the arms cannot be told from the shirt. */
const ARMS_FRONT = -1.75;
/** Seconds the losing bench holds its head, and how long it claps afterwards when the rally deserved it. */
const DISMAY = 1.2;
const SPORTING = 1.3;

export const ease = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
/** Up from 0 to 1, held, and back down, over `seconds`. */
export const swell = (t: number, seconds: number, rise = 0.18, fall = 0.3): number =>
  t <= 0 || t >= seconds ? 0 : Math.min(ease(t / rise), ease((seconds - t) / fall));
/** How long the winner's backers keep it up. */
export const cheerSeconds = (r: Reaction): number => (r.final ? 4.6 : 1 + 1.8 * r.heat);

/**
 * Pupils in uniform watching the match: white shirt, blue trousers, red scarf. Each is three meshes (body, head,
 * arms) so the head can follow the shuttle and the arms can go up.
 */
export function buildCrowd(seats: Array<{ x: number; z: number; turn: number }>): Crowd {
  const group = new THREE.Group();
  const rnd = seeded(41);
  const pupils: Pupil[] = [];
  const owned: THREE.Mesh[] = [];

  const make = (x: number, z: number, turn: number, seated: boolean) => {
    // Half for each player, turn and turn about, so every point has both a cheer and a groan.
    const backs: Side = pupils.length % 2 === 0 ? "A" : "B";
    const skin = SKIN[Math.floor(rnd() * SKIN.length)]!;
    const girl = rnd() < 0.5;
    const body = createKit();
    const hip = seated ? 0.5 : 0.62;
    if (seated) {
      // Thighs along the bench, shins down to the ground.
      for (const s of [-0.09, 0.09]) {
        body.rod(0.065, PALETTE.uniformTrousers, [s, hip, 0], [s, hip, 0.36]);
        body.rod(0.055, PALETTE.uniformTrousers, [s, hip, 0.36], [s, 0.08, 0.4]);
        body.box(0.1, 0.07, 0.2, 0x2a2622, s, 0, 0.44);
      }
    } else {
      for (const s of [-0.09, 0.09]) {
        body.rod(0.06, PALETTE.uniformTrousers, [s, hip, 0], [s * 1.2, 0.07, 0]);
        body.box(0.1, 0.07, 0.2, 0x2a2622, s * 1.2, 0, 0.04);
      }
    }
    body.add(new THREE.CylinderGeometry(0.13, 0.15, 0.44, 10), PALETTE.uniformShirt, [0, hip + 0.22, 0], [0, 0, 0], [1, 1, 0.7]);
    body.add(new THREE.SphereGeometry(0.135, 10, 6), PALETTE.uniformShirt, [0, hip + 0.42, 0], [0, 0, 0], [1, 0.5, 0.72]);
    // The scarf: a knot at the collar and two tails.
    body.add(new THREE.TorusGeometry(0.075, 0.022, 6, 12), PALETTE.scarf, [0, hip + 0.47, 0], [Math.PI / 2, 0, 0]);
    body.box(0.035, 0.14, 0.02, PALETTE.scarf, -0.02, hip + 0.3, 0.1, 0.2);
    body.box(0.035, 0.12, 0.02, PALETTE.scarf, 0.025, hip + 0.31, 0.1, -0.2);
    body.post(0.04, 0.08, skin, 0, hip + 0.46, 0, 8);
    const bodyMesh = body.build({ castShadow: true });

    const top = createKit();
    top.add(new THREE.SphereGeometry(0.115, 14, 10), skin);
    top.add(new THREE.SphereGeometry(0.122, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), 0x1c1512, [0, 0.005, -0.012], [-0.3, 0, 0]);
    if (girl) for (const s of [-1, 1]) top.add(new THREE.SphereGeometry(0.05, 8, 6), 0x1c1512, [s * 0.12, -0.06, -0.04], [0, 0, 0], [0.8, 1.5, 0.8]);
    for (const s of [-1, 1]) top.add(new THREE.SphereGeometry(0.015, 6, 4), 0x1b1512, [s * 0.04, 0, 0.108]);
    // Only the bodies throw a shadow: from the court the difference cannot be seen, and it is a draw call each.
    const head = top.build();
    head.position.y = hip + 0.63;
    head.rotation.order = "YXZ";

    // Both arms in one mesh hinged at the shoulders: down in the lap or at the sides, straight up for a cheer.
    const limbs = createKit();
    for (const s of [-1, 1]) {
      limbs.rod(0.04, PALETTE.uniformShirt, [s * 0.16, 0, 0], [s * 0.2, -0.14, 0.03]);
      limbs.rod(0.035, skin, [s * 0.2, -0.14, 0.03], [s * 0.17, -0.4, seated ? 0.2 : 0.06]);
    }
    const arms = limbs.build();
    arms.position.y = hip + 0.4;

    const g = new THREE.Group();
    g.add(bodyMesh, head, arms);
    const height = 0.86 + rnd() * 0.14;
    g.scale.setScalar(height);
    const baseY = seated ? 0.02 : 0;
    g.position.set(x, baseY, z);
    // Turned first, then leant: a lean is towards whatever the pupil is facing.
    g.rotation.order = "YXZ";
    g.rotation.y = turn;
    g.userData.backs = backs;
    group.add(g);
    owned.push(bodyMesh, head, arms);
    pupils.push({
      group: g,
      head,
      arms,
      backs,
      seated,
      phase: rnd() * 6,
      turn,
      baseY,
      style: STYLES[Math.floor(pupils.length / 2) % STYLES.length]!,
      delay: 0.08 + rnd() * 0.37,
      pace: 4.1 + rnd() * 1.3,
    });
  };

  // Two to a bench on the first benches, one on the others (a tube of shuttles has the rest of the fourth).
  seats.forEach((seat, i) => {
    const along = (offset: number): [number, number] => [seat.x + Math.cos(seat.turn) * offset, seat.z - Math.sin(seat.turn) * offset];
    const places = i < 2 ? [-0.42, 0.4] : i === 3 ? [0.4] : [0.1];
    for (const offset of places) {
      const [x, z] = along(offset);
      make(x, z, seat.turn, true);
    }
  });
  // The rest stand where they can see, on both sides and at both ends, turned towards the middle of the court.
  make(-7.6, 3.4, Math.PI / 2 - 0.3, false);
  make(-7.9, 4.3, Math.PI / 2 - 0.5, false);
  make(7.5, -2.2, -Math.PI / 2 - 0.3, false);
  for (const [x, z] of [
    [7.3, -1.1],
    [7.7, 1.7],
    [-7.4, -6.3],
    [7.5, -6.6],
    [-7.5, 5.7],
  ] as const) {
    make(x, z, Math.atan2(-x, -z) + (rnd() - 0.5) * 0.3, false);
  }

  let reaction: { r: Reaction; at: number } | null = null;
  let clock = 0;
  return {
    group,
    react(r) {
      reaction = { r, at: clock };
    },
    update(time, shuttle, still, tension) {
      clock = time;
      for (const p of pupils) {
        let armsX = 0;
        let armsZ = 0;
        let armsWide = 1;
        let hop = 0;
        // Leaning in to watch a rally that will not end.
        let lean = tension * 0.1;
        let nod = 0;
        if (reaction) {
          const r = reaction.r;
          const t = time - reaction.at - p.delay;
          /** 0 to 1 and back, in this pupil's own time. Held at the middle for a visitor who asked for less motion. */
          const beat = (rate: number): number => (still ? 0.5 : 0.5 + 0.5 * Math.sin(t * p.pace * rate));
          if (r.to === p.backs) {
            const up = swell(t, cheerSeconds(r));
            // Nobody claps politely when the match has just been won.
            const style = r.final && p.style === "clap" ? "jump" : p.style;
            if (style === "jump") {
              armsX = ARMS_UP * up;
              // On a bench it is a bounce on the seat, not a leap.
              hop = Math.abs(beat(1) * 2 - 1) * (0.08 + 0.12 * r.heat) * up * (p.seated ? 0.45 : 1);
            } else if (style === "wave") {
              armsX = -2.5 * up;
              armsZ = (beat(1.6) - 0.5) * 0.8 * up;
            } else if (style === "pump") {
              armsX = -(1.7 + 0.95 * beat(1.5)) * up;
              hop = Math.abs(beat(1.5) * 2 - 1) * 0.05 * up;
            } else {
              armsX = ARMS_FRONT * up;
              armsWide = 1 - up * (0.3 + 0.35 * beat(5.5));
            }
            lean *= 1 - up;
            nod = -0.12 * up;
          } else {
            const down = swell(t, r.final ? 2.6 : DISMAY, 0.22, 0.35);
            // Then, for a rally worth it, hands together for the other player.
            const sporting = r.final || (r.kind === "winner" && r.heat >= 0.6) ? swell(t - (r.final ? 2.6 : DISMAY) + 0.15, SPORTING) : 0;
            armsX = ARMS_UP * 1.02 * down + ARMS_FRONT * sporting;
            armsWide = 1 - 0.5 * down - sporting * (0.3 + 0.35 * beat(4.5));
            nod = 0.42 * down;
            lean = lean * (1 - down) - 0.1 * down;
          }
          if (still) hop = 0;
        }
        p.arms.rotation.x = armsX;
        p.arms.rotation.z = armsZ;
        p.arms.scale.x = armsWide;
        p.group.position.y = p.baseY + hop;
        p.group.rotation.x = lean;
        p.head.rotation.x = nod;
        // Heads follow the shuttle as far as a neck turns.
        const dx = shuttle.x - p.group.position.x;
        const dz = shuttle.z - p.group.position.z;
        let yaw = Math.atan2(dx, dz) - p.turn;
        yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
        p.head.rotation.y = Math.max(-1.1, Math.min(1.1, yaw));
        if (!still) p.group.rotation.z = Math.sin(time * 1.1 + p.phase) * 0.025;
      }
    },
    dispose() {
      for (const m of owned) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    },
  };
}
