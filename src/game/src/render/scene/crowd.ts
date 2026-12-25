import * as THREE from "three";
import type { Side } from "../../sim/court";
import { PALETTE, seeded } from "../look";
import { createKit } from "./kit";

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
}

export interface Crowd {
  group: THREE.Group;
  /** A point was won: those backing that side throw their arms up. */
  cheer: (side: Side, at: number) => void;
  /** `time` runs always; `shuttle` is where heads turn. */
  update: (time: number, shuttle: { x: number; z: number }, still: boolean) => void;
  dispose: () => void;
}

const SKIN = [0xe9b98a, 0xd9a273, 0xe3ad80];

/**
 * Pupils in uniform watching the match: white shirt, blue trousers, red scarf. Each is three meshes (body, head,
 * arms) so the head can follow the shuttle and the arms can go up.
 */
export function buildCrowd(seats: Array<{ x: number; z: number; turn: number }>): Crowd {
  const group = new THREE.Group();
  const rnd = seeded(41);
  const pupils: Pupil[] = [];
  const owned: THREE.Mesh[] = [];

  const make = (x: number, z: number, turn: number, seated: boolean, backs: Side) => {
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
    const head = top.build({ castShadow: true });
    head.position.y = hip + 0.63;

    // Both arms in one mesh hinged at the shoulders: down in the lap or at the sides, straight up for a cheer.
    const limbs = createKit();
    for (const s of [-1, 1]) {
      limbs.rod(0.04, PALETTE.uniformShirt, [s * 0.16, 0, 0], [s * 0.2, -0.14, 0.03]);
      limbs.rod(0.035, skin, [s * 0.2, -0.14, 0.03], [s * 0.17, -0.4, seated ? 0.2 : 0.06]);
    }
    const arms = limbs.build({ castShadow: true });
    arms.position.y = hip + 0.4;

    const g = new THREE.Group();
    g.add(bodyMesh, head, arms);
    const height = 0.86 + rnd() * 0.14;
    g.scale.setScalar(height);
    const baseY = seated ? 0.02 : 0;
    g.position.set(x, baseY, z);
    g.rotation.y = turn;
    group.add(g);
    owned.push(bodyMesh, head, arms);
    pupils.push({ group: g, head, arms, backs, seated, phase: rnd() * 6, turn, baseY });
  };

  // Two to a bench on the first benches, and a few standing where they can see.
  seats.forEach((seat, i) => {
    const along = (offset: number): [number, number] => [seat.x + Math.cos(seat.turn) * offset, seat.z - Math.sin(seat.turn) * offset];
    if (i === 3) return;
    const places = i < 2 ? [-0.42, 0.4] : [0.1];
    for (const offset of places) {
      const [x, z] = along(offset);
      make(x, z, seat.turn, true, rnd() < 0.5 ? "A" : "B");
    }
  });
  make(-7.6, 3.4, Math.PI / 2 - 0.3, false, "A");
  make(-7.9, 4.3, Math.PI / 2 - 0.5, false, "B");
  make(7.5, -2.2, -Math.PI / 2 - 0.3, false, "B");

  let cheering: { side: Side; at: number } | null = null;
  let clock = 0;
  return {
    group,
    cheer(side) {
      cheering = { side, at: clock };
    },
    update(time, shuttle, still) {
      clock = time;
      for (const p of pupils) {
        const since = cheering && cheering.side === p.backs ? time - cheering.at : Infinity;
        const up = since < 1.2 ? Math.sin(Math.min(1, since / 0.18) * (Math.PI / 2)) * (since > 0.95 ? (1.2 - since) / 0.25 : 1) : 0;
        p.arms.rotation.x = -up * 2.7;
        p.group.position.y = p.baseY + (!p.seated && up > 0 && !still ? Math.abs(Math.sin(since * 9)) * 0.12 * up : 0);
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
