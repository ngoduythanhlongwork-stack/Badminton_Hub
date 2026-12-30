import * as THREE from "three";
import type { Grade } from "../sim/player";
import type { Vec3 } from "../sim/vec";
import { GLOW_LAYER, paint, seeded } from "./look";

/**
 * The small things that make a hit feel like a hit: the streak behind the shuttle, the flash where the strings
 * meet it, the arc a fast racket leaves in the air, dust where something comes down, and paper in the air when
 * the match is won. The camera is never moved by any of it: a shake on hard hits read as dropped frames. None of it is known to the match; it is drawn from what the match says
 * happened.
 */
export interface Fx {
  group: THREE.Group;
  /** The strings met the shuttle at `at`, which left at `speed` metres a second. */
  hit: (at: Vec3, grade: Grade, speed: number) => void;
  /** Something came down on the floor at (`x`, `z`): `size` is about the width of the dust it raises, in metres. */
  puff: (x: number, z: number, size: number) => void;
  /** The match is won: paper falls over the court round (`x`, `z`). */
  confetti: (x: number, z: number) => void;
  /**
   * Lays the streak along the shuttle's last positions, newest first (`count` points of three numbers each).
   * `speed` is how fast it is going now; a slow shuttle leaves nothing behind it.
   */
  trail: (points: Float32Array, count: number, speed: number, camera: THREE.Camera) => void;
  /** Tells where a player's racket is this frame; a fast one leaves an arc. `key` tells the two players apart. */
  racket: (key: number, head: Vec3, grip: Vec3, dt: number, fresh: boolean) => void;
  /** A new match: nothing of the last one is left in the air or on the floor. */
  clear: () => void;
  /** Moves everything on by `dt` seconds. */
  update: (dt: number, camera: THREE.Camera) => void;
  /** Whether a flash is on screen: it gives light, so the glow has to be drawn even in a place with no lamps. */
  glowing: () => boolean;
  dispose: () => void;
}

/** A streak of light with rays: the flash of a clean hit. */
function flashTexture(): THREE.CanvasTexture {
  return paint(128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.translate(w / 2, h / 2);
    const core = c.createRadialGradient(0, 0, 0, 0, 0, w * 0.34);
    core.addColorStop(0, "rgba(255, 255, 255, 1)");
    core.addColorStop(0.35, "rgba(255, 255, 255, 0.55)");
    core.addColorStop(1, "rgba(255, 255, 255, 0)");
    c.fillStyle = core;
    c.fillRect(-w / 2, -h / 2, w, h);
    c.fillStyle = "rgba(255, 255, 255, 0.9)";
    for (let i = 0; i < 8; i += 1) {
      const long = i % 2 === 0 ? w * 0.48 : w * 0.3;
      c.rotate(Math.PI / 4);
      c.beginPath();
      c.moveTo(0, -3.2);
      c.lineTo(long, 0);
      c.lineTo(0, 3.2);
      c.closePath();
      c.fill();
    }
  });
}

/** A soft ring: dust spreading over the floor. */
function ringTexture(): THREE.CanvasTexture {
  return paint(128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const g = c.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, w * 0.5);
    g.addColorStop(0, "rgba(255, 255, 255, 0)");
    g.addColorStop(0.62, "rgba(255, 255, 255, 0.85)");
    g.addColorStop(1, "rgba(255, 255, 255, 0)");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
}

/** A band of `count` cross-sections whose corners are moved every frame: the shuttle's streak, a racket's arc. */
function band(count: number): { mesh: THREE.Mesh; positions: Float32Array; colors: Float32Array; touch: () => void } {
  const positions = new Float32Array(count * 2 * 3);
  const colors = new Float32Array(count * 2 * 4);
  const index: number[] = [];
  for (let i = 0; i < count - 1; i += 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  const geometry = new THREE.BufferGeometry();
  // Rewritten every frame, and said to be: a graphics driver told that a buffer will not change stalls for
  // several frames when it does (measured on Direct3D: 50 to 130 ms each time a band came on).
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 4).setUsage(THREE.DynamicDrawUsage));
  geometry.setIndex(index);
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.visible = false;
  return {
    mesh,
    positions,
    colors,
    touch() {
      geometry.attributes.position!.needsUpdate = true;
      geometry.attributes.color!.needsUpdate = true;
    },
  };
}

const TRAIL = 16;
const ARC = 6;
const FLASHES = 4;
const PUFFS = 6;
const PAPER = 140;
const PAPER_COLORS = [0xf2c230, 0xf4ecd6, 0xe0452f, 0x2f9d6b, 0x3f7fd9];

export function createFx(): Fx {
  const group = new THREE.Group();
  const owned: Array<{ dispose: () => void }> = [];
  const keep = <T extends { dispose: () => void }>(x: T): T => {
    owned.push(x);
    return x;
  };

  // --- The streak behind the shuttle.
  const streak = band(TRAIL);
  group.add(streak.mesh);
  const eye = new THREE.Vector3();
  const along = new THREE.Vector3();
  const across = new THREE.Vector3();
  const here = new THREE.Vector3();

  // --- The arcs of the two rackets.
  const arcs = [0, 1].map(() => {
    const b = band(ARC);
    group.add(b.mesh);
    // The newest cross-section first: each is the racket head's far edge and a point down the shaft.
    return { band: b, tips: new Float32Array(ARC * 3), roots: new Float32Array(ARC * 3), filled: 0, heat: 0 };
  });

  // --- Flashes where a racket meets the shuttle.
  const flashMap = keep(flashTexture());
  const flashGeometry = keep(new THREE.PlaneGeometry(1, 1));
  const flashes = Array.from({ length: FLASHES }, () => {
    const material = keep(new THREE.MeshBasicMaterial({ map: flashMap, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    const mesh = new THREE.Mesh(flashGeometry, material);
    mesh.visible = false;
    mesh.renderOrder = 4;
    mesh.layers.enable(GLOW_LAYER);
    group.add(mesh);
    return { mesh, material, age: 1, life: 0.2, size: 1, turn: 0 };
  });
  let nextFlash = 0;

  // --- Dust rings on the floor.
  const ringMap = keep(ringTexture());
  const puffs = Array.from({ length: PUFFS }, () => {
    const material = keep(new THREE.MeshBasicMaterial({ map: ringMap, transparent: true, depthWrite: false, color: 0xfff6e6 }));
    const mesh = new THREE.Mesh(flashGeometry, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.02;
    mesh.visible = false;
    mesh.renderOrder = 1;
    group.add(mesh);
    return { mesh, material, age: 1, size: 1 };
  });
  let nextPuff = 0;

  // --- Paper for the winner.
  const paperGeometry = keep(new THREE.PlaneGeometry(0.09, 0.05));
  const paperMaterial = keep(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const paper = new THREE.InstancedMesh(paperGeometry, paperMaterial, PAPER);
  paper.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  paper.frustumCulled = false;
  paper.visible = false;
  const rnd = seeded(41);
  const bits = Array.from({ length: PAPER }, (_, i) => {
    paper.setColorAt(i, new THREE.Color(PAPER_COLORS[i % PAPER_COLORS.length]!));
    return { x: 0, y: 0, z: 0, fall: 0, drift: 0, spin: 0, phase: rnd() * 6.28 };
  });
  group.add(paper);
  let paperAge = -1;
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);

  return {
    group,
    hit(at, grade, speed) {
      const f = flashes[nextFlash]!;
      nextFlash = (nextFlash + 1) % FLASHES;
      const clean = grade === "perfect" || grade === "good";
      const hard = Math.min(1, Math.max(0, (speed - 14) / 34));
      f.age = 0;
      f.life = grade === "perfect" ? 0.2 : 0.14;
      f.size = (clean ? 0.3 : 0.2) + (grade === "perfect" ? 0.16 : 0) + 0.3 * hard;
      f.turn = (nextFlash * 0.7) % 1.57;
      f.material.color.setHex(grade === "perfect" ? 0xffe27a : clean ? 0xffffff : 0xc9c4b8);
      f.material.color.multiplyScalar(grade === "perfect" ? 1.5 : 0.8);
      f.mesh.position.set(at.x, at.y, at.z);
      f.mesh.visible = true;
    },
    puff(x, z, size) {
      const p = puffs[nextPuff]!;
      nextPuff = (nextPuff + 1) % PUFFS;
      p.age = 0;
      p.size = size;
      p.mesh.position.x = x;
      p.mesh.position.z = z;
      p.mesh.visible = true;
    },
    confetti(x, z) {
      paperAge = 0;
      paper.visible = true;
      for (const b of bits) {
        b.x = x + (rnd() - 0.5) * 7;
        b.z = z + (rnd() - 0.5) * 7;
        b.y = 4 + rnd() * 5;
        b.fall = 1.1 + rnd() * 1.1;
        b.drift = (rnd() - 0.5) * 0.9;
        b.spin = 3 + rnd() * 6;
      }
    },
    trail(points, count, speed, camera) {
      // Nothing behind a floating shuttle; a full streak behind a drive or a smash, warmer the faster it goes.
      const strength = Math.min(1, Math.max(0, (speed - 5) / 14));
      streak.mesh.visible = count >= 2 && strength > 0.02;
      if (!streak.mesh.visible) return;
      const hot = Math.min(1, Math.max(0, (speed - 24) / 20));
      eye.setFromMatrixPosition(camera.matrixWorld);
      for (let i = 0; i < TRAIL; i += 1) {
        const k = Math.min(i, count - 1);
        const n = Math.min(k + 1, count - 1);
        const p = Math.max(k - 1, 0);
        here.set(points[k * 3]!, points[k * 3 + 1]!, points[k * 3 + 2]!);
        along.set(points[p * 3]! - points[n * 3]!, points[p * 3 + 1]! - points[n * 3 + 1]!, points[p * 3 + 2]! - points[n * 3 + 2]!);
        across.subVectors(eye, here).cross(along);
        const length = across.length();
        const t = i / (TRAIL - 1);
        // Widest just behind the shuttle, a point at the tail.
        const half = length > 1e-6 ? (0.008 + 0.028 * strength) * (1 - t) ** 0.9 * (0.75 + 0.012 * eye.distanceTo(here)) : 0;
        across.multiplyScalar(length > 1e-6 ? half / length : 0);
        const at = i * 6;
        const sp = streak.positions;
        sp[at] = here.x + across.x;
        sp[at + 1] = here.y + across.y;
        sp[at + 2] = here.z + across.z;
        sp[at + 3] = here.x - across.x;
        sp[at + 4] = here.y - across.y;
        sp[at + 5] = here.z - across.z;
        const alpha = i >= count ? 0 : 0.5 * strength * (1 - t) ** 1.6;
        const sc = streak.colors;
        for (let v = i * 8; v < i * 8 + 8; v += 4) {
          sc[v] = 1;
          sc[v + 1] = 1 - 0.14 * hot;
          sc[v + 2] = 1 - 0.5 * hot;
          sc[v + 3] = alpha;
        }
      }
      streak.touch();
    },
    racket(key, head, grip, dt, fresh) {
      const a = arcs[key]!;
      if (fresh || dt <= 0) {
        if (fresh) {
          a.filled = 0;
          a.band.mesh.visible = false;
        }
        return;
      }
      // The far edge of the racket head, and a point a third of the way down the shaft.
      const tx = head.x + (head.x - grip.x) * 0.22;
      const ty = head.y + (head.y - grip.y) * 0.22;
      const tz = head.z + (head.z - grip.z) * 0.22;
      const moved = a.filled > 0 ? Math.hypot(tx - a.tips[0]!, ty - a.tips[1]!, tz - a.tips[2]!) / dt : 0;
      a.tips.copyWithin(3, 0, (ARC - 1) * 3);
      a.roots.copyWithin(3, 0, (ARC - 1) * 3);
      a.tips[0] = tx;
      a.tips[1] = ty;
      a.tips[2] = tz;
      a.roots[0] = head.x + (grip.x - head.x) * 0.3;
      a.roots[1] = head.y + (grip.y - head.y) * 0.3;
      a.roots[2] = head.z + (grip.z - head.z) * 0.3;
      a.filled = Math.min(ARC, a.filled + 1);
      // The arc comes up at once when the racket is whipped through, and fades as it slows.
      const want = Math.min(1, Math.max(0, (moved - 9) / 14));
      a.heat = want > a.heat ? want : a.heat * Math.exp(-dt * 22);
      a.band.mesh.visible = a.heat > 0.03 && a.filled >= 3;
      if (!a.band.mesh.visible) return;
      for (let i = 0; i < ARC; i += 1) {
        const k = Math.min(i, a.filled - 1) * 3;
        const ap = a.band.positions;
        for (let j = 0; j < 3; j += 1) {
          ap[i * 6 + j] = a.tips[k + j]!;
          ap[i * 6 + 3 + j] = a.roots[k + j]!;
        }
        const fade = 0.3 * a.heat * (1 - i / (ARC - 1)) ** 1.5;
        const ac = a.band.colors;
        ac.fill(1, i * 8, i * 8 + 8);
        ac[i * 8 + 3] = fade;
        ac[i * 8 + 7] = fade * 0.25;
      }
      a.band.touch();
    },
    update(dt, camera) {
      for (const f of flashes) {
        if (!f.mesh.visible) continue;
        f.age += dt / f.life;
        if (f.age >= 1) {
          f.mesh.visible = false;
          continue;
        }
        // Out fast, then held a moment as it fades.
        const out = 1 - (1 - f.age) ** 3;
        f.mesh.quaternion.copy(camera.quaternion);
        f.mesh.rotateZ(f.turn + f.age * 0.5);
        f.mesh.scale.setScalar(f.size * (0.35 + 0.85 * out));
        f.material.opacity = 0.85 * (1 - f.age) ** 1.5;
      }
      for (const p of puffs) {
        if (!p.mesh.visible) continue;
        p.age += dt / 0.42;
        if (p.age >= 1) {
          p.mesh.visible = false;
          continue;
        }
        const out = 1 - (1 - p.age) ** 2;
        p.mesh.scale.setScalar(p.size * (0.3 + 0.9 * out));
        p.material.opacity = 0.5 * (1 - p.age) ** 1.4;
      }
      if (paperAge >= 0) {
        paperAge += dt;
        let falling = false;
        bits.forEach((b, i) => {
          if (b.y > 0.02) {
            b.y = Math.max(0.02, b.y - b.fall * dt);
            b.x += (b.drift + 0.5 * Math.sin(paperAge * 2.3 + b.phase)) * dt;
            falling = true;
          }
          const lying = b.y <= 0.02;
          turn.set(lying ? -Math.PI / 2 : paperAge * b.spin + b.phase, b.phase, lying ? b.phase : paperAge * b.spin * 0.6);
          here.set(b.x, b.y, b.z);
          paper.setMatrixAt(i, matrix.compose(here, quat.setFromEuler(turn), one));
        });
        paper.instanceMatrix.needsUpdate = true;
        // Once it has all come down it lies where it fell and costs nothing more.
        if (!falling) paperAge = -1;
      }
    },
    glowing: () => flashes.some((f) => f.mesh.visible),
    clear() {
      for (const f of flashes) f.mesh.visible = false;
      for (const p of puffs) p.mesh.visible = false;
      for (const a of arcs) {
        a.filled = 0;
        a.band.mesh.visible = false;
      }
      streak.mesh.visible = false;
      paper.visible = false;
      paperAge = -1;
    },
    dispose() {
      for (const o of owned) o.dispose();
      for (const b of [streak, ...arcs.map((a) => a.band)]) {
        b.mesh.geometry.dispose();
        (b.mesh.material as THREE.Material).dispose();
      }
      paper.dispose();
      group.removeFromParent();
    },
  };
}
