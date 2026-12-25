import * as THREE from "three";
import { COURT, type End, type Side } from "../sim/court";
import type { Player } from "../sim/player";
import { lerp3, type Vec3 } from "../sim/vec";
import { anySwingWouldReach, courtEnd, shuttleAt, type World } from "../sim/world";
import { fitCamera } from "./camera";

export interface View {
  /** The side the camera stands behind. */
  human: Side;
  colors: Record<Side, string>;
  /** The visitor asked their system for less motion: nothing pulses. */
  reducedMotion?: boolean;
}

export interface Renderer {
  render: (w: World, alpha: number, view: View) => void;
  /** Where a point on the court falls on screen, in CSS pixels from the stage's top-left corner. */
  screenPoint: (p: Vec3) => { x: number; y: number };
  resize: () => void;
  dispose: () => void;
  canvas: HTMLCanvasElement;
}

const LINE = 0.04;
const UP = new THREE.Vector3(0, 1, 0);
const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

function buildCourt(scene: THREE.Scene): void {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshLambertMaterial({ color: 0xb8ab8a }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const mat = new THREE.Mesh(
    new THREE.PlaneGeometry(COURT.halfWidth * 2 + 1.6, COURT.halfLength * 2 + 2.4),
    new THREE.MeshLambertMaterial({ color: 0x2f7d5b }),
  );
  mat.rotation.x = -Math.PI / 2;
  mat.position.y = 0.004;
  scene.add(mat);

  const white = new THREE.MeshBasicMaterial({ color: 0xf6f3e7 });
  const line = (x1: number, z1: number, x2: number, z2: number) => {
    const w = Math.abs(x2 - x1) + LINE;
    const d = Math.abs(z2 - z1) + LINE;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), white);
    m.rotation.x = -Math.PI / 2;
    m.position.set((x1 + x2) / 2, 0.008, (z1 + z2) / 2);
    scene.add(m);
  };
  const { halfLength: L, halfWidth: W, singlesHalfWidth: S, shortService: SS } = COURT;
  for (const x of [-W, W, -S, S]) line(x, -L, x, L);
  for (const z of [-L, L, -SS, SS, -(L - 0.76), L - 0.76]) line(-W, z, W, z);
  line(0, SS, 0, L);
  line(0, -SS, 0, -L);

  // Net: a mesh panel under a white tape, hung between two posts. It sags 26 mm at the centre.
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.strokeStyle = "rgba(20,30,26,0.9)";
    ctx.lineWidth = 5;
    ctx.strokeRect(0, 0, 64, 64);
  }
  const mesh = new THREE.CanvasTexture(canvas);
  mesh.wrapS = THREE.RepeatWrapping;
  mesh.wrapT = THREE.RepeatWrapping;
  mesh.repeat.set(80, 10);
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(W * 2, 0.76),
    new THREE.MeshBasicMaterial({ map: mesh, transparent: true, opacity: 0.75, side: THREE.DoubleSide }),
  );
  panel.position.set(0, COURT.netCentre - 0.38, 0);
  scene.add(panel);
  const tape = new THREE.Mesh(new THREE.BoxGeometry(W * 2, 0.075, 0.03), white);
  tape.position.set(0, COURT.netCentre - 0.03, 0);
  scene.add(tape);
  const postMat = new THREE.MeshLambertMaterial({ color: 0x3a3f45 });
  for (const x of [-W, W]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, COURT.netPost, 12), postMat);
    post.position.set(x, COURT.netPost / 2, 0);
    scene.add(post);
  }
}

interface Figure {
  group: THREE.Group;
  body: THREE.Mesh;
  arm: THREE.Mesh;
  head: THREE.Mesh;
  racket: THREE.Mesh;
  shadow: THREE.Mesh;
  material: THREE.MeshLambertMaterial;
}

function buildFigure(scene: THREE.Scene): Figure {
  const material = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.95, 6, 14), material);
  body.position.y = 0.72;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), new THREE.MeshLambertMaterial({ color: 0xe8c39e }));
  head.position.y = 1.58;
  group.add(body, head);
  scene.add(group);

  // Arm and racket shaft as one rod from the shoulder to the racket head; both are placed in world space.
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 8), new THREE.MeshLambertMaterial({ color: 0x23262b }));
  const racket = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.014, 8, 24), new THREE.MeshLambertMaterial({ color: 0xfdf6e3 }));
  scene.add(arm, racket);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.36, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  scene.add(shadow);
  return { group, body, arm, head, racket, shadow, material };
}

/** Racket-head position for the current moment of a stroke, in world space. */
function racketHead(p: Player, end: End, now: number): { head: Vec3; lunge: Vec3 } {
  const frame = (right: number, height: number, forward: number): Vec3 => ({
    x: p.pos.x + right * end,
    y: height,
    z: p.pos.z - forward * end,
  });
  const rest = frame(0.38, 1.05, 0.32);
  const s = p.stroke;
  if (!s) return { head: rest, lunge: { x: 0, y: 0, z: 0 } };
  const side = s.hand === "fore" ? 1 : -1;
  const back =
    s.family === "overhead" ? frame(0.3 * side, 1.9, -0.45) : s.family === "side" ? frame(0.95 * side, 1.35, -0.5) : frame(0.5 * side, 0.9, -0.35);
  let head: Vec3;
  let reachPhase: number;
  if (now < s.hitAt) {
    const u = (now - s.startedAt) / Math.max(1e-6, s.hitAt - s.startedAt);
    // Draw back for the first part of the wind-up, then whip through to the shuttle.
    head = u < 0.45 ? lerp3(rest, back, smooth(u / 0.45)) : lerp3(back, s.reachFor, smooth((u - 0.45) / 0.55));
    reachPhase = smooth(u);
  } else {
    const v = (now - s.hitAt) / Math.max(1e-6, s.endsAt - s.hitAt);
    head = lerp3(s.reachFor, rest, smooth(v));
    reachPhase = 1 - smooth(v);
  }
  // Step towards a shuttle that is far from the body, and get down for a low one.
  const dx = s.reachFor.x - p.pos.x;
  const dz = s.reachFor.z - p.pos.z;
  const far = Math.hypot(dx, dz);
  const stretch = Math.min(0.9, Math.max(0, far - 0.75)) * reachPhase;
  const lunge = far > 1e-6 ? { x: (dx / far) * stretch, y: s.family === "under" ? -0.28 * reachPhase : 0, z: (dz / far) * stretch } : { x: 0, y: 0, z: 0 };
  return { head, lunge };
}

export function createRenderer(mount: HTMLElement): Renderer {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  const canvas = renderer.domElement;
  canvas.className = "sn-canvas";
  mount.append(canvas);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fc4d6);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7f66, 1.25));
  const sun = new THREE.DirectionalLight(0xfff1d0, 1.5);
  sun.position.set(-6, 12, 5);
  scene.add(sun);
  buildCourt(scene);

  const figures: Record<Side, Figure> = { A: buildFigure(scene), B: buildFigure(scene) };

  const shuttle = new THREE.Group();
  // Drawn a little over twice life size so it reads from behind the baseline.
  const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.17, 14, 1, true), new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
  skirt.position.y = -0.085;
  const cork = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), new THREE.MeshLambertMaterial({ color: 0xf2c230 }));
  shuttle.add(skirt, cork);
  scene.add(shuttle);

  // A short streak behind the shuttle, so a fast shot can be followed by eye.
  const TRAIL = 14;
  const trailPoints = new Float32Array(TRAIL * 3);
  const trailGeometry = new THREE.BufferGeometry();
  trailGeometry.setAttribute("position", new THREE.BufferAttribute(trailPoints, 3));
  const trail = new THREE.Line(trailGeometry, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
  trail.frustumCulled = false;
  scene.add(trail);

  const shuttleShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.1, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }),
  );
  shuttleShadow.rotation.x = -Math.PI / 2;
  shuttleShadow.position.y = 0.014;
  scene.add(shuttleShadow);

  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.33, 32),
    new THREE.MeshBasicMaterial({ color: 0xf2c230, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }),
  );
  marker.rotation.x = -Math.PI / 2;
  marker.position.y = 0.016;
  scene.add(marker);

  // Fills the ring while a swing started now would reach the shuttle: "press now".
  const cue = new THREE.Mesh(
    new THREE.CircleGeometry(0.24, 32),
    new THREE.MeshBasicMaterial({ color: 0xfff6c9, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide }),
  );
  cue.rotation.x = -Math.PI / 2;
  cue.position.y = 0.018;
  scene.add(cue);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  let aspect = 1;
  let fitted: { aspect: number; end: End } | null = null;
  let pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  let slowFrames = 0;
  let lastFrame = 0;
  const dir = new THREE.Vector3();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const mid = new THREE.Vector3();

  const resize = () => {
    const w = Math.max(1, mount.clientWidth);
    const h = Math.max(1, mount.clientHeight);
    aspect = w / h;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(w, h, false);
    camera.aspect = aspect;
    fitted = null;
  };
  resize();

  const place = (f: Figure, p: Player, end: End, now: number) => {
    const { head, lunge } = racketHead(p, end, now);
    f.group.position.set(p.pos.x + lunge.x, lunge.y, p.pos.z + lunge.z);
    f.shadow.position.x = p.pos.x + lunge.x * 0.5;
    f.shadow.position.z = p.pos.z + lunge.z * 0.5;
    const hand = p.stroke?.hand === "back" ? -1 : 1;
    from.set(f.group.position.x + 0.22 * end * hand, 1.36 + lunge.y, f.group.position.z);
    to.set(head.x, head.y, head.z);
    dir.subVectors(to, from);
    const length = Math.max(0.2, dir.length());
    mid.addVectors(from, to).multiplyScalar(0.5);
    f.arm.position.copy(mid);
    f.arm.scale.set(1, length, 1);
    f.arm.quaternion.setFromUnitVectors(UP, dir.normalize());
    f.racket.position.copy(to);
    // The strings face the net.
    f.racket.rotation.set(0, 0, 0);
  };

  return {
    canvas,
    resize,
    screenPoint(p) {
      dir.set(p.x, p.y, p.z).project(camera);
      return { x: (dir.x * 0.5 + 0.5) * mount.clientWidth, y: (0.5 - dir.y * 0.5) * mount.clientHeight };
    },
    render(w, _alpha, view) {
      const end = courtEnd(w, view.human);
      if (!fitted || fitted.aspect !== aspect || fitted.end !== end) {
        const pose = fitCamera(aspect, end);
        camera.fov = pose.fovDeg;
        camera.position.set(pose.position.x, pose.position.y, pose.position.z);
        camera.lookAt(pose.target.x, pose.target.y, pose.target.z);
        camera.updateProjectionMatrix();
        fitted = { aspect, end };
      }

      for (const side of ["A", "B"] as const) {
        const f = figures[side];
        f.material.color.set(view.colors[side]);
        place(f, w.players[side], courtEnd(w, side), w.time);
      }

      const s = w.shuttle;
      shuttle.position.set(s.pos.x, Math.max(0.035, s.pos.y), s.pos.z);
      const speed = Math.hypot(s.vel.x, s.vel.y, s.vel.z);
      if (speed > 0.5) {
        dir.set(s.vel.x / speed, s.vel.y / speed, s.vel.z / speed);
        shuttle.quaternion.setFromUnitVectors(UP, dir);
      } else if (s.state === "held") {
        shuttle.quaternion.setFromUnitVectors(UP, dir.set(0, -1, 0));
      }
      // Larger on a narrow screen, where the whole court is only a thumb wide.
      shuttle.scale.setScalar(aspect < 1 ? 1.7 : 1.2);
      trail.visible = s.state === "flying" && w.flight !== null;
      if (trail.visible) {
        for (let i = 0; i < TRAIL; i += 1) {
          const p = shuttleAt(w, Math.max(w.flightStart, w.time - i * 0.016));
          trailPoints[i * 3] = p.x;
          trailPoints[i * 3 + 1] = p.y;
          trailPoints[i * 3 + 2] = p.z;
        }
        trailGeometry.attributes.position!.needsUpdate = true;
      }
      shuttleShadow.position.x = s.pos.x;
      shuttleShadow.position.z = s.pos.z;
      const lift = 1 + s.pos.y * 0.22;
      shuttleShadow.scale.set(lift, lift, 1);
      (shuttleShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.1, 0.34 - s.pos.y * 0.035);

      // Where the incoming shuttle will come down, so the player knows where to run.
      const incoming = w.phase === "rally" && s.state === "flying" && w.lastHitter !== null && w.lastHitter !== view.human && w.flight !== null;
      // The ring widens as it fills, so the change still shows when the player is standing on it.
      const lit = incoming && anySwingWouldReach(w, view.human);
      marker.visible = incoming;
      cue.visible = lit;
      if (incoming && w.flight) {
        marker.position.x = cue.position.x = w.flight.landing.x;
        marker.position.z = cue.position.z = w.flight.landing.z;
        const pulse = (view.reducedMotion ? 1 : 1 + 0.08 * Math.sin(w.time * 9)) * (lit ? 1.6 : 1);
        marker.scale.set(pulse, pulse, 1);
        cue.scale.set(pulse, pulse, 1);
      }

      renderer.render(scene, camera);

      // If frames run slow for a while, render fewer pixels rather than drop the frame rate.
      const now = performance.now();
      if (lastFrame > 0) {
        slowFrames = now - lastFrame > 24 ? slowFrames + 1 : Math.max(0, slowFrames - 2);
        if (slowFrames > 90 && pixelRatio > 0.75) {
          pixelRatio = Math.max(0.75, pixelRatio - 0.25);
          slowFrames = 0;
          resize();
        }
      }
      lastFrame = now;
    },
    dispose() {
      renderer.dispose();
      canvas.remove();
    },
  };
}
