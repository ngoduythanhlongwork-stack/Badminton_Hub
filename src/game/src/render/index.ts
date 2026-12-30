import * as THREE from "three";
import type { End, Side } from "../sim/court";
import { reactionTo } from "../sim/reaction";
import { DT } from "../sim/shuttle";
import type { Vec3 } from "../sim/vec";
import type { Venue } from "../venue";
import { courtEnd, pressWouldConnect, shuttleAt, type World, type WorldEvent } from "../sim/world";
import { createFollow, fitCamera, lifted, liftFor, stepFollow, type CameraPose } from "./camera";
import { createFx } from "./fx";
import { LOOKS, type CharacterId } from "./character/looks";
import { paint } from "./look";
import { createAnimator, setMood, stepAnimator, type Animator } from "./character/pose";
import { createCharacter, type Character } from "./character/rig";
import { createPost, type Grade } from "./post";
import { createQuality } from "./quality";
import { buildStage, type Stage } from "./scene";

export interface View {
  /** The side the camera stands behind. */
  human: Side;
  /** Who plays on each side. */
  characters: Record<Side, CharacterId>;
  /** Where the match is played; the schoolyard when not said. */
  venue?: Venue;
  /** The visitor asked their system for less motion: nothing pulses. */
  reducedMotion?: boolean;
}

export interface Renderer {
  render: (w: World, alpha: number, view: View) => void;
  /** Match events, so the characters can react to a point. */
  onEvent: (e: WorldEvent, w: World) => void;
  /** Where a point on the court falls on screen, in CSS pixels from the stage's top-left corner. */
  screenPoint: (p: Vec3) => { x: number; y: number };
  /** Looks from somewhere other than behind the player: for the menus and for close-up checks. `null` goes back. */
  setCamera: (pose: CameraPose | null) => void;
  /** Called when a player's foot comes down, for the sound of it. */
  setFootstep: (heard: ((side: Side) => void) | null) => void;
  /** What the last frame cost: draw calls and triangles, both passes together. */
  /** What the last frame cost, and how much the graphics card is holding for the game. */
  stats: () => { calls: number; triangles: number; geometries: number; textures: number; pixelRatio: number; shadows: boolean; post: boolean };
  /** Width over height of the picture. */
  aspect: () => number;
  resize: () => void;
  dispose: () => void;
  canvas: HTMLCanvasElement;
}

const UP = new THREE.Vector3(0, 1, 0);

/** The finish of the picture in each place. */
const GRADES: Record<Venue, Grade> = {
  yard: { glow: 0.6, spread: 1, vignette: 0.22 },
  arena: { glow: 1.1, spread: 1.3, vignette: 0.36 },
};

/** A soft dark patch for the floor under a player: it holds the feet to the ground where the sun's shadow is thin. */
function patchTexture(): THREE.CanvasTexture {
  return paint(64, 64, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(0, 0, 0, 0.55)");
    g.addColorStop(0.55, "rgba(0, 0, 0, 0.28)");
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
}

/** The shuttle's skirt: white feathers with their quills and the two rows of thread that bind them. */
function featherTexture(): THREE.CanvasTexture {
  return paint(128, 64, (c, w, h) => {
    c.fillStyle = "#fbfaf4";
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "rgba(120, 124, 130, 0.55)";
    c.lineWidth = 1.5;
    for (let i = 0; i <= 16; i += 1) {
      c.beginPath();
      c.moveTo((i * w) / 16, 0);
      c.lineTo((i * w) / 16, h);
      c.stroke();
    }
    c.fillStyle = "rgba(120, 124, 130, 0.5)";
    c.fillRect(0, h * 0.3, w, 2);
    c.fillRect(0, h * 0.5, w, 2);
  });
}

interface Actor {
  id: CharacterId;
  character: Character;
  animator: Animator;
  end: End;
  /** Where the player stood when last drawn, to tell a step from a jump to a new position. */
  at: { x: number; z: number } | null;
  /** The dark patch under the feet. */
  patch: THREE.Mesh;
  /** When the feet last came down from a jump, and the dive whose slide has already raised its dust. */
  landed: number;
  dove: unknown;
}

export function createRenderer(mount: HTMLElement): Renderer {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  const canvas = renderer.domElement;
  canvas.className = "sn-canvas";
  mount.append(canvas);

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // Bright things keep their colour as they near white instead of clipping.
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.18;
  const scene = new THREE.Scene();
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  let venue: Venue = "yard";
  let stage: Stage = buildStage(scene, anisotropy, venue);

  const patchGeometry = new THREE.PlaneGeometry(1, 1);
  const patchMaterial = new THREE.MeshBasicMaterial({ map: patchTexture(), transparent: true, depthWrite: false });
  const actors: Partial<Record<Side, Actor>> = {};
  let drawn: { world: World; time: number; shown: number } | null = null;
  const actorFor = (side: Side, id: CharacterId, end: End): Actor => {
    let a = actors[side];
    if (a && a.id === id) return a;
    a?.character.dispose();
    const character = createCharacter(LOOKS[id]);
    scene.add(character.group);
    const patch = a?.patch ?? new THREE.Mesh(patchGeometry, patchMaterial);
    if (!a) {
      patch.rotation.x = -Math.PI / 2;
      patch.position.y = 0.012;
      scene.add(patch);
    }
    a = { id, character, animator: createAnimator(LOOKS[id].build), end, at: null, patch, landed: -10, dove: null };
    actors[side] = a;
    return a;
  };

  const shuttle = new THREE.Group();
  // Drawn a little over twice life size so it reads from behind the baseline.
  const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.17, 16, 1, true), new THREE.MeshBasicMaterial({ map: featherTexture(), side: THREE.DoubleSide }));
  skirt.position.y = -0.085;
  const cork = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), new THREE.MeshBasicMaterial({ color: 0xf2c230 }));
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.03, 0.022, 12), new THREE.MeshBasicMaterial({ color: 0x2f7d5b }));
  band.position.y = -0.02;
  for (const part of [skirt, cork]) part.castShadow = true;
  shuttle.add(skirt, cork, band);
  scene.add(shuttle);

  // A short streak behind the shuttle, so a fast shot can be followed by eye: its last positions, newest first.
  const TRAIL = 16;
  const trailPoints = new Float32Array(TRAIL * 3);
  const fx = createFx();
  scene.add(fx.group);
  let reduced = false;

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

  // Fills the ring while a press made now would meet the shuttle: "press now".
  const cue = new THREE.Mesh(
    new THREE.CircleGeometry(0.24, 32),
    new THREE.MeshBasicMaterial({ color: 0xfff6c9, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide }),
  );
  cue.rotation.x = -Math.PI / 2;
  cue.position.y = 0.018;
  scene.add(cue);

  // The same message around the shuttle itself, which is where the player is looking: the ring on the floor can be
  // a third of the screen away from a high shuttle.
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.21, 0.27, 32),
    new THREE.MeshBasicMaterial({ color: 0xfff6c9, transparent: true, opacity: 0.95, depthWrite: false, depthTest: false, side: THREE.DoubleSide }),
  );
  halo.renderOrder = 2;
  halo.visible = false;
  scene.add(halo);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  let aspect = 1;
  let fitted: { aspect: number; end: End } | null = null;
  let override: CameraPose | null = null;
  let footstep: ((side: Side) => void) | null = null;
  let last = { calls: 0, triangles: 0 };
  // Counted by hand each frame, so the shadow pass is included in the figures.
  renderer.info.autoReset = false;
  let base: CameraPose | null = null;
  const follow = createFollow();
  const aim = new THREE.Quaternion();
  const quality = createQuality(Math.min(window.devicePixelRatio || 1, 2));
  const post = createPost(renderer, scene, camera);
  post.grade(GRADES[venue]);
  post.mark(scene);
  let lastFrame = 0;
  const dir = new THREE.Vector3();
  const lie = new THREE.Vector3(0, 0, 1);

  const resize = () => {
    const w = Math.max(1, mount.clientWidth);
    const h = Math.max(1, mount.clientHeight);
    aspect = w / h;
    renderer.setPixelRatio(quality.now().pixelRatio);
    renderer.setSize(w, h, false);
    post.resize(w, h, quality.now().pixelRatio);
    camera.aspect = aspect;
    fitted = null;
  };
  resize();

  return {
    canvas,
    resize,
    screenPoint(p) {
      dir.set(p.x, p.y, p.z).project(camera);
      return { x: (dir.x * 0.5 + 0.5) * mount.clientWidth, y: (0.5 - dir.y * 0.5) * mount.clientHeight };
    },
    render(w, alpha, view) {
      const wanted = view.venue ?? "yard";
      if (wanted !== venue) {
        // The match has moved: the old place is taken down and the new one put up. It costs a frame or two, once.
        stage.dispose();
        venue = wanted;
        stage = buildStage(scene, anisotropy, venue);
        stage.setShadows(quality.now().shadows);
        post.grade(GRADES[venue]);
        post.mark(scene);
      }
      reduced = view.reducedMotion === true;
      const end = courtEnd(w, view.human);
      const now = performance.now();
      const frame = lastFrame > 0 ? Math.min(0.1, (now - lastFrame) / 1000) : 0;
      if (!base || !fitted || fitted.aspect !== aspect || fitted.end !== end) {
        base = fitCamera(aspect, end);
        fitted = { aspect, end };
        follow.lift = 0;
        follow.vel = 0;
      }
      // Tip back for a shuttle that is about to leave the top of the screen: where it is now and where it will be.
      const flying = w.shuttle.state === "flying" && w.flight !== null && w.phase === "rally";
      const coming = flying ? [w.shuttle.pos, shuttleAt(w, w.time + 0.25), shuttleAt(w, w.time + 0.5)] : [];
      stepFollow(follow, liftFor(base, aspect, coming), frame);
      const pose = override ?? lifted(base, follow.lift);
      camera.fov = pose.fovDeg;
      camera.position.set(pose.position.x, pose.position.y, pose.position.z);
      camera.lookAt(pose.target.x, pose.target.y, pose.target.z);
      camera.updateProjectionMatrix();
      stage.chalk(w.score.points.A, w.score.points.B);
      // From the sixth hit of a rally the benches start to lean in.
      const tension = w.phase === "rally" ? Math.min(1, Math.max(0, (w.rallyHits - 5) / 8)) : 0;
      // The camera's matrices are needed now, a little before the drawing would work them out.
      camera.updateMatrixWorld();
      stage.update(now / 1000, w.shuttle.pos, view.reducedMotion === true, tension, camera);

      // The characters live on the match clock: a paused match holds its pose, a fast-forwarded one keeps up.
      const fresh = !drawn || drawn.world !== w || w.time < drawn.time;
      // The match moves in fixed steps and the screen shows frames when it likes. Everything that moves is drawn
      // where it will be at the moment of this frame, a fraction of a step past the last one, so that movement is
      // even on any screen instead of advancing by one step in some frames and two or three in others.
      const ahead = w.phase === "over" ? 0 : Math.min(1, Math.max(0, alpha)) * DT;
      const shown = w.time + ahead;
      const dt = fresh || !drawn ? 0 : Math.min(0.1, Math.max(0, shown - drawn.shown));
      if (fresh) fx.clear();
      for (const side of ["A", "B"] as const) {
        const p = w.players[side];
        const sideEnd = courtEnd(w, side);
        const a = actorFor(side, view.characters[side], sideEnd);
        const jumped = a.at !== null && Math.hypot(p.pos.x - a.at.x, p.pos.z - a.at.z) > 0.6 + 6 * dt;
        if (fresh || jumped || a.end !== sideEnd) {
          // A new match, a change of ends or the walk back to serve: stand at the new spot instead of striding to it.
          const mood = fresh ? "play" : a.animator.mood;
          const since = a.animator.moodSince;
          a.animator = createAnimator(LOOKS[a.id].build);
          a.animator.mood = mood;
          a.animator.moodSince = fresh ? 0 : since;
          a.end = sideEnd;
        }
        if (w.phase === "serve" || w.phase === "rally") setMood(a.animator, "play", w.time);
        if (dt > 0 || a.at === null || fresh || jumped) {
          const drawnPose = stepAnimator(a.animator, p, sideEnd, w, dt, ahead, reduced);
          a.character.apply(drawnPose);
          if (footstep && dt > 0 && a.animator.gait.plants.length > 0) footstep(side);
          fx.racket(side === "A" ? 0 : 1, drawnPose.racketHead, drawnPose.hand.R, dt, fresh || jumped || reduced);
          // Dust where a jump comes down, and a longer smear of it where a dive slides.
          if (a.animator.landedAt !== a.landed) {
            if (a.animator.landedAt > a.landed && dt > 0 && !reduced) fx.puff(p.pos.x, p.pos.z, 0.85);
            a.landed = a.animator.landedAt;
          }
          const dive = p.stroke?.dive ?? null;
          if (dive && a.dove !== dive && shown >= p.stroke!.hitAt) {
            a.dove = dive;
            if (!reduced) fx.puff(p.pos.x, p.pos.z, 1.5);
          }
        }
        a.at = { x: p.pos.x, z: p.pos.z };
        // The patch stays under the body and thins as the feet leave the floor.
        const body = a.character.centre();
        const up = Math.max(0, body.y - 0.75);
        a.patch.position.x = body.x;
        a.patch.position.z = body.z;
        a.patch.scale.setScalar(0.95 + up * 0.9);
        a.patch.renderOrder = 1;
      }
      drawn = { world: w, time: w.time, shown };

      const s = w.shuttle;
      const at = s.state === "flying" && w.flight !== null ? shuttleAt(w, shown) : s.pos;
      shuttle.position.set(at.x, Math.max(0.035, at.y), at.z);
      const speed = Math.hypot(s.vel.x, s.vel.y, s.vel.z);
      if (s.state === "held") {
        shuttle.quaternion.setFromUnitVectors(UP, dir.set(0, -1, 0));
      } else if (s.state === "down") {
        // Tipped over on its side where it fell.
        if (speed > 0.5) lie.set(s.vel.x, 0, s.vel.z).normalize();
        dir.copy(lie).multiplyScalar(0.94).setY(-0.34).normalize();
        shuttle.quaternion.slerp(aim.setFromUnitVectors(UP, dir), 1 - Math.exp(-frame * 14));
        shuttle.position.y = 0.06;
      } else if (speed > 0.5) {
        // Cork first, turning over quickly after each hit instead of snapping round.
        lie.set(s.vel.x, 0, s.vel.z).normalize();
        dir.set(s.vel.x / speed, s.vel.y / speed, s.vel.z / speed);
        shuttle.quaternion.slerp(aim.setFromUnitVectors(UP, dir), frame > 0 ? 1 - Math.exp(-frame * 30) : 1);
      }
      // Larger on a narrow screen, where the whole court is only a thumb wide. In the hand it is nearer its real
      // size, and grows as it leaves the racket.
      const grown = s.state === "held" ? 0 : Math.min(1, Math.max(0, (w.time - w.flightStart) / 0.2));
      shuttle.scale.setScalar(0.5 + ((aspect < 1 ? 1.7 : 1.2) - 0.5) * grown);
      let trailed = 0;
      if (s.state === "flying" && w.flight !== null) {
        for (let i = 0; i < TRAIL && shown - i * 0.011 >= w.flightStart; i += 1) {
          const p = shuttleAt(w, shown - i * 0.011);
          trailPoints[i * 3] = p.x;
          trailPoints[i * 3 + 1] = p.y;
          trailPoints[i * 3 + 2] = p.z;
          trailed = i + 1;
        }
      }
      fx.trail(trailPoints, trailed, speed, camera);
      // After the last point the match's clock has stopped, but the paper must still come down.
      fx.update(w.phase === "over" ? frame : dt, camera);
      shuttleShadow.position.x = at.x;
      shuttleShadow.position.z = at.z;
      const lift = 1 + at.y * 0.22;
      shuttleShadow.scale.set(lift, lift, 1);
      (shuttleShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.1, 0.34 - at.y * 0.035);

      // Where the incoming shuttle will come down, so the player knows where to run.
      const incoming = w.phase === "rally" && s.state === "flying" && w.lastHitter !== null && w.lastHitter !== view.human && w.flight !== null;
      // The ring widens as it fills, so the change still shows when the player is standing on it.
      const lit = incoming && pressWouldConnect(w, view.human);
      marker.visible = incoming;
      cue.visible = lit;
      halo.visible = lit;
      if (lit) {
        halo.position.set(at.x, at.y, at.z);
        // Flat to the screen, whatever the camera is doing.
        halo.quaternion.copy(camera.quaternion);
        halo.scale.setScalar((aspect < 1 ? 1.5 : 1.1) * (view.reducedMotion ? 1 : 1 + 0.1 * Math.sin(w.time * 18)));
      }
      if (incoming && w.flight) {
        marker.position.x = cue.position.x = w.flight.landing.x;
        marker.position.z = cue.position.z = w.flight.landing.z;
        const pulse = (view.reducedMotion ? 1 : 1 + 0.08 * Math.sin(w.time * 9)) * (lit ? 1.6 : 1);
        marker.scale.set(pulse, pulse, 1);
        cue.scale.set(pulse, pulse, 1);
      }

      renderer.info.reset();
      if (quality.now().post) post.render(fx.glowing());
      else renderer.render(scene, camera);
      last = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };

      // If frames run slow for a while, draw fewer pixels or do without the sun's shadows rather than drop the
      // frame rate. The canvas keeps its size on the page, so the camera is not refitted.
      if (lastFrame > 0 && quality.frame(now - lastFrame)) {
        renderer.setPixelRatio(quality.now().pixelRatio);
        post.resize(Math.max(1, mount.clientWidth), Math.max(1, mount.clientHeight), quality.now().pixelRatio);
        stage.setShadows(quality.now().shadows);
      }
      lastFrame = now;
    },
    aspect: () => aspect,
    stats: () => ({ ...last, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, ...quality.now() }),
    setFootstep(heard) {
      footstep = heard;
    },
    setCamera(pose) {
      override = pose;
    },
    onEvent(e, w) {
      // Someone who asked for less motion gets no flashes, dust or racket arcs: the shuttle's streak stays, since
      // it is what the eye follows.
      if (e.type === "hit" && !reduced) fx.hit(e.at, e.grade, e.speed);
      if (e.type === "landed" && !reduced) fx.puff(e.at.x, e.at.z, 0.7);
      if (e.type === "matchOver" && !reduced) fx.confetti(w.players[e.winner].pos.x, w.players[e.winner].pos.z);
      if (e.type !== "point") return;
      stage.react(reactionTo(w, e), courtEnd(w, e.to));
      for (const side of ["A", "B"] as const) {
        const a = actors[side];
        if (a) setMood(a.animator, side === e.to ? "won" : "lost", w.time);
      }
    },
    dispose() {
      for (const a of Object.values(actors)) {
        a.character.dispose();
        a.patch.removeFromParent();
      }
      patchGeometry.dispose();
      patchMaterial.map?.dispose();
      patchMaterial.dispose();
      post.dispose();
      stage.dispose();
      // What this file made itself: the shuttle and its shadow, and the rings that say where and when to hit.
      fx.dispose();
      for (const made of [shuttle, shuttleShadow, marker, cue, halo]) {
        made.traverse((o) => {
          const part = o as THREE.Mesh;
          part.geometry?.dispose();
          const material = part.material as (THREE.Material & { map?: THREE.Texture | null }) | undefined;
          material?.map?.dispose();
          material?.dispose();
        });
      }
      renderer.dispose();
      canvas.remove();
    },
  };
}
