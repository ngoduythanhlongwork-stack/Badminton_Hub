import * as THREE from "three";
import type { Vec3 } from "../../sim/vec";
import { SHADE_LAYER, hex, outline, paint, toon } from "../look";
import { createKit } from "../scene/kit";
import type { Look } from "./looks";
import type { Face, Pose } from "./pose";

export interface Character {
  group: THREE.Group;
  /** Puts every part of the body where the pose says its joints are. */
  apply: (pose: Pose) => void;
  /** Where the hips were at the last pose. */
  centre: () => Vec3;
  dispose: () => void;
}

const UP = new THREE.Vector3(0, 1, 0);
/** What the face can show: the pose's four, and the same with the eyes shut for a blink. */
type Shown = Face | "blink";
const FACES: Shown[] = ["neutral", "effort", "joy", "down", "blink"];
/** The light that catches a figure's edges. */
const RIM = 0.3;
const INK = "#1b1512";
/** Drawn after the ink of every part, so a line shows only round the whole figure and where one colour meets another. */
const FILL = 2;

const shade = (color: number, by: number): number => new THREE.Color(color).offsetHSL(0, 0, by).getHex();

/**
 * The face is painted on the head's own texture. On a Three.js sphere the point facing +z is a quarter of the way
 * along the texture, so the face is drawn there and the head is turned to make +z the way the character looks.
 */
function faceTexture(look: Look, face: Shown): THREE.CanvasTexture {
  return paint(512, 256, (c, w, h) => {
    c.fillStyle = hex(look.skin);
    c.fillRect(0, 0, w, h);
    const cx = w * 0.25;
    const eyeY = h * 0.535;
    const gap = 43;
    c.lineCap = "round";
    c.lineJoin = "round";

    // Cheeks.
    for (const side of [-1, 1]) {
      const g = c.createRadialGradient(cx + side * 66, h * 0.67, 0, cx + side * 66, h * 0.67, 20);
      g.addColorStop(0, "rgba(226, 98, 74, 0.42)");
      g.addColorStop(1, "rgba(226, 98, 74, 0)");
      c.fillStyle = g;
      c.fillRect(cx + side * 66 - 21, h * 0.67 - 21, 42, 42);
    }

    for (const side of [-1, 1]) {
      const x = cx + side * gap;
      const shut = face === "joy" || face === "blink";
      if (shut) {
        // Shut: a happy arch, or the flat line of a blink.
        c.strokeStyle = INK;
        c.lineWidth = 6;
        c.beginPath();
        if (face === "joy") c.arc(x, eyeY + 12, 19, Math.PI * 1.14, Math.PI * 1.86);
        else {
          c.moveTo(x - 19, eyeY + 4);
          c.quadraticCurveTo(x, eyeY + 12, x + 19, eyeY + 4);
        }
        c.stroke();
      } else {
        // How far the upper lid comes down over the eye.
        const lid = face === "effort" ? 0.34 : face === "down" ? 0.42 : 0;
        const rx = 19;
        const ry = 24;
        c.save();
        c.beginPath();
        c.ellipse(x, eyeY, rx, ry, 0, 0, Math.PI * 2);
        c.clip();
        c.fillStyle = "#fffdf8";
        c.fillRect(x - rx, eyeY - ry, rx * 2, ry * 2);
        const gazeY = face === "down" ? 9 : 2;
        c.fillStyle = hex(look.iris);
        c.beginPath();
        c.ellipse(x - side * 2, eyeY + gazeY, 14, 17.5, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = "#120b08";
        c.beginPath();
        c.ellipse(x - side * 2, eyeY + gazeY + 0.5, 8, 10.5, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = "#ffffff";
        c.beginPath();
        c.arc(x - side * 2 + 5.6, eyeY + gazeY - 7.5, 4.8, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = "rgba(255, 255, 255, 0.75)";
        c.beginPath();
        c.arc(x - side * 2 - 5.5, eyeY + gazeY + 8, 2.4, 0, Math.PI * 2);
        c.fill();
        // The lid, in skin, with the shadow it throws on the eye.
        if (lid > 0) {
          c.fillStyle = "rgba(60, 30, 20, 0.25)";
          c.fillRect(x - rx, eyeY - ry, rx * 2, ry * 2 * lid + 4);
          c.fillStyle = hex(look.skin);
          c.fillRect(x - rx, eyeY - ry, rx * 2, ry * 2 * lid);
        }
        c.restore();
        // The lash line along the top of the eye, heavier towards the outside.
        c.strokeStyle = INK;
        c.lineWidth = 5;
        c.beginPath();
        if (lid > 0) {
          const y = eyeY - ry + ry * 2 * lid;
          const half = rx * Math.sqrt(Math.max(0, 1 - ((y - eyeY) / ry) ** 2));
          const tilt = face === "effort" ? -3 : 3;
          c.moveTo(x - side * half, y - tilt);
          c.lineTo(x + side * (half + 3), y + tilt);
        } else {
          c.ellipse(x, eyeY, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.95);
          c.moveTo(x + side * (rx - 1), eyeY - 8);
          c.lineTo(x + side * (rx + 5), eyeY - 13);
          if (look.lashes) {
            // Two more lashes at the outer corner, swept up and out.
            c.moveTo(x + side * (rx - 4), eyeY - 13);
            c.lineTo(x + side * (rx + 3), eyeY - 21);
            c.moveTo(x + side * (rx + 1), eyeY - 2);
            c.lineTo(x + side * (rx + 8), eyeY - 5);
          }
        }
        c.stroke();
        c.strokeStyle = "rgba(27, 21, 18, 0.35)";
        c.lineWidth = 2;
        c.beginPath();
        c.ellipse(x, eyeY, rx, ry, 0, Math.PI * 0.2, Math.PI * 0.8);
        c.stroke();
      }
      // Brows: level at rest, pulled down in effort, lifted in the middle when beaten.
      const tilt = face === "effort" ? 8 : face === "down" ? -7 : face === "joy" ? -2 : 0;
      const lift = face === "joy" ? 5 : face === "effort" ? -3 : 0;
      c.strokeStyle = hex(shade(look.hair, 0.04));
      c.lineWidth = look.lashes ? 4.5 : look.hairStyle === "crew" ? 7.5 : 6;
      c.beginPath();
      c.moveTo(x - side * 19, eyeY - 35 - lift + tilt);
      c.quadraticCurveTo(x, eyeY - 40 - lift, x + side * 21, eyeY - 33 - lift - tilt * 0.4);
      c.stroke();
    }

    // Mouth
    const mouthY = h * 0.755;
    c.strokeStyle = INK;
    c.lineWidth = 4.5;
    c.beginPath();
    if (face === "joy") {
      c.fillStyle = "#6e1b17";
      c.moveTo(cx - 21, mouthY - 9);
      c.quadraticCurveTo(cx, mouthY + 28, cx + 21, mouthY - 9);
      c.closePath();
      c.fill();
      c.save();
      c.clip();
      c.fillStyle = "#fffdf8";
      c.fillRect(cx - 22, mouthY - 10, 44, 8);
      c.fillStyle = "#e8756a";
      c.beginPath();
      c.ellipse(cx, mouthY + 13, 11, 7, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
      c.beginPath();
      c.moveTo(cx - 21, mouthY - 9);
      c.quadraticCurveTo(cx, mouthY + 28, cx + 21, mouthY - 9);
      c.closePath();
      c.stroke();
    } else if (face === "effort") {
      // Teeth set.
      c.fillStyle = "#fffdf8";
      c.roundRect(cx - 15, mouthY - 7, 30, 15, 6);
      c.fill();
      c.stroke();
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(cx - 14, mouthY + 0.5);
      c.lineTo(cx + 14, mouthY + 0.5);
      c.stroke();
    } else if (face === "down") {
      c.arc(cx, mouthY + 16, 14, Math.PI * 1.22, Math.PI * 1.78);
      c.stroke();
    } else {
      c.moveTo(cx - 13, mouthY - 1);
      c.quadraticCurveTo(cx, mouthY + 9, cx + 13, mouthY - 1);
      c.stroke();
    }
  });
}

/** A racket's string bed: a fine grid on a clear disc. */
function stringsTexture(): THREE.CanvasTexture {
  return paint(128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.strokeStyle = "rgba(255, 255, 255, 0.8)";
    c.lineWidth = 1.2;
    for (let i = 5; i < w; i += 9) {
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
 * The shirt, unrolled: the front is centred three quarters of the way along, the back a quarter of the way, and
 * the two side seams are at the middle and at the edges. The top of the picture is the neck.
 */
function shirtTexture(look: Look): THREE.CanvasTexture {
  const texture = paint(512, 256, () => {});
  const draw = () => {
    const c = (texture.image as HTMLCanvasElement).getContext("2d");
    if (!c) return;
    const w = 512;
    const h = 256;
    const front = w * 0.75;
    const back = w * 0.25;
    const trim = hex(look.shirtTrim);
    c.fillStyle = hex(look.shirt);
    c.fillRect(0, 0, w, h);
    // Panels down the side seams, wider at the hem.
    c.fillStyle = trim;
    for (const seam of [0, w / 2, w]) {
      c.beginPath();
      c.moveTo(seam - 9, h * 0.3);
      c.lineTo(seam + 9, h * 0.3);
      c.lineTo(seam + 26, h);
      c.lineTo(seam - 26, h);
      c.closePath();
      c.fill();
    }
    if (look.pattern === "slash") {
      // Two strokes across the chest, like a flame leaning into the wind.
      for (const centre of [front, back]) {
        c.save();
        c.translate(centre, h * 0.6);
        c.rotate(-0.38);
        c.fillStyle = trim;
        c.fillRect(-120, -13, 240, 17);
        c.fillStyle = hex(shade(look.shirt, -0.12));
        c.fillRect(-120, 10, 240, 8);
        c.restore();
      }
    } else if (look.pattern === "yoke") {
      // The shoulders in the second colour, with a fine line under it.
      c.fillStyle = trim;
      c.fillRect(0, 0, w, h * 0.3);
      for (const centre of [front, back]) {
        c.beginPath();
        c.ellipse(centre, h * 0.3, 100, 20, 0, 0, Math.PI);
        c.fill();
      }
      c.fillStyle = hex(shade(look.shirtTrim, -0.14));
      c.fillRect(0, h * 0.44, w, 4);
    } else if (look.pattern === "vee") {
      for (const centre of [front, back]) {
        c.strokeStyle = trim;
        c.lineWidth = 13;
        c.lineJoin = "miter";
        c.beginPath();
        c.moveTo(centre - 96, h * 0.3);
        c.lineTo(centre, h * 0.66);
        c.lineTo(centre + 96, h * 0.3);
        c.stroke();
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(centre - 96, h * 0.42);
        c.lineTo(centre, h * 0.78);
        c.lineTo(centre + 96, h * 0.42);
        c.stroke();
      }
    } else {
      // A polo: a placket with two buttons, and a line across the chest.
      c.fillStyle = hex(shade(look.shirt, -0.07));
      c.fillRect(front - 9, 0, 18, h * 0.46);
      c.fillStyle = trim;
      for (const y of [0.24, 0.36]) {
        c.beginPath();
        c.arc(front, h * y, 4, 0, Math.PI * 2);
        c.fill();
      }
      c.fillRect(0, h * 0.56, w, 5);
    }
    // A small shuttle on the chest, and what is written on the back.
    c.fillStyle = look.pattern === "yoke" ? hex(look.shirt) : trim;
    c.beginPath();
    c.arc(front + 46, h * 0.37, 6, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.moveTo(front + 41, h * 0.34);
    c.lineTo(front + 33, h * 0.22);
    c.lineTo(front + 59, h * 0.22);
    c.lineTo(front + 51, h * 0.34);
    c.closePath();
    c.fill();
    c.textAlign = "center";
    c.textBaseline = "middle";
    const big = look.back.length <= 2;
    c.font = `700 ${big ? 118 : 46}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    c.fillStyle = hex(look.backInk);
    c.fillText(look.back, back, h * (big ? 0.63 : 0.58));
    texture.needsUpdate = true;
  };
  draw();
  // The lettering is drawn again once the game's own typeface has arrived.
  void document.fonts?.ready.then(draw);
  return texture;
}

/**
 * A solid turned about the +y axis through the given radii, which are spaced evenly from one joint (`-length/2`)
 * to the other. Both ends are closed with a round cap, so a limb made of these has no gap at the joint; `hem`
 * cuts the far end square instead, like the edge of a sleeve, turned in as far as `lip` of its radius.
 */
function turned(length: number, radii: number[], radial = 10, hem = false, lip = 0.72): THREE.LatheGeometry {
  const points: THREE.Vector2[] = [];
  const first = radii[0]!;
  const last = radii[radii.length - 1]!;
  const ARC = 3;
  for (let i = 0; i <= ARC; i += 1) {
    const a = ((i / ARC) * Math.PI) / 2;
    points.push(new THREE.Vector2(Math.max(1e-4, first * Math.sin(a)), -length / 2 - first * Math.cos(a)));
  }
  for (let i = 1; i < radii.length; i += 1) points.push(new THREE.Vector2(radii[i]!, -length / 2 + (length * i) / (radii.length - 1)));
  if (hem) points.push(new THREE.Vector2(last * lip, length / 2 - 0.004));
  else {
    for (let i = 1; i <= ARC; i += 1) {
      const a = ((i / ARC) * Math.PI) / 2;
      points.push(new THREE.Vector2(Math.max(1e-4, last * Math.cos(a)), length / 2 + last * Math.sin(a)));
    }
  }
  return new THREE.LatheGeometry(points, radial);
}

/**
 * Builds a character as separate shapes hung between joints: no skinning, so a limb can never stretch or candy-wrap.
 * Every shape is smooth all the way round, which is what lets the ink line follow it at an even width.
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
  const mat = (color: number, opts: Parameters<typeof toon>[1] = {}) => keep(toon(color, { rim: RIM, ...opts }));
  const skin = mat(look.skin);
  const shirt = mat(look.shirt);
  const shorts = mat(look.shorts);
  const sock = mat(look.socks);
  const trim = mat(look.shirtTrim);
  /** Many colours in one mesh: the colour is carried by each corner. */
  const painted = keep(toon(0xffffff, { rim: RIM }));
  painted.vertexColors = true;

  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, rim = 0.007): THREE.Mesh => {
    const mesh = new THREE.Mesh(keep(geometry), material);
    mesh.castShadow = true;
    mesh.renderOrder = FILL;
    mesh.layers.enable(SHADE_LAYER);
    if (rim > 0) outline(mesh, rim);
    group.add(mesh);
    return mesh;
  };
  /** Turns a kit of coloured shapes into one mesh of this character's. */
  const solid = (kit: ReturnType<typeof createKit>, rim = 0.007): THREE.Mesh => {
    const built = kit.build({ castShadow: true });
    (built.material as THREE.Material).dispose();
    built.material = painted;
    built.renderOrder = FILL;
    built.layers.enable(SHADE_LAYER);
    keep(built.geometry);
    if (rim > 0) outline(built, rim);
    return built;
  };
  const pair = <T>(make: () => T): { L: T; R: T } => ({ L: make(), R: make() });

  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  const vc = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  /** Lays a limb from `from` to `to`. The geometry runs along +y, and `from` is its first end. */
  const lay = (mesh: THREE.Object3D, from: Vec3, to: Vec3) => {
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

  // --- Legs: a thigh that narrows to the knee, a calf with a muscle in it, a sock and a shoe with a sole.
  const thigh = pair(() => add(turned(b.thigh, [0.084 * k, 0.09 * k, 0.076 * k, 0.06 * k]), skin));
  const shortLeg = pair(() => add(turned(b.thigh * 0.56, [0.096 * k, 0.104 * k, 0.112 * k], 12, true), shorts));
  const shin = pair(() => add(turned(b.shin, [0.058 * k, 0.07 * k, 0.055 * k, 0.04 * k]), skin));
  const sockBand = pair(() => add(turned(0.1, [0.045 * k, 0.048 * k, 0.051 * k], 8, true), sock, 0));
  const shoe = pair(() => {
    const kit = createKit();
    const ball = () => new THREE.SphereGeometry(1, 12, 8);
    // The sole, the upper, the heel and the toe cap. The toe points along +z; the floor is at y = 0.
    // A flat slab of a sole, the upper sunk into it, the collar round the ankle and a tongue in the trim colour.
    kit.add(new THREE.CylinderGeometry(1, 1, 1, 14), look.sole, [0, 0.014, 0.035], [0, 0, 0], [0.06 * k, 0.028, 0.152 * k]);
    kit.add(ball(), look.shoes, [0, 0.03, 0.03], [0, 0, 0], [0.053 * k, 0.05, 0.134 * k]);
    kit.add(ball(), look.shoes, [0, 0.07, -0.036], [0, 0, 0], [0.046 * k, 0.042, 0.056 * k]);
    kit.add(ball(), look.shirtTrim, [0, 0.074, 0.022], [0.45, 0, 0], [0.026 * k, 0.014, 0.05 * k]);
    const mesh = solid(kit, 0.006);
    group.add(mesh);
    return mesh;
  });

  // --- Hips and trunk. Both are turned shapes, flattened front to back.
  // The shorts come up to a waistband wider than the shirt, flat on top: the shirt goes down through that flat
  // ring, so the two meet in a clean line however the trunk leans.
  const hipsMesh = add(turned(0.1, [b.hipHalf + 0.08 * k, b.hipHalf + 0.094 * k, b.hipHalf + 0.09 * k], 14, true, 0.4), shorts);
  hipsMesh.scale.set(1, 1, 0.74);
  if (look.skirt) {
    // A short skirt flaring from the waist. It hangs from the hips and is the colour of the shorts under it, so
    // a thigh that comes through it in a lunge reads as the shorts showing.
    const wide = b.hipHalf + 0.094 * k;
    const skirt = add(turned(0.15, [wide * 0.98, wide * 1.12, wide * 1.3, wide * 1.46], 16, true, 0.94), shorts);
    skirt.rotation.x = Math.PI;
    skirt.position.y = -0.1;
    hipsMesh.add(skirt);
  }
  const half = b.shoulderHalf;
  /** The shirt is tucked in: it ends this far below the hips, inside the waistband. */
  const hem = 0.04;
  const profile = [
    new THREE.Vector2(0.001, -hem),
    new THREE.Vector2(b.hipHalf + 0.05 * k, -hem),
    new THREE.Vector2(b.hipHalf + 0.07 * k, b.torso * 0.2),
    new THREE.Vector2(half * 0.9, b.torso * 0.5),
    new THREE.Vector2(half * 0.99, b.torso * 0.74),
    // Square across the shoulders and out as far as the arm, so the sleeve runs on from the shirt and does
    // not sit on it like a ball.
    new THREE.Vector2(half * 1.05, b.torso * 0.9),
    new THREE.Vector2(half * 1.08, b.torso * 1.0),
    new THREE.Vector2(half * 0.96, b.torso * 1.07),
    new THREE.Vector2(half * 0.56, b.torso * 1.115),
    new THREE.Vector2(0.06 * k, b.torso * 1.14),
    new THREE.Vector2(0.001, b.torso * 1.14),
  ];
  // Turned so that the seam of the texture runs down one side, clear of the chest and of the back.
  const trunk = new THREE.LatheGeometry(profile, 18, Math.PI / 2, Math.PI * 2);
  const at = trunk.attributes.position!;
  const uv = trunk.attributes.uv!;
  for (let i = 0; i < at.count; i += 1) uv.setY(i, (at.getY(i) + hem) / (b.torso * 1.14 + hem));
  const torso = add(trunk, mat(0xffffff, { map: keep(shirtTexture(look)) }));
  const depth = look.bulk > 1 ? 0.74 : 0.66;
  if (look.collar) {
    const collar = new THREE.Mesh(keep(new THREE.TorusGeometry(0.068 * k, 0.021, 6, 14)), trim);
    collar.renderOrder = FILL;
    collar.rotation.x = Math.PI / 2;
    collar.position.y = b.torso * 1.11;
    torso.add(collar);
  }

  // --- Arms: the sleeve rounds the shoulder, and ends in a band of the second colour.
  const upper = pair(() => add(turned(b.upperArm, [0.05 * k, 0.054 * k, 0.045 * k]), skin));
  const sleeve = pair(() => {
    // Under coloured shoulders the sleeves are that colour too.
    const mesh = add(turned(b.upperArm * 0.52, [0.053 * k, 0.058 * k, 0.061 * k], 10, true), look.pattern === "yoke" ? trim : shirt);
    const cuff = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.064 * k, 0.064 * k, 0.026, 10, 1, true)), look.pattern === "yoke" ? shirt : trim);
    cuff.renderOrder = FILL;
    cuff.position.y = b.upperArm * 0.26 - 0.013;
    mesh.add(cuff);
    return mesh;
  });
  const fore = pair(() => add(turned(b.forearm, [0.045 * k, 0.048 * k, 0.034 * k]), skin));
  // A mitten: the palm, the curled fingers and a thumb. Its +y runs on from the forearm.
  const hand = pair(() => {
    const kit = createKit();
    const ball = () => new THREE.SphereGeometry(1, 8, 6);
    kit.add(ball(), look.skin, [0, 0.012, 0], [0, 0, 0], [0.04 * k, 0.05 * k, 0.03 * k]);
    kit.add(ball(), look.skin, [0, 0.04 * k, 0.014], [0, 0, 0], [0.036 * k, 0.03 * k, 0.03 * k]);
    kit.add(ball(), look.skin, [0.034 * k, 0.01, 0.012], [0, 0, 0.5], [0.016 * k, 0.03 * k, 0.018 * k]);
    const mesh = solid(kit, 0.006);
    group.add(mesh);
    return mesh;
  });
  hand.L.scale.x = -1;
  const wrist = look.wristband === null ? null : add(turned(0.055, [0.041 * k, 0.041 * k], 8, true), mat(look.wristband), 0);

  // --- Head: a skull with the face painted on it, and one mesh for the ears, the nose, the hair and what is worn.
  const neck = add(turned(b.neck, [0.046 * k, 0.04 * k]), skin, 0);
  const head = new THREE.Group();
  group.add(head);
  const r = look.headRadius;
  const faces = Object.fromEntries(FACES.map((f) => [f, keep(faceTexture(look, f))])) as Record<Shown, THREE.CanvasTexture>;
  const headMat = keep(toon(0xffffff, { map: faces.neutral, rim: RIM }));
  const skullGeo = keep(new THREE.SphereGeometry(r, 24, 16));
  // A jaw: the lower half of the ball narrows towards the chin.
  const sp = skullGeo.attributes.position!;
  for (let i = 0; i < sp.count; i += 1) {
    const y = sp.getY(i) / r;
    if (y >= 0) continue;
    const pinch = 1 - 0.2 * y * y;
    sp.setX(i, sp.getX(i) * pinch);
    sp.setZ(i, sp.getZ(i) * (1 - 0.1 * y * y));
  }
  const skull = new THREE.Mesh(skullGeo, headMat);
  skull.castShadow = true;
  skull.renderOrder = FILL;
  skull.layers.enable(SHADE_LAYER);
  skull.scale.set(0.97, 1.04, 0.98);
  outline(skull, 0.008);
  head.add(skull);

  const top = createKit();
  const ball = (w = 10, h = 6) => new THREE.SphereGeometry(1, w, h);
  for (const side of [-1, 1]) top.add(ball(8, 6), look.skin, [side * r * 0.95, -r * 0.08, -r * 0.02], [0, 0, 0], [r * 0.1, r * 0.2, r * 0.15]);
  top.add(ball(8, 6), shade(look.skin, -0.035), [0, -r * 0.3, r * 0.955], [0, 0, 0], [r * 0.075, r * 0.06, r * 0.08]);
  const hair = look.hair;
  const sheen = shade(look.hair, 0.09);
  /** A cap of hair over the top and back of the skull. `down` is how far it comes, as a share of a half-turn. */
  const cap = (down: number, tilt: number, grow = 1.045) => top.add(new THREE.SphereGeometry(r * grow, 18, 8, 0, Math.PI * 2, 0, Math.PI * down), hair, [0, 0, 0], [tilt, 0, 0], [0.98, 1.05, 1]);
  /** A lock of hair standing off the head at (`x`, `y`, `z`) head-radii, pointing the way it lies from the crown. */
  const lock = (x: number, y: number, z: number, size: number, length: number, lean: [number, number, number], color = hair) => {
    const g = new THREE.ConeGeometry(r * size, r * length, 6);
    g.translate(0, r * length * 0.3, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(...lean).normalize());
    g.applyQuaternion(q);
    top.add(g, color, [x * r, y * r, z * r]);
  };
  if (look.hairStyle === "spiky") {
    cap(0.5, -0.52);
    // A crest swept up and back like a flame, and a ragged fringe over the forehead.
    lock(0, 0.98, 0.34, 0.36, 1.05, [0, 1, -0.2], sheen);
    lock(-0.36, 0.92, 0.24, 0.32, 0.9, [-0.45, 1, -0.15]);
    lock(0.36, 0.92, 0.24, 0.32, 0.9, [0.45, 1, -0.15]);
    lock(-0.16, 1.0, -0.14, 0.34, 0.95, [-0.2, 1, -0.5]);
    lock(0.2, 1.0, -0.18, 0.34, 0.95, [0.25, 1, -0.55], sheen);
    lock(0, 0.86, -0.56, 0.34, 0.85, [0, 0.7, -1]);
    lock(-0.56, 0.76, -0.3, 0.3, 0.75, [-0.8, 0.7, -0.6]);
    lock(0.56, 0.76, -0.3, 0.3, 0.75, [0.8, 0.7, -0.6]);
    lock(-0.3, 0.66, 0.78, 0.2, 0.5, [-0.35, -0.5, 1]);
    lock(0.02, 0.7, 0.84, 0.22, 0.56, [0.1, -0.55, 1], sheen);
    lock(0.34, 0.66, 0.76, 0.2, 0.48, [0.4, -0.45, 1]);
  } else if (look.hairStyle === "swept") {
    cap(0.46, -0.5);
    // Longer on top, pushed up off the forehead and over to one side.
    top.add(ball(12, 8), hair, [-r * 0.1, r * 0.86, r * 0.38], [-0.4, 0, 0.2], [r * 0.72, r * 0.36, r * 0.62]);
    top.add(ball(12, 8), sheen, [r * 0.18, r * 0.92, r * 0.3], [-0.5, 0, -0.3], [r * 0.5, r * 0.3, r * 0.56]);
    top.add(ball(12, 8), hair, [0, r * 0.82, -r * 0.2], [0.2, 0, 0], [r * 0.82, r * 0.4, r * 0.7]);
    lock(-0.2, 0.86, 0.8, 0.22, 0.5, [-0.5, 0.5, 1]);
  } else if (look.hairStyle === "ponytail") {
    cap(0.5, -0.5);
    // Drawn back smooth over the crown into a tail that stands off the back of the head and falls to the neck,
    // with a fringe brushed to one side.
    top.add(ball(12, 8), hair, [0, r * 0.8, -r * 0.08], [0.1, 0, 0], [r * 0.86, r * 0.36, r * 0.84]);
    top.add(ball(12, 8), sheen, [r * 0.14, r * 0.86, r * 0.3], [-0.45, 0, -0.25], [r * 0.56, r * 0.26, r * 0.5]);
    top.add(ball(10, 6), hair, [-r * 0.34, r * 0.7, r * 0.7], [-0.9, 0, 0.5], [r * 0.5, r * 0.2, r * 0.34]);
    top.add(ball(10, 6), hair, [r * 0.42, r * 0.66, r * 0.66], [-0.9, 0, -0.6], [r * 0.34, r * 0.18, r * 0.3]);
    for (const side of [-1, 1]) top.add(ball(8, 6), hair, [side * r * 0.9, r * 0.2, r * 0.16], [0, 0, 0], [r * 0.11, r * 0.34, r * 0.2]);
    // The tie, in the shirt's second colour, then the tail: out from the back of the head and down to the
    // shoulders, each piece a little lower and thinner than the last.
    top.add(new THREE.CylinderGeometry(r * 0.23, r * 0.23, r * 0.15, 12), look.shirtTrim, [0, r * 0.66, -r * 1.04], [1.0, 0, 0]);
    top.add(ball(10, 8), hair, [0, r * 0.58, -r * 1.34], [0.85, 0, 0], [r * 0.27, r * 0.36, r * 0.27]);
    top.add(ball(10, 8), hair, [0, r * 0.14, -r * 1.6], [0.3, 0, 0], [r * 0.26, r * 0.5, r * 0.24]);
    top.add(ball(10, 8), hair, [0, -r * 0.5, -r * 1.66], [-0.08, 0, 0], [r * 0.21, r * 0.46, r * 0.19]);
    top.add(ball(8, 6), hair, [0, -r * 1.0, -r * 1.6], [-0.2, 0, 0], [r * 0.13, r * 0.28, r * 0.12]);
  } else if (look.hairStyle === "bob") {
    cap(0.54, -0.42, 1.06);
    // Cut to the jaw: full at the sides and the back, with a fringe straight across the brow.
    top.add(ball(12, 8), hair, [0, r * 0.74, -r * 0.04], [0, 0, 0], [r * 0.94, r * 0.42, r * 0.94]);
    top.add(ball(12, 8), sheen, [-r * 0.16, r * 0.86, r * 0.26], [-0.4, 0, 0.25], [r * 0.56, r * 0.24, r * 0.5]);
    for (const side of [-1, 1]) {
      top.add(ball(10, 8), hair, [side * r * 0.9, -r * 0.12, -r * 0.08], [0, 0, side * 0.08], [r * 0.24, r * 0.7, r * 0.56]);
      top.add(ball(8, 6), hair, [side * r * 0.74, -r * 0.5, r * 0.3], [0.2, 0, side * 0.2], [r * 0.16, r * 0.3, r * 0.2]);
    }
    top.add(ball(12, 8), hair, [0, -r * 0.2, -r * 0.7], [0.12, 0, 0], [r * 0.86, r * 0.66, r * 0.44]);
    top.add(ball(12, 6), hair, [0, r * 0.6, r * 0.74], [-0.75, 0, 0], [r * 0.7, r * 0.2, r * 0.34]);
  } else {
    cap(0.46, -0.46);
    // Cut short and square on top.
    top.add(ball(12, 8), hair, [0, r * 0.74, -r * 0.02], [0, 0, 0], [r * 0.86, r * 0.36, r * 0.9]);
    top.add(ball(12, 8), sheen, [0, r * 0.8, r * 0.3], [-0.3, 0, 0], [r * 0.6, r * 0.24, r * 0.5]);
    for (const side of [-1, 1]) top.add(ball(8, 6), hair, [side * r * 0.9, r * 0.12, r * 0.12], [0, 0, 0], [r * 0.12, r * 0.3, r * 0.2]);
  }
  if (look.headband !== undefined) {
    // A sweatband, with the knot and its two ends behind.
    const band = new THREE.CylinderGeometry(r * 1.045, r * 1.035, r * 0.27, 18, 1, true);
    top.add(band, look.headband, [0, r * 0.47, 0], [-0.1, 0, 0], [0.98, 1, 1]);
    top.add(ball(8, 6), look.headband, [0, r * 0.4, -r * 1.06], [0, 0, 0], [r * 0.14, r * 0.12, r * 0.1]);
    for (const side of [-1, 1]) top.add(new THREE.BoxGeometry(r * 0.16, r * 0.5, r * 0.04), look.headband, [side * r * 0.12, r * 0.14, -r * 1.1], [0.25, 0, side * 0.35]);
  }
  head.add(solid(top, 0.008));

  // --- Racket: built along +y from the grip, the head's centre `racket` metres up.
  const racket = new THREE.Group();
  group.add(racket);
  const headW = 0.1;
  const headH = 0.13;
  const shaftLen = b.racket - headH;
  const frame = createKit();
  frame.add(new THREE.CylinderGeometry(0.015, 0.018, 0.18, 10), 0x24272d, [0, 0.03, 0]);
  frame.add(new THREE.CylinderGeometry(0.021, 0.021, 0.014, 10), 0xf3f1ea, [0, -0.064, 0]);
  frame.add(new THREE.CylinderGeometry(0.007, 0.015, 0.05, 10), look.racket, [0, 0.145, 0]);
  frame.add(new THREE.CylinderGeometry(0.0065, 0.008, shaftLen - 0.16, 8), 0xe9e6dd, [0, 0.16 + (shaftLen - 0.16) / 2, 0]);
  // The throat, where the shaft opens into the head.
  frame.add(new THREE.CylinderGeometry(0.02, 0.008, 0.045, 8), look.racket, [0, shaftLen - 0.01, 0], [0, 0, 0], [1, 1, 0.5]);
  frame.add(new THREE.TorusGeometry(headW, 0.0085, 6, 24), look.racket, [0, b.racket, 0], [0, 0, 0], [1, headH / headW, 1]);
  racket.add(solid(frame, 0.005));
  const bed = new THREE.Mesh(
    keep(new THREE.CircleGeometry(headW, 28)),
    keep(new THREE.MeshBasicMaterial({ map: keep(stringsTexture()), transparent: true, side: THREE.DoubleSide, depthWrite: false })),
  );
  bed.scale.set(1, headH / headW, 1);
  bed.position.y = b.racket;
  bed.renderOrder = FILL;
  racket.add(bed);

  const along = (from: Vec3, to: Vec3, t: number): Vec3 => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, z: from.z + (to.z - from.z) * t });
  const v = (p: Vec3) => new THREE.Vector3(p.x, p.y, p.z);
  const fwd = new THREE.Vector3();
  const spineDir = new THREE.Vector3();
  const lookDir = new THREE.Vector3();
  const limbDir = new THREE.Vector3();
  let shown: Shown = "neutral";
  const centre: Vec3 = { x: 0, y: 0, z: 0 };

  return {
    group,
    centre: () => centre,
    apply(pose) {
      centre.x = pose.pelvis.x;
      centre.y = pose.pelvis.y;
      centre.z = pose.pelvis.z;
      fwd.set(pose.forward.x, 0, pose.forward.z);
      for (const f of ["L", "R"] as const) {
        lay(thigh[f], pose.hip[f], pose.knee[f]);
        lay(shortLeg[f], pose.hip[f], along(pose.hip[f], pose.knee[f], 0.56));
        lay(shin[f], pose.knee[f], pose.foot[f]);
        const ankle = { x: pose.foot[f].x, y: pose.foot[f].y + 0.06, z: pose.foot[f].z };
        lay(sockBand[f], ankle, along(ankle, pose.knee[f], 0.1 / Math.max(0.2, b.shin)));
        shoe[f].position.set(pose.foot[f].x, pose.foot[f].y, pose.foot[f].z);
        // Toes point the way the body faces; a foot in the air drops its toe, more the higher it is.
        face(shoe[f], UP, fwd);
        if (!pose.footPlanted[f]) shoe[f].rotateX(0.25 + Math.min(0.6, pose.foot[f].y * 2.2));
        lay(upper[f], pose.shoulder[f], pose.elbow[f]);
        lay(sleeve[f], pose.shoulder[f], along(pose.shoulder[f], pose.elbow[f], 0.52));
        lay(fore[f], pose.elbow[f], pose.hand[f]);
        hand[f].position.set(pose.hand[f].x, pose.hand[f].y, pose.hand[f].z);
        limbDir.set(pose.hand[f].x - pose.elbow[f].x, pose.hand[f].y - pose.elbow[f].y, pose.hand[f].z - pose.elbow[f].z);
        if (limbDir.lengthSq() > 1e-8) face(hand[f], limbDir, fwd);
      }
      if (wrist) lay(wrist, along(pose.elbow.R, pose.hand.R, 0.74), along(pose.elbow.R, pose.hand.R, 0.94));

      spineDir.set(pose.chest.x - pose.pelvis.x, pose.chest.y - pose.pelvis.y, pose.chest.z - pose.pelvis.z).normalize();
      const chestFront = lookDir.set(pose.shoulderLine.x, 0, pose.shoulderLine.z).cross(spineDir).negate();
      hipsMesh.position.set(pose.pelvis.x, pose.pelvis.y - 0.035, pose.pelvis.z);
      face(hipsMesh, UP, fwd);
      torso.position.set(pose.pelvis.x, pose.pelvis.y, pose.pelvis.z);
      face(torso, spineDir, chestFront.clone());
      torso.scale.set(1, 1 + pose.breath, depth * (1 + pose.breath * 1.6));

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

      const want: Shown = pose.blink && (pose.face === "neutral" || pose.face === "down") ? "blink" : pose.face;
      if (want !== shown) {
        shown = want;
        headMat.map = faces[shown];
      }
    },
    dispose() {
      for (const o of owned) o.dispose();
      group.removeFromParent();
    },
  };
}
