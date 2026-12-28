import * as THREE from "three";
import { COURT, type End } from "../../sim/court";
import type { Reaction } from "../../sim/reaction";
import { POINT_PAUSE } from "../../sim/world";
import { fitLettering, hex, paint, toon } from "../look";
import { swell } from "./crowd";
import type { Stage } from "./index";
import { createKit, type Kit } from "./kit";
import { buildStands, TIER, type Bank } from "./stands";
import { netTexture } from "./yard";

/** The game's name, on the mat, the boards and the screens: this is the tournament the player has worked towards. */
const EVENT = "HUYỀN THOẠI SÂN CẦU";

const W = COURT.halfWidth;
const L = COURT.halfLength;

/** The hall's colours. The court is the one bright thing in it; everything round it is kept dark. */
const HALL = {
  dark: 0x070b12,
  shell: 0x0c121b,
  floor: 0x1b212b,
  mat: 0x16583d,
  court: 0x2c9461,
  line: 0xffffff,
  tier: 0x1a2231,
  seat: 0x25324c,
  parapet: 0x10151d,
  steel: 0x8992a0,
  frame: 0x2a3140,
  lamp: 0xfff6e0,
  amber: 0xffb21f,
  yellow: 0xf2c230,
  paper: 0xf4ecd6,
} as const;

/** The mat reaches this far beyond the lines; players run off the court onto it. */
const RUNOFF = { x: 2.3, z: 2.7 };
/** The boards that stand round the mat. */
const BOARD = { x: W + RUNOFF.x + 0.35, z: L + RUNOFF.z + 0.35, height: 0.8 };
/**
 * The four banks of seats. The two at the ends stand well back: the camera sits behind the baseline, as high as
 * 16 m and as far back as 20 m on a tall screen, and it must never be among the seats.
 */
export const BANKS: Bank[] = [
  { front: { x: 7.6, z: 0 }, out: { x: 1, z: 0 }, halfLength: 11.5, rows: 11 },
  { front: { x: -7.6, z: 0 }, out: { x: -1, z: 0 }, halfLength: 11.5, rows: 11 },
  { front: { x: 0, z: 22.5 }, out: { x: 0, z: 1 }, halfLength: 16, rows: 12 },
  { front: { x: 0, z: -22.5 }, out: { x: 0, z: -1 }, halfLength: 16, rows: 12 },
];
/** Where the umpire's chair stands: beside the net post, outside the doubles line. */
const UMPIRE = { x: W + 1.25, seat: 1.5 };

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
      c.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.04)";
      c.fillRect(x(at), 0, 1.5 * sx, TH);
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
    c.fillStyle = "rgba(244, 236, 214, 0.5)";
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

/**
 * What runs along the boards and the front of the stands: the event and the site it belongs to, over and over.
 * `aspect` is the shape of the stretch of wall one repeat covers, so the letters keep their own proportions.
 */
function bannerTexture(aspect: number): THREE.CanvasTexture {
  const texture = paint(Math.round(128 * aspect), 128, (c, w, h) => {
    c.fillStyle = "#0e1622";
    c.fillRect(0, 0, w, h);
    c.textBaseline = "middle";
    c.textAlign = "center";
    // The two names share what is left over equally, on both sides of the rule between them.
    const SITE = "BADMINTON HUB";
    const both = fitLettering(c, EVENT + SITE, 80, w - 160);
    const event = c.measureText(EVENT).width;
    const gap = (w - both) / 4;
    c.fillStyle = hex(HALL.yellow);
    c.fillText(EVENT, gap + event / 2, h * 0.56);
    c.fillStyle = hex(HALL.paper);
    c.fillText(SITE, w - gap - (both - event) / 2, h * 0.56);
    c.fillStyle = hex(HALL.yellow);
    c.fillRect(gap * 2 + event - 3, h * 0.3, 6, h * 0.4);
    c.fillRect(w - 3, h * 0.3, 6, h * 0.4);
    c.fillRect(-3, h * 0.3, 6, h * 0.4);
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/** The big screens high in the corners of the hall. */
function screenTexture(): THREE.CanvasTexture {
  return paint(512, 288, (c, w, h) => {
    c.fillStyle = "#101a28";
    c.fillRect(0, 0, w, h);
    c.fillStyle = hex(HALL.yellow);
    c.fillRect(0, 0, w, 10);
    c.fillRect(0, h - 10, w, 10);
    c.textAlign = "center";
    c.textBaseline = "middle";
    fitLettering(c, "HUYỀN THOẠI", 96, w - 100);
    c.fillText("HUYỀN THOẠI", w / 2, h * 0.27);
    c.fillText("SÂN CẦU", w / 2, h * 0.59);
    c.fillStyle = hex(HALL.paper);
    fitLettering(c, "CHUNG KẾT", 46, w - 60);
    c.fillText("CHUNG KẾT", w / 2, h * 0.85);
  });
}

/** One bank's concrete: a step for every row with the backs of its seats, a wall in front and one behind. */
function tiers(kit: Kit, bank: Bank): void {
  const length = bank.halfLength * 2 + 0.6;
  const sideways = Math.abs(bank.out.x) > 0.5;
  const slab = (thick: number, height: number, color: number, back: number, y: number) =>
    kit.box(sideways ? thick : length, height, sideways ? length : thick, color, bank.front.x + bank.out.x * back, y, bank.front.z + bank.out.z * back);
  for (let row = 0; row < bank.rows; row += 1) {
    const floor = TIER.first + row * TIER.rise;
    slab(TIER.depth, floor, HALL.tier, row * TIER.depth + TIER.depth / 2, 0);
    slab(0.06, 0.4, HALL.seat, row * TIER.depth + TIER.depth - 0.07, floor);
  }
  slab(0.16, TIER.first + 0.42, HALL.parapet, -0.08, 0);
  slab(0.4, TIER.first + bank.rows * TIER.rise + 1.1, HALL.parapet, bank.rows * TIER.depth + 0.2, 0);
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
 * hold an arm out.
 */
function official(seat: number, look: { jacket: number; trousers: number; skin: number }): Official {
  const hip = seat + 0.1;
  const body = createKit();
  for (const s of [-0.09, 0.09]) {
    body.rod(0.07, look.trousers, [s, hip, 0], [s, hip, 0.38]);
    body.rod(0.058, look.trousers, [s, hip, 0.38], [s, hip - 0.42, 0.42]);
    body.box(0.1, 0.07, 0.22, 0x15171c, s, hip - 0.49, 0.47);
  }
  body.add(new THREE.CylinderGeometry(0.14, 0.16, 0.48, 10), look.jacket, [0, hip + 0.24, 0], [0, 0, 0], [1, 1, 0.72]);
  body.add(new THREE.SphereGeometry(0.145, 10, 6), look.jacket, [0, hip + 0.46, 0], [0, 0, 0], [1, 0.5, 0.74]);
  // A white shirt front between the lapels.
  body.box(0.07, 0.16, 0.02, 0xf3f1ea, 0, hip + 0.3, 0.1);
  body.post(0.042, 0.08, look.skin, 0, hip + 0.5, 0, 8);
  const bodyMesh = body.build({ castShadow: true });

  const top = createKit();
  top.add(new THREE.SphereGeometry(0.112, 14, 10), look.skin);
  top.add(new THREE.SphereGeometry(0.119, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), 0x1c1512, [0, 0.005, -0.012], [-0.3, 0, 0]);
  for (const s of [-1, 1]) top.add(new THREE.SphereGeometry(0.014, 6, 4), 0x1b1512, [s * 0.04, 0, 0.105]);
  const head = top.build();
  head.position.y = hip + 0.67;

  const arms = [1, -1].map((s) => {
    const limb = createKit();
    limb.rod(0.045, look.jacket, [0, 0, 0], [0, -0.27, 0.01]);
    limb.rod(0.04, look.jacket, [0, -0.27, 0.01], [0, -0.5, 0.03]);
    limb.add(new THREE.SphereGeometry(0.045, 8, 6), look.skin, [0, -0.54, 0.035]);
    const arm = limb.build();
    arm.position.set(s * 0.19, hip + 0.44, 0);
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
  scene.fog = new THREE.Fog(HALL.dark, 46, 130);

  // The hall is dark and the court is lit from the roof.
  const fill = new THREE.HemisphereLight(0xdfe9ff, 0x202834, 0.9);
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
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

  const shell = new THREE.Mesh(keep(new THREE.BoxGeometry(42, 16, 74)), keep(new THREE.MeshBasicMaterial({ color: HALL.shell, side: THREE.BackSide })));
  shell.position.y = 8;
  const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(42, 74)), keep(toon(HALL.floor)));
  floor.rotation.x = -Math.PI / 2;
  root.add(shell, floor);

  const mat = matTexture();
  keep(mat.texture).anisotropy = anisotropy;
  const matMesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(mat.width, mat.length)), keep(toon(0xffffff, { map: mat.texture })));
  matMesh.rotation.x = -Math.PI / 2;
  matMesh.position.y = 0.008;
  matMesh.receiveShadow = true;
  root.add(matMesh);

  const kit = createKit();
  /** What is too far from the court, or too high over it, to throw a shadow worth drawing: the stands and the lamps' frame. */
  const far = createKit();
  /** Things that give light of their own: they are drawn at full brightness whatever the lamps do. */
  const glow = createKit();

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

  // Boards round the mat, their faces lit.
  // Facing walls are the same size and share one picture.
  const banners = new Map<string, THREE.CanvasTexture>();
  const strip = (length: number, height: number, repeat: number, x: number, y: number, z: number, turn: number) => {
    const size = `${length} ${height} ${repeat}`;
    const map = banners.get(size) ?? keep(bannerTexture(length / repeat / height));
    banners.set(size, map);
    map.anisotropy = anisotropy;
    map.repeat.set(repeat, 1);
    const face = new THREE.Mesh(keep(new THREE.PlaneGeometry(length, height)), keep(new THREE.MeshBasicMaterial({ map })));
    face.position.set(x, y + height / 2, z);
    face.rotation.y = turn;
    root.add(face);
  };
  for (const s of [-1, 1]) {
    kit.box(0.12, BOARD.height, BOARD.z * 2, HALL.parapet, s * BOARD.x, 0, 0);
    strip(BOARD.z * 2, BOARD.height - 0.08, 2, s * (BOARD.x - 0.065), 0.04, 0, (-s * Math.PI) / 2);
    kit.box(BOARD.x * 2, BOARD.height, 0.12, HALL.parapet, 0, 0, s * BOARD.z);
    strip(BOARD.x * 2, BOARD.height - 0.08, 1, 0, 0.04, s * (BOARD.z - 0.065), s === 1 ? Math.PI : 0);
  }

  // The stands, with the same words along the wall in front of the first row.
  for (const bank of BANKS) {
    tiers(far, bank);
    const length = bank.halfLength * 2 + 0.6;
    strip(length, 0.7, Math.round(length / 8.2), bank.front.x - bank.out.x * 0.17, 0.45, bank.front.z - bank.out.z * 0.17, Math.atan2(-bank.out.x, -bank.out.z));
    // A line of light along the top of that wall.
    const sideways = Math.abs(bank.out.x) > 0.5;
    glow.box(sideways ? 0.05 : length, 0.05, sideways ? length : 0.05, HALL.amber, bank.front.x - bank.out.x * 0.17, TIER.first + 0.42, bank.front.z - bank.out.z * 0.17);
  }
  const stands = buildStands(BANKS);
  root.add(stands.group);

  // A frame of lamps hung over the court.
  const RIG = { x: 4.6, z: 8.4, y: 11 };
  for (const s of [-1, 1]) {
    far.rod(0.09, HALL.frame, [s * RIG.x, RIG.y, -RIG.z], [s * RIG.x, RIG.y, RIG.z], 6);
    far.rod(0.09, HALL.frame, [-RIG.x, RIG.y, s * RIG.z], [RIG.x, RIG.y, s * RIG.z], 6);
    for (let i = 0; i < 6; i += 1) glow.box(0.8, 0.1, 0.8, HALL.lamp, s * RIG.x, RIG.y - 0.2, -RIG.z + 1.2 + i * ((RIG.z * 2 - 2.4) / 5));
    for (let i = 0; i < 3; i += 1) glow.box(0.8, 0.1, 0.8, HALL.lamp, -2.3 + i * 2.3, RIG.y - 0.2, s * RIG.z);
  }

  // Screens high in the four corners, turned to the court: far enough in that the whole screen is clear of the wall.
  const screenMap = keep(screenTexture());
  const screenGeo = keep(new THREE.PlaneGeometry(8, 4.5));
  const screenMat = keep(new THREE.MeshBasicMaterial({ map: screenMap }));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const screen = new THREE.Mesh(screenGeo, screenMat);
      screen.position.set(sx * 18, 8.4, sz * 17);
      screen.lookAt(0, 5, sz * 3);
      root.add(screen);
    }
  }

  // The officials. The umpire sits high beside the net; the service judge faces them across it; a line judge sits
  // at each corner, looking along a back line. None sits behind a baseline, where the camera stands.
  const blazer = { jacket: 0x1d2a44, trousers: 0x2a2e36, skin: 0xdcaa7c };
  const seated = (x: number, z: number, turn: number, seat: number, look = blazer): Official => {
    const o = official(seat, look);
    o.group.position.set(x, 0, z);
    o.group.rotation.y = turn;
    root.add(o.group);
    for (const m of o.meshes) {
      keep(m.geometry);
      keep(m.material as THREE.Material);
    }
    return o;
  };
  const umpireTurn = -Math.PI / 2;
  highChair(kit, UMPIRE.x, 0, umpireTurn, UMPIRE.seat);
  const umpire = seated(UMPIRE.x, 0, umpireTurn, UMPIRE.seat);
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
    seated(x, z, turn, 0.45, { jacket: 0x23355a, trousers: 0x2a2e36, skin: i % 2 === 0 ? 0xe3ad80 : 0xd09a6c });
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
    root.add(face);
  }
  let shown = "";
  const score = (a: number, b: number) => {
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
  keep(background.geometry);
  keep(background.material as THREE.Material);
  const lit = glow.build();
  keep(lit.material as THREE.Material);
  lit.material = keep(new THREE.MeshBasicMaterial({ vertexColors: true }));
  keep(solid.geometry);
  keep(solid.material as THREE.Material);
  keep(lit.geometry);
  root.add(solid, background, lit);

  let signal: { end: End; at: number } | null = null;
  let clock = 0;
  return {
    chalk: score,
    react(r: Reaction, end: End) {
      stands.react(r);
      signal = { end, at: clock };
    },
    update(time, shuttle, still, _tension, camera) {
      clock = time;
      stands.update(time, still, camera);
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
      for (const o of owned) o.dispose();
      // The light owns its shadow map.
      key.dispose();
      scene.background = null;
      scene.fog = null;
      root.removeFromParent();
    },
  };
}
