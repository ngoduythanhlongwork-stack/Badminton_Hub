import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { fitLettering, GLOW_LAYER, paint } from "../look";
import { swell } from "./crowd";

/**
 * Puts a thing among those that give light, which are drawn a second time, small, for the glow round them
 * (`post.ts`), and lets it be a different brightness each time: `set` is told whether the drawing in hand is that
 * second one. A board is bright to look at but must shed only a little light, or the hall fills with fog.
 */
export function shed(mesh: THREE.Mesh, set: (halo: boolean) => void): void {
  mesh.layers.enable(GLOW_LAYER);
  mesh.onBeforeRender = (renderer) => set(renderer.getRenderTarget() !== null);
}

/** Everything in the hall that is a screen: the boards round the court and the stands, and the big screens. */
export interface Boards {
  /** A run of board `length` metres long standing on `y`, facing `turn`; the words run along it at their own shape. */
  strip: (length: number, height: number, x: number, y: number, z: number, turn: number) => void;
  /** A big screen with its middle at (`x`, `y`, `z`), facing `turn`. */
  screen: (width: number, height: number, x: number, y: number, z: number, turn: number) => void;
  /** Call once, after the last board and screen: the meshes to put in the hall. */
  build: () => THREE.Mesh[];
  /** The score on the big screens. */
  score: (a: number, b: number) => void;
  /** A point was won: the event's yellow runs round every board, harder for a hotter point. */
  flash: (heat: number) => void;
  update: (time: number, still: boolean) => void;
  dispose: () => void;
}

const INK = "#0b121d";
const YELLOW = "#f2c230";
const PAPER = "#f4ecd6";
const AMBER = "#ffb21f";
const FONT = '"Barlow Condensed", "Arial Narrow", sans-serif';

/** The game's name, on the mat, the boards and the screens: this is the tournament the player has worked towards. */
export const EVENT = "HUYỀN THOẠI SÂN CẦU";
const SITE = "BADMINTON HUB";
/** The picture of one round of the words, in pixels. A board shows as much of it as its own shape has room for. */
const BANNER = { width: 1408, height: 128 };

/** What runs along every board: the event and the site it belongs to, over and over. */
function bannerTexture(): THREE.CanvasTexture {
  const texture = paint(BANNER.width, BANNER.height, (c, w, h) => {
    c.fillStyle = INK;
    c.fillRect(0, 0, w, h);
    c.textBaseline = "middle";
    c.textAlign = "center";
    // The two names share what is left over equally, on both sides of the arrowheads between them.
    const both = fitLettering(c, EVENT + SITE, 84, w - 180);
    const event = c.measureText(EVENT).width;
    const gap = (w - both) / 4;
    c.fillStyle = YELLOW;
    c.fillText(EVENT, gap + event / 2, h * 0.54);
    c.fillStyle = PAPER;
    c.fillText(SITE, w - gap - (both - event) / 2, h * 0.54);
    // Between the two, three arrowheads the way the words run.
    c.fillStyle = AMBER;
    for (const mid of [gap * 2 + event, w]) {
      for (let i = -1; i <= 1; i += 1) {
        const x = ((mid + i * 20 + w) % w) - 6;
        c.beginPath();
        c.moveTo(x, h * 0.34);
        c.lineTo(x + 12, h * 0.5);
        c.lineTo(x, h * 0.66);
        c.lineTo(x + 7, h * 0.66);
        c.lineTo(x + 19, h * 0.5);
        c.lineTo(x + 7, h * 0.34);
        c.fill();
      }
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

const STRIP_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
  }`;

/**
 * A board is lit from inside, so it is brighter than white and glows. The words drift along it, a band of light
 * passes over them every few seconds, and when a point is won a wave of the event's yellow chases round the hall.
 */
const STRIP_FRAGMENT = /* glsl */ `
  uniform sampler2D map;
  uniform float drift;
  uniform float sweep;
  uniform float chase;
  uniform float flash;
  uniform float gain;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D( map, vec2( vUv.x + drift, vUv.y ) ).rgb;
    float at = fract( vUv.x * 0.21 - sweep );
    float band = smoothstep( 0.0, 0.05, at ) * ( 1.0 - smoothstep( 0.05, 0.22, at ) );
    c *= gain * ( 1.0 + 0.5 * band );
    float wave = 0.5 + 0.5 * sin( vUv.x * 7.0 - chase );
    c = mix( c, vec3( 1.1, 0.78, 0.13 ) * gain * ( 0.25 + 0.75 * wave * wave ), flash * 0.8 );
    // Dark at the very top and bottom: the frame the lamps of the board sit in.
    c *= smoothstep( 0.0, 0.05, vUv.y ) * smoothstep( 1.0, 0.95, vUv.y );
    gl_FragColor = vec4( c, 1.0 );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function buildBoards(anisotropy: number): Boards {
  const banner = bannerTexture();
  banner.anisotropy = anisotropy;
  const strips: THREE.BufferGeometry[] = [];
  const screens: THREE.BufferGeometry[] = [];
  const stripMaterial = new THREE.ShaderMaterial({
    uniforms: { map: { value: banner }, drift: { value: 0 }, sweep: { value: 0 }, chase: { value: 0 }, flash: { value: 0 }, gain: { value: 1.5 } },
    vertexShader: STRIP_VERTEX,
    fragmentShader: STRIP_FRAGMENT,
  });

  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 288;
  const screenMap = new THREE.CanvasTexture(canvas);
  screenMap.colorSpace = THREE.SRGBColorSpace;
  screenMap.anisotropy = anisotropy;
  const screenMaterial = new THREE.MeshBasicMaterial({ map: screenMap });
  const made: Array<{ dispose: () => void }> = [banner, stripMaterial, screenMap, screenMaterial];

  let shown = "";
  const score = (a: number, b: number) => {
    const text = `${a}:${b}`;
    if (text === shown) return;
    shown = text;
    const c = canvas.getContext("2d");
    if (!c) return;
    const { width: w, height: h } = canvas;
    const back = c.createLinearGradient(0, 0, 0, h);
    back.addColorStop(0, "#16243a");
    back.addColorStop(1, INK);
    c.fillStyle = back;
    c.fillRect(0, 0, w, h);
    c.fillStyle = YELLOW;
    c.fillRect(0, 0, w, 58);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = INK;
    fitLettering(c, `${EVENT} · CHUNG KẾT`, 46, w - 28);
    c.fillText(`${EVENT} · CHUNG KẾT`, w / 2, 31);
    // The score as on a scoreboard: two panels and a mark between them.
    c.font = `700 150px ${FONT}`;
    c.fillStyle = PAPER;
    c.fillText(String(a), w * 0.27, h * 0.53);
    c.fillText(String(b), w * 0.73, h * 0.53);
    c.fillStyle = YELLOW;
    c.fillRect(w / 2 - 20, h * 0.5, 40, 10);
    // The foot of the screen is kept dark: it is the part that shows over the stands from the player's end.
    c.fillStyle = INK;
    c.fillRect(0, h - 50, w, 50);
    c.fillStyle = "rgba(244, 236, 214, 0.45)";
    c.font = `600 24px ${FONT}`;
    c.fillText("BADMINTON HUB", w / 2, h - 24);
    screenMap.needsUpdate = true;
  };
  score(0, 0);

  let flashed: { at: number; heat: number } | null = null;
  let clock = 0;
  return {
    strip(length, height, x, y, z, turn) {
      const g = new THREE.PlaneGeometry(length, height);
      const uv = g.attributes.uv!;
      // As many rounds of the words as keep the letters their own shape: a board may end in the middle of one,
      // as a real one does, and the words drift along it anyway.
      const rounds = length / height / (BANNER.width / BANNER.height);
      for (let i = 0; i < uv.count; i += 1) uv.setX(i, uv.getX(i) * rounds);
      strips.push(g.rotateY(turn).translate(x, y + height / 2, z));
    },
    screen(width, height, x, y, z, turn) {
      screens.push(new THREE.PlaneGeometry(width, height).rotateY(turn).translate(x, y, z));
    },
    build() {
      const meshes: THREE.Mesh[] = [];
      // Bright to look at, and a little of that light in the air round them.
      const lit = [
        [strips, stripMaterial, (halo: boolean) => (stripMaterial.uniforms.gain!.value = halo ? 0.1 : 1.5)],
        [screens, screenMaterial, (halo: boolean) => screenMaterial.color.setScalar(halo ? 0.07 : 1.3)],
      ] as const;
      for (const [parts, material, set] of lit) {
        if (parts.length === 0) continue;
        const geometry = mergeGeometries(parts) ?? new THREE.BufferGeometry();
        for (const g of parts) g.dispose();
        parts.length = 0;
        made.push(geometry);
        const mesh = new THREE.Mesh(geometry, material);
        shed(mesh, set);
        meshes.push(mesh);
      }
      return meshes;
    },
    score,
    flash(heat) {
      flashed = { at: clock, heat };
    },
    update(time, still) {
      clock = time;
      // For a visitor who asked for less motion the boards are signs: lit, and still.
      // Each is kept within one turn of what it drives, so a long evening does not wear the numbers thin.
      const t = still ? 0 : time;
      stripMaterial.uniforms.drift!.value = (t * 0.012) % 1;
      stripMaterial.uniforms.sweep!.value = (t * 0.07) % 1;
      stripMaterial.uniforms.chase!.value = (t * 9) % (Math.PI * 2);
      stripMaterial.uniforms.flash!.value = flashed && !still ? swell(time - flashed.at, 0.9 + 1.3 * flashed.heat, 0.15, 0.7) * (0.45 + 0.55 * flashed.heat) : 0;
    },
    dispose() {
      for (const m of made) m.dispose();
    },
  };
}
