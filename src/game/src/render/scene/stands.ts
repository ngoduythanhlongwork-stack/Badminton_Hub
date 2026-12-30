import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Side } from "../../sim/court";
import type { Reaction } from "../../sim/reaction";
import { GLOW_LAYER, seeded } from "../look";
import { cheerSeconds, swell } from "./crowd";

/**
 * One bank of seats. `front` is the middle of its first row on the floor plan, `out` the way the rows climb away
 * from the court, `halfLength` half its length along the court. `tunnel` is a way in through the middle of the
 * bank: nobody sits within `halfWidth` of the middle in the first `rows` rows.
 */
export interface Bank {
  front: { x: number; z: number };
  out: { x: number; z: number };
  halfLength: number;
  rows: number;
  tunnel?: { halfWidth: number; rows: number };
}

/** A tier: how deep a row is, how much higher than the one in front, and how high the first row's floor is. */
export const TIER = { depth: 0.85, rise: 0.48, first: 1.15, seat: 0.56 } as const;
/** Every so many seats there is a stairway instead. */
export const AISLE_EVERY = 14;
/** The share of seats that are taken. */
const FULL = 0.93;

const SHIRTS = [0x9c3f3f, 0x35609c, 0x3f8a5f, 0x9a7430, 0x7450a0, 0xa9a9a9, 0x39424f, 0xc06a38, 0x3e97a0, 0xd6d0bf];
/** A few in the game's own yellow, so the stands are not all one grey. */
const BRIGHT = 0xf2c230;
const SKIN = [0xe9b98a, 0xd9a273, 0xe3ad80, 0xc98f62];
const HAIR = 0x241d1a;
/** What the far rows fade towards: the dark of the hall, not black. */
const GLOOM = 0x1a2a4a;

/** How a spectator cheers: on their feet with both arms up, clapping, or waving. */
type Style = 0 | 1 | 2;
/** Arms on the lap, clapping in front, and straight up, as a turn of the arms about the shoulders. */
const ARMS_REST = -0.3;
const ARMS_CLAP = -1.65;
const ARMS_UP = -2.8;
/** Height of the shoulders over the row's floor. */
const SHOULDER = 0.93;
/** Seconds after a point by which the last spectator has sat down again, whatever the point was. */
const SETTLED = 7.5;
/** How many cameras there are in the hall to go off after a great point. */
const FLASHES = 150;

interface Fan {
  x: number;
  y: number;
  z: number;
  turn: number;
  size: number;
  backs: Side;
  style: Style;
  delay: number;
  pace: number;
}

export interface Stands {
  group: THREE.Group;
  /** Camera flashes among the seats after a great point. Kept out of `group`, which holds the people only. */
  flashes: THREE.Points;
  /** Everybody in the hall, for counting. */
  fans: ReadonlyArray<Readonly<Fan>>;
  /** Where a fan's arms are now, as a turn about the shoulders, and how far off the seat they are. For tests. */
  pose: (index: number) => { arms: number; lift: number };
  react: (r: Reaction) => void;
  /**
   * With a camera, a bank that is nowhere in its picture is left out of the drawing. Heads turn to `watch`, the
   * shuttle; `tension` is 0 to 1 and brings the hall forward on its seats.
   */
  update: (time: number, still: boolean, camera?: THREE.Camera, watch?: { x: number; z: number }, tension?: number) => void;
  dispose: () => void;
}

/** 0 to 1 and back; held at the middle for a visitor who asked for less motion. */
const beat = (still: boolean, angle: number): number => (still ? 0.5 : 0.5 + 0.5 * Math.sin(angle));
/** How far over the row's floor a spectator on their feet with their arms up reaches, and how far to either side. */
const REACH = { up: 2.2, out: 0.5 } as const;

/** Joins the pieces of one spectator's shape and paints it white, the colour that takes each copy's own. */
function shape(parts: THREE.BufferGeometry[], paint?: (x: number, y: number, z: number) => number): THREE.BufferGeometry {
  const flat = parts.map((g) => {
    const one = g.index ? g.toNonIndexed() : g;
    if (one !== g) g.dispose();
    one.deleteAttribute("uv");
    return one;
  });
  const merged = mergeGeometries(flat) ?? new THREE.BufferGeometry();
  for (const g of flat) g.dispose();
  const at = merged.attributes.position!;
  const colors = new Float32Array(at.count * 3).fill(1);
  if (paint) {
    const c = new THREE.Color();
    // One colour to a face, taken at its middle, so the hairline is a clean edge.
    for (let i = 0; i < at.count; i += 3) {
      const mid = [0, 1, 2].map((axis) => (at.getComponent(i, axis) + at.getComponent(i + 1, axis) + at.getComponent(i + 2, axis)) / 3);
      c.set(paint(mid[0]!, mid[1]!, mid[2]!));
      for (let k = 0; k < 3; k += 1) c.toArray(colors, (i + k) * 3);
    }
  }
  merged.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return merged;
}

/**
 * The crowd is not lit by the hall's lamps: each copy works out its own shade where its corners are, which costs
 * next to nothing for two thousand people. Light comes from over the court, so faces and chests catch it and
 * backs do not, and an edge of light picks each figure out of the dark. The same few lines sway everybody a
 * little on their seats and turn every head after the shuttle, so the hall is alive without one matrix written.
 */
const CROWD_VERTEX = /* glsl */ `
  uniform float time;
  uniform float sway;
  uniform float lean;
  uniform vec2 watch;
  uniform float head;
  uniform float base;
  uniform vec3 edgeTint;
  varying vec3 vShade;
  #include <common>
  #include <fog_pars_vertex>
  void main() {
    vec3 origin = instanceMatrix[3].xyz;
    float phase = fract( sin( dot( origin.xz, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
    vec2 ahead = normalize( instanceMatrix[2].xz );
    vec3 p = position;
    vec3 n = normal;
    if ( head > 0.5 ) {
      // As far round as a neck goes, and nobody quite in time with their neighbour.
      vec2 to = normalize( watch - origin.xz );
      float turn = clamp( atan( to.x * ahead.y - to.y * ahead.x, to.y * ahead.y + to.x * ahead.x ), -1.1, 1.1 ) * ( 0.6 + 0.35 * phase );
      float c = cos( turn );
      float s = sin( turn );
      p = vec3( p.x * c + p.z * s, p.y, p.z * c - p.x * s );
      n = vec3( n.x * c + n.z * s, n.y, n.z * c - n.x * s );
    }
    vec4 world = modelMatrix * instanceMatrix * vec4( p, 1.0 );
    vec3 N = normalize( mat3( modelMatrix ) * mat3( instanceMatrix ) * n );
    float height = world.y - origin.y + base;
    float drift = sin( time * ( 0.6 + phase ) + phase * 40.0 ) + 0.5 * sin( time * 0.23 + phase * 9.0 );
    world.xyz += normalize( instanceMatrix[0].xyz ) * ( drift * sway * height ) + vec3( ahead.x, 0.0, ahead.y ) * ( lean * height );

    vec3 lamp = normalize( vec3( 0.0, 7.0, clamp( world.z, -6.0, 6.0 ) ) - world.xyz );
    float lit = max( ( dot( N, lamp ) + 0.25 ) / 1.25, 0.0 );
    float sky = 0.5 + 0.5 * N.y;
    float edge = 1.0 - max( dot( N, normalize( cameraPosition - world.xyz ) ), 0.0 );
    vec3 own = color * instanceColor;
    vShade = own * ( 0.32 + 0.16 * sky + 0.6 * lit ) + edgeTint * ( edge * edge * edge * ( 0.25 + 0.75 * sky ) * ( 0.25 + 2.2 * dot( instanceColor, vec3( 0.333 ) ) ) );

    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const CROWD_FRAGMENT = /* glsl */ `
  varying vec3 vShade;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    gl_FragColor = vec4( vShade, 1.0 );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

/** A flash goes off for a moment, at its own time, and not on every turn. */
const FLASH_VERTEX = /* glsl */ `
  attribute float seed;
  uniform float time;
  uniform float power;
  uniform float pixels;
  varying float vOn;
  void main() {
    float turn = time * ( 1.3 + seed ) + seed * 31.0;
    float lucky = step( fract( sin( ( floor( turn ) + seed * 91.7 ) * 12.9898 ) * 43758.5453 ), 0.5 );
    float t = fract( turn );
    vOn = power * lucky * smoothstep( 0.0, 0.03, t ) * ( 1.0 - smoothstep( 0.05, 0.2, t ) );
    vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = vOn > 0.01 ? clamp( pixels * 0.7 / -mvPosition.z, 3.0, pixels * 0.03 ) : 0.0;
  }`;

const FLASH_FRAGMENT = /* glsl */ `
  varying float vOn;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float core = max( 0.0, 1.0 - length( d ) * 2.0 );
    // A small cross of light through the middle, as a lens makes of a flash.
    float star = max( 0.0, 1.0 - abs( d.x ) * 14.0 ) * max( 0.0, 1.0 - abs( d.y ) * 2.0 ) + max( 0.0, 1.0 - abs( d.y ) * 14.0 ) * max( 0.0, 1.0 - abs( d.x ) * 2.0 );
    gl_FragColor = vec4( vec3( 0.9, 0.95, 1.0 ) * ( vOn * ( core * core * 2.4 + star * 0.8 ) ), 1.0 );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/**
 * The people in the stands: a few hundred to a bank, each a body, a head and a pair of arms, drawn as three meshes
 * per bank however many they are. Half back each player. Seen from the court they are a few pixels high, so they
 * have no faces and no legs: the row in front hides those.
 */
export function buildStands(banks: Bank[], seed = 97): Stands {
  const group = new THREE.Group();
  const rnd = seeded(seed);
  // Chest and sloping shoulders: wider at the top than at the waist, which is what makes a peg into a person.
  const torsoGeo = shape([
    new THREE.CylinderGeometry(0.19, 0.15, 0.42, 6, 1, true).scale(1, 1, 0.62).translate(0, 0.67, 0),
    new THREE.SphereGeometry(0.19, 6, 2, Math.PI / 2, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 0.62).translate(0, 0.88, 0),
  ]);
  // The head is open underneath, where the collar hides it. Hair is the top and the back of the same ball.
  const headGeo = shape([new THREE.SphereGeometry(0.122, 6, 3, 0, Math.PI * 2, 0, Math.PI * 0.8).translate(0, 1.13, 0)], (_x, y, z) =>
    (y - 1.13) * 0.9 - z * 0.75 > 0.035 ? HAIR : 0xffffff,
  );
  // Hinged at the shoulders: the origin of this shape is the line between them.
  const armsGeo = shape([-1, 1].map((s) => new THREE.CylinderGeometry(0.05, 0.04, 0.44, 4, 1, true).translate(s * 0.215, -0.2, 0)));

  const shared = {
    time: { value: 0 },
    sway: { value: 0 },
    lean: { value: 0 },
    watch: { value: new THREE.Vector2() },
    edgeTint: { value: new THREE.Color(0xbcd2ff).multiplyScalar(0.34) },
  };
  const part = (head: number, base: number) =>
    new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...shared, head: { value: head }, base: { value: base } },
      vertexShader: CROWD_VERTEX,
      fragmentShader: CROWD_FRAGMENT,
      vertexColors: true,
      fog: true,
    });
  const materials = { torso: part(0, 0), head: part(1, 0), arms: part(0, SHOULDER) };

  const fans: Fan[] = [];
  const body = new THREE.Object3D();
  const parts: Array<{ from: number; count: number; box: THREE.Box3; torso: THREE.InstancedMesh; head: THREE.InstancedMesh; arms: THREE.InstancedMesh }> = [];
  const color = new THREE.Color();
  const gloom = new THREE.Color(GLOOM);

  for (const bank of banks) {
    const along = { x: -bank.out.z, z: bank.out.x };
    const turn = Math.atan2(-bank.out.x, -bank.out.z);
    const from = fans.length;
    const seats = Math.floor((bank.halfLength * 2) / TIER.seat);
    const tints: Array<{ shirt: number; skin: number; near: number }> = [];
    for (let row = 0; row < bank.rows; row += 1) {
      for (let seat = 0; seat < seats; seat += 1) {
        // The draws are made for every seat, taken or not, so adding a row does not reshuffle the others.
        const taken = rnd() < FULL;
        const shirt = rnd() < 0.1 ? BRIGHT : SHIRTS[Math.floor(rnd() * SHIRTS.length)]!;
        const skin = SKIN[Math.floor(rnd() * SKIN.length)]!;
        const size = 0.9 + rnd() * 0.18;
        const backs: Side = rnd() < 0.5 ? "A" : "B";
        const style = Math.floor(rnd() * 3) as Style;
        const delay = 0.05 + rnd() * 0.55;
        const pace = 4 + rnd() * 1.6;
        const back = row * TIER.depth + 0.5;
        const side = -bank.halfLength + (seat + 0.5) * TIER.seat;
        const inTunnel = bank.tunnel !== undefined && row < bank.tunnel.rows && Math.abs(side) < bank.tunnel.halfWidth;
        if (!taken || inTunnel || seat % AISLE_EVERY === AISLE_EVERY - 1) continue;
        fans.push({
          x: bank.front.x + bank.out.x * back + along.x * side,
          y: TIER.first + row * TIER.rise,
          z: bank.front.z + bank.out.z * back + along.z * side,
          turn,
          size,
          backs,
          style,
          delay,
          pace,
        });
        tints.push({ shirt, skin, near: 1 - row / Math.max(1, bank.rows - 1) });
      }
    }
    const count = fans.length - from;
    const torso = new THREE.InstancedMesh(torsoGeo, materials.torso, count);
    const head = new THREE.InstancedMesh(headGeo, materials.head, count);
    const arms = new THREE.InstancedMesh(armsGeo, materials.arms, count);
    tints.forEach((t, i) => {
      // The stands are out of the lights. The front rows catch what spills off the court; the back ones sink into
      // the dark of the hall, so the court stays the brightest thing in the picture.
      const bright = 0.16 + 0.26 * t.near * t.near;
      const sunk = 0.55 * (1 - t.near);
      torso.setColorAt(i, color.set(t.shirt).multiplyScalar(bright).lerp(gloom, sunk * 0.5));
      arms.setColorAt(i, color.set(t.shirt).multiplyScalar(bright * 1.1).lerp(gloom, sunk * 0.5));
      head.setColorAt(i, color.set(t.skin).multiplyScalar(bright * 1.05).lerp(gloom, sunk * 0.4));
    });
    const box = new THREE.Box3();
    for (let i = from; i < fans.length; i += 1) box.expandByPoint(body.position.set(fans[i]!.x, fans[i]!.y, fans[i]!.z));
    box.min.x -= REACH.out;
    box.min.z -= REACH.out;
    box.max.x += REACH.out;
    box.max.z += REACH.out;
    box.max.y += REACH.up;
    for (const mesh of [torso, head, arms]) {
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // Three would test one sphere round the whole bank, and the camera stands inside the sphere of the bank behind
      // it. The bank's box is tested against the picture in `update` instead.
      mesh.frustumCulled = false;
      group.add(mesh);
    }
    parts.push({ from, count, box, torso, head, arms });
  }

  // Cameras in the crowd: a point of light at the faces of some of the people, lit only for a moment at a time.
  const flashAt = new Float32Array(FLASHES * 3);
  const flashSeed = new Float32Array(FLASHES);
  for (let i = 0; i < FLASHES; i += 1) {
    const f = fans[Math.floor(rnd() * fans.length)];
    if (f) flashAt.set([f.x + Math.sin(f.turn) * 0.2, f.y + 1.2, f.z + Math.cos(f.turn) * 0.2], i * 3);
    flashSeed[i] = rnd();
  }
  const flashGeo = new THREE.BufferGeometry();
  flashGeo.setAttribute("position", new THREE.BufferAttribute(flashAt, 3));
  flashGeo.setAttribute("seed", new THREE.BufferAttribute(flashSeed, 1));
  const flashMaterial = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, power: { value: 0 }, pixels: { value: 720 } },
    vertexShader: FLASH_VERTEX,
    fragmentShader: FLASH_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const flashes = new THREE.Points(flashGeo, flashMaterial);
  flashes.frustumCulled = false;
  flashes.visible = false;
  flashes.layers.enable(GLOW_LAYER);
  const drawn = new THREE.Vector2();
  const aim = new THREE.Vector2();
  // A flash is the same share of the picture whatever the screen: the size is in pixels of what is being drawn
  // into, which for the glow is a small picture and not the screen.
  flashes.onBeforeRender = (renderer) => {
    const target = renderer.getRenderTarget();
    flashMaterial.uniforms.pixels!.value = target ? target.height : renderer.getDrawingBufferSize(drawn).y;
  };

  const poses = fans.map(() => ({ arms: ARMS_REST, lift: 0 }));
  const picture = new THREE.Frustum();
  const seen = new THREE.Matrix4();
  const hinge = new THREE.Matrix4();
  const arm = new THREE.Matrix4();
  let reaction: { r: Reaction; at: number } | null = null;
  let clock = 0;
  /** Nothing has moved since the last drawing, so the next one can be skipped. */
  let atRest = false;

  const place = (time: number, still: boolean) => {
    for (const part of parts) {
      for (let i = 0; i < part.count; i += 1) {
        const f = fans[part.from + i]!;
        const p = poses[part.from + i]!;
        let arms = ARMS_REST;
        let lift = 0;
        if (reaction) {
          const r = reaction.r;
          const t = time - reaction.at - f.delay;
          /** This spectator's own time, for whatever they do over and over. */
          const own = t * f.pace;
          if (r.to === f.backs) {
            const up = swell(t, cheerSeconds(r) + 0.6, 0.2, 0.45);
            // A small point is clapped. From a good one upwards people leave their seats.
            const style: Style = r.final ? (f.style === 1 ? 0 : f.style) : r.heat < 0.4 ? 1 : f.style;
            if (style === 0) {
              arms = ARMS_REST + (ARMS_UP - ARMS_REST) * up;
              lift = up * (0.22 + (still ? 0 : Math.abs(beat(still, own) * 2 - 1) * (0.06 + 0.1 * r.heat)));
            } else if (style === 2) {
              arms = ARMS_REST + (ARMS_UP + 0.35 * beat(still, own * 1.6) - ARMS_REST) * up;
              lift = up * 0.22;
            } else {
              arms = ARMS_REST + (ARMS_CLAP - 0.3 * beat(still, own * 5) - ARMS_REST) * up;
            }
          } else if (r.final || (r.kind === "winner" && r.heat >= 0.6)) {
            // The other half of the hall gives a rally like that its due.
            const up = swell(t - 0.5, r.final ? 3.4 : 1.8, 0.25, 0.4);
            arms = ARMS_REST + (ARMS_CLAP - 0.3 * beat(still, own * 4.5) - ARMS_REST) * up;
          }
        }
        p.arms = arms;
        p.lift = lift;
        body.position.set(f.x, f.y + lift, f.z);
        body.rotation.set(0, f.turn, 0);
        body.scale.setScalar(f.size);
        body.updateMatrix();
        part.torso.setMatrixAt(i, body.matrix);
        part.head.setMatrixAt(i, body.matrix);
        hinge.makeRotationX(arms).setPosition(0, SHOULDER, 0);
        part.arms.setMatrixAt(i, arm.multiplyMatrices(body.matrix, hinge));
      }
      for (const mesh of [part.torso, part.head, part.arms]) mesh.instanceMatrix.needsUpdate = true;
    }
  };
  place(0, true);
  atRest = true;

  return {
    group,
    flashes,
    fans,
    pose: (index) => ({ ...poses[index]! }),
    react(r) {
      reaction = { r, at: clock };
      atRest = false;
    },
    update(time, still, camera, watch, tension = 0) {
      const passed = Math.min(0.1, Math.max(0, time - clock));
      clock = time;
      if (camera) {
        // The bank behind the camera is a third of the hall, and on a tall screen none of them may be in the picture.
        picture.setFromProjectionMatrix(seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
        for (const part of parts) {
          const shown = picture.intersectsBox(part.box);
          for (const mesh of [part.torso, part.head, part.arms]) mesh.visible = shown;
        }
      }
      // What the graphics card moves by itself: the sway, the lean into a long rally, and heads after the shuttle,
      // which a crowd follows a moment late. None of it for a visitor who asked for less motion.
      shared.time.value = time;
      shared.sway.value = still ? 0 : 0.028;
      shared.lean.value = still ? 0 : 0.07 * tension;
      if (still || !watch) shared.watch.value.set(0, 0);
      else shared.watch.value.lerp(aim.set(watch.x, watch.z), 1 - Math.exp(-passed * 7));

      // Cameras go off for a great point, most of all for the last one.
      const great = reaction !== null && !still && (reaction.r.final || reaction.r.heat >= 0.6);
      const power = great && reaction ? swell(time - reaction.at - 0.15, reaction.r.final ? 5.5 : 1.6 + 2.4 * reaction.r.heat, 0.2, 1.2) : 0;
      flashes.visible = power > 0;
      flashMaterial.uniforms.power!.value = power * 2.2;
      flashMaterial.uniforms.time!.value = reaction ? time - reaction.at : 0;

      if (atRest) return;
      place(time, still);
      if (!reaction || time - reaction.at > SETTLED) {
        reaction = null;
        atRest = true;
      }
    },
    dispose() {
      for (const part of parts) for (const mesh of [part.torso, part.head, part.arms]) mesh.dispose();
      for (const g of [torsoGeo, headGeo, armsGeo, flashGeo]) g.dispose();
      for (const m of [materials.torso, materials.head, materials.arms, flashMaterial]) m.dispose();
    },
  };
}
