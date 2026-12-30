import * as THREE from "three";
import type { Side } from "../../sim/court";
import type { Reaction } from "../../sim/reaction";
import { PALETTE, seeded, toon } from "../look";
import { createKit } from "./kit";
import { shaded } from "./light";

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

const ease = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
/** Up from 0 to 1, held, and back down, over `seconds`. */
export const swell = (t: number, seconds: number, rise = 0.18, fall = 0.3): number =>
  t <= 0 || t >= seconds ? 0 : Math.min(ease(t / rise), ease((seconds - t) / fall));
/** How long the winner's backers keep it up. */
export const cheerSeconds = (r: Reaction): number => (r.final ? 4.6 : 1 + 1.8 * r.heat);

const HAIR = 0x221a16;
const SHOE = 0x2e2a28;

/**
 * Pupils in uniform watching the match: white shirt, blue trousers or skirt, red scarf; round heads and round
 * shoulders, like the players they are watching. Each is three meshes (body, head, arms) so the head can follow
 * the shuttle and the arms can go up. `inShade` says where a tree keeps the sun off: a pupil there is built in
 * shaded colours.
 */
export function buildCrowd(seats: Array<{ x: number; z: number; turn: number }>, inShade?: (x: number, z: number) => boolean): Crowd {
  const group = new THREE.Group();
  const rnd = seeded(41);
  const pupils: Pupil[] = [];
  const owned: THREE.Mesh[] = [];
  // One material for all of them: every colour is at the corners of the shapes.
  const cloth = toon(0xffffff, { rim: 0.22 });
  cloth.vertexColors = true;
  const ball = (w = 10, h = 7) => new THREE.SphereGeometry(1, w, h);

  const make = (x: number, z: number, turn: number, seated: boolean) => {
    // Half for each player, turn and turn about, so every point has both a cheer and a groan.
    const backs: Side = pupils.length % 2 === 0 ? "A" : "B";
    const dim = inShade?.(x, z) === true;
    const tone = (color: number) => (dim ? shaded(color, 0.7) : color);
    const skin = tone(SKIN[Math.floor(rnd() * SKIN.length)]!);
    const girl = rnd() < 0.5;
    const shirt = tone(PALETTE.uniformShirt);
    const navy = tone(PALETTE.uniformTrousers);
    const scarf = tone(PALETTE.scarf);
    const hair = tone(HAIR);
    const body = createKit();
    const hip = seated ? 0.5 : 0.6;
    const leg = girl ? skin : navy;
    if (seated) {
      // Thighs along the bench, shins down to the ground.
      for (const s of [-0.085, 0.085]) {
        body.rod(0.068, navy, [s, hip, 0], [s, hip, 0.36], 8);
        body.add(ball(8, 6), navy, [s, hip, 0.36], [0, 0, 0], [0.068, 0.068, 0.068]);
        body.rod(girl ? 0.048 : 0.056, leg, [s, hip, 0.36], [s, 0.09, 0.4], 8);
        body.add(ball(8, 6), tone(SHOE), [s, 0.045, 0.45], [0, 0, 0], [0.058, 0.045, 0.105]);
      }
    } else {
      for (const s of [-0.085, 0.085]) {
        body.rod(girl ? 0.048 : 0.06, leg, [s, hip, 0], [s * 1.15, 0.08, 0], 8);
        body.add(ball(8, 6), tone(SHOE), [s * 1.15, 0.045, 0.035], [0, 0, 0], [0.058, 0.045, 0.105]);
      }
    }
    if (girl) body.add(new THREE.CylinderGeometry(0.12, seated ? 0.16 : 0.19, 0.24, 12), navy, [0, hip - 0.04, seated ? 0.08 : 0], [seated ? 0.5 : 0, 0, 0]);
    // The shirt: a soft egg, wider at the shoulders, with the scarf round its neck and down its back.
    body.add(ball(12, 8), shirt, [0, hip + 0.24, 0], [0, 0, 0], [0.165, 0.27, 0.125]);
    body.add(new THREE.TorusGeometry(0.082, 0.03, 5, 12), scarf, [0, hip + 0.44, 0.005], [Math.PI / 2, 0, 0]);
    body.add(new THREE.ConeGeometry(0.12, 0.17, 4), scarf, [0, hip + 0.375, -0.108], [Math.PI, Math.PI / 4, 0], [1, 1, 0.3]);
    body.add(ball(6, 4), scarf, [0, hip + 0.4, 0.118], [0, 0, 0], [0.03, 0.028, 0.02]);
    body.box(0.036, 0.13, 0.02, scarf, -0.022, hip + 0.265, 0.118, 0.2);
    body.box(0.036, 0.11, 0.02, scarf, 0.026, hip + 0.28, 0.118, -0.2);
    body.post(0.042, 0.1, skin, 0, hip + 0.45, 0, 8);
    const bodyMesh = body.build({ castShadow: true, material: cloth });

    // The head: big and round, a cap of hair, two eyes, a smile and a little colour in the cheeks.
    const r = 0.15;
    const top = createKit();
    top.add(ball(14, 10), skin, [0, 0, 0], [0, 0, 0], [r, r, r]);
    top.add(new THREE.SphereGeometry(r * 1.06, 14, 6, 0, Math.PI * 2, 0, Math.PI * (girl ? 0.6 : 0.5)), hair, [0, 0.004, -0.012], [-0.42, 0, 0]);
    top.add(ball(10, 6), hair, [0, r * 0.74, r * 0.5], [0.5, 0, 0], [r * 0.82, r * 0.3, r * 0.5]);
    if (girl) {
      for (const s of [-1, 1]) {
        top.add(ball(8, 6), hair, [s * r * 1.02, -r * 0.5, -r * 0.2], [0, 0, s * 0.3], [r * 0.3, r * 0.6, r * 0.34]);
        top.add(ball(6, 4), scarf, [s * r * 0.98, -r * 0.08, -r * 0.2], [0, 0, 0], [r * 0.16, r * 0.14, r * 0.16]);
      }
    }
    for (const s of [-1, 1]) {
      top.add(ball(6, 5), 0x241c1a, [s * r * 0.36, r * 0.03, r * 0.915], [0, 0, 0], [r * 0.12, r * 0.17, r * 0.07]);
      top.add(ball(6, 4), tone(0xf0a39a), [s * r * 0.6, -r * 0.27, r * 0.78], [0, s * 0.6, 0], [r * 0.17, r * 0.11, r * 0.05]);
      top.add(ball(6, 4), skin, [s * r * 0.97, -r * 0.08, 0], [0, 0, 0], [r * 0.1, r * 0.2, r * 0.14]);
    }
    top.add(new THREE.TorusGeometry(r * 0.2, r * 0.045, 4, 8, Math.PI), 0x8c3b34, [0, -r * 0.3, r * 0.935], [0.25, 0, Math.PI]);
    // Only the bodies throw a shadow: from the court the difference cannot be seen, and it is a draw call each.
    const head = top.build({ material: cloth });
    head.position.y = hip + 0.66;
    head.rotation.order = "YXZ";

    // Both arms in one mesh hinged at the shoulders: down in the lap or at the sides, straight up for a cheer.
    const limbs = createKit();
    for (const s of [-1, 1]) {
      const elbow: [number, number, number] = [s * 0.2, -0.16, 0.03];
      const wrist: [number, number, number] = [s * 0.175, -0.4, seated ? 0.2 : 0.06];
      limbs.add(ball(8, 6), shirt, [s * 0.155, 0, 0], [0, 0, 0], [0.058, 0.058, 0.058]);
      limbs.rod(0.05, shirt, [s * 0.155, 0, 0], elbow, 8);
      limbs.rod(0.037, skin, elbow, wrist, 8);
      limbs.add(ball(8, 6), skin, wrist, [0, 0, 0], [0.045, 0.05, 0.045]);
    }
    const arms = limbs.build({ material: cloth });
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
      for (const m of owned) m.geometry.dispose();
      cloth.dispose();
    },
  };
}
