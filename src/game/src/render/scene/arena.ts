import * as THREE from "three";
import { COURT, type End } from "../../sim/court";
import type { Reaction } from "../../sim/reaction";
import { POINT_PAUSE } from "../../sim/world";
import { fitLettering, hex, paint, toon } from "../look";
import { buildRig, RIG } from "./beams";
import { swell } from "./crowd";
import { buildHall, HALL, ROOF_STEEL } from "./hall";
import type { Stage } from "./index";
import { createKit, type Kit } from "./kit";
import { buildBoards, EVENT, shed } from "./led";
import { buildStands, type Bank } from "./stands";
import { netTexture } from "./yard";

const W = COURT.halfWidth;
const L = COURT.halfLength;

/** The mat reaches this far beyond the lines; players run off the court onto it. */
const RUNOFF = { x: 2.3, z: 2.7 };
/** The boards that stand round the mat. */
const BOARD = { x: W + RUNOFF.x + 0.35, z: L + RUNOFF.z + 0.35, height: 0.8 };
/**
 * The four banks of seats. The two at the ends stand well back: the camera sits behind the baseline, as high as
 * 16 m and as far back as 20 m on a tall screen, and it must never be among the seats. The players come in
 * through the middle of each of those two.
 */
export const BANKS: Bank[] = [
  { front: { x: 7.6, z: 0 }, out: { x: 1, z: 0 }, halfLength: 11.5, rows: 11 },
  { front: { x: -7.6, z: 0 }, out: { x: -1, z: 0 }, halfLength: 11.5, rows: 11 },
  { front: { x: 0, z: 22.5 }, out: { x: 0, z: 1 }, halfLength: 16, rows: 12, tunnel: { halfWidth: 2.5, rows: 6 } },
  { front: { x: 0, z: -22.5 }, out: { x: 0, z: -1 }, halfLength: 16, rows: 12, tunnel: { halfWidth: 2.5, rows: 6 } },
];
/** Where the umpire's chair stands: beside the net post, outside the doubles line. */
const UMPIRE = { x: W + 1.25, seat: 1.5 };
/** The patch of roof the mat's sheen can show, in metres across and along, centred over the court. */
const OVERHEAD = { x: 32, z: 64 };

/** Turns a place given relative to something standing at (`x`, `z`) and facing `turn` into a place in the hall. */
const frame = (x: number, z: number, turn: number) => {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return (lx: number, y: number, lz: number): [number, number, number] => [x + lx * c + lz * s, y, z - lx * s + lz * c];
};

/** The tournament mat: a green court on a darker green surround, laid in strips, with clean white lines. */
function matTexture(): { texture: THREE.CanvasTexture; width: number; length: number } {
  const width = (W + RUNOFF.x) * 2;
  const length = (L + RUNOFF.z) * 2;
  const TW = 1024;
  const TH = 2048;
  const texture = paint(TW, TH, (c) => {
    const x = (metres: number) => ((metres + width / 2) / width) * TW;
    const z = (metres: number) => ((metres + length / 2) / length) * TH;
    const sx = TW / width;
    const sz = TH / length;
    c.fillStyle = hex(HALL.mat);
    c.fillRect(0, 0, TW, TH);
    c.fillStyle = hex(HALL.court);
    c.fillRect(x(-W), z(-L), W * 2 * sx, L * 2 * sz);
    // The mat comes in rolls laid along the court; each takes the light a little differently.
    for (let i = 0, at = -width / 2; at < width / 2; i += 1, at += 1.5) {
      c.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.035)";
      c.fillRect(x(at), 0, 1.5 * sx, TH);
    }
    // The boards at the edge of the mat throw their yellow a little way onto it.
    for (const across of [true, false]) {
      for (const s of [-1, 1]) {
        const edge = s * (across ? width / 2 : length / 2);
        const reach = -s * 1.5;
        const g = across ? c.createLinearGradient(x(edge), 0, x(edge + reach), 0) : c.createLinearGradient(0, z(edge), 0, z(edge + reach));
        g.addColorStop(0, "rgba(255, 205, 90, 0.2)");
        g.addColorStop(1, "rgba(255, 205, 90, 0)");
        c.fillStyle = g;
        c.fillRect(0, 0, TW, TH);
      }
    }
    c.fillStyle = hex(HALL.line);
    const t = 0.04;
    const line = (x1: number, z1: number, x2: number, z2: number) => c.fillRect(x(Math.min(x1, x2) - t / 2), z(Math.min(z1, z2) - t / 2), (Math.abs(x2 - x1) + t) * sx, (Math.abs(z2 - z1) + t) * sz);
    const { singlesHalfWidth: S, shortService: SS } = COURT;
    for (const lx of [-W, W, -S, S]) line(lx, -L, lx, L);
    for (const lz of [-L, L, -SS, SS, -(L - 0.76), L - 0.76]) line(-W, lz, W, lz);
    line(0, SS, 0, L);
    line(0, -SS, 0, -L);
    // The event's name down both sides of the court, its feet towards the lines: the camera stands at either end,
    // and words laid across the mat would be upside down from one of them.
    c.fillStyle = "rgba(244, 236, 214, 0.42)";
    // Up to 5.2 m long: it lies between the umpire by the net and the line judge at the corner.
    fitLettering(c, EVENT, Math.round(0.72 * sx), 5.2 * sx);
    c.textAlign = "center";
    c.textBaseline = "middle";
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        c.save();
        c.translate(x(side * (W + 1.3)), z(end * 3.9));
        c.rotate((side * Math.PI) / 2);
        // The mat's picture has more pixels to the metre along the court than across it.
        c.scale(sz / sx, 1);
        c.fillText(EVENT, 0, 0);
        c.restore();
      }
    }
  });
  return { texture, width, length };
}

/** The lamps as the mat's sheen shows them: a soft patch of light where each one hangs, looked at from below. */
function overheadTexture(): THREE.CanvasTexture {
  return paint(128, 256, (c, w, h) => {
    c.fillStyle = "#000";
    c.fillRect(0, 0, w, h);
    const blob = (mx: number, mz: number, r: number, strength: number) => {
      const px = (mx / OVERHEAD.x + 0.5) * w;
      const pz = (mz / OVERHEAD.z + 0.5) * h;
      const g = c.createRadialGradient(px, pz, 0, px, pz, (r / OVERHEAD.x) * w);
      g.addColorStop(0, `rgba(255, 246, 224, ${strength})`);
      g.addColorStop(1, "rgba(255, 246, 224, 0)");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    };
    c.globalCompositeOperation = "lighter";
    for (const s of [-1, 1]) {
      for (let i = 0; i < 7; i += 1) blob(s * RIG.x, -7.5 + i * 2.5, 2.2, 0.8);
      for (let i = -1; i <= 1; i += 1) blob(i * 2.7, s * RIG.z, 2.2, 0.8);
    }
  });
}

/**
 * The mat's surface. It is lit like everything else and takes the players' shadows, and on top of that: it is
 * brightest under the lamps and falls away towards the boards, and it has a sheen in which the lamps show, where
 * the line of sight, turned back off the floor, meets the height they hang at.
 */
function matSurface(map: THREE.Texture, overhead: THREE.Texture): THREE.Material {
  const material = toon(0xffffff, { map });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.overhead = { value: overhead };
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "varying vec3 vOnMat;\nvoid main() {")
      .replace("#include <project_vertex>", "#include <project_vertex>\n\tvOnMat = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;");
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", "uniform sampler2D overhead;\nvarying vec3 vOnMat;\nvoid main() {").replace(
      "#include <opaque_fragment>",
      `outgoingLight *= mix( 1.14, 0.56, smoothstep( 0.25, 1.05, length( vOnMat.xz / vec2( 7.4, 12.0 ) ) ) );
	vec3 sight = normalize( vOnMat - cameraPosition );
	float glance = 1.0 - max( -sight.y, 0.0 );
	vec2 met = vOnMat.xz + sight.xz * ( ${RIG.y.toFixed(1)} / max( -sight.y, 0.08 ) );
	outgoingLight += texture2D( overhead, met / vec2( ${OVERHEAD.x.toFixed(1)}, ${OVERHEAD.z.toFixed(1)} ) + 0.5 ).rgb * ( 0.04 + 0.34 * glance * glance );
	outgoingLight += vec3( 0.05, 0.085, 0.12 ) * ( glance * glance * glance );
	#include <opaque_fragment>`,
    );
  };
  material.customProgramCacheKey = () => "arena-mat";
  return material;
}

interface Official {
  group: THREE.Group;
  head: THREE.Mesh;
  /** The arm on the figure's own +x side, and the one on its -x side. */
  arms: [THREE.Mesh, THREE.Mesh];
  meshes: THREE.Mesh[];
}

/** Arms resting on the knees, as a turn of the arm about the shoulder. */
const ARM_REST = -0.75;

/**
 * Somebody sitting with their hands on their knees: the umpire and the line judges. The figure faces +z with the
 * seat `seat` metres up. The head and the arms are meshes of their own, so the umpire can follow the shuttle and
 * hold an arm out. Round like the players, in a blazer with the event's tie.
 */
function official(seat: number, look: { jacket: number; trousers: number; skin: number; hair: number }, material: THREE.Material): Official {
  const hip = seat + 0.1;
  const body = createKit();
  for (const s of [-0.09, 0.09]) {
    body.rod(0.075, look.trousers, [s, hip, -0.02], [s, hip, 0.38], 6);
    body.add(new THREE.SphereGeometry(0.075, 6, 4), look.trousers, [s, hip, 0.38]);
    body.rod(0.06, look.trousers, [s, hip, 0.38], [s, hip - 0.42, 0.42], 6);
    body.add(new THREE.SphereGeometry(0.07, 6, 4), 0x15171c, [s, hip - 0.465, 0.47], [0, 0, 0], [0.85, 0.62, 1.7]);
  }
  // The blazer: a trunk rounded off at the hips and at the shoulders.
  body.add(new THREE.SphereGeometry(0.165, 10, 4), look.jacket, [0, hip + 0.03, 0], [0, 0, 0], [1, 0.55, 0.78]);
  body.add(new THREE.CylinderGeometry(0.15, 0.165, 0.4, 10, 1, true), look.jacket, [0, hip + 0.22, 0], [0, 0, 0], [1, 1, 0.76]);
  body.add(new THREE.SphereGeometry(0.15, 10, 3, 0, Math.PI * 2, 0, Math.PI / 2), look.jacket, [0, hip + 0.42, 0], [0, 0, 0], [1.16, 0.6, 0.8]);
  // A white shirt front between the lapels, and the event's yellow for a tie.
  body.add(new THREE.BoxGeometry(0.085, 0.2, 0.02), 0xf3f1ea, [0, hip + 0.37, 0.108], [-0.14, 0, 0]);
  body.add(new THREE.BoxGeometry(0.032, 0.17, 0.02), HALL.yellow, [0, hip + 0.36, 0.116], [-0.14, 0, 0]);
  body.post(0.045, 0.1, look.skin, 0, hip + 0.48, 0, 8);
  const bodyMesh = body.build({ castShadow: true, material });

  const top = createKit();
  top.add(new THREE.SphereGeometry(0.125, 12, 8), look.skin, [0, 0, 0], [0, 0, 0], [1, 1.04, 1]);
  // Hair: a cap over the top and the back of the head, and a fringe across the brow.
  top.add(new THREE.SphereGeometry(0.133, 12, 5, 0, Math.PI * 2, 0, Math.PI * 0.56), look.hair, [0, 0.006, -0.012], [-0.42, 0, 0]);
  top.add(new THREE.SphereGeometry(0.09, 8, 4), look.hair, [0, 0.085, 0.062], [0, 0, 0], [1.25, 0.5, 0.8]);
  for (const s of [-1, 1]) {
    top.add(new THREE.SphereGeometry(0.03, 5, 3), look.skin, [s * 0.122, -0.01, 0], [0, 0, 0], [0.6, 1, 0.8]);
    top.add(new THREE.SphereGeometry(0.017, 6, 4), 0x1b1512, [s * 0.047, 0.004, 0.113], [0, 0, 0], [1, 1.25, 0.6]);
  }
  const head = top.build({ material });
  head.position.y = hip + 0.69;

  const arms = [1, -1].map((s) => {
    const limb = createKit();
    limb.add(new THREE.SphereGeometry(0.058, 6, 4), look.jacket);
    limb.rod(0.047, look.jacket, [0, 0, 0], [0, -0.27, 0.01], 6);
    limb.rod(0.041, look.jacket, [0, -0.27, 0.01], [0, -0.47, 0.027], 6);
    limb.rod(0.036, 0xf3f1ea, [0, -0.47, 0.027], [0, -0.5, 0.03], 6);
    limb.add(new THREE.SphereGeometry(0.048, 6, 4), look.skin, [0, -0.54, 0.035]);
    const arm = limb.build({ material });
    arm.position.set(s * 0.2, hip + 0.44, 0);
    arm.rotation.x = ARM_REST;
    return arm;
  }) as [THREE.Mesh, THREE.Mesh];

  const group = new THREE.Group();
  group.add(bodyMesh, head, ...arms);
  return { group, head, arms, meshes: [bodyMesh, head, ...arms] };
}

/** A plain chair for a line judge. */
function chair(kit: Kit, x: number, z: number, turn: number): void {
  const at = frame(x, z, turn);
  kit.box(0.46, 0.05, 0.46, HALL.frame, x, 0.42, z, turn);
  const back = at(0, 0.47, -0.21);
  kit.box(0.46, 0.42, 0.04, HALL.frame, back[0], back[1], back[2], turn);
  for (const lx of [-0.2, 0.2]) for (const lz of [-0.2, 0.2]) kit.rod(0.018, HALL.steel, at(lx, 0, lz), at(lx, 0.42, lz));
}

/** The umpire's high chair: four splayed legs, a seat with a back, a rest for the feet and the rungs up to it. */
function highChair(kit: Kit, x: number, z: number, turn: number, seat: number): void {
  const at = frame(x, z, turn);
  for (const lx of [-1, 1]) {
    for (const lz of [-1, 1]) kit.rod(0.028, HALL.steel, at(lx * 0.46, 0, lz * 0.46), at(lx * 0.27, seat, lz * 0.27), 8);
    // Rungs, up both sides.
    for (const y of [0.34, 0.68, 1.02]) {
      const spread = 0.46 - (0.19 * y) / seat;
      kit.rod(0.018, HALL.steel, at(lx * spread, y, -spread), at(lx * spread, y, spread));
    }
  }
  kit.box(0.62, 0.06, 0.62, HALL.frame, x, seat - 0.03, z, turn);
  const back = at(0, seat + 0.03, -0.29);
  kit.box(0.6, 0.55, 0.05, HALL.frame, back[0], back[1], back[2], turn);
  const rest = at(0, seat - 0.44, 0.46);
  kit.box(0.56, 0.04, 0.3, HALL.frame, rest[0], rest[1], rest[2], turn);
  kit.rod(0.02, HALL.steel, at(-0.27, seat - 0.42, 0.32), at(-0.27, seat, 0.27));
  kit.rod(0.02, HALL.steel, at(0.27, seat - 0.42, 0.32), at(0.27, seat, 0.27));
  // The event's yellow on the panel under the seat, the side the court sees.
  const panel = at(0, seat - 0.4, 0.3);
  kit.box(0.5, 0.3, 0.03, HALL.yellow, panel[0], panel[1], panel[2], turn);
}

/** Builds the tournament hall into `scene`: the mat and the net, the boards, the officials, the stands and the people in them. */
export function buildArena(scene: THREE.Scene, anisotropy: number): Stage {
  const root = new THREE.Group();
  scene.add(root);
  const owned: Array<{ dispose: () => void }> = [];
  const keep = <T extends { dispose: () => void }>(x: T): T => {
    owned.push(x);
    return x;
  };

  scene.background = new THREE.Color(HALL.dark);
  // Beyond the court the air thickens: the far stands sink into the hall instead of standing as sharp as the net.
  scene.fog = new THREE.Fog(HALL.haze, 30, 120);

  // The hall is dark and the court is lit from the roof: a cool light from all round, a warm white one from the lamps.
  const fill = new THREE.HemisphereLight(0xd3e2ff, 0x1c2433, 0.85);
  const key = new THREE.DirectionalLight(0xfff4e2, 2.35);
  // The lights are on every layer. The glow is drawn with the camera looking at one layer only, and a light the
  // camera does not see is a change of lighting to three: every lit material would be set up again each frame.
  fill.layers.enableAll();
  key.layers.enableAll();
  key.position.set(-4, 22, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  const cam = key.shadow.camera;
  cam.left = -11;
  cam.right = 11;
  cam.top = 12;
  cam.bottom = -12;
  cam.near = 1;
  cam.far = 50;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.03;
  root.add(fill, key, key.target);

  const mat = matTexture();
  keep(mat.texture).anisotropy = anisotropy;
  const matMesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(mat.width, mat.length)), keep(matSurface(mat.texture, keep(overheadTexture()))));
  matMesh.rotation.x = -Math.PI / 2;
  matMesh.position.y = 0.008;
  matMesh.receiveShadow = true;
  root.add(matMesh);

  const kit = createKit();
  /** What is too far from the court, or too high over it, to throw a shadow worth drawing: the stands, the roof and the lamps' frame. */
  const far = createKit();
  /** Things that give light of their own: they are drawn at full brightness whatever the lamps do. */
  const glow = createKit();
  /** The lamps over the court, which light the air round them far more than a sign or a doorway does. */
  const lamps = createKit();
  const boards = buildBoards(anisotropy);

  // The net, on slim posts with weighted feet.
  const panel = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(W * 2, 0.76)),
    keep(new THREE.MeshBasicMaterial({ map: keep(netTexture()), transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })),
  );
  panel.position.set(0, COURT.netCentre - 0.38, 0);
  root.add(panel);
  kit.box(W * 2, 0.07, 0.03, HALL.line, 0, COURT.netCentre - 0.065, 0);
  for (const x of [-W - 0.02, W + 0.02]) {
    kit.post(0.028, COURT.netPost, HALL.steel, x, 0, 0);
    kit.box(0.34, 0.05, 0.5, HALL.frame, x, 0, 0);
  }

  // Boards round the mat, lit from inside.
  for (const s of [-1, 1]) {
    kit.box(0.12, BOARD.height, BOARD.z * 2, HALL.parapet, s * BOARD.x, 0, 0);
    boards.strip(BOARD.z * 2, BOARD.height - 0.08, s * (BOARD.x - 0.065), 0.04, 0, (-s * Math.PI) / 2);
    kit.box(BOARD.x * 2, BOARD.height, 0.12, HALL.parapet, 0, 0, s * BOARD.z);
    boards.strip(BOARD.x * 2, BOARD.height - 0.08, 0, 0.04, s * (BOARD.z - 0.065), s === 1 ? Math.PI : 0);
  }

  const hall = buildHall(far, glow, boards, BANKS, { x: mat.width / 2, z: mat.length / 2 });
  const stands = buildStands(BANKS);
  const rig = buildRig(far, lamps, ROOF_STEEL);
  root.add(...hall.meshes, stands.group, stands.flashes, rig.beams);

  // The officials. The umpire sits high beside the net; the service judge faces them across it; a line judge sits
  // at each corner, looking along a back line. None sits behind a baseline, where the camera stands.
  const figure = keep(toon(0xffffff, { rim: 0.4, rimColor: 0xcfe0ff }));
  figure.vertexColors = true;
  const seated = (x: number, z: number, turn: number, seat: number, look: Parameters<typeof official>[1]): Official => {
    const o = official(seat, look, figure);
    o.group.position.set(x, 0, z);
    o.group.rotation.y = turn;
    root.add(o.group);
    for (const m of o.meshes) keep(m.geometry);
    return o;
  };
  const umpireTurn = -Math.PI / 2;
  highChair(kit, UMPIRE.x, 0, umpireTurn, UMPIRE.seat);
  const umpire = seated(UMPIRE.x, 0, umpireTurn, UMPIRE.seat, { jacket: 0x22345a, trousers: 0x2a2e36, skin: 0xdcaa7c, hair: 0x1c1512 });
  umpire.group.name = "umpire";
  const judges: Array<[number, number, number]> = [
    [-(W + 1.0), 0, Math.PI / 2],
    [W + 1.9, L, -Math.PI / 2],
    [W + 1.9, -L, -Math.PI / 2],
    [-(W + 1.9), L, Math.PI / 2],
    [-(W + 1.9), -L, Math.PI / 2],
  ];
  judges.forEach(([x, z, turn], i) => {
    chair(kit, x, z, turn);
    seated(x, z, turn, 0.45, { jacket: 0x2a4170, trousers: 0x2a2e36, skin: i % 2 === 0 ? 0xe3ad80 : 0xd09a6c, hair: i % 3 === 0 ? 0x3a2a1e : 0x1c1512 });
  });

  // The score, in lights, on a board at each side of the service judge: one faces each end.
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const scoreMap = keep(new THREE.CanvasTexture(canvas));
  scoreMap.colorSpace = THREE.SRGBColorSpace;
  const scoreGeo = keep(new THREE.PlaneGeometry(1.5, 0.75));
  const scoreMat = keep(new THREE.MeshBasicMaterial({ map: scoreMap }));
  for (const s of [-1, 1]) {
    const x = -(W + 1.9);
    const z = s * 2.1;
    const turn = s === 1 ? 0.3 : Math.PI - 0.3;
    kit.box(1.62, 0.87, 0.1, HALL.parapet, x, 0.22, z - s * 0.06, turn);
    kit.post(0.04, 0.24, HALL.steel, x - 0.5, 0, z - s * 0.06);
    kit.post(0.04, 0.24, HALL.steel, x + 0.5, 0, z - s * 0.06);
    const face = new THREE.Mesh(scoreGeo, scoreMat);
    face.position.set(x, 0.655, z);
    face.rotation.y = turn;
    shed(face, (halo) => scoreMat.color.setScalar(halo ? 0.12 : 1.5));
    root.add(face);
  }
  let shown = "";
  const score = (a: number, b: number) => {
    boards.score(a, b);
    const text = `${a} – ${b}`;
    if (text === shown) return;
    shown = text;
    const c = canvas.getContext("2d");
    if (!c) return;
    c.fillStyle = "#06080c";
    c.fillRect(0, 0, 256, 128);
    c.fillStyle = hex(HALL.amber);
    c.font = '700 96px "Barlow Condensed", "Arial Narrow", sans-serif';
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, 128, 68);
    scoreMap.needsUpdate = true;
  };
  score(0, 0);

  const solid = kit.build({ castShadow: true });
  const background = far.build();
  // Lights are plain colour, brighter than white; the dimmer ones in the same mesh are darker colours on its corners.
  const signs = new THREE.MeshBasicMaterial({ vertexColors: true });
  const lit = glow.build({ material: signs });
  shed(lit, (halo) => signs.color.setScalar(halo ? 0.14 : 2.4));
  const bulbs = new THREE.MeshBasicMaterial({ vertexColors: true });
  const lampsLit = lamps.build({ material: bulbs });
  shed(lampsLit, (halo) => bulbs.color.setScalar(halo ? 0.7 : 2.6));
  for (const mesh of [solid, background, lit, lampsLit]) {
    keep(mesh.geometry);
    keep(mesh.material as THREE.Material);
  }
  root.add(solid, background, lit, lampsLit, ...boards.build());

  let signal: { end: End; at: number } | null = null;
  let clock = 0;
  return {
    chalk: score,
    react(r: Reaction, end: End) {
      stands.react(r);
      boards.flash(r.final ? 1 : r.heat);
      signal = { end, at: clock };
    },
    update(time, shuttle, still, tension, camera) {
      clock = time;
      stands.update(time, still, camera, shuttle, tension);
      boards.update(time, still);
      rig.update(time, still);
      // A tall screen looks steeply down through the light in the air, where it would only wash the mat out, and
      // on a phone every layer drawn over the picture is paid for.
      rig.beams.visible = !camera || (camera as THREE.PerspectiveCamera).aspect >= 1;
      // The umpire's eyes are on the shuttle, as far as a neck turns.
      let yaw = Math.atan2(shuttle.x - UMPIRE.x, shuttle.z) - umpireTurn;
      yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      umpire.head.rotation.y = Math.max(-1.2, Math.min(1.2, yaw));
      // After a point the umpire holds an arm out towards the end that won it. Facing the court from this side, the
      // umpire's own +x is the hall's +z.
      // The arm is down again when the pause after the point is over: by then the players may have changed ends.
      const out = signal ? swell(time - signal.at - 0.2, POINT_PAUSE - 0.2, 0.2, 0.3) : 0;
      umpire.arms.forEach((arm, i) => {
        const mine = signal !== null && (i === 0 ? 1 : -1) === signal.end;
        const up = mine ? out : 0;
        arm.rotation.x = ARM_REST * (1 - up);
        arm.rotation.z = (i === 0 ? 1 : -1) * (Math.PI / 2 + 0.12) * up;
      });
    },
    setShadows(on) {
      key.castShadow = on;
    },
    dispose() {
      stands.dispose();
      boards.dispose();
      hall.dispose();
      rig.dispose();
      for (const o of owned) o.dispose();
      // The light owns its shadow map.
      key.dispose();
      scene.background = null;
      scene.fog = null;
      root.removeFromParent();
    },
  };
}
