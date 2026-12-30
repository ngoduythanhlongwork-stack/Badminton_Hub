import * as THREE from "three";
import { COURT } from "../../sim/court";
import { hex, paint, PALETTE, seeded, toon } from "../look";
import type { Kit } from "./kit";
import type { Shade } from "./shade";
import type { TreeSpot } from "./tree";

/** The part of the yard that is painted in detail: from the school's steps to the street wall, side wall to side wall. */
export const GROUND = { x0: -18.5, x1: 18.5, z0: -15.2, z1: 18.5 };
/** Painted surface around the lines. */
const APRON = { x: 0.9, z: 1.3 };
/** The tiled walk along the foot of the school ends here. */
const WALK = -12.7;
const PETALS = ["#e8472c", "#d23a25", "#ff7a42"];

/** Poured concrete in slabs, a tiled walk by the school, chalk games, fallen petals, and every standing shadow. */
function groundTexture(shade: Shade, trees: TreeSpot[], crownRadius: number): THREE.CanvasTexture {
  const size = 2048;
  const rnd = seeded(11);
  const { x0, x1, z0, z1 } = GROUND;
  return paint(size, size, (c) => {
    const sx = size / (x1 - x0);
    const sz = size / (z1 - z0);
    // From here on one unit is a metre: x across, z down the picture.
    c.setTransform(sx, 0, 0, sz, -x0 * sx, -z0 * sz);
    c.fillStyle = hex(PALETTE.concrete);
    c.fillRect(x0, z0, x1 - x0, z1 - z0);
    const blot = (x: number, z: number, r: number, rgb: string, alpha: number) => {
      const g = c.createRadialGradient(x, z, 0, x, z, r);
      g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
      g.addColorStop(1, `rgba(${rgb}, 0)`);
      c.fillStyle = g;
      c.fillRect(x - r, z - r, r * 2, r * 2);
    };
    // Years of sun and rain: broad lighter and darker patches, too soft to have an edge.
    for (let i = 0; i < 46; i += 1) blot(x0 + rnd() * (x1 - x0), z0 + rnd() * (z1 - z0), 2 + rnd() * 4.5, rnd() < 0.5 ? "255, 248, 230" : "96, 84, 66", 0.1);

    // Slabs, each a shade of its own, with a joint that has a dark side and a light side.
    const slab = 2.6;
    const first = (from: number) => Math.floor(from / slab) * slab;
    for (let z = first(z0); z < z1; z += slab) {
      for (let x = first(x0); x < x1; x += slab) {
        const v = rnd() - 0.5;
        c.fillStyle = v > 0 ? `rgba(255, 252, 240, ${v * 0.09})` : `rgba(70, 60, 44, ${-v * 0.08})`;
        c.fillRect(x, z, slab, slab);
      }
    }
    const joints = (shift: number, color: string, width: number) => {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      for (let x = first(x0); x < x1; x += slab) {
        c.moveTo(x + shift, z0);
        c.lineTo(x + shift, z1);
      }
      for (let z = first(z0); z < z1; z += slab) {
        c.moveTo(x0, z + shift);
        c.lineTo(x1, z + shift);
      }
      c.stroke();
    };
    joints(0, "rgba(84, 72, 56, 0.42)", 0.04);
    joints(0.035, "rgba(255, 250, 236, 0.3)", 0.025);

    // The walk along the school: small terracotta tiles behind a stone edge.
    c.fillStyle = "#c48f70";
    c.fillRect(x0, z0, x1 - x0, WALK - z0);
    const tile = 0.42;
    for (let z = z0; z < WALK; z += tile) {
      for (let x = x0; x < x1; x += tile) {
        const v = rnd() - 0.5;
        c.fillStyle = v > 0 ? `rgba(255, 226, 196, ${v * 0.22})` : `rgba(96, 44, 30, ${-v * 0.2})`;
        c.fillRect(x + 0.012, z + 0.012, tile - 0.024, tile - 0.024);
      }
    }
    c.fillStyle = "#d8cfbc";
    c.fillRect(x0, WALK - 0.09, x1 - x0, 0.18);

    // A few cracks, as fine as the joints.
    c.strokeStyle = "rgba(70, 60, 48, 0.4)";
    c.lineWidth = 0.022;
    for (let i = 0; i < 9; i += 1) {
      let x = x0 + rnd() * (x1 - x0);
      let z = WALK + rnd() * (z1 - WALK);
      let a = rnd() * Math.PI * 2;
      c.beginPath();
      c.moveTo(x, z);
      for (let k = 0; k < 8; k += 1) {
        a += (rnd() - 0.5) * 1.1;
        x += Math.cos(a) * (0.2 + rnd() * 0.5);
        z += Math.sin(a) * (0.2 + rnd() * 0.5);
        c.lineTo(x, z);
      }
      c.stroke();
    }

    // Chalk. Words and numbers are written in pixels, since a font cannot be a fraction of a unit tall.
    const write = (text: string, x: number, z: number, height: number) => {
      c.save();
      c.translate(x, z);
      c.scale(1 / sx, 1 / sz);
      c.font = `600 ${Math.round(height * sz)}px sans-serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(text, 0, 0);
      c.restore();
    };
    c.strokeStyle = "rgba(255, 255, 255, 0.8)";
    c.fillStyle = "rgba(255, 255, 255, 0.82)";
    c.lineWidth = 0.045;
    c.lineJoin = "round";
    // Hopscotch beside the court.
    const sq = 0.55;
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
    cells.forEach(([cx, cz], i) => {
      const x = -6.5 + cx * sq;
      const z = 3.7 + cz * sq;
      c.strokeRect(x - sq / 2 + (rnd() - 0.5) * 0.03, z, sq, sq);
      write(String(i + 1), x, z + sq / 2, 0.3);
    });
    // The board for ô ăn quan: ten squares and a half-circle at each end, with pebbles in play.
    c.save();
    c.translate(7.6, 7.2);
    c.rotate(0.12);
    const cell = 0.42;
    c.strokeRect(-cell * 2.5, -cell, cell * 5, cell * 2);
    c.beginPath();
    for (let i = 1; i < 5; i += 1) {
      c.moveTo(-cell * 2.5 + i * cell, -cell);
      c.lineTo(-cell * 2.5 + i * cell, cell);
    }
    c.moveTo(-cell * 2.5, 0);
    c.lineTo(cell * 2.5, 0);
    c.stroke();
    for (const side of [-1, 1]) {
      c.beginPath();
      c.arc(side * cell * 2.5, 0, cell, -Math.PI / 2, Math.PI / 2, side < 0);
      c.stroke();
    }
    c.fillStyle = "rgba(120, 112, 100, 0.9)";
    for (let i = 0; i < 34; i += 1) {
      c.beginPath();
      c.arc(-cell * 2.4 + rnd() * cell * 4.8, (rnd() - 0.5) * cell * 1.7, 0.028, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
    // A sun, a heart and the class's name, drawn by someone waiting for a turn on court.
    c.fillStyle = "rgba(255, 255, 255, 0.82)";
    c.beginPath();
    c.arc(5.9, -9.6, 0.3, 0, Math.PI * 2);
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2;
      c.moveTo(5.9 + Math.cos(a) * 0.42, -9.6 + Math.sin(a) * 0.42);
      c.lineTo(5.9 + Math.cos(a) * 0.62, -9.6 + Math.sin(a) * 0.62);
    }
    c.stroke();
    c.strokeStyle = "rgba(255, 196, 206, 0.85)";
    c.beginPath();
    c.moveTo(-8.6, 6.75);
    c.bezierCurveTo(-9.3, 6.2, -8.9, 5.75, -8.6, 6.15);
    c.bezierCurveTo(-8.3, 5.75, -7.9, 6.2, -8.6, 6.75);
    c.stroke();
    write("5A", -8.6, 7.25, 0.42);
    // A skipping rope dropped where its owner left it.
    c.strokeStyle = "#e0569a";
    c.lineWidth = 0.035;
    c.beginPath();
    c.moveTo(5.3, 5.9);
    c.bezierCurveTo(5.9, 5.2, 6.4, 6.9, 5.6, 6.7);
    c.bezierCurveTo(4.8, 6.5, 5.7, 5.7, 6.3, 6.2);
    c.stroke();
    c.fillStyle = "#f4d04a";
    for (const [hx, hz, turn] of [
      [5.3, 5.9, 0.9],
      [6.3, 6.2, -0.6],
    ] as const) {
      c.save();
      c.translate(hx, hz);
      c.rotate(turn);
      c.fillRect(-0.09, -0.025, 0.18, 0.05);
      c.restore();
    }

    // Petals: thick under each crown and downwind of it, a scatter everywhere else.
    const petal = (x: number, z: number) => {
      c.fillStyle = PETALS[Math.floor(rnd() * PETALS.length)]!;
      c.beginPath();
      c.ellipse(x, z, 0.035 + rnd() * 0.03, 0.022 + rnd() * 0.014, rnd() * 3, 0, Math.PI * 2);
      c.fill();
    };
    for (const t of trees) {
      for (let i = 0; i < 300; i += 1) {
        const a = rnd() * Math.PI * 2;
        const d = crownRadius * t.size * (0.15 + 1.05 * rnd() ** 0.7);
        petal(t.x + 0.9 + Math.cos(a) * d, t.z - 0.3 + Math.sin(a) * d);
      }
    }
    for (let i = 0; i < 260; i += 1) petal(x0 + rnd() * (x1 - x0), z0 + rnd() * (z1 - z0));

    shade.paint(c);
  });
}

/** The court as paint on concrete: a lighter green inside the lines than round them, worn where feet land. */
function courtTexture(shade: Shade): { texture: THREE.CanvasTexture; width: number; length: number } {
  const width = (COURT.halfWidth + APRON.x) * 2;
  const length = (COURT.halfLength + APRON.z) * 2;
  const W = 1024;
  const H = 2048;
  const rnd = seeded(7);
  const texture = paint(W, H, (c) => {
    const sx = W / width;
    const sz = H / length;
    c.setTransform(sx, 0, 0, sz, W / 2, H / 2);
    const { halfLength: L, halfWidth: HW, singlesHalfWidth: S, shortService: SS } = COURT;
    c.fillStyle = "#276b4c";
    c.fillRect(-width / 2, -length / 2, width, length);
    c.fillStyle = "#318660";
    c.fillRect(-HW, -L, HW * 2, L * 2);
    const blot = (x: number, z: number, rx: number, rz: number, rgb: string, alpha: number) => {
      c.save();
      c.translate(x, z);
      c.scale(rx, rz);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
      g.addColorStop(1, `rgba(${rgb}, 0)`);
      c.fillStyle = g;
      c.fillRect(-1, -1, 2, 2);
      c.restore();
    };
    // The paint is not one even coat: soft lighter and darker fields, and the lanes the roller left.
    for (let i = 0; i < 40; i += 1) blot((rnd() - 0.5) * width, (rnd() - 0.5) * length, 0.8 + rnd() * 1.6, 1 + rnd() * 2.4, rnd() < 0.5 ? "255, 255, 240" : "0, 30, 20", 0.055);
    for (let x = -width / 2; x < width / 2; x += 0.62) {
      c.fillStyle = `rgba(255, 255, 255, ${rnd() * 0.022})`;
      c.fillRect(x, -length / 2, 0.62, length);
    }
    // Worn thin where players stand and turn: the base positions and in front of the net.
    for (const [wx, wz, r] of [
      [0, 3.4, 1.5],
      [0, -3.4, 1.5],
      [0.7, 5.7, 1.1],
      [-0.7, -5.7, 1.1],
      [-1.1, 1.5, 0.9],
      [1.1, -1.5, 0.9],
    ] as const) {
      blot(wx, wz, r * 1.2, r, "178, 214, 176", 0.16);
    }
    // Lines.
    c.fillStyle = hex(PALETTE.line);
    const t = 0.04;
    const line = (x1: number, z1: number, x2: number, z2: number) => c.fillRect(Math.min(x1, x2) - t / 2, Math.min(z1, z2) - t / 2, Math.abs(x2 - x1) + t, Math.abs(z2 - z1) + t);
    for (const lx of [-HW, HW, -S, S]) line(lx, -L, lx, L);
    for (const lz of [-L, L, -SS, SS, -(L - 0.76), L - 0.76]) line(-HW, lz, HW, lz);
    line(0, SS, 0, L);
    line(0, -SS, 0, -L);
    // Dust has gathered along the paint's edge.
    c.strokeStyle = "rgba(214, 204, 178, 0.22)";
    c.lineWidth = 0.12;
    c.strokeRect(-width / 2, -length / 2, width, length);
    shade.paint(c);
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
 * the yard's furniture. Called last, when everything that throws a shadow has told `shade` where it stands.
 */
export function buildYard(kit: Kit, shade: Shade, trees: TreeSpot[], crownRadius: number, anisotropy: number): Yard {
  const group = new THREE.Group();
  const owned: Array<{ dispose: () => void }> = [];
  const keep = <T extends { dispose: () => void }>(x: T): T => {
    owned.push(x);
    return x;
  };

  // Net: a mesh panel bound in white tape. The tape sags 26 mm at the centre in a real net; it is drawn straight.
  const W = COURT.halfWidth;
  const top = COURT.netCentre;
  const weave = keep(netTexture());
  weave.repeat.set(112, 14);
  const panel = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(W * 2, 0.76)),
    keep(new THREE.MeshBasicMaterial({ map: weave, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })),
  );
  panel.position.set(0, top - 0.38, 0);
  group.add(panel);
  kit.box(W * 2 + 0.04, 0.075, 0.028, 0xfbf8ef, 0, top - 0.07, 0);
  kit.box(W * 2, 0.022, 0.02, 0xe4dfd0, 0, top - 0.775, 0);
  shade.sheet([-W, 0], [W, 0], top - 0.76, top - 0.07, 0.3);
  shade.sheet([-W, 0], [W, 0], top - 0.07, top, 0.8);
  // Posts stood in old tyres filled with concrete, the way a yard net is kept upright.
  for (const x of [-W - 0.03, W + 0.03]) {
    kit.post(0.034, COURT.netPost, 0x596873, x, 0, 0, 12);
    kit.post(0.042, 0.03, 0xf2efe6, x, COURT.netPost, 0, 12);
    kit.box(0.03, 0.78, 0.03, 0xfbf8ef, x - Math.sign(x) * 0.045, top - 0.78, 0);
    kit.add(new THREE.TorusGeometry(0.25, 0.1, 10, 22), 0x2b2d31, [x, 0.1, 0], [Math.PI / 2, 0, 0]);
    kit.post(0.2, 0.17, 0xb4afa3, x, 0, 0, 16);
    shade.post(x, 0, 0.034, COURT.netPost);
    shade.box(x, 0, 0.62, 0.62, 0.2);
    shade.contact(x, 0, 0.8, 0.8, 0, 0.9);
  }
  // What lies beyond the painted ground: the street outside the walls, as far as the haze.
  kit.add(new THREE.PlaneGeometry(260, 260), 0xbdb3a0, [0, -0.04, 0], [-Math.PI / 2, 0, 0]);

  const { x0, x1, z0, z1 } = GROUND;
  const groundMap = keep(groundTexture(shade, trees, crownRadius));
  groundMap.anisotropy = anisotropy;
  const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(x1 - x0, z1 - z0)), keep(toon(0xffffff, { map: groundMap })));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
  ground.receiveShadow = true;
  group.add(ground);

  const court = courtTexture(shade);
  keep(court.texture).anisotropy = anisotropy;
  const paintMesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(court.width, court.length)), keep(toon(0xffffff, { map: court.texture })));
  paintMesh.rotation.x = -Math.PI / 2;
  paintMesh.position.y = 0.006;
  paintMesh.receiveShadow = true;
  group.add(paintMesh);

  return {
    group,
    dispose() {
      for (const o of owned) o.dispose();
    },
  };
}
