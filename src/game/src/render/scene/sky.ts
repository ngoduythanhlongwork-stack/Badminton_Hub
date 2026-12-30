import * as THREE from "three";
import { hex, paint, seeded } from "../look";
import { HAZE, mix, SUN } from "./light";

/** The dome is this far away, well inside what the camera draws. */
const RADIUS = 165;
/** How far down the dome goes, as a share of a half-turn from straight up: a little below the horizon. */
const SPAN = 0.56;
/** The picture goes twice round the dome, so each copy covers half the horizon. */
const AROUND = 2;
const W = 2048;
const H = 1024;
/** The row of the picture where the sky meets the ground. */
const HORIZON = (H * 0.5) / SPAN;
/** Rows per degree up from the horizon; a degree round it is about as many columns. */
const ROW = HORIZON / 90;
/** The sun is drawn lower than the light it gives: a low sun for the eye, shadows short enough to play in. */
const SUN_HEIGHT = 15;

/** The afternoon sky: blue fading to warm haze, banks of cloud lit from below, and the town beyond the street. */
function skyTexture(): THREE.CanvasTexture {
  const rnd = seeded(97);
  const texture = paint(W, H, (c) => {
    const row = (degrees: number) => HORIZON - degrees * ROW;
    const g = c.createLinearGradient(0, 0, 0, H);
    const stop = (degrees: number, color: string) => g.addColorStop(Math.min(1, row(degrees) / H), color);
    stop(90, "#7fb3dc");
    stop(55, "#9cc7e6");
    stop(30, "#c3dcea");
    stop(16, "#e3e6da");
    stop(7, "#f4e3c4");
    stop(0, hex(HAZE));
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);

    // Every mark is made three times, a picture's width apart, so the two ends meet without a seam.
    const wrapped = (draw: (shift: number) => void) => {
      for (const shift of [-W, 0, W]) draw(shift);
    };
    /** A soft-edged oval of `rgb` (as "r, g, b"), `alpha` strong at its middle. */
    const puff = (x: number, y: number, rx: number, ry: number, rgb: string, alpha: number) =>
      wrapped((shift) => {
        c.save();
        c.translate(x + shift, y);
        c.scale(rx, ry);
        const fade = c.createRadialGradient(0, 0, 0, 0, 0, 1);
        fade.addColorStop(0, `rgba(${rgb}, ${alpha})`);
        fade.addColorStop(0.55, `rgba(${rgb}, ${alpha * 0.55})`);
        fade.addColorStop(1, `rgba(${rgb}, 0)`);
        c.fillStyle = fade;
        c.beginPath();
        c.arc(0, 0, 1, 0, Math.PI * 2);
        c.fill();
        c.restore();
      });
    // A bank of cloud: flat underneath, heaped on top; mauve below where the low sun does not reach, cream above.
    const bank = (x: number, degrees: number, length: number, height: number, strength: number) => {
      const y = row(degrees);
      const lumps = Math.round(8 + length / 26);
      const made: Array<[number, number, number]> = [];
      for (let i = 0; i < lumps; i += 1) {
        const along = rnd() * 2 - 1;
        const swell = 1 - along * along;
        const r = height * (0.35 + 0.65 * swell) * (0.6 + rnd() * 0.5);
        made.push([x + along * length * 0.5, y - r * 0.55 * swell, r]);
      }
      for (const [px, py, r] of made) puff(px, py + r * 0.42, r * 1.5, r * 0.62, "206, 170, 168", 0.34 * strength);
      for (const [px, py, r] of made) puff(px, py, r * 1.35, r * 0.8, "255, 244, 226", 0.5 * strength);
      for (const [px, py, r] of made) puff(px - r * 0.2, py - r * 0.28, r * 0.8, r * 0.45, "255, 253, 246", 0.5 * strength);
    };
    // Thin high cloud first, then the banks, smaller and paler the nearer the horizon they stand.
    for (let i = 0; i < 9; i += 1) puff(rnd() * W, row(42 + rnd() * 26), 150 + rnd() * 190, 9 + rnd() * 9, "255, 252, 245", 0.2);
    for (let i = 0; i < 6; i += 1) bank(((i + rnd() * 0.7) * W) / 6, 24 + rnd() * 13, 250 + rnd() * 240, 46 + rnd() * 26, 1);
    for (let i = 0; i < 8; i += 1) bank(((i + rnd() * 0.7) * W) / 8, 12 + rnd() * 6, 150 + rnd() * 170, 20 + rnd() * 12, 0.75);

    // The town beyond: two rows of roofs, each paler than the one in front, with tanks, aerials and treetops.
    const town = (color: number, low: number, high: number, widest: number, extras: boolean) => {
      c.fillStyle = hex(color);
      let x = 0;
      while (x < W) {
        const w = Math.min(W - x, 26 + rnd() * widest);
        const tall = rnd() < 0.12 ? high * (1.2 + rnd() * 0.5) : low + rnd() * (high - low);
        const top = row(tall);
        c.fillRect(x, top, w + 1, H - top);
        if (extras) {
          const kind = rnd();
          if (kind < 0.3) {
            // A water tank on its stand.
            c.fillRect(x + w * 0.3, top - 9, 16, 7);
            c.fillRect(x + w * 0.3 + 3, top - 3, 2, 3);
            c.fillRect(x + w * 0.3 + 11, top - 3, 2, 3);
          } else if (kind < 0.5) {
            c.fillRect(x + w * 0.6, top - 22, 1.5, 22);
            c.fillRect(x + w * 0.6 - 5, top - 18, 11, 1.5);
          } else if (kind < 0.72) {
            // A pitched roof.
            c.beginPath();
            c.moveTo(x - 2, top);
            c.lineTo(x + w / 2, top - 10 - rnd() * 6);
            c.lineTo(x + w + 2, top);
            c.fill();
          } else if (kind < 0.8) {
            c.fillRect(x + w * 0.2, top - 12, w * 0.4, 12);
          }
          // Windows, barely darker than the wall.
          c.fillStyle = hex(mix(color, 0x6f7f9a, 0.22));
          for (let wy = top + 9; wy < top + 70; wy += 15) for (let wx = x + 7; wx < x + w - 9; wx += 13) if (rnd() < 0.7) c.fillRect(wx, wy, 6, 8);
          c.fillStyle = hex(color);
        }
        x += w + (rnd() < 0.2 ? rnd() * 20 : 0);
      }
    };
    town(mix(HAZE, 0xa7b4cf, 0.42), 5, 10.5, 110, false);
    // Haze between the rows.
    const veil = c.createLinearGradient(0, row(8), 0, row(0));
    veil.addColorStop(0, "rgba(243, 223, 192, 0)");
    veil.addColorStop(1, "rgba(243, 223, 192, 0.8)");
    c.fillStyle = veil;
    c.fillRect(0, row(8), W, row(0) - row(8));
    town(mix(HAZE, 0xb49a94, 0.5), 3, 7.5, 60, true);
    c.fillStyle = hex(mix(HAZE, 0x6c9463, 0.5));
    for (let i = 0; i < 70; i += 1) {
      const x = rnd() * W;
      const r = 12 + rnd() * 20;
      const y = row(2.2 + rnd() * 2.6);
      wrapped((shift) => {
        c.beginPath();
        c.ellipse(x + shift, y, r * 1.3, r, 0, 0, Math.PI * 2);
        c.ellipse(x + shift + r, y + r * 0.3, r, r * 0.8, 0, 0, Math.PI * 2);
        c.fill();
      });
    }
    // Everything sinks into the haze at its foot.
    const foot = c.createLinearGradient(0, row(4.5), 0, row(0.5));
    foot.addColorStop(0, "rgba(243, 223, 192, 0)");
    foot.addColorStop(1, hex(HAZE));
    c.fillStyle = foot;
    c.fillRect(0, row(4.5), W, H - row(4.5));
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.repeat.set(AROUND, 1);
  // It is only ever seen larger than it was painted.
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

export interface Sky {
  group: THREE.Group;
  dispose: () => void;
}

/**
 * Everything too far away to walk to, in one shape: a dome with the sky, its clouds and the town's far roofs
 * painted on it. The warmth round the sun is in the dome's corners, not in the picture, so the picture can repeat.
 */
export function buildSky(): Sky {
  const group = new THREE.Group();
  const flat = Math.hypot(SUN.x, SUN.z);
  const rise = (SUN_HEIGHT * Math.PI) / 180;
  const towards = new THREE.Vector3((SUN.x / flat) * Math.cos(rise), Math.sin(rise), (SUN.z / flat) * Math.cos(rise));

  const geometry = new THREE.SphereGeometry(RADIUS, 48, 20, 0, Math.PI * 2, 0, Math.PI * SPAN);
  const at = geometry.attributes.position!;
  const tint = new Float32Array(at.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < at.count; i += 1) {
    const near = Math.max(0, v.fromBufferAttribute(at, i).normalize().dot(towards));
    // Warm and bright round the sun, a touch deeper on the far side of the sky.
    const glow = 0.5 * near ** 10 + 0.2 * near ** 3;
    const away = 0.05 * (1 - near);
    tint.set([1 + glow - away, 1 + glow * 0.82 - away, 1 + glow * 0.42 - away * 0.4], i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(tint, 3));
  const map = skyTexture();
  const material = new THREE.MeshBasicMaterial({ map, vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false });
  const dome = new THREE.Mesh(geometry, material);
  // After the yard, so that it is only drawn where nothing stands in front; before the players, whose ink lines
  // leave no mark on the depth of the picture and would be painted over.
  dome.renderOrder = 0.5;
  dome.position.y = 4;
  group.add(dome);

  // The sun itself: brighter than white, so it is one of the things that give light.
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(3.4, 24),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff0c8).multiplyScalar(3), fog: false, depthWrite: false, toneMapped: false }),
  );
  disc.position.copy(towards).multiplyScalar(RADIUS - 3).setY(towards.y * (RADIUS - 3) + 4);
  disc.lookAt(0, 4, 0);
  disc.renderOrder = 0.6;
  group.add(disc);

  return {
    group,
    dispose() {
      geometry.dispose();
      material.dispose();
      map.dispose();
      disc.geometry.dispose();
      (disc.material as THREE.Material).dispose();
    },
  };
}
