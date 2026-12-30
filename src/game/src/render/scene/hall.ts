import * as THREE from "three";
import { hex, paint, seeded } from "../look";
import type { Kit } from "./kit";
import type { Boards } from "./led";
import { AISLE_EVERY, TIER, type Bank } from "./stands";

/** The hall's colours. The court is the one bright thing in it; everything round it is kept dark. */
export const HALL = {
  dark: 0x05080f,
  haze: 0x0f1a2c,
  floor: 0x0b1019,
  mat: 0x135a3c,
  court: 0x259a62,
  line: 0xffffff,
  tier: 0x1c2638,
  seat: 0x27365a,
  parapet: 0x0f151f,
  wall: 0x0b111b,
  steel: 0x8992a0,
  truss: 0x1b2535,
  frame: 0x2a3140,
  lamp: 0xfff6e0,
  amber: 0xffb21f,
  yellow: 0xf2c230,
  paper: 0xf4ecd6,
  warm: 0xffc88a,
} as const;

/** The hall itself: half its width, half its length, and the height of the roof. */
export const SHELL = { x: 30, z: 46, y: 19 } as const;
/** The wall the upper tier stands on, all the way round behind the lower stands. */
const RING = { x: 20.5, z: 36.5, top: 9.6 } as const;
/** The underside of the roof's steel: what hangs in the hall hangs from here. */
export const ROOF_STEEL = SHELL.y - 2.9;

/** `color` at `k` times its brightness: how one lit mesh holds lamps and dim doorways at once. */
const shade = (color: number, k: number): number => new THREE.Color(color).multiplyScalar(k).getHex();
const blend = (a: number, b: number, t: number): number => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

export interface Hall {
  /** The parts with a picture on them, which cannot go into a kit. */
  meshes: THREE.Mesh[];
  dispose: () => void;
}

/**
 * The floor round the mat, with the light that falls on it painted in: what spills off the court, the glow of the
 * boards at the foot of the stands, and the carpet the players walk in on. `mat` is the mat's half-size.
 */
function floorTexture(banks: Bank[], mat: { x: number; z: number }): THREE.CanvasTexture {
  return paint(512, 1024, (c, w, h) => {
    const x = (metres: number) => ((metres + SHELL.x) / (SHELL.x * 2)) * w;
    const z = (metres: number) => ((metres + SHELL.z) / (SHELL.z * 2)) * h;
    const sx = w / (SHELL.x * 2);
    const sz = h / (SHELL.z * 2);
    c.fillStyle = hex(HALL.floor);
    c.fillRect(0, 0, w, h);
    // The way in from each end, a shade lighter, with a yellow edge.
    for (const bank of banks) {
      if (!bank.tunnel) continue;
      const from = Math.min(bank.front.z, bank.out.z * (mat.z + 0.6));
      const length = Math.abs(bank.front.z) - mat.z - 0.6;
      c.fillStyle = "#131b2a";
      c.fillRect(x(-1.7), z(from), 3.4 * sx, length * sz);
      c.fillStyle = "rgba(242, 194, 48, 0.4)";
      for (const edge of [-1.7, 1.62]) c.fillRect(x(edge), z(from), 0.08 * sx, length * sz);
    }
    // Light off the court, strongest at the mat's edge.
    c.save();
    c.translate(x(0), z(0));
    c.scale(sx, sz);
    const spill = c.createRadialGradient(0, 0, 4, 0, 0, 17);
    spill.addColorStop(0, "rgba(70, 150, 120, 0.42)");
    spill.addColorStop(0.45, "rgba(50, 110, 105, 0.2)");
    spill.addColorStop(1, "rgba(30, 60, 80, 0)");
    c.scale(1, 1.35);
    c.fillStyle = spill;
    c.fillRect(-18, -18, 36, 36);
    c.restore();
    // The boards along the foot of each stand, mirrored in the floor in front of them.
    for (const bank of banks) {
      const sideways = Math.abs(bank.out.x) > 0.5;
      const reach = 2.4;
      const fx = bank.front.x - bank.out.x * 0.2;
      const fz = bank.front.z - bank.out.z * 0.2;
      const g = c.createLinearGradient(x(fx), z(fz), x(fx - bank.out.x * reach), z(fz - bank.out.z * reach));
      g.addColorStop(0, "rgba(255, 190, 70, 0.34)");
      g.addColorStop(0.4, "rgba(255, 190, 70, 0.1)");
      g.addColorStop(1, "rgba(255, 190, 70, 0)");
      c.fillStyle = g;
      const half = bank.halfLength + 0.3;
      if (sideways) c.fillRect(x(Math.min(fx, fx - bank.out.x * reach)), z(-half), reach * sx, half * 2 * sz);
      else c.fillRect(x(-half), z(Math.min(fz, fz - bank.out.z * reach)), half * 2 * sx, reach * sz);
    }
  });
}

/** The upper tier, too far up and too dark to be people: rows of heads and shoulders painted on one sloping sheet. */
function upperTexture(): THREE.CanvasTexture {
  const texture = paint(512, 256, (c, w, h) => {
    c.fillStyle = "#060a12";
    c.fillRect(0, 0, w, h);
    const rnd = seeded(23);
    const rows = 8;
    const per = 18;
    const tall = h / rows;
    const shirts = ["#8f3b3b", "#355a8c", "#3f7a57", "#8a6a2f", "#6b4a86", "#9a9a9a", "#b5653a", "#3e8c93", "#c7c2b4", "#f2c230"];
    // From the back row forwards, so each row stands in front of the one behind.
    for (let row = rows - 1; row >= 0; row -= 1) {
      const foot = h - row * tall;
      // The back rows are lost in the dark under the roof.
      c.globalAlpha = 0.5 - 0.36 * (row / (rows - 1));
      for (let i = 0; i < per; i += 1) {
        const taken = rnd() < 0.9;
        const shirt = shirts[Math.floor(rnd() * shirts.length)]!;
        const mid = ((i + 0.5 + (row % 2) * 0.5) / per) * w;
        if (!taken) continue;
        for (const at of [mid, mid - w, mid + w]) {
          c.fillStyle = shirt;
          c.beginPath();
          c.ellipse(at, foot - tall * 0.2, w / per / 2.5, tall * 0.42, 0, Math.PI, 0);
          c.fill();
          c.fillStyle = "#d9a273";
          c.beginPath();
          c.arc(at, foot - tall * 0.66, tall * 0.19, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = "#1c1512";
          c.beginPath();
          c.arc(at, foot - tall * 0.7, tall * 0.2, Math.PI, 0);
          c.fill();
        }
      }
    }
    c.globalAlpha = 1;
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/** What is left of the run from `-half` to `half` once the stretches in `gaps` are taken out of it. */
function runs(half: number, gaps: Array<[number, number]>): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let from = -half;
  for (const [a, b] of [...gaps].sort((p, q) => p[0] - q[0])) {
    if (a > from) out.push([from, a]);
    from = Math.max(from, b);
  }
  if (from < half) out.push([from, half]);
  return out;
}

/**
 * One bank: a step for every row with the backs of its seats, stairways with a light on every step, a wall with
 * a board in front and a wall behind, the walk behind that, and a way in through the middle where there is one.
 */
function bankOf(far: Kit, glow: Kit, boards: Boards, bank: Bank): void {
  const sideways = Math.abs(bank.out.x) > 0.5;
  const along = { x: -bank.out.z, z: bank.out.x };
  const turn = Math.atan2(-bank.out.x, -bank.out.z);
  /** Where a point `back` metres behind the front of the bank and `side` metres along it is in the hall. */
  const at = (back: number, side: number): [number, number] => [bank.front.x + bank.out.x * back + along.x * side, bank.front.z + bank.out.z * back + along.z * side];
  /** A slab lying along the bank between `from` and `to`, `thick` metres deep, its middle `back` metres behind the front. */
  const slab = (kit: Kit, from: number, to: number, thick: number, height: number, color: number, back: number, y: number) => {
    const [x, z] = at(back, (from + to) / 2);
    kit.box(sideways ? thick : to - from, height, sideways ? to - from : thick, color, x, y, z);
  };
  const half = bank.halfLength + 0.3;
  const stairs: number[] = [];
  for (let seat = AISLE_EVERY - 1; seat < Math.floor((bank.halfLength * 2) / TIER.seat); seat += AISLE_EVERY) stairs.push(-bank.halfLength + (seat + 0.5) * TIER.seat);
  const way = bank.tunnel;
  const mouth: Array<[number, number]> = way ? [[-way.halfWidth, way.halfWidth]] : [];

  for (let row = 0; row < bank.rows; row += 1) {
    const floor = TIER.first + row * TIER.rise;
    const near = 1 - row / (bank.rows - 1);
    const open = way && row < way.rows ? mouth : [];
    // The front rows take some light off the court; the back ones are in the dark.
    for (const [a, b] of runs(half, open)) slab(far, a, b, TIER.depth, floor, blend(HALL.parapet, HALL.tier, 0.35 + 0.65 * near), row * TIER.depth + TIER.depth / 2, 0);
    const seats = runs(half, [...open, ...stairs.map((s): [number, number] => [s - TIER.seat / 2, s + TIER.seat / 2])]);
    for (const [a, b] of seats) slab(far, a, b, 0.06, 0.4, blend(HALL.parapet, HALL.seat, 0.3 + 0.7 * near), row * TIER.depth + TIER.depth - 0.07, floor);
    if (row === 0) continue;
    for (const s of stairs) {
      // No stairs where the way in has taken the rows away.
      if (way && row <= way.rows && Math.abs(s) < way.halfWidth) continue;
      // A half step up to each row, and a strip of light on its edge so the stairs can be found in the dark.
      slab(far, s - 0.25, s + 0.25, TIER.depth / 2, TIER.rise / 2, HALL.frame, row * TIER.depth - TIER.depth / 4, floor - TIER.rise);
      slab(glow, s - 0.2, s + 0.2, 0.03, 0.06, shade(HALL.amber, 0.3), row * TIER.depth - 0.015, floor - 0.08);
    }
  }

  // The wall in front of the first row: a board on its face, a line of light along its top.
  const wall = TIER.first + 0.42;
  for (const [a, b] of runs(half, mouth)) {
    slab(far, a, b, 0.16, wall, HALL.parapet, -0.08, 0);
    slab(glow, a, b, 0.05, 0.05, shade(HALL.amber, 0.55), -0.17, wall);
    const [x, z] = at(-0.17, (a + b) / 2);
    boards.strip(b - a, 0.7, x, 0.45, z, turn);
  }
  const top = TIER.first + bank.rows * TIER.rise;
  const depth = bank.rows * TIER.depth;
  slab(far, -half, half, 0.4, top + 1.1, HALL.parapet, depth + 0.2, 0);
  // The walk behind the last row, as far as the wall of the upper tier, and the doors off it.
  const ring = sideways ? RING.x - Math.abs(bank.front.x) : RING.z - Math.abs(bank.front.z);
  slab(far, -half, half, ring - depth - 0.4, 0.3, HALL.wall, (ring + depth + 0.4) / 2, top - 0.3);
  for (let side = -half + 3.5; side < half - 2; side += 7) {
    slab(glow, side - 0.9, side + 0.9, 0.05, 2.3, shade(HALL.warm, 0.22), ring - 0.03, top);
    slab(glow, side - 0.3, side + 0.3, 0.05, 0.16, shade(0x4dff9a, 0.4), ring - 0.05, top + 2.45);
  }

  if (!way) return;
  // The way in: a gate in the line of the front wall with the event's name over it, and a passage under a deck
  // level with the row behind. On the deck stands a television camera: this is a final.
  const high = TIER.first + way.rows * TIER.rise;
  const deep = way.rows * TIER.depth;
  for (const s of [-1, 1]) {
    slab(far, s * (way.halfWidth + 0.3) - 0.3, s * (way.halfWidth + 0.3) + 0.3, 0.6, high + 0.5, HALL.parapet, -0.1, 0);
    slab(far, s * way.halfWidth - 0.08, s * way.halfWidth + 0.08, deep, high + 0.5, HALL.parapet, deep / 2, 0);
    slab(glow, s * way.halfWidth - 0.03, s * way.halfWidth + 0.03, 0.05, high - 0.9, shade(HALL.amber, 0.5), -0.42, 0.2);
  }
  slab(far, -way.halfWidth - 0.6, way.halfWidth + 0.6, 0.6, 1.0, HALL.parapet, -0.1, high - 0.5);
  slab(far, -way.halfWidth, way.halfWidth, deep, 0.3, HALL.tier, deep / 2, high - 0.3);
  slab(far, -way.halfWidth, way.halfWidth, 0.2, high, HALL.dark, deep - 0.1, 0);
  const [x, z] = at(-0.41, 0);
  boards.strip(way.halfWidth * 2 + 1.0, 0.8, x, high - 0.4, z, turn);

  const [cx, cz] = at(0.9, 0.5);
  const local = (side: number, y: number, back: number): [number, number, number] => [cx + along.x * side + bank.out.x * back, y, cz + along.z * side + bank.out.z * back];
  for (const [side, back] of [
    [-0.32, 0.25],
    [0.32, 0.25],
    [0, -0.35],
  ] as const) far.rod(0.025, HALL.steel, local(side, high, back), local(0, high + 1.25, 0), 4);
  far.box(0.3, 0.28, 0.62, HALL.frame, cx, high + 1.25, cz, turn);
  far.rod(0.085, HALL.frame, local(0, high + 1.4, -0.3), local(0, high + 1.39, -0.62), 8);
  far.rod(0.105, 0x0c0f15, local(0, high + 1.39, -0.62), local(0, high + 1.388, -0.72), 8);
  far.box(0.2, 0.14, 0.12, 0x0c0f15, ...local(0, high + 1.5, 0.36), turn);
  glow.add(new THREE.SphereGeometry(0.035, 6, 4), shade(0xff3524, 0.75), local(0.09, high + 1.56, -0.22));
  // Whoever works it, in black, behind the eyepiece.
  const [ox, , oz] = local(0, 0, 0.85);
  far.box(0.36, 0.85, 0.24, 0x161a22, ox, high, oz, turn);
  far.add(new THREE.SphereGeometry(0.2, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0x1b212c, [ox, high + 0.85, oz], [0, turn, 0], [1, 2.6, 0.65]);
  far.add(new THREE.SphereGeometry(0.115, 8, 6), 0xd9a273, [ox, high + 1.58, oz]);
  far.add(new THREE.SphereGeometry(0.122, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.5), 0x1c1512, [ox, high + 1.59, oz], [0, turn, 0]);
}

/** The roof's steel: a truss across the hall every few metres, tied together along its length, with the house lights under it. */
function roof(far: Kit, glow: Kit): void {
  const low = ROOF_STEEL;
  const high = SHELL.y - 1.2;
  const span = SHELL.x - 0.6;
  const BAYS = 10;
  for (let z = -40; z <= 40; z += 8) {
    far.rod(0.1, HALL.truss, [-span, low, z], [span, low, z], 4);
    far.rod(0.1, HALL.truss, [-span, high, z], [span, high, z], 4);
    for (let i = 0; i < BAYS; i += 1) {
      const a = -span + (i * span * 2) / BAYS;
      const b = -span + ((i + 1) * span * 2) / BAYS;
      far.rod(0.07, HALL.truss, [a, i % 2 === 0 ? low : high, z], [b, i % 2 === 0 ? high : low, z], 4);
    }
    // The house lights are down for the match: a glimmer, enough to show how high the roof is.
    for (const x of [-22, -13, 13, 22]) glow.box(0.5, 0.06, 0.5, shade(HALL.warm, 0.3), x, low - 0.12, z);
  }
  for (const x of [-20, -10, 0, 10, 20]) far.rod(0.08, HALL.truss, [x, high, -SHELL.z + 1], [x, high, SHELL.z - 1], 4);
}

/**
 * The building round the court: floor, walls and roof, the four banks with their boards, the upper tier above a
 * wall that runs right round, the big screens, and the ways in. Plain shapes go into the kits it is given.
 */
export function buildHall(far: Kit, glow: Kit, boards: Boards, banks: Bank[], mat: { x: number; z: number }): Hall {
  const owned: Array<{ dispose: () => void }> = [];
  const keep = <T extends { dispose: () => void }>(x: T): T => {
    owned.push(x);
    return x;
  };

  // Walls and roof are one box seen from inside, lighter at the foot where the haze takes the light of the court.
  const box = keep(new THREE.BoxGeometry(SHELL.x * 2, SHELL.y, SHELL.z * 2).translate(0, SHELL.y / 2, 0));
  const low = new THREE.Color(HALL.haze);
  const high = new THREE.Color(HALL.dark);
  const corners = box.attributes.position!;
  const tints = new Float32Array(corners.count * 3);
  for (let i = 0; i < corners.count; i += 1) (corners.getY(i) < 1 ? low : high).toArray(tints, i * 3);
  box.setAttribute("color", new THREE.BufferAttribute(tints, 3));
  const shell = new THREE.Mesh(box, keep(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));

  const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(SHELL.x * 2, SHELL.z * 2)), keep(new THREE.MeshBasicMaterial({ map: keep(floorTexture(banks, mat)) })));
  floor.rotation.x = -Math.PI / 2;

  for (const bank of banks) bankOf(far, glow, boards, bank);

  // The wall behind the stands, with a ribbon of board round its top, and gates at floor level in the corners.
  for (const s of [-1, 1]) {
    far.box(0.4, RING.top + 0.9, RING.z * 2 + 0.4, HALL.wall, s * (RING.x + 0.2), 0, 0);
    far.box(RING.x * 2 + 0.4, RING.top + 0.9, 0.4, HALL.wall, 0, 0, s * (RING.z + 0.2));
    boards.strip(RING.z * 2, 0.75, s * (RING.x - 0.02), RING.top - 0.1, 0, (-s * Math.PI) / 2);
    boards.strip(RING.x * 2, 0.75, 0, RING.top - 0.1, s * (RING.z - 0.02), s === 1 ? Math.PI : 0);
    for (const e of [-1, 1]) {
      glow.box(0.05, 2.7, 3.2, shade(HALL.warm, 0.26), s * (RING.x - 0.03), 0, e * 17);
      glow.box(0.05, 0.1, 3.6, shade(HALL.amber, 0.5), s * (RING.x - 0.03), 2.8, e * 17);
    }
  }

  // The upper tier: one sloping sheet a side, rising from the top of that wall into the dark under the roof.
  const rise = 6.2;
  const sheet = (ax: number, az: number, bx: number, bz: number, ox: number, oz: number, repeat: number): number[] => {
    const reach = SHELL.x - RING.x - 0.4;
    const y = RING.top + 0.9;
    // Two triangles: along the front edge from a to b, then up and back by `reach`.
    const p = [
      [ax, y, az, 0, 0],
      [bx, y, bz, repeat, 0],
      [bx + ox * reach, y + rise, bz + oz * reach, repeat, 1],
      [ax + ox * reach, y + rise, az + oz * reach, 0, 1],
    ];
    return [0, 1, 2, 0, 2, 3].flatMap((i) => p[i]!);
  };
  const sheets = [
    ...sheet(RING.x + 0.4, SHELL.z, RING.x + 0.4, -SHELL.z, 1, 0, 12),
    ...sheet(-RING.x - 0.4, -SHELL.z, -RING.x - 0.4, SHELL.z, -1, 0, 12),
    ...sheet(-RING.x - 0.4, RING.z + 0.4, RING.x + 0.4, RING.z + 0.4, 0, 1, 6),
    ...sheet(RING.x + 0.4, -RING.z - 0.4, -RING.x - 0.4, -RING.z - 0.4, 0, -1, 6),
  ];
  const upper = keep(new THREE.BufferGeometry());
  const packed = new THREE.InterleavedBuffer(new Float32Array(sheets), 5);
  upper.setAttribute("position", new THREE.InterleavedBufferAttribute(packed, 3, 0));
  upper.setAttribute("uv", new THREE.InterleavedBufferAttribute(packed, 2, 3));
  const tier = new THREE.Mesh(upper, keep(new THREE.MeshBasicMaterial({ map: keep(upperTexture()), side: THREE.DoubleSide })));

  roof(far, glow);

  // Big screens: one in each corner, turned to the court, and one high over each end.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * (RING.x - 2.4);
      const z = sz * 17.5;
      const turn = Math.atan2(-x, sz * 4 - z);
      far.box(7.7, 4.5, 0.3, HALL.frame, x + Math.sin(turn) * -0.2, 3.35, z + Math.cos(turn) * -0.2, turn);
      for (const leg of [-2.6, 2.6]) far.post(0.12, 3.4, HALL.frame, x + Math.cos(turn) * leg - Math.sin(turn) * 0.3, 0, z - Math.sin(turn) * leg - Math.cos(turn) * 0.3, 6);
      boards.screen(7.3, 4.1, x, 5.6, z, turn);
    }
  }
  for (const s of [-1, 1]) {
    const z = s * (RING.z - 1.5);
    far.box(10.4, 6, 0.3, HALL.frame, 0, 9.4, z + s * 0.2);
    for (const x of [-4.5, 4.5]) far.rod(0.06, HALL.truss, [x, 15.4, z + s * 0.2], [x, ROOF_STEEL, z + s * 0.2], 4);
    boards.screen(10, 5.6, 0, 12.4, z, s === 1 ? Math.PI : 0);
  }

  return {
    meshes: [shell, floor, tier],
    dispose() {
      for (const o of owned) o.dispose();
    },
  };
}
