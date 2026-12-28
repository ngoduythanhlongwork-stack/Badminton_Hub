import * as THREE from "three";
import { COURT } from "../../sim/court";
import { hex, paint, PALETTE, seeded, toon } from "../look";
import type { Kit } from "./kit";

/** The yard is square, this many metres across, centred on the net. */
export const YARD = 64;
/** Painted surface around the lines. */
const APRON = { x: 0.9, z: 1.3 };

/** Poured concrete in slabs, with the stains, cracks and chalk a schoolyard collects. */
function groundTexture(shade: Array<{ x: number; z: number; r: number }>): THREE.CanvasTexture {
  const size = 2048;
  const perMetre = size / YARD;
  const rnd = seeded(11);
  return paint(size, size, (c) => {
    const px = (metres: number) => (metres + YARD / 2) * perMetre;
    c.fillStyle = hex(PALETTE.concrete);
    c.fillRect(0, 0, size, size);
    // Slabs, each a slightly different grey.
    const slab = 3 * perMetre;
    for (let y = 0; y < size; y += slab) {
      for (let x = 0; x < size; x += slab) {
        const v = Math.floor(rnd() * 16) - 8;
        c.fillStyle = v > 0 ? `rgba(255,255,255,${v / 160})` : `rgba(0,0,0,${-v / 130})`;
        c.fillRect(x, y, slab, slab);
      }
    }
    c.strokeStyle = "rgba(60, 52, 40, 0.35)";
    c.lineWidth = 2;
    for (let i = 0; i <= size; i += slab) {
      c.beginPath();
      c.moveTo(i, 0);
      c.lineTo(i, size);
      c.moveTo(0, i);
      c.lineTo(size, i);
      c.stroke();
    }
    // Damp stains and worn patches.
    for (let i = 0; i < 90; i += 1) {
      const x = rnd() * size;
      const y = rnd() * size;
      const r = 20 + rnd() * 90;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      const dark = rnd() < 0.6;
      g.addColorStop(0, dark ? "rgba(70, 62, 48, 0.16)" : "rgba(255, 250, 235, 0.14)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // Cracks.
    c.strokeStyle = "rgba(50, 44, 36, 0.5)";
    c.lineWidth = 1.4;
    for (let i = 0; i < 26; i += 1) {
      let x = rnd() * size;
      let y = rnd() * size;
      let a = rnd() * Math.PI * 2;
      c.beginPath();
      c.moveTo(x, y);
      for (let k = 0; k < 9; k += 1) {
        a += (rnd() - 0.5) * 1.2;
        x += Math.cos(a) * (8 + rnd() * 22);
        y += Math.sin(a) * (8 + rnd() * 22);
        c.lineTo(x, y);
      }
      c.stroke();
    }
    // Shade under the trees: a broken patch of dark, the way leaves let the sun through.
    for (const s of shade) {
      for (let i = 0; i < 110; i += 1) {
        const a = rnd() * Math.PI * 2;
        const d = Math.sqrt(rnd()) * s.r;
        const r = (0.5 + rnd() * 0.9) * perMetre;
        c.fillStyle = "rgba(40, 52, 44, 0.085)";
        c.beginPath();
        c.ellipse(px(s.x + Math.cos(a) * d), px(s.z + Math.sin(a) * d), r, r * (0.6 + rnd() * 0.4), rnd() * 3, 0, Math.PI * 2);
        c.fill();
      }
    }
    // Hopscotch chalked beside the court.
    c.save();
    c.translate(px(-6.3), px(4.2));
    c.strokeStyle = "rgba(255, 255, 255, 0.75)";
    c.fillStyle = "rgba(255, 255, 255, 0.8)";
    c.lineWidth = 2.5;
    c.font = "600 13px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    const sq = 0.55 * perMetre;
    const cells: Array<[number, number]> = [
      [0, 0],
      [0, 1],
      [-0.5, 2],
      [0.5, 2],
      [0, 3],
      [-0.5, 4],
      [0.5, 4],
      [0, 5],
    ];
    cells.forEach(([cx, cy], i) => {
      c.strokeRect(cx * sq - sq / 2 + (rnd() - 0.5) * 2, cy * sq, sq, sq);
      c.fillText(String(i + 1), cx * sq, cy * sq + sq / 2);
    });
    c.restore();
  });
}

/** The court as paint on concrete: green that has worn thin where feet land, and lines with chips out of them. */
function courtTexture(): { texture: THREE.CanvasTexture; width: number; length: number } {
  const width = (COURT.halfWidth + APRON.x) * 2;
  const length = (COURT.halfLength + APRON.z) * 2;
  const W = 1024;
  const H = 2048;
  const rnd = seeded(7);
  const texture = paint(W, H, (c) => {
    const x = (metres: number) => ((metres + width / 2) / width) * W;
    const z = (metres: number) => ((metres + length / 2) / length) * H;
    const sx = W / width;
    const sz = H / length;
    c.fillStyle = hex(PALETTE.court);
    c.fillRect(0, 0, W, H);
    // Roller marks along the court.
    for (let i = 0; i < 46; i += 1) {
      c.fillStyle = rnd() < 0.5 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.05)";
      c.fillRect(rnd() * W, 0, 12 + rnd() * 40, H);
    }
    // Worn where players stand and turn: the base positions and in front of the net.
    const worn: Array<[number, number, number]> = [
      [0, 3.2, 1.7],
      [0, -3.2, 1.7],
      [0.8, 5.6, 1.2],
      [-0.8, -5.6, 1.2],
      [-1.2, 1.6, 1.0],
      [1.2, -1.6, 1.0],
    ];
    for (const [wx, wz, r] of worn) {
      for (let i = 0; i < 60; i += 1) {
        const a = rnd() * Math.PI * 2;
        const d = rnd() * r;
        c.fillStyle = "rgba(128, 190, 150, 0.03)";
        c.beginPath();
        c.ellipse(x(wx + Math.cos(a) * d), z(wz + Math.sin(a) * d), (0.2 + rnd() * 0.5) * sx, (0.2 + rnd() * 0.6) * sz, 0, 0, Math.PI * 2);
        c.fill();
      }
    }
    // Lines.
    c.fillStyle = hex(PALETTE.line);
    const t = 0.04;
    const line = (x1: number, z1: number, x2: number, z2: number) => c.fillRect(x(Math.min(x1, x2) - t / 2), z(Math.min(z1, z2) - t / 2), (Math.abs(x2 - x1) + t) * sx, (Math.abs(z2 - z1) + t) * sz);
    const { halfLength: L, halfWidth: HW, singlesHalfWidth: S, shortService: SS } = COURT;
    for (const lx of [-HW, HW, -S, S]) line(lx, -L, lx, L);
    for (const lz of [-L, L, -SS, SS, -(L - 0.76), L - 0.76]) line(-HW, lz, HW, lz);
    line(0, SS, 0, L);
    line(0, -SS, 0, -L);
    // Chips: bits of line and paint that have lifted.
    for (let i = 0; i < 520; i += 1) {
      c.fillStyle = rnd() < 0.7 ? "rgba(46, 125, 87, 0.9)" : "rgba(170, 160, 140, 0.5)";
      c.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 5, 1 + rnd() * 3);
    }
    // The paint's edge is not a ruled line.
    c.fillStyle = hex(PALETTE.concrete);
    for (let i = 0; i < 400; i += 1) {
      const along = rnd();
      const depth = rnd() * 3.5;
      if (i % 4 === 0) c.fillRect(along * W, 0, 10 + rnd() * 30, depth);
      else if (i % 4 === 1) c.fillRect(along * W, H - depth, 10 + rnd() * 30, depth);
      else if (i % 4 === 2) c.fillRect(0, along * H, depth, 10 + rnd() * 30);
      else c.fillRect(W - depth, along * H, depth, 10 + rnd() * 30);
    }
  });
  return { texture, width, length };
}

/** A loose weave for the net, one cell of it; the mesh repeats it. */
export function netTexture(): THREE.CanvasTexture {
  const texture = paint(64, 64, (c) => {
    c.clearRect(0, 0, 64, 64);
    c.strokeStyle = "rgba(26, 34, 30, 0.9)";
    c.lineWidth = 5;
    c.strokeRect(0, 0, 64, 64);
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(86, 10);
  return texture;
}

export interface Yard {
  group: THREE.Group;
  dispose: () => void;
}

/**
 * The ground, the painted court and the net. Solid pieces (posts and their bases) go into `kit` with the rest of
 * the yard's furniture.
 */
export function buildYard(kit: Kit, shade: Array<{ x: number; z: number; r: number }>, anisotropy: number): Yard {
  const group = new THREE.Group();
  const owned: Array<{ dispose: () => void }> = [];
  const keep = <T extends { dispose: () => void }>(x: T): T => {
    owned.push(x);
    return x;
  };

  const groundMap = keep(groundTexture(shade));
  groundMap.anisotropy = anisotropy;
  const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(YARD, YARD)), keep(toon(0xffffff, { map: groundMap })));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  const court = courtTexture();
  keep(court.texture).anisotropy = anisotropy;
  const paintMesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(court.width, court.length)), keep(toon(0xffffff, { map: court.texture })));
  paintMesh.rotation.x = -Math.PI / 2;
  paintMesh.position.y = 0.006;
  paintMesh.receiveShadow = true;
  group.add(paintMesh);

  // Net: a mesh panel under a white tape. The tape sags 26 mm at the centre in a real net; it is drawn straight.
  const W = COURT.halfWidth;
  const panel = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(W * 2, 0.76)),
    keep(new THREE.MeshBasicMaterial({ map: keep(netTexture()), transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })),
  );
  panel.position.set(0, COURT.netCentre - 0.38, 0);
  group.add(panel);
  kit.box(W * 2, 0.07, 0.03, PALETTE.line, 0, COURT.netCentre - 0.065, 0);
  // Posts stood in old tyres filled with concrete, the way a yard net is kept upright.
  for (const x of [-W - 0.02, W + 0.02]) {
    kit.post(0.035, COURT.netPost, 0x3a4a5a, x, 0, 0);
    kit.add(new THREE.TorusGeometry(0.24, 0.1, 8, 18), PALETTE.ink, [x, 0.1, 0], [Math.PI / 2, 0, 0]);
    kit.post(0.2, 0.17, PALETTE.stone, x, 0, 0, 14);
  }
  return {
    group,
    dispose() {
      for (const o of owned) o.dispose();
    },
  };
}
