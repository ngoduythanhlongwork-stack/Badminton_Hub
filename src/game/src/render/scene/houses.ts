import * as THREE from "three";
import { seeded } from "../look";
import type { Kit } from "./kit";
import { hazed } from "./light";

const PAINTS = [0xeadcbd, 0xcfe2d6, 0xf0cdb8, 0xd5deee, 0xf2e2a6, 0xe3d3e2, 0xf3efe6, 0xd9e6c4];
const SHUTTERS = [0x4f8f7a, 0x6f8fb5, 0x9a6f52, 0x5f7f6a];
const AWNINGS = [0xd9674f, 0x4f93b8, 0xe9b94a, 0x5fa37a];
const TRIM = 0xf6f1e4;
const GLASS = 0x7d93a3;
const DEPTH = 7;
const FLOOR = 3.2;

const UP = new THREE.Vector3(0, 1, 0);
const q = new THREE.Quaternion();

/** A row of houses: where its first one starts, which way the row runs, and which way the houses face. */
interface Row {
  from: [number, number];
  along: [number, number];
  facing: [number, number];
  length: number;
  /** How much of the afternoon's haze lies between the yard and this row. */
  haze: number;
}

/**
 * The tube houses of the street, seen over the yard's walls: tall and narrow, each its own soft colour, with the
 * balconies, shutters, awnings and rooftop water tanks of any Vietnamese town. Only the face that looks into the
 * yard is detailed. Their colours are already mixed with haze, so they sit back from the school.
 */
export function buildHouses(kit: Kit, wall: { x: number; near: number; far: number }): void {
  const rnd = seeded(23);
  const pick = <T>(list: T[]): T => list[Math.floor(rnd() * list.length)]!;

  const house = (row: Row, start: number, w: number) => {
    // Turned so that every piece's own +z points out of the face, into the yard.
    const turn = Math.atan2(row.facing[0], row.facing[1]);
    /** A slab tipped so that its outer edge hangs lower: an awning, or one side of a pitched roof. */
    const tipped = (bw: number, depth: number, tip: number, color: number, where: [number, number, number]) => {
      const g = new THREE.BoxGeometry(bw, 0.1, depth);
      g.rotateX(tip);
      kit.add(g, tone(color), where, [0, turn, 0]);
    };
    const tone = (color: number) => hazed(color, row.haze);
    const floors = 2 + Math.floor(rnd() * 3);
    const h = floors * FLOOR + 0.5;
    const cx = row.from[0] + row.along[0] * (start + w / 2);
    const cz = row.from[1] + row.along[1] * (start + w / 2);
    /** A box on the face of the house: `along` from its middle, `y` its foot, sticking `out` from the wall. */
    const part = (bw: number, bh: number, out: number, color: number, along: number, y: number, proud = 0) =>
      kit.box(bw, bh, out, tone(color), cx + row.along[0] * along + row.facing[0] * (proud + out / 2), y, cz + row.along[1] * along + row.facing[1] * (proud + out / 2), turn);
    const at = (along: number, y: number, out: number): [number, number, number] => [cx + row.along[0] * along + row.facing[0] * out, y, cz + row.along[1] * along + row.facing[1] * out];

    const paint = pick(PAINTS);
    const shutter = pick(SHUTTERS);
    kit.box(w - 0.06, h, DEPTH, tone(paint), cx - row.facing[0] * (DEPTH / 2), 0, cz - row.facing[1] * (DEPTH / 2), turn);
    // The party walls show as a paler edge down each side.
    for (const side of [-1, 1]) part(0.22, h, 0.08, TRIM, side * (w / 2 - 0.14), 0);

    for (let f = 1; f < floors; f += 1) {
      const y = f * FLOOR;
      if (rnd() < 0.55) {
        // A balcony: a slab, a low front and a rail, a glazed door and a window behind them.
        part(w - 0.5, 0.12, 1.0, TRIM, 0, y - 0.12);
        part(w - 0.5, 0.55, 0.07, rnd() < 0.5 ? TRIM : paint, 0, y, 0.93);
        part(w - 0.5, 0.05, 0.08, 0x8a8f96, 0, y + 0.95, 0.93);
        part(1.0, 2.2, 0.06, GLASS, -w * 0.2, y);
        part(1.16, 0.1, 0.1, TRIM, -w * 0.2, y + 2.2);
        part(1.1, 1.2, 0.06, GLASS, w * 0.22, y + 0.95);
        part(1.26, 0.1, 0.12, TRIM, w * 0.22, y + 0.87);
        if (rnd() < 0.6) kit.add(new THREE.IcosahedronGeometry(0.34, 1), tone(0x5a9a55), at((rnd() - 0.5) * (w - 1.4), y + 0.72, 0.7), [0, rnd() * 3, 0], [1.3, 0.8, 0.9]);
      } else {
        // Two windows with their shutters folded back, and sometimes an awning over them.
        for (const side of [-1, 1]) {
          const x = side * w * 0.22;
          part(0.96, 1.4, 0.06, GLASS, x, y + 0.9);
          part(1.12, 0.09, 0.14, TRIM, x, y + 0.82);
          part(0.05, 1.4, 0.08, TRIM, x, y + 0.9);
          for (const leaf of [-1, 1]) part(0.3, 1.4, 0.07, shutter, x + leaf * 0.64, y + 0.9);
        }
        if (rnd() < 0.5) tipped(w - 0.5, 1.0, 0.42, pick(AWNINGS), at(0, y + 2.62, 0.45));
      }
      if (rnd() < 0.35) part(0.7, 0.5, 0.32, 0xe9e9e6, w * 0.34, y + 2.45);
    }

    const roof = rnd();
    if (roof < 0.45) {
      // A flat roof with a parapet, the stair head, and a steel water tank on its stand.
      part(w + 0.1, 0.5, 0.2, TRIM, 0, h, -0.2);
      kit.box(w * 0.5, 2.1, 3, tone(paint), ...at(-w * 0.2, h, -4.6), turn);
      kit.box(w * 0.5 + 0.4, 0.1, 3.4, tone(0x5f8fb0), ...at(-w * 0.2, h + 2.1, -4.6), turn);
      const tank = at(w * 0.2, h + 1.25, -2.2);
      kit.add(new THREE.CylinderGeometry(0.52, 0.52, 1.5, 12), tone(0xd3dadd), tank, row.along[0] !== 0 ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]);
      for (const leg of [-0.5, 0.5]) kit.box(0.08, 0.8, 0.9, tone(0x8a8f96), ...at(w * 0.2, h, -2.2 + leg), turn);
    } else if (roof < 0.8) {
      // A tiled roof, pitched towards the street and the yard.
      for (const side of [1, -1]) tipped(w + 0.3, 4.0, side * 0.42, side > 0 ? 0xb9604a : 0xa6533f, at(0, h + 0.75, -DEPTH / 2 + side * 1.8));
    } else {
      part(w + 0.1, 0.9, 0.2, TRIM, 0, h, -0.2);
      kit.box(0.06, 3.2, 0.06, tone(0x7a7f86), ...at(w * 0.25, h, -3), turn);
      kit.box(1.3, 0.05, 0.05, tone(0x7a7f86), ...at(w * 0.25, h + 2.7, -3), turn);
      kit.box(0.9, 0.05, 0.05, tone(0x7a7f86), ...at(w * 0.25, h + 3.05, -3), turn);
    }
  };

  const rows: Row[] = [
    { from: [-wall.x - 2.5, wall.near + 5.5], along: [1, 0], facing: [0, -1], length: wall.x * 2 + 5, haze: 0.2 },
    { from: [-wall.x - 2.5, wall.far - 1], along: [0, 1], facing: [1, 0], length: wall.near - wall.far + 4, haze: 0.16 },
    { from: [wall.x + 2.5, wall.far - 1], along: [0, 1], facing: [-1, 0], length: wall.near - wall.far + 4, haze: 0.16 },
  ];
  for (const row of rows) {
    let start = 0;
    while (start < row.length - 2) {
      const w = Math.min(row.length - start, 4 + rnd() * 2.4);
      house(row, start, w);
      start += w;
    }
  }

  // Power lines down both side lanes: concrete poles with a crossbar, and wires that sag between them.
  const dark = hazed(0x4a4d55, 0.12);
  const wire = (a: THREE.Vector3, b: THREE.Vector3) => {
    const g = new THREE.CylinderGeometry(0.018, 0.018, a.distanceTo(b), 3, 1, true);
    g.applyQuaternion(q.setFromUnitVectors(UP, b.clone().sub(a).normalize()));
    kit.add(g, dark, [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2]);
  };
  for (const side of [-1, 1]) {
    const x = side * (wall.x + 1.2);
    const poles = [wall.far + 4, wall.far + 19, wall.near - 6];
    for (const z of poles) {
      kit.post(0.13, 8.6, hazed(0xa9a59b, 0.1), x, 0, z, 8);
      kit.box(1.5, 0.1, 0.1, dark, x, 8.0, z);
      kit.box(1.1, 0.08, 0.08, dark, x, 7.3, z);
    }
    for (let i = 0; i + 1 < poles.length; i += 1) {
      for (const [across, y] of [
        [-0.65, 8.1],
        [0.65, 8.1],
        [-0.45, 7.38],
        [0.45, 7.38],
      ] as const) {
        const steps = 5;
        let last = new THREE.Vector3(x + across, y, poles[i]!);
        for (let k = 1; k <= steps; k += 1) {
          const t = k / steps;
          const next = new THREE.Vector3(x + across, y - 0.7 * 4 * t * (1 - t), poles[i]! + (poles[i + 1]! - poles[i]!) * t);
          wire(last, next);
          last = next;
        }
      }
    }
  }
}
