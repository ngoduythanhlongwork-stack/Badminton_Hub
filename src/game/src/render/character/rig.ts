import * as THREE from "three";
import type { Vec3 } from "../../sim/vec";
import { hex, outline, paint, PALETTE, toon } from "../look";
import type { Look } from "./looks";
import type { Face, Pose } from "./pose";

export interface Character {
  group: THREE.Group;
  /** Puts every part of the body where the pose says its joints are. */
  apply: (pose: Pose) => void;
  dispose: () => void;
}

const UP = new THREE.Vector3(0, 1, 0);
const FACES: Face[] = ["neutral", "effort", "joy", "down"];

/**
 * The face is painted on the head's own texture. On a Three.js sphere the point facing +z is a quarter of the way
 * along the texture, so the face is drawn there and the head is turned to make +z the way the character looks.
 */
function faceTexture(look: Look, face: Face): THREE.CanvasTexture {
  return paint(256, 128, (c, w, h) => {
    c.fillStyle = hex(look.skin);
    c.fillRect(0, 0, w, h);
    const cx = w * 0.25;
    const eyeY = h * 0.47;
    const gap = 18;
    c.fillStyle = "#1b1512";
    c.strokeStyle = "#1b1512";
    c.lineCap = "round";

    // Eyes
    for (const side of [-1, 1]) {
      const x = cx + side * gap;
      if (face === "joy") {
        c.lineWidth = 3.6;
        c.beginPath();
        c.arc(x, eyeY + 4, 7, Math.PI * 1.15, Math.PI * 1.85);
        c.stroke();
      } else {
        c.beginPath();
        c.ellipse(x, eyeY, 5, face === "effort" ? 4.4 : 7, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = "#ffffff";
        c.beginPath();
        c.arc(x + 1.6, eyeY - 2.4, 1.7, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = "#1b1512";
      }
      // Brows: level at rest, pulled down in effort, lifted in the middle when beaten.
      const tilt = face === "effort" ? 4 : face === "down" ? -3.5 : face === "joy" ? -1 : 0;
      c.lineWidth = look.hairStyle === "crew" ? 4.2 : 3.2;
      c.beginPath();
      c.moveTo(x - side * 8, eyeY - 14 - tilt * 0.4);
      c.lineTo(x + side * 7.5, eyeY - 14 + tilt);
      c.stroke();
    }

    // Mouth
    const mouthY = h * 0.68;
    c.lineWidth = 3;
    c.beginPath();
    if (face === "joy") {
      c.fillStyle = "#7a1f1a";
      c.arc(cx, mouthY - 4, 12, 0, Math.PI);
      c.closePath();
      c.fill();
    } else if (face === "effort") {
      c.fillStyle = "#f7f3ea";
      c.rect(cx - 9, mouthY - 4, 18, 8);
      c.fill();
      c.stroke();
    } else if (face === "down") {
      c.arc(cx, mouthY + 9, 10, Math.PI * 1.2, Math.PI * 1.8);
      c.stroke();
    } else {
      c.moveTo(cx - 8, mouthY);
      c.quadraticCurveTo(cx, mouthY + 5, cx + 8, mouthY);
      c.stroke();
    }

    // A touch of colour on the cheeks, and the ears' shadow.
    c.fillStyle = "rgba(214, 96, 70, 0.28)";
    for (const side of [-1, 1]) {
      c.beginPath();
      c.ellipse(cx + side * 29, h * 0.6, 7, 4.5, 0, 0, Math.PI * 2);
      c.fill();
    }
  });
}

/** A racket's string bed: a faint grid on a clear disc. */
function stringsTexture(): THREE.CanvasTexture {
  return paint(64, 64, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.strokeStyle = "rgba(255, 255, 255, 0.75)";
    c.lineWidth = 1;
    for (let i = 4; i < w; i += 6) {
      c.beginPath();
      c.moveTo(i, 0);
      c.lineTo(i, h);
      c.moveTo(0, i);
      c.lineTo(w, i);
      c.stroke();
    }
  });
}

/**
 * Builds a character as separate shapes hung between joints: no skinning, so a limb can never stretch or candy-wrap,
 * and the simple shapes suit the flat comic look.
 */
export function createCharacter(look: Look): Character {
  const b = look.build;
  const k = look.bulk;
  const group = new THREE.Group();
  const owned: Array<{ dispose: () => void }> = [];
  const keep = <T extends { dispose: () => void }>(x: T): T => {
    owned.push(x);
    return x;
  };
  const mat = (color: number, opts?: Parameters<typeof toon>[1]) => keep(toon(color, opts));
  const skin = mat(look.skin);
  const shirt = mat(look.shirt);
  const shorts = mat(look.shorts);
  const shoe = mat(look.shoes);
  const sock = mat(look.socks);
  const hair = mat(look.hair);
  const dark = mat(PALETTE.ink);

  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, rim = false): THREE.Mesh => {
    const mesh = new THREE.Mesh(keep(geometry), material);
    mesh.castShadow = true;
    if (rim) outline(mesh);
    group.add(mesh);
    return mesh;
  };
  /**
   * A limb segment of fixed length, drawn along +y from its centre; thicker at `r0` (the body end). Rounded at both
   * ends like a joint, or cut square at the far end like the hem of a sleeve.
   */
  const bone = (length: number, r0: number, r1: number, material: THREE.Material, rim = true, hem = false) => {
    const mesh = add(new THREE.CylinderGeometry(r1, r0, length, 12, 1), material, rim);
    const cap0 = new THREE.Mesh(keep(new THREE.SphereGeometry(r0, 12, 8)), material);
    cap0.position.y = -length / 2;
    cap0.castShadow = true;
    mesh.add(cap0);
    if (!hem) {
      const cap1 = new THREE.Mesh(keep(new THREE.SphereGeometry(r1, 12, 8)), material);
      cap1.position.y = length / 2;
      cap1.castShadow = true;
      mesh.add(cap1);
    }
    return mesh;
  };

  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  const vc = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  /** Lays a bone from `from` to `to`. The geometry runs along +y, and `from` is its `r0` end. */
  const lay = (mesh: THREE.Mesh, from: Vec3, to: Vec3) => {
    va.set(from.x, from.y, from.z);
    vb.set(to.x, to.y, to.z);
    mesh.position.addVectors(va, vb).multiplyScalar(0.5);
    vc.subVectors(vb, va);
    if (vc.lengthSq() < 1e-10) return;
    mesh.quaternion.setFromUnitVectors(UP, vc.normalize());
  };
  /** Turns a part so its +y runs along `y` and its +z faces as nearly `z` as that allows. */
  const face = (obj: THREE.Object3D, y: THREE.Vector3, z: THREE.Vector3) => {
    const yy = va.copy(y).normalize();
    const xx = vb.crossVectors(yy, z);
    if (xx.lengthSq() < 1e-8) xx.set(1, 0, 0);
    xx.normalize();
    const zz = vc.crossVectors(xx, yy);
    basis.makeBasis(xx, yy, zz);
    obj.quaternion.setFromRotationMatrix(basis);
  };

  // --- Legs
  const thigh = { L: bone(b.thigh, 0.075 * k, 0.055 * k, skin), R: bone(b.thigh, 0.075 * k, 0.055 * k, skin) };
  const shortLeg = { L: bone(b.thigh * 0.5, 0.092 * k, 0.09 * k, shorts, true, true), R: bone(b.thigh * 0.5, 0.092 * k, 0.09 * k, shorts, true, true) };
  const shin = { L: bone(b.shin, 0.055 * k, 0.04 * k, skin), R: bone(b.shin, 0.055 * k, 0.04 * k, skin) };
  const sockBand = { L: bone(0.09, 0.046 * k, 0.044 * k, sock, false), R: bone(0.09, 0.046 * k, 0.044 * k, sock, false) };
  const shoeGeo = keep(new THREE.SphereGeometry(0.1, 12, 8));
  const foot = { L: add(shoeGeo, shoe, true), R: add(shoeGeo, shoe, true) };
  for (const f of [foot.L, foot.R]) f.scale.set(0.5, 0.42, 1.18);

  // --- Trunk: a lathe profile from the waist up to the shoulders, flattened front to back.
  const hipsMesh = add(new THREE.SphereGeometry(0.13 * k, 14, 10), shorts, true);
  hipsMesh.scale.set((b.hipHalf + 0.085 * k) / (0.13 * k), 0.78, 0.92);
  const half = b.shoulderHalf;
  const profile = [
    // The shirt is tucked into the shorts.
    new THREE.Vector2(0.001, -0.02),
    new THREE.Vector2(b.hipHalf + 0.06 * k, -0.02),
    new THREE.Vector2(b.hipHalf + 0.06 * k, b.torso * 0.25),
    new THREE.Vector2(half * 0.9, b.torso * 0.68),
    new THREE.Vector2(half * 1.02, b.torso * 0.9),
    new THREE.Vector2(half * 0.82, b.torso * 1.03),
    new THREE.Vector2(0.05, b.torso * 1.1),
    new THREE.Vector2(0.001, b.torso * 1.1),
  ];
  const torso = add(new THREE.LatheGeometry(profile, 18), shirt, true);
  const depth = look.bulk > 1 ? 0.74 : 0.64;
  const trim = mat(look.shirtTrim);
  // A band of the trim colour across the chest (Tí Lửa) or a collar (Anh Hai).
  const band = new THREE.Mesh(
    keep(look.collar ? new THREE.TorusGeometry(0.062, 0.02, 8, 16) : new THREE.CylinderGeometry(half * 0.985, half * 0.94, 0.05, 18, 1, true)),
    trim,
  );
  if (look.collar) {
    band.rotation.x = Math.PI / 2;
    band.position.y = b.torso * 1.08;
  } else band.position.y = b.torso * 0.74;
  torso.add(band);

  // --- Arms
  const upper = { L: bone(b.upperArm, 0.05 * k, 0.04 * k, skin), R: bone(b.upperArm, 0.05 * k, 0.04 * k, skin) };
  const sleeve = { L: bone(b.upperArm * 0.5, 0.064 * k, 0.062 * k, shirt, true, true), R: bone(b.upperArm * 0.5, 0.064 * k, 0.062 * k, shirt, true, true) };
  const fore = { L: bone(b.forearm, 0.04 * k, 0.032 * k, skin), R: bone(b.forearm, 0.04 * k, 0.032 * k, skin) };
  const handGeo = keep(new THREE.SphereGeometry(0.042 * k, 10, 8));
  const hand = { L: add(handGeo, skin, true), R: add(handGeo, skin, true) };
  const wrist = look.wristband === null ? null : bone(0.05, 0.04 * k, 0.04 * k, mat(look.wristband), false);

  // --- Head
  const neck = bone(b.neck, 0.045 * k, 0.04 * k, skin, false);
  const head = new THREE.Group();
  group.add(head);
  const faces = Object.fromEntries(FACES.map((f) => [f, keep(faceTexture(look, f))])) as Record<Face, THREE.CanvasTexture>;
  const headMat = keep(toon(0xffffff, { map: faces.neutral }));
  const skull = new THREE.Mesh(keep(new THREE.SphereGeometry(look.headRadius, 24, 16)), headMat);
  skull.castShadow = true;
  skull.scale.set(0.94, 1.04, 0.98);
  outline(skull, 0.01);
  head.add(skull);
  const earGeo = keep(new THREE.SphereGeometry(look.headRadius * 0.22, 8, 6));
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, skin);
    ear.position.set(side * look.headRadius * 0.93, -look.headRadius * 0.05, 0);
    head.add(ear);
  }
  const r = look.headRadius;
  if (look.hairStyle === "spiky") {
    const cap = new THREE.Mesh(keep(new THREE.SphereGeometry(r * 1.06, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.46)), hair);
    cap.rotation.x = -0.32;
    cap.scale.set(0.96, 1.04, 1);
    head.add(cap);
    const spike = keep(new THREE.ConeGeometry(r * 0.3, r * 0.75, 6));
    const spots: Array<[number, number, number]> = [
      [0, 1.12, 0.42],
      [-0.42, 1.05, 0.3],
      [0.42, 1.05, 0.3],
      [-0.22, 1.2, -0.05],
      [0.25, 1.18, -0.1],
      [0, 1.12, -0.42],
      [-0.5, 0.95, -0.25],
      [0.5, 0.95, -0.25],
    ];
    for (const [x, y, z] of spots) {
      const s = new THREE.Mesh(spike, hair);
      s.position.set(x * r, y * r, z * r);
      s.quaternion.setFromUnitVectors(UP, new THREE.Vector3(x * 0.9, 1, z * 0.9 + 0.25).normalize());
      head.add(s);
    }
  } else {
    const cap = new THREE.Mesh(keep(new THREE.SphereGeometry(r * 1.035, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.4)), hair);
    cap.rotation.x = -0.25;
    cap.scale.set(0.96, 1.04, 1);
    head.add(cap);
    if (look.hairStyle === "swept") {
      // Longer on top and pushed up off the forehead.
      const quiff = new THREE.Mesh(keep(new THREE.SphereGeometry(r * 0.62, 12, 8)), hair);
      quiff.position.set(0, r * 0.82, r * 0.34);
      quiff.scale.set(1.25, 0.6, 1.05);
      quiff.rotation.x = -0.35;
      head.add(quiff);
    }
  }
  if (look.headband !== undefined) {
    const sweat = new THREE.Mesh(keep(new THREE.CylinderGeometry(r * 1.0, r * 1.0, r * 0.26, 18, 1, true)), mat(look.headband));
    sweat.position.y = r * 0.5;
    sweat.scale.set(0.96, 1, 1);
    head.add(sweat);
  }

  // --- Racket: built along +y from the grip, the head's centre `racket` metres up.
  const racket = new THREE.Group();
  group.add(racket);
  const frameMat = mat(look.racket);
  const headW = 0.1;
  const headH = 0.13;
  const shaftLen = b.racket - headH;
  const grip = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.016, 0.018, 0.17, 8)), dark);
  grip.position.y = 0.04;
  const shaft = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.007, 0.009, shaftLen, 6)), frameMat);
  shaft.position.y = shaftLen / 2;
  const rim = new THREE.Mesh(keep(new THREE.TorusGeometry(headW, 0.009, 6, 28)), frameMat);
  rim.scale.set(1, headH / headW, 1);
  rim.position.y = b.racket;
  const bed = new THREE.Mesh(
    keep(new THREE.CircleGeometry(headW, 24)),
    keep(new THREE.MeshBasicMaterial({ map: keep(stringsTexture()), transparent: true, side: THREE.DoubleSide, depthWrite: false })),
  );
  bed.scale.set(1, headH / headW, 1);
  bed.position.y = b.racket;
  for (const part of [grip, shaft, rim]) part.castShadow = true;
  racket.add(grip, shaft, rim, bed);

  const along = (from: Vec3, to: Vec3, t: number): Vec3 => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, z: from.z + (to.z - from.z) * t });
  const v = (p: Vec3) => new THREE.Vector3(p.x, p.y, p.z);
  const fwd = new THREE.Vector3();
  const spineDir = new THREE.Vector3();
  const lookDir = new THREE.Vector3();
  let shown: Face = "neutral";

  return {
    group,
    apply(pose) {
      fwd.set(pose.forward.x, 0, pose.forward.z);
      for (const f of ["L", "R"] as const) {
        lay(thigh[f], pose.hip[f], pose.knee[f]);
        lay(shortLeg[f], pose.hip[f], along(pose.hip[f], pose.knee[f], 0.5));
        lay(shin[f], pose.knee[f], pose.foot[f]);
        const ankle = { x: pose.foot[f].x, y: pose.foot[f].y + 0.05, z: pose.foot[f].z };
        lay(sockBand[f], along(pose.knee[f], ankle, 0.78), ankle);
        foot[f].position.set(pose.foot[f].x + fwd.x * 0.045, pose.foot[f].y + 0.04, pose.foot[f].z + fwd.z * 0.045);
        // Toes point at the net; a foot in the air tips forward a little.
        face(foot[f], UP, fwd);
        if (!pose.footPlanted[f]) foot[f].rotateX(0.35);
        lay(upper[f], pose.shoulder[f], pose.elbow[f]);
        lay(sleeve[f], pose.shoulder[f], along(pose.shoulder[f], pose.elbow[f], 0.5));
        lay(fore[f], pose.elbow[f], pose.hand[f]);
        hand[f].position.set(pose.hand[f].x, pose.hand[f].y, pose.hand[f].z);
      }
      if (wrist) lay(wrist, along(pose.elbow.R, pose.hand.R, 0.72), along(pose.elbow.R, pose.hand.R, 0.9));

      spineDir.set(pose.chest.x - pose.pelvis.x, pose.chest.y - pose.pelvis.y, pose.chest.z - pose.pelvis.z).normalize();
      const chestFront = lookDir.set(pose.shoulderLine.x, 0, pose.shoulderLine.z).cross(spineDir).negate();
      hipsMesh.position.set(pose.pelvis.x, pose.pelvis.y - 0.03, pose.pelvis.z);
      face(hipsMesh, UP, fwd);
      torso.position.set(pose.pelvis.x, pose.pelvis.y, pose.pelvis.z);
      face(torso, spineDir, chestFront.clone());
      torso.scale.set(1, 1, depth);

      const headAt = v(pose.head);
      lay(neck, pose.chest, pose.head);
      head.position.copy(headAt);
      // Eyes on the shuttle, as far as a neck turns.
      lookDir.set(pose.look.x - pose.head.x, pose.look.y - pose.head.y, pose.look.z - pose.head.z);
      if (lookDir.lengthSq() < 1e-6) lookDir.copy(fwd);
      lookDir.normalize();
      lookDir.y = THREE.MathUtils.clamp(lookDir.y, -0.45, 0.42);
      if (lookDir.dot(fwd) < 0.25) lookDir.addScaledVector(fwd, 0.25 - lookDir.dot(fwd)).normalize();
      face(head, UP, lookDir.clone());
      head.rotateX(-Math.asin(THREE.MathUtils.clamp(lookDir.y, -1, 1)) * 0.8);

      racket.position.set(pose.hand.R.x, pose.hand.R.y, pose.hand.R.z);
      const shaftDir = v(pose.racketHead).sub(racket.position);
      if (shaftDir.lengthSq() > 1e-8) face(racket, shaftDir, fwd.clone());

      if (pose.face !== shown) {
        shown = pose.face;
        headMat.map = faces[shown];
        headMat.needsUpdate = true;
      }
    },
    dispose() {
      for (const o of owned) o.dispose();
      group.removeFromParent();
    },
  };
}
