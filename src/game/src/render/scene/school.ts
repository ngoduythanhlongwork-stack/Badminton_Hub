import * as THREE from "three";
import { hex, paint, PALETTE, seeded } from "../look";
import { buildHouses } from "./houses";
import type { Kit } from "./kit";
import { CAST, shaded } from "./light";
import type { Shade } from "./shade";

/** Where the classroom block's corridor begins, behind the far baseline. */
const FRONT = -15;
const LENGTH = 34;
const STOREY = 3.5;
/** The corridor floor stands this far above the yard. */
const PLINTH = 0.3;
/** The yard's walls. */
export const WALL = { x: 18, near: 18, far: -25 };

const CREAM = 0xf1e8d2;
const COLUMN = 0xf6d778;
const GLASS = 0x62798a;

/** A triangle of wall standing across the block, under one end of the roof. */
function gable(x: number, front: number, back: number, y: number, rise: number): THREE.BufferGeometry {
  const mid = (front + back) / 2;
  const g = new THREE.BufferGeometry();
  // Both faces, so it shows from either side of the yard.
  const corners = [x, y, front, x, y, back, x, y + rise, mid];
  const flipped = [x, y, back, x, y, front, x, y + rise, mid];
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([...corners, ...flipped]), 3));
  g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array([-1, 0, 0, -1, 0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0]), 3));
  return g;
}

/**
 * The two-storey classroom block: classrooms behind an arcade, doors and shuttered windows, a tiled roof with the
 * school's name and clock over the middle. The sun is in front and to one side, so the walls behind the arcade
 * stand in shade all afternoon: they are built in their shaded colours and no shadow is worked out for them.
 */
function block(kit: Kit, shade: Shade): void {
  const half = LENGTH / 2;
  const back = FRONT - 2.2;
  const upper = PLINTH + STOREY;
  const eave = PLINTH + STOREY * 2 + 0.25;
  const dim = (color: number) => shaded(color, 0.5);
  const face = back + 0.1;

  // Plinth and a step up to the corridor.
  kit.box(LENGTH + 0.8, PLINTH, 3.5, 0xcdc4b2, 0, 0, FRONT - 1.25);
  kit.box(LENGTH - 1, PLINTH / 2, 0.36, 0xbdb5a4, 0, 0, FRONT + 0.67);
  shade.contact(0, FRONT + 0.9, LENGTH, 0.5, 0, 0.9);
  // The classrooms themselves, and the wall they show to the corridor.
  kit.box(LENGTH, eave - PLINTH, 6.4, PALETTE.wall, 0, PLINTH, back - 3.3);
  kit.box(LENGTH - 0.6, eave - PLINTH, 0.2, dim(PALETTE.wall), 0, PLINTH, back);
  for (const floor of [0, 1]) {
    kit.box(LENGTH - 0.6, 1.0, 0.03, dim(PALETTE.wallShade), 0, PLINTH + floor * STOREY, face + 0.01);
    kit.box(LENGTH - 0.6, 0.05, 0.035, dim(CREAM), 0, PLINTH + floor * STOREY + 1.0, face + 0.01);
  }
  // End walls close the corridor; a round vent in each gable above them.
  const rise = 2.3;
  for (const x of [-half, half]) {
    kit.box(0.3, eave - PLINTH, 3.1, PALETTE.wall, x, PLINTH, FRONT - 1.05);
    kit.add(gable(x + Math.sign(x) * 0.16, FRONT + 0.5, back - 6.5, eave, rise), PALETTE.wall);
    kit.add(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 18), 0x4c4a48, [x + Math.sign(x) * 0.18, eave + 0.85, (FRONT + 0.5 + back - 6.5) / 2], [0, 0, Math.PI / 2]);
  }
  // Upper corridor floor, the beam under it, and the balustrade.
  kit.box(LENGTH + 0.4, 0.24, 2.6, CREAM, 0, upper - 0.24, FRONT - 1.0);
  kit.box(LENGTH, 0.36, 0.3, PALETTE.wall, 0, upper - 0.6, FRONT + 0.05);
  kit.box(LENGTH, 0.3, 0.14, PALETTE.wall, 0, upper, FRONT + 0.1);
  kit.box(LENGTH + 0.1, 0.09, 0.24, CREAM, 0, upper + 0.86, FRONT + 0.1);
  // Under the eaves.
  kit.box(LENGTH + 0.4, 0.34, 0.36, CREAM, 0, eave - 0.3, FRONT + 0.08);

  const bays = 8;
  const bay = LENGTH / bays;
  const [dx, dz] = [CAST.x / Math.hypot(CAST.x, CAST.z), CAST.z / Math.hypot(CAST.x, CAST.z)];
  for (let i = 0; i <= bays; i += 1) {
    const x = -half + i * bay;
    kit.box(0.42, eave - PLINTH, 0.42, COLUMN, x, PLINTH, FRONT + 0.05);
    kit.box(0.58, 0.3, 0.58, CREAM, x, PLINTH, FRONT + 0.05);
    for (const y of [upper - 0.78, eave - 0.48]) kit.box(0.56, 0.16, 0.56, CREAM, x, y, FRONT + 0.05);
    // The stripe of shade each column lays across the corridor floor.
    const reach = 2.0 / -dz;
    kit.box(0.42, 0.006, reach, shaded(0xcdc4b2), x + (dx * reach) / 2, PLINTH, FRONT - 0.15 + (dz * reach) / 2, Math.atan2(dx, dz));
    if (i < bays) for (let k = 1; k <= 9; k += 1) kit.box(0.1, 0.47, 0.08, CREAM, x + 0.21 + ((bay - 0.42) * k) / 10, upper + 0.3, FRONT + 0.1);
  }
  for (let floor = 0; floor < 2; floor += 1) {
    const y = PLINTH + floor * STOREY;
    for (let i = 0; i < bays; i += 1) {
      const x = -half + (i + 0.5) * bay;
      // Door: a dim room behind a cream frame, a pane over it, and two green leaves, one of them ajar.
      const door = x - 1.05;
      kit.box(1.3, 2.9, 0.03, dim(0x4a443e), door, y, face);
      kit.box(1.3, 0.5, 0.03, dim(GLASS), door, y + 2.4, face + 0.01);
      for (const side of [-1, 1]) kit.box(0.1, 3.0, 0.1, dim(CREAM), door + side * 0.7, y, face + 0.03);
      kit.box(1.5, 0.1, 0.12, dim(CREAM), door, y + 2.95, face + 0.03);
      kit.box(1.5, 0.08, 0.1, dim(CREAM), door, y + 2.33, face + 0.03);
      kit.box(0.62, 2.3, 0.05, dim(PALETTE.shutter), door - 0.33, y, face + 0.04);
      kit.box(0.62, 2.3, 0.05, dim(PALETTE.shutter), door + 0.56, y, face + 0.3, 1.0);
      // Window: glass behind a cross of glazing bars, a sill, and louvred shutters folded back against the wall.
      const win = x + 0.95;
      kit.box(1.5, 1.4, 0.03, dim(GLASS), win, y + 1.05, face);
      kit.box(1.7, 0.09, 0.1, dim(CREAM), win, y + 2.45, face + 0.03);
      kit.box(1.8, 0.08, 0.18, dim(CREAM), win, y + 0.97, face + 0.05);
      kit.box(0.06, 1.4, 0.05, dim(CREAM), win, y + 1.05, face + 0.02);
      kit.box(1.5, 0.05, 0.05, dim(CREAM), win, y + 1.75, face + 0.02);
      for (const side of [-1, 1]) {
        kit.box(0.46, 1.4, 0.05, dim(PALETTE.shutter), win + side * 1.0, y + 1.05, face + 0.03);
        for (let k = 0; k < 3; k += 1) kit.box(0.36, 0.035, 0.03, dim(0x23604a), win + side * 1.0, y + 1.3 + k * 0.42, face + 0.06);
      }
    }
  }

  // Roof: two tiled slopes meeting at a ridge, overhanging the corridor.
  const lip = FRONT + 0.85;
  const ridge = back - 3.2;
  const run = lip - ridge;
  const pitch = Math.atan2(rise, run);
  const slope = Math.hypot(run, rise);
  const roofLength = LENGTH + 1.7;
  for (const side of [1, -1]) {
    const z = ridge + (side * run) / 2;
    kit.add(new THREE.BoxGeometry(roofLength, 0.16, slope), PALETTE.roof, [0, eave + rise / 2 + 0.04, z], [side * pitch, 0, 0]);
  }
  for (let i = 0; i < 56; i += 1) kit.add(new THREE.BoxGeometry(0.09, 0.06, slope), 0x9a4431, [-roofLength / 2 + 0.2 + (i * (roofLength - 0.4)) / 55, eave + rise / 2 + 0.14, ridge + run / 2], [pitch, 0, 0]);
  for (const part of [0.3, 0.62]) kit.add(new THREE.BoxGeometry(roofLength, 0.03, 0.1), 0xc7694f, [0, eave + rise * (1 - part) + 0.16, ridge + run * part], [pitch, 0, 0]);
  kit.box(roofLength + 0.1, 0.22, 0.36, 0x93402e, 0, eave + rise + 0.02, ridge);
  kit.add(new THREE.BoxGeometry(roofLength, 0.16, 0.06), CREAM, [0, eave - 0.02, lip + 0.02]);

  // Over the middle: a stepped front wall carrying the school's name and, above it, the clock.
  const z = FRONT + 0.12;
  kit.box(6.6, 1.45, 0.34, PALETTE.wall, 0, eave, z);
  kit.box(7.0, 0.14, 0.44, CREAM, 0, eave + 1.45, z);
  kit.box(2.7, 1.4, 0.34, PALETTE.wall, 0, eave + 1.59, z);
  kit.box(3.1, 0.14, 0.44, CREAM, 0, eave + 2.99, z);
  kit.add(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 28), CREAM, [0, eave + 2.28, z + 0.17], [Math.PI / 2, 0, 0]);
  for (const side of [-1, 1]) {
    kit.add(new THREE.SphereGeometry(0.17, 12, 8), CREAM, [side * 3.3, eave + 1.72, z]);
    kit.add(new THREE.SphereGeometry(0.15, 12, 8), CREAM, [side * 1.35, eave + 3.24, z]);
  }

  // The school drum on its stand, in the corridor by the middle door.
  const drum = { x: 1.9, z: FRONT - 1.0 };
  kit.add(new THREE.CylinderGeometry(0.42, 0.42, 0.75, 16), 0x8e2f22, [drum.x, 1.25, drum.z], [0, 0, Math.PI / 2]);
  kit.add(new THREE.CylinderGeometry(0.47, 0.47, 0.5, 16), 0xa33a2a, [drum.x, 1.25, drum.z], [0, 0, Math.PI / 2]);
  for (const side of [-1, 1]) kit.add(new THREE.CylinderGeometry(0.4, 0.4, 0.03, 16), 0xe9dcc0, [drum.x + side * 0.39, 1.25, drum.z], [0, 0, Math.PI / 2]);
  for (const sx of [-0.3, 0.3]) for (const sz of [-0.3, 0.3]) kit.rod(0.03, PALETTE.trunk, [drum.x + sx, PLINTH, drum.z + sz * 1.3], [drum.x + sx * 0.6, 0.9, drum.z + sz * 0.5]);

  // Two loudspeakers on the corner column.
  for (const turn of [0.5, -0.9]) kit.add(new THREE.ConeGeometry(0.26, 0.5, 12, 1, true), 0xb9bdc0, [-half + 0.2 * Math.sin(turn), 6.6, FRONT + 0.45], [Math.PI / 2, 0, turn]);

  // Brick planters along the foot of the corridor: clipped shrubs with something in flower among them.
  const greens = [0x3c8a47, 0x58a650, 0x2f7a43];
  const flowers = [0xf06a9b, 0xffd24a, 0xf7f3ea];
  const rnd = seeded(31);
  for (let i = 0; i < 4; i += 1) {
    const x = -half + 2.6 + i * 8.4 + (i > 1 ? 3.6 : 0);
    const pz = FRONT + 1.55;
    kit.box(3.6, 0.42, 0.9, 0xb2573f, x, 0, pz);
    kit.box(3.72, 0.07, 1.02, 0xd9cfbc, x, 0.42, pz);
    kit.box(3.4, 0.03, 0.7, 0x6f533f, x, 0.49, pz);
    shade.box(x, pz, 3.72, 1.02, 0.49);
    shade.contact(x, pz, 3.9, 1.2);
    for (let k = 0; k < 5; k += 1) {
      const r = 0.36 + rnd() * 0.1;
      const bx = x - 1.32 + k * 0.66;
      kit.add(new THREE.IcosahedronGeometry(r, 1), greens[(i + k) % 3]!, [bx, 0.5 + r * 0.72, pz], [0, rnd() * 3, 0], [1.05, 0.86, 0.95]);
      for (let f = 0; f < 3; f += 1) kit.add(new THREE.IcosahedronGeometry(0.07, 0), flowers[(i + k) % 3]!, [bx + (rnd() - 0.5) * 0.5, 0.5 + r * (1.3 + rnd() * 0.3), pz + 0.12 + rnd() * 0.22]);
    }
  }
  // Potted plants at the feet of some columns.
  for (const i of [1, 3, 5, 7]) {
    const x = -half + i * bay + 0.62;
    kit.add(new THREE.CylinderGeometry(0.2, 0.14, 0.3, 10), 0xb2573f, [x, PLINTH + 0.15, FRONT + 0.18]);
    kit.add(new THREE.IcosahedronGeometry(0.3, 1), greens[i % 3]!, [x, PLINTH + 0.52, FRONT + 0.18], [0, i, 0], [1, 1.15, 1]);
  }
}

/** The wall round the yard: solid at the sides, railings and a gate at the street end. */
function perimeter(kit: Kit, shade: Shade): void {
  const { x: X, near: N, far: F } = WALL;
  const length = N - F;
  for (const x of [-X, X]) {
    // The sun is behind the left wall, so its inner face is in its own shade and it lays a band across the yard.
    kit.box(0.24, 2.0, length, PALETTE.wall, x, 0, (N + F) / 2);
    kit.box(0.36, 0.1, length, PALETTE.roof, x, 2.0, (N + F) / 2);
    kit.box(0.27, 0.5, length, PALETTE.wallShade, x, 0, (N + F) / 2);
    for (let z = N; z >= F; z -= 4.3) {
      kit.box(0.4, 2.2, 0.4, COLUMN, x, 0, z);
      kit.box(0.5, 0.1, 0.5, PALETTE.roof, x, 2.2, z);
    }
    shade.contact(x, (N + F) / 2, 0.9, length, 0, 0.9);
  }
  shade.box(-X, (N + F) / 2, 0.24, length, 2.05);

  // Street end: low wall, posts, iron railings.
  const gate = 2.4;
  for (const side of [-1, 1]) {
    const from = side * gate;
    const to = side * X;
    const mid = (from + to) / 2;
    const span = Math.abs(to - from);
    kit.box(span, 0.7, 0.24, PALETTE.wall, mid, 0, N);
    shade.box(mid, N, span, 0.24, 0.7);
    shade.sheet([from, N], [to, N], 0.7, 1.9, 0.3);
    for (let k = 0; k <= 5; k += 1) {
      const px = from + ((to - from) * k) / 5;
      kit.box(0.34, 2.1, 0.34, COLUMN, px, 0, N);
      kit.box(0.44, 0.1, 0.44, PALETTE.roof, px, 2.1, N);
      shade.box(px, N, 0.34, 0.34, 2.1);
    }
    for (const y of [0.95, 1.85]) kit.box(span, 0.04, 0.04, PALETTE.shutter, mid, y, N);
    const bars = Math.floor(span / 0.26);
    for (let k = 1; k < bars; k += 1) kit.box(0.03, 1.25, 0.03, PALETTE.shutter, from + ((to - from) * k) / bars, 0.7, N);
  }
  // Gate leaves, pulled half open.
  for (const side of [-1, 1]) {
    for (let k = 0; k < 7; k += 1) kit.box(0.03, 1.9, 0.03, 0x2b5d8a, side * (gate - 0.1) + side * -0.02 * k, 0.1, N + 0.15 + k * 0.17);
    for (const y of [0.15, 1.0, 1.95]) kit.box(0.04, 0.05, 1.15, 0x2b5d8a, side * (gate - 0.16), y, N + 0.7);
  }

  // Bougainvillea spilling over the sunlit wall, and a few shrubs at its foot.
  const rnd = seeded(53);
  for (const z of [-2.6, 4.4, 13.2]) {
    for (const along of [-0.75, 0.7]) kit.add(new THREE.IcosahedronGeometry(0.5, 1), along < 0 ? 0x3c8347 : 0x4d9a4c, [X - 0.08, 1.92, z + along], [0, 0, 0], [0.62, 0.72, 2.1]);
    for (let k = 0; k < 6; k += 1) {
      const r = 0.2 + rnd() * 0.12;
      kit.add(new THREE.IcosahedronGeometry(r, 1), k % 2 === 0 ? 0xd65a96 : 0xe880b0, [X - 0.22 - rnd() * 0.12, 1.98 + rnd() * 0.3, z - 1.4 + k * 0.56 + rnd() * 0.2], [0, 0, 0], [0.8, 0.6, 1.4]);
    }
  }
}

const FLAG = { x: 9.6, z: -11.2, top: 8.6, width: 2.4, height: 1.6 };

/** Things left around a yard where people play after school. */
function furniture(kit: Kit, shade: Shade): Array<{ x: number; z: number; turn: number }> {
  const seats: Array<{ x: number; z: number; turn: number }> = [];
  // Stone benches: a slab on two legs with a slab for a back. `turn` faces the seat towards the court.
  const bench = (x: number, z: number, turn: number) => {
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    // A bench under a tree is built in its shaded colours.
    const tone = (color: number) => (shade.under(x, z) ? shaded(color, 0.8) : color);
    const part = (w: number, h: number, d: number, ox: number, y: number, oz: number, color: number) => {
      const px = x + ox * cos + oz * sin;
      const pz = z - ox * sin + oz * cos;
      kit.box(w, h, d, tone(color), px, y, pz, turn);
      shade.box(px, pz, w, d, h, turn, y);
    };
    part(1.74, 0.09, 0.5, 0, 0.39, 0, 0xbab5a8);
    part(1.74, 0.44, 0.08, 0, 0.5, -0.25, 0xc4bfb2);
    for (const ox of [-0.62, 0.62]) part(0.14, 0.39, 0.42, ox, 0, 0, 0x9d988e);
    shade.contact(x, z, 1.9, 0.7, turn);
    seats.push({ x, z, turn });
  };
  bench(-6.9, -4.4, Math.PI / 2);
  bench(-6.9, -1.6, Math.PI / 2);
  bench(-6.9, 1.2, Math.PI / 2);
  bench(6.9, 3.4, -Math.PI / 2);
  bench(6.9, -4.6, -Math.PI / 2);

  // School bags and a racket bag by the benches.
  const bag = (x: number, z: number, color: number, ry: number) => {
    kit.box(0.3, 0.34, 0.16, color, x, 0, z, ry);
    kit.add(new THREE.CylinderGeometry(0.15, 0.15, 0.16, 10, 1, false, 0, Math.PI), color, [x, 0.34, z], [Math.PI / 2, ry, Math.PI / 2]);
    kit.box(0.22, 0.14, 0.05, 0x2a2622, x + 0.1 * Math.sin(ry), 0.06, z + 0.1 * Math.cos(ry), ry);
    shade.box(x, z, 0.3, 0.16, 0.45, ry);
    shade.contact(x, z, 0.4, 0.3, ry, 0.7);
  };
  bag(-6.2, -3.4, 0xd94f7c, 0.4);
  bag(-6.35, -0.6, 0x2f6fd0, -0.3);
  bag(6.3, 2.5, 0x3f8f4a, 2.6);
  kit.add(new THREE.BoxGeometry(0.72, 0.1, 0.26), 0x1f2a44, [6.35, 0.06, -5.5], [0, 0.5, 0]);
  shade.box(6.35, -5.5, 0.72, 0.26, 0.11, 0.5);
  // Spare rackets propped against a bench, and a plastic ball that has rolled to a stop.
  for (const [rz, lean, color] of [
    [-4.05, 0.32, 0xd9482f],
    [-3.88, 0.24, 0x2f6fd0],
  ] as const) {
    const grip: [number, number, number] = [6.36, 0.02, rz];
    const throat: [number, number, number] = [6.36 + lean * 0.9, 0.44, rz + 0.02];
    kit.rod(0.014, 0x2a2622, grip, [grip[0] + lean * 0.3, 0.16, rz], 6);
    kit.rod(0.008, color, [grip[0] + lean * 0.3, 0.16, rz], throat, 6);
    kit.add(new THREE.TorusGeometry(0.1, 0.009, 5, 16), color, [throat[0] + lean * 0.24, 0.56, throat[2]], [0, Math.PI / 2, 0], [1, 1.3, 1]);
  }
  kit.add(new THREE.SphereGeometry(0.11, 12, 8), 0xf2a03a, [-8.4, 0.11, 8.3]);
  shade.box(-8.4, 8.3, 0.16, 0.16, 0.2);
  shade.contact(-8.4, 8.3, 0.26, 0.26, 0, 0.7);
  // A tube of shuttles left on a bench.
  kit.add(new THREE.CylinderGeometry(0.04, 0.04, 0.4, 8), 0xf2efe6, [6.9, 0.53, 3.0], [Math.PI / 2, 0, 0.3]);

  // Drinking water: a blue bottle upside down on its stand, cups beside it.
  kit.box(0.36, 0.85, 0.36, 0xf2efe6, 6.9, 0, 0.4);
  kit.post(0.15, 0.4, 0x6fb7e6, 6.9, 0.85, 0.4, 12);
  kit.post(0.05, 0.12, 0xe0452f, 6.62, 0, 0.62, 8);
  shade.box(6.9, 0.4, 0.34, 0.34, 1.25);
  shade.contact(6.9, 0.4, 0.5, 0.5);

  // The chalk scoreboard's legs; the board itself is drawn by the scene, since its numbers change.
  for (const side of [-1, 1]) {
    kit.rod(0.025, PALETTE.trunk, [-4.62, 0, -0.98 + side * 0.4], [-4.8, 1.45, -0.98 + side * 0.4]);
    kit.rod(0.025, PALETTE.trunk, [-5.2, 0, -0.98 + side * 0.4], [-4.82, 1.2, -0.98 + side * 0.4]);
  }
  shade.sheet([-4.75, -1.43], [-4.75, -0.53], 0.77, 1.4, 1);
  shade.sheet([-4.7, -1.4], [-4.7, -1.36], 0, 0.8, 0.9);
  shade.sheet([-4.7, -0.6], [-4.7, -0.56], 0, 0.8, 0.9);

  // Bicycles on their stands by the side wall.
  const bike = (x: number, z: number, ry: number, color: number) => {
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    const at = (along: number, y: number, across = 0): [number, number, number] => [x + along * c + across * s, y, z - along * s + across * c];
    for (const along of [-0.52, 0.52]) {
      kit.add(new THREE.TorusGeometry(0.31, 0.025, 6, 18), PALETTE.ink, at(along, 0.335), [0, ry, 0]);
      kit.add(new THREE.CylinderGeometry(0.29, 0.29, 0.01, 12), 0xc9ccd0, at(along, 0.335), [Math.PI / 2, 0, -ry]);
    }
    kit.rod(0.02, color, at(-0.52, 0.335), at(-0.2, 0.82));
    kit.rod(0.02, color, at(-0.2, 0.82), at(0.38, 0.86));
    kit.rod(0.02, color, at(-0.2, 0.82), at(0.02, 0.36));
    kit.rod(0.02, color, at(0.02, 0.36), at(0.38, 0.86));
    kit.rod(0.02, color, at(0.52, 0.335), at(0.4, 0.98));
    kit.rod(0.02, color, at(-0.52, 0.335), at(0.02, 0.36));
    kit.rod(0.015, 0xc9ccd0, at(0.4, 0.98, -0.26), at(0.4, 0.98, 0.26));
    kit.box(0.26, 0.05, 0.14, PALETTE.ink, ...at(-0.24, 0.86), ry);
    kit.box(0.36, 0.03, 0.16, 0x8a8f96, ...at(-0.6, 0.7), ry);
    kit.rod(0.012, 0xc9ccd0, at(-0.1, 0.36, 0.02), at(-0.2, 0, 0.2));
    const [ax, , az] = at(-0.82, 0);
    const [bx, , bz] = at(0.82, 0);
    shade.sheet([ax, az], [bx, bz], 0, 0.95, 0.5);
  };
  bike(15.2, 6.5, 0.25, 0x2f6fd0);
  bike(15.4, 8.0, 0.1, 0xd94f7c);
  bike(15.1, 9.6, 0.3, 0x3f8f4a);
  bike(-15.6, -6.0, Math.PI - 0.2, 0x8a8f96);

  // Flagpole on its stepped base.
  kit.box(1.6, 0.25, 1.6, PALETTE.stone, FLAG.x, 0, FLAG.z);
  kit.box(1.0, 0.25, 1.0, 0xb7b3a8, FLAG.x, 0.25, FLAG.z);
  kit.post(0.05, FLAG.top, 0xd9d9dc, FLAG.x, 0.5, FLAG.z, 8);
  kit.add(new THREE.SphereGeometry(0.09, 8, 6), PALETTE.star, [FLAG.x, FLAG.top + 0.55, FLAG.z]);
  shade.box(FLAG.x, FLAG.z, 1.6, 1.6, 0.25);
  shade.post(FLAG.x, FLAG.z, 0.05, FLAG.top + 0.5);
  shade.contact(FLAG.x, FLAG.z, 1.8, 1.8);
  return seats;
}

/** Where one sign sits on the shared picture, in pixels, and on the building, in metres. */
interface Sign {
  at: [number, number, number, number];
  size: [number, number];
  place: [number, number, number];
}

/**
 * Words and the clock: two banners along the upper corridor, the school's name and the clock over the middle.
 * They share one picture and one mesh.
 */
function signs(group: THREE.Group, keep: <T extends { dispose: () => void }>(x: T) => T): void {
  const W = 1024;
  const H = 512;
  const eave = PLINTH + STOREY * 2 + 0.25;
  const rail = PLINTH + STOREY + 0.43;
  const list: Record<"left" | "right" | "name" | "clock", Sign> = {
    left: { at: [0, 0, 1024, 96], size: [8.5, 0.8], place: [-8.5, rail, FRONT + 0.27] },
    right: { at: [0, 100, 1024, 96], size: [8.5, 0.8], place: [8.5, rail, FRONT + 0.27] },
    name: { at: [0, 200, 720, 110], size: [5.9, 0.9], place: [0, eave + 0.74, FRONT + 0.3] },
    clock: { at: [760, 200, 256, 256], size: [1.08, 1.08], place: [0, eave + 2.28, FRONT + 0.335] },
  };
  const map = keep(
    paint(W, H, (c) => {
      const banner = (sign: Sign, text: string) => {
        const [x, y, w, h] = sign.at;
        c.fillStyle = hex(PALETTE.flag);
        c.fillRect(x, y, w, h);
        c.strokeStyle = hex(PALETTE.star);
        c.lineWidth = 3;
        c.strokeRect(x + 6, y + 6, w - 12, h - 12);
        c.fillStyle = hex(PALETTE.star);
        c.font = '700 52px "Barlow Condensed", "Arial Narrow", sans-serif';
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(text, x + w / 2, y + h / 2 + 3);
      };
      banner(list.left, "THI ĐUA DẠY TỐT – HỌC TỐT");
      banner(list.right, "TIÊN HỌC LỄ – HẬU HỌC VĂN");
      {
        const [x, y, w, h] = list.name.at;
        c.fillStyle = "#1f3f7a";
        c.fillRect(x, y, w, h);
        c.strokeStyle = "#f6f1e1";
        c.lineWidth = 3;
        c.strokeRect(x + 5, y + 5, w - 10, h - 10);
        c.fillStyle = "#f6f1e1";
        c.font = '700 60px "Barlow Condensed", "Arial Narrow", sans-serif';
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText("TRƯỜNG TIỂU HỌC SÂN CẦU", x + w / 2, y + h / 2 + 3);
      }
      {
        // The clock, at ten to five.
        const [x, y, w] = list.clock.at;
        const r = w / 2;
        c.save();
        c.translate(x + r, y + r);
        c.fillStyle = hex(CREAM);
        c.fillRect(-r, -r, w, w);
        c.fillStyle = "#fbf8ee";
        c.beginPath();
        c.arc(0, 0, r - 8, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = "#2b3a52";
        c.lineWidth = 9;
        c.stroke();
        c.lineCap = "round";
        for (let i = 0; i < 12; i += 1) {
          const a = (i * Math.PI) / 6;
          c.lineWidth = i % 3 === 0 ? 8 : 4;
          c.beginPath();
          c.moveTo(Math.sin(a) * (r - 32), -Math.cos(a) * (r - 32));
          c.lineTo(Math.sin(a) * (r - 20), -Math.cos(a) * (r - 20));
          c.stroke();
        }
        const hand = (turns: number, length: number, width: number) => {
          c.lineWidth = width;
          c.beginPath();
          c.moveTo(0, 0);
          c.lineTo(Math.sin(turns * Math.PI * 2) * length, -Math.cos(turns * Math.PI * 2) * length);
          c.stroke();
        };
        hand((4 + 50 / 60) / 12, r * 0.42, 11);
        hand(50 / 60, r * 0.66, 7);
        c.restore();
      }
    }),
  );
  const positions: number[] = [];
  const uvs: number[] = [];
  for (const sign of Object.values(list)) {
    const [x, y, z] = sign.place;
    const [w, h] = [sign.size[0] / 2, sign.size[1] / 2];
    const [u0, v0, u1, v1] = [sign.at[0] / W, 1 - (sign.at[1] + sign.at[3]) / H, (sign.at[0] + sign.at[2]) / W, 1 - sign.at[1] / H];
    positions.push(x - w, y - h, z, x + w, y - h, z, x + w, y + h, z, x - w, y - h, z, x + w, y + h, z, x - w, y + h, z);
    uvs.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  }
  const geometry = keep(new THREE.BufferGeometry());
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(uvs), 2));
  group.add(new THREE.Mesh(geometry, keep(new THREE.MeshBasicMaterial({ map }))));
}

export interface School {
  group: THREE.Group;
  /** Bench positions, for seating the crowd. */
  seats: Array<{ x: number; z: number; turn: number }>;
  /** Shows the score in chalk on the board by the net. */
  chalk: (a: number, b: number) => void;
  update: (time: number, still: boolean) => void;
  dispose: () => void;
}

/** The school block, the yard's walls and furniture, and the street's houses beyond them. */
export function buildSchool(kit: Kit, shade: Shade): School {
  const group = new THREE.Group();
  const owned: Array<{ dispose: () => void }> = [];
  const keep = <T extends { dispose: () => void }>(x: T): T => {
    owned.push(x);
    return x;
  };
  block(kit, shade);
  perimeter(kit, shade);
  buildHouses(kit, WALL);
  const seats = furniture(kit, shade);
  signs(group, keep);

  // The flag: red with a gold star, moving in a light wind.
  const flagMap = keep(
    paint(192, 128, (c, w, h) => {
      c.fillStyle = hex(PALETTE.flag);
      c.fillRect(0, 0, w, h);
      c.fillStyle = hex(PALETTE.star);
      c.beginPath();
      for (let i = 0; i < 10; i += 1) {
        const r = i % 2 ? 15 : 38;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        c.lineTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r);
      }
      c.closePath();
      c.fill();
    }),
  );
  const flagGeo = keep(new THREE.PlaneGeometry(FLAG.width, FLAG.height, 12, 4));
  // The flag is moved every frame; the driver is told so (see the bands in `fx.ts`).
  (flagGeo.attributes.position as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
  flagGeo.translate(FLAG.width / 2, 0, 0);
  const rest = Float32Array.from(flagGeo.attributes.position!.array);
  const flag = new THREE.Mesh(flagGeo, keep(new THREE.MeshBasicMaterial({ map: flagMap, side: THREE.DoubleSide })));
  flag.position.set(FLAG.x + 0.05, FLAG.top + 0.5 - FLAG.height / 2 - 0.1, FLAG.z);
  flag.rotation.y = -0.5;
  group.add(flag);

  // The chalk scoreboard: dark green board, numbers redrawn when the score changes.
  const canvas = document.createElement("canvas");
  canvas.width = 160;
  canvas.height = 112;
  const chalkMap = keep(new THREE.CanvasTexture(canvas));
  chalkMap.colorSpace = THREE.SRGBColorSpace;
  const slate = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.9, 0.63)), keep(new THREE.MeshBasicMaterial({ map: chalkMap })));
  // Square to the court, so it reads from either end.
  slate.position.set(-4.75, 1.08, -0.98);
  slate.rotation.set(-0.14, Math.PI / 2, 0, "YXZ");
  group.add(slate);
  const back = new THREE.Mesh(slate.geometry, keep(new THREE.MeshBasicMaterial({ color: 0x5a4632, side: THREE.BackSide })));
  slate.add(back);
  let chalked = "";
  const chalk = (a: number, b: number) => {
    const text = `${a} – ${b}`;
    if (text === chalked) return;
    chalked = text;
    const c = canvas.getContext("2d");
    if (!c) return;
    c.fillStyle = "#2b4a3c";
    c.fillRect(0, 0, 160, 112);
    c.strokeStyle = "#8a6a45";
    c.lineWidth = 8;
    c.strokeRect(0, 0, 160, 112);
    c.fillStyle = "rgba(255,255,255,0.08)";
    c.fillRect(14, 20, 120, 18);
    c.fillStyle = "#f2efe6";
    c.font = '700 58px "Barlow Condensed", "Arial Narrow", sans-serif';
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, 80, 60);
    chalkMap.needsUpdate = true;
  };
  chalk(0, 0);

  return {
    group,
    seats,
    chalk,
    update(time, still) {
      if (still) return;
      const pos = flagGeo.attributes.position!;
      for (let i = 0; i < pos.count; i += 1) {
        const x = rest[i * 3]!;
        const y = rest[i * 3 + 1]!;
        // Pinned at the pole, freer towards the fly end.
        const wave = Math.sin(x * 2.6 - time * 4.2 + y * 0.8) * 0.16 * (x / FLAG.width);
        pos.setZ(i, wave);
        pos.setY(i, y - 0.12 * (x / FLAG.width) ** 2 + Math.sin(time * 2.1 + x * 1.7) * 0.03 * (x / FLAG.width));
      }
      pos.needsUpdate = true;
    },
    dispose() {
      for (const o of owned) o.dispose();
    },
  };
}
