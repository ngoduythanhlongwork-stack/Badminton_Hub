import * as THREE from "three";
import { fitLettering, hex, paint, PALETTE, seeded } from "../look";
import type { Kit } from "./kit";

/** Where the classroom block's corridor begins, behind the far baseline. */
const FRONT = -15;
const LENGTH = 34;
const STOREY = 3.5;
/** The yard's walls. */
export const WALL = { x: 18, near: 18, far: -25 };

/** The two-storey classroom block: a corridor behind columns, doors and shuttered windows, a tiled roof. */
function block(kit: Kit): void {
  const half = LENGTH / 2;
  const back = FRONT - 2.2;
  // Plinth and two steps up to the corridor.
  kit.box(LENGTH + 0.6, 0.3, 9.6, PALETTE.stone, 0, 0, FRONT - 4.5);
  kit.box(LENGTH - 6, 0.15, 0.5, PALETTE.stone, 0, 0, FRONT + 0.45);
  // Classroom wall, with the darker band paint along its foot on each floor.
  kit.box(LENGTH, STOREY * 2 + 0.6, 0.3, PALETTE.wall, 0, 0.3, back);
  for (const floor of [0, 1]) kit.box(LENGTH, 0.9, 0.04, PALETTE.wallShade, 0, 0.3 + floor * STOREY, back + 0.17);
  // Upper corridor floor and its parapet.
  kit.box(LENGTH + 0.3, 0.22, 2.5, 0xe6dcc0, 0, 0.3 + STOREY - 0.22, FRONT - 1.05);
  kit.box(LENGTH, 0.85, 0.14, PALETTE.wall, 0, 0.3 + STOREY, FRONT + 0.1);
  kit.box(LENGTH + 0.1, 0.07, 0.24, 0xe6dcc0, 0, 0.3 + STOREY + 0.85, FRONT + 0.1);
  // End walls.
  for (const x of [-half, half]) kit.box(0.3, STOREY * 2 + 0.6, 2.5, PALETTE.wall, x, 0.3, FRONT - 1.1);

  const bays = 8;
  const bay = LENGTH / bays;
  for (let i = 0; i <= bays; i += 1) kit.box(0.36, STOREY * 2 + 0.3, 0.36, 0xf5d77a, -half + i * bay, 0.3, FRONT + 0.05);
  for (let floor = 0; floor < 2; floor += 1) {
    const y = 0.3 + floor * STOREY;
    for (let i = 0; i < bays; i += 1) {
      const x = -half + (i + 0.5) * bay;
      const z = back + 0.17;
      // Door: a dark opening between two green leaves, one of them ajar.
      kit.box(1.3, 2.3, 0.05, 0x2a2622, x - 1.05, y, z);
      kit.box(0.6, 2.25, 0.05, PALETTE.shutter, x - 1.4, y, z + 0.04);
      kit.box(0.6, 2.25, 0.05, PALETTE.shutter, x - 0.5, y, z + 0.28, 1.0);
      // Window with louvred shutters folded back against the wall.
      kit.box(1.5, 1.25, 0.05, 0x39413d, x + 0.95, y + 1.0, z);
      for (const side of [-1, 1]) {
        kit.box(0.42, 1.25, 0.05, PALETTE.shutter, x + 0.95 + side * 0.98, y + 1.0, z + 0.03);
        for (let k = 0; k < 5; k += 1) kit.box(0.36, 0.03, 0.03, 0x24634a, x + 0.95 + side * 0.98, y + 1.12 + k * 0.23, z + 0.07);
      }
      // Bars across the opening.
      for (let k = 0; k < 4; k += 1) kit.box(0.03, 1.25, 0.03, 0xd9d3c4, x + 0.5 + k * 0.3, y + 1.0, z + 0.04);
      // An air vent above each door.
      for (let k = 0; k < 3; k += 1) kit.box(0.9, 0.06, 0.05, PALETTE.wallShade, x - 1.05, y + 2.55 + k * 0.14, z + 0.01);
    }
  }
  // Roof: a tiled slope that overhangs the corridor, and the ridge.
  const top = 0.3 + STOREY * 2 + 0.3;
  kit.add(new THREE.BoxGeometry(LENGTH + 1.4, 0.18, 6.2), PALETTE.roof, [0, top + 1.05, FRONT - 2.2], [0.36, 0, 0]);
  for (let i = 0; i < 28; i += 1) kit.add(new THREE.BoxGeometry(0.06, 0.05, 6.2), 0x9c4532, [-half - 0.5 + i * ((LENGTH + 1) / 27), top + 1.16, FRONT - 2.2], [0.36, 0, 0]);
  kit.box(LENGTH + 1.4, 0.22, 0.3, 0x9c4532, 0, top + 2.1, FRONT - 5.1);
  kit.box(LENGTH + 0.4, 0.3, 0.3, 0xe6dcc0, 0, top - 0.02, FRONT + 0.1);

  // The school drum on its stand, by the middle door.
  const dx = 1.9;
  const dz = FRONT - 1.0;
  kit.add(new THREE.CylinderGeometry(0.42, 0.42, 0.75, 16), 0x8e2f22, [dx, 1.25, dz], [0, 0, Math.PI / 2]);
  kit.add(new THREE.CylinderGeometry(0.47, 0.47, 0.5, 16), 0xa33a2a, [dx, 1.25, dz], [0, 0, Math.PI / 2]);
  for (const side of [-1, 1]) kit.add(new THREE.CylinderGeometry(0.4, 0.4, 0.03, 16), 0xe9dcc0, [dx + side * 0.39, 1.25, dz], [0, 0, Math.PI / 2]);
  for (const sx of [-0.3, 0.3]) for (const sz of [-0.3, 0.3]) kit.rod(0.03, PALETTE.trunk, [dx + sx, 0.3, dz + sz * 1.3], [dx + sx * 0.6, 0.9, dz + sz * 0.5]);

  // Two loudspeakers on the corner column.
  for (const turn of [0.5, -0.9]) kit.add(new THREE.ConeGeometry(0.26, 0.5, 12, 1, true), 0xb9bdc0, [-half + 0.2 * Math.sin(turn), 6.6, FRONT + 0.45], [Math.PI / 2, 0, turn]);

  // Planters along the foot of the corridor.
  for (let i = 0; i < 4; i += 1) {
    const x = -half + 2.4 + i * 8.6 + (i > 1 ? 3 : 0);
    kit.box(3.4, 0.4, 0.8, 0xb5533c, x, 0, FRONT + 1.3);
    for (let k = 0; k < 5; k += 1) kit.add(new THREE.IcosahedronGeometry(0.42, 0), k % 2 ? PALETTE.leaf : PALETTE.leafLight, [x - 1.3 + k * 0.65, 0.62, FRONT + 1.3], [k, k * 2, 0], [1, 0.8, 0.9]);
  }
}

/** The wall round the yard: solid at the sides, railings and a gate at the street end, and the street's houses beyond. */
function perimeter(kit: Kit): void {
  const rnd = seeded(23);
  const { x: X, near: N, far: F } = WALL;
  for (const x of [-X, X]) {
    kit.box(0.24, 2.0, N - F, PALETTE.wall, x, 0, (N + F) / 2);
    kit.box(0.34, 0.1, N - F, PALETTE.roof, x, 2.0, (N + F) / 2);
    kit.box(0.26, 0.5, N - F, PALETTE.wallShade, x, 0, (N + F) / 2);
  }
  // Street end: low wall, posts, iron railings.
  const gate = 2.4;
  for (const side of [-1, 1]) {
    const from = side * gate;
    const to = side * X;
    kit.box(Math.abs(to - from), 0.7, 0.24, PALETTE.wall, (from + to) / 2, 0, N);
    for (let k = 0; k <= 5; k += 1) {
      const px = from + ((to - from) * k) / 5;
      kit.box(0.34, 2.1, 0.34, 0xf5d77a, px, 0, N);
      kit.box(0.44, 0.1, 0.44, PALETTE.roof, px, 2.1, N);
    }
    for (const y of [0.95, 1.85]) kit.box(Math.abs(to - from), 0.04, 0.04, PALETTE.shutter, (from + to) / 2, y, N);
    const bars = Math.floor(Math.abs(to - from) / 0.26);
    for (let k = 1; k < bars; k += 1) kit.box(0.03, 1.25, 0.03, PALETTE.shutter, from + ((to - from) * k) / bars, 0.7, N);
  }
  // Gate leaves, pulled half open.
  for (const side of [-1, 1]) {
    for (let k = 0; k < 7; k += 1) kit.box(0.03, 1.9, 0.03, 0x2b5d8a, side * (gate - 0.1) + side * -0.02 * k, 0.1, N + 0.15 + k * 0.17);
    for (const y of [0.15, 1.0, 1.95]) kit.box(0.04, 0.05, 1.15, 0x2b5d8a, side * (gate - 0.16), y, N + 0.7);
  }
  // Tube houses across the street and behind the side walls: tall, narrow, each its own colour.
  const paints = [0xe9d8b4, 0xcfe3d4, 0xf1c7b0, 0xd6dff0, 0xf3e3a1, 0xe2cfe0];
  const houses = (count: number, place: (i: number) => [number, number, number, number]) => {
    for (let i = 0; i < count; i += 1) {
      const [x, z, w, ry] = place(i);
      const h = 7 + Math.floor(rnd() * 3) * 3.2;
      const color = paints[Math.floor(rnd() * paints.length)]!;
      kit.box(w, h, 7, color, x, 0, z, ry);
      kit.box(w + 0.3, 0.25, 7.3, 0xb9b2a4, x, h, z, ry);
      // A balcony door and a window on each floor of the face that looks into the yard.
      const inward: [number, number] = ry === 0 ? [0, -1] : [x > 0 ? -1 : 1, 0];
      for (let y = 3.4; y < h - 1.5; y += 3.2) {
        for (const across of [-0.27, 0.27]) {
          const ox = inward[0] * 3.52 + (ry === 0 ? across * w : 0);
          const oz = inward[1] * 3.52 + (ry === 0 ? 0 : across * w);
          kit.box(w * 0.26, across < 0 ? 2.0 : 1.2, 0.06, 0x4a5560, x + ox, y + (across < 0 ? 0 : 0.8), z + oz, ry);
        }
        kit.box(w * 0.92, 0.08, 0.7, 0xb9b2a4, x + inward[0] * 3.8, y - 0.05, z + inward[1] * 3.8, ry);
      }
    }
  };
  houses(9, (i) => [-18 + i * 4.5, N + 9, 4.3, 0]);
  houses(7, (i) => [-X - 6, F + 6 + i * 6, 5.8, Math.PI / 2]);
  houses(7, (i) => [X + 6, F + 6 + i * 6, 5.8, Math.PI / 2]);
}

/** Things left around a yard where people play after school. */
function furniture(kit: Kit): Array<{ x: number; z: number; turn: number }> {
  const seats: Array<{ x: number; z: number; turn: number }> = [];
  // Stone benches: a slab on two legs with a slab for a back. `turn` faces the seat towards the court.
  const bench = (x: number, z: number, turn: number) => {
    const g = (w: number, h: number, d: number, ox: number, y: number, oz: number, color: number = PALETTE.stone) => {
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      kit.box(w, h, d, color, x + ox * c + oz * s, y, z - ox * s + oz * c, turn);
    };
    g(1.7, 0.08, 0.46, 0, 0.4, 0);
    g(1.7, 0.42, 0.07, 0, 0.5, -0.24, 0xb7b3a8);
    for (const ox of [-0.62, 0.62]) g(0.12, 0.4, 0.4, ox, 0, 0, 0x94908a);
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
  };
  bag(-6.2, -3.4, 0xd94f7c, 0.4);
  bag(-6.35, -0.6, 0x2f6fd0, -0.3);
  bag(6.3, 2.5, 0x3f8f4a, 2.6);
  kit.add(new THREE.BoxGeometry(0.72, 0.1, 0.26), 0x1f2a44, [6.35, 0.06, -5.5], [0, 0.5, 0]);
  // A tube of shuttles left on a bench.
  kit.add(new THREE.CylinderGeometry(0.04, 0.04, 0.4, 8), 0xf2efe6, [6.9, 0.52, 3.0], [Math.PI / 2, 0, 0.3]);

  // Drinking water: a blue bottle upside down on its stand, cups beside it.
  kit.box(0.36, 0.85, 0.36, 0xf2efe6, 6.9, 0, 0.4);
  kit.post(0.15, 0.4, 0x6fb7e6, 6.9, 0.85, 0.4, 12);
  kit.post(0.05, 0.12, 0xe0452f, 6.62, 0, 0.62, 8);

  // The chalk scoreboard's legs; the board itself is drawn by the scene, since its numbers change.
  for (const side of [-1, 1]) {
    kit.rod(0.025, PALETTE.trunk, [-4.62, 0, -0.98 + side * 0.4], [-4.8, 1.45, -0.98 + side * 0.4]);
    kit.rod(0.025, PALETTE.trunk, [-5.2, 0, -0.98 + side * 0.4], [-4.82, 1.2, -0.98 + side * 0.4]);
  }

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
  return seats;
}

const FLAG = { x: 9.6, z: -11.5, top: 8.6, width: 2.4, height: 1.6 };

const SCHOOL_NAME = "TRƯỜNG TIỂU HỌC SÂN CẦU";

/** Words on cloth and board: the banner along the upper corridor and the name over the middle door. */
function signs(group: THREE.Group, keep: <T extends { dispose: () => void }>(x: T) => T): void {
  const banner = keep(
    paint(1024, 96, (c, w, h) => {
      c.fillStyle = hex(PALETTE.flag);
      c.fillRect(0, 0, w, h);
      c.strokeStyle = hex(PALETTE.star);
      c.lineWidth = 3;
      c.strokeRect(6, 6, w - 12, h - 12);
      c.fillStyle = hex(PALETTE.star);
      c.font = '700 52px "Barlow Condensed", "Arial Narrow", sans-serif';
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("THI ĐUA DẠY TỐT – HỌC TỐT", w / 2, h / 2 + 3);
    }),
  );
  const cloth = new THREE.Mesh(keep(new THREE.PlaneGeometry(8.5, 0.8)), keep(new THREE.MeshBasicMaterial({ map: banner })));
  cloth.position.set(-6.4, 0.3 + STOREY + 0.43, FRONT + 0.26);
  group.add(cloth);

  const name = keep(
    paint(512, 96, (c, w, h) => {
      c.fillStyle = "#1f3f7a";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#f6f1e1";
      fitLettering(c, SCHOOL_NAME, 44, w - 36);
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(SCHOOL_NAME, w / 2, h / 2 + 2);
    }),
  );
  const board = new THREE.Mesh(keep(new THREE.PlaneGeometry(4.6, 0.86)), keep(new THREE.MeshBasicMaterial({ map: name })));
  board.position.set(6.4, 0.3 + STOREY + 0.43, FRONT + 0.26);
  group.add(board);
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

export function buildSchool(kit: Kit): School {
  const group = new THREE.Group();
  const owned: Array<{ dispose: () => void }> = [];
  const keep = <T extends { dispose: () => void }>(x: T): T => {
    owned.push(x);
    return x;
  };
  block(kit);
  perimeter(kit);
  const seats = furniture(kit);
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
