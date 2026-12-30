import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { GLOW_LAYER, SHADE_LAYER } from "./look";

/** How the finished picture is treated in one place: the yard in the afternoon sun, or the hall under its lamps. */
export interface Grade {
  /** How strongly the things that give light spill it round themselves. 0 is none. */
  glow: number;
  /** How far that light spreads: 1 is about a fortieth of the picture's height, 2 twice that. */
  spread: number;
  /** How much the corners of the picture are darkened, 0 to 1. */
  vignette: number;
}

const QUAD_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4( position.xy, 0.0, 1.0 );
  }`;

/** One pass of a blur along `step`, which is one texel times the spread. */
const BLUR_FRAGMENT = /* glsl */ `
  uniform sampler2D map;
  uniform vec2 step;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D( map, vUv ).rgb * 0.227;
    c += ( texture2D( map, vUv + step * 1.385 ).rgb + texture2D( map, vUv - step * 1.385 ).rgb ) * 0.316;
    c += ( texture2D( map, vUv + step * 3.231 ).rgb + texture2D( map, vUv - step * 3.231 ).rgb ) * 0.07;
    gl_FragColor = vec4( c, 1.0 );
  }`;

/** Lays the blurred light over the picture and darkens the corners, in one pass. */
const FINISH_FRAGMENT = /* glsl */ `
  uniform sampler2D map;
  uniform float glow;
  uniform float vignette;
  varying vec2 vUv;
  void main() {
    vec3 g = texture2D( map, vUv ).rgb * glow;
    // Folded down so that it never burns out, then into the colours a screen shows.
    g = pow( g / ( 1.0 + g ), vec3( 1.0 / 2.2 ) );
    vec2 d = ( vUv - 0.5 ) * vec2( 1.0, 0.86 );
    float dark = vignette * smoothstep( 0.3, 0.78, length( d ) );
    gl_FragColor = vec4( g, dark );
  }`;

export interface Post {
  /**
   * Draws the scene, then the light round the bright things and the darkened corners. `flash` says that
   * something is giving light just now in a place that otherwise has none.
   */
  render: (flash: boolean) => void;
  resize: (width: number, height: number, pixelRatio: number) => void;
  grade: (g: Grade) => void;
  /**
   * Looks through what has just been built for things that give light, so that only those are drawn again for
   * the glow: anything put on `GLOW_LAYER`, and any plain material with a colour brighter than white.
   */
  mark: (root: THREE.Object3D) => void;
  dispose: () => void;
}

/**
 * The picture is drawn straight to the screen, as it always was. Then the few things that give light are drawn
 * once more, small, into a buffer a quarter of the size, behind a black copy of whatever is on `SHADE_LAYER` (the
 * players, who would otherwise have the boards behind them shining through); that is blurred and laid over the
 * picture, and the same pass darkens the corners. It costs a fraction of a millisecond on a laptop's graphics chip, where glowing the
 * whole picture cost more than the picture did.
 */
export function createPost(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): Post {
  const opts = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const a = new THREE.WebGLRenderTarget(4, 4, { ...opts, depthBuffer: true });
  const b = new THREE.WebGLRenderTarget(4, 4, opts);
  const blur = new THREE.ShaderMaterial({
    uniforms: { map: { value: null as THREE.Texture | null }, step: { value: new THREE.Vector2() } },
    vertexShader: QUAD_VERTEX,
    fragmentShader: BLUR_FRAGMENT,
    depthTest: false,
    depthWrite: false,
  });
  const finish = new THREE.ShaderMaterial({
    uniforms: { map: { value: a.texture }, glow: { value: 1 }, vignette: { value: 0.3 } },
    vertexShader: QUAD_VERTEX,
    fragmentShader: FINISH_FRAGMENT,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    // The light is added; the picture under it is kept, less the share the corners lose.
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  const quad = new FullScreenQuad(blur);
  const layers = new THREE.Layers();
  layers.set(GLOW_LAYER);
  const shading = new THREE.Layers();
  shading.set(SHADE_LAYER);
  /** What stands in front of a light is drawn black first, so the light does not shine through it. */
  const dark = new THREE.MeshBasicMaterial({ color: 0 });
  const black = new THREE.Color(0);
  const was = new THREE.Color();
  let look: Grade = { glow: 0, spread: 1, vignette: 0 };
  /** What gives light in the place that is up now. */
  let lights: THREE.Object3D[] = [];
  const frustum = new THREE.Frustum();
  const view = new THREE.Matrix4();
  /** Whether any of them is in the picture: the yard's sun is behind the camera for most of a match. */
  const lit = (): boolean => {
    if (lights.length === 0) return false;
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(view);
    for (const o of lights) if (o.visible && (!o.frustumCulled || frustum.intersectsObject(o))) return true;
    return false;
  };

  return {
    render(flash) {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      const glowing = look.glow > 0 && (flash || lit());
      if (glowing) {
        // Only what gives light, with nothing behind it; the shadows were worked out a moment ago and still hold.
        const mask = camera.layers.mask;
        const background = scene.background;
        const shadows = renderer.shadowMap.autoUpdate;
        const alpha = renderer.getClearAlpha();
        renderer.getClearColor(was);
        const clears = renderer.autoClear;
        scene.background = null;
        renderer.shadowMap.autoUpdate = false;
        renderer.setClearColor(black, 1);
        renderer.setRenderTarget(a);
        camera.layers.mask = shading.mask;
        scene.overrideMaterial = dark;
        renderer.render(scene, camera);
        scene.overrideMaterial = null;
        camera.layers.mask = layers.mask;
        renderer.autoClear = false;
        renderer.render(scene, camera);
        renderer.autoClear = clears;
        camera.layers.mask = mask;
        scene.background = background;
        renderer.shadowMap.autoUpdate = shadows;
        renderer.setClearColor(was, alpha);
        // Twice across and twice down, the second time wider, for a soft edge with few samples.
        quad.material = blur;
        for (const reach of [1, 2.4]) {
          blur.uniforms.map!.value = a.texture;
          blur.uniforms.step!.value.set((look.spread * reach) / a.width, 0);
          renderer.setRenderTarget(b);
          quad.render(renderer);
          blur.uniforms.map!.value = b.texture;
          blur.uniforms.step!.value.set(0, (look.spread * reach) / a.height);
          renderer.setRenderTarget(a);
          quad.render(renderer);
        }
        renderer.setRenderTarget(null);
      }
      finish.uniforms.glow!.value = glowing ? look.glow : 0;
      finish.uniforms.vignette!.value = look.vignette;
      quad.material = finish;
      const clear = renderer.autoClear;
      renderer.autoClear = false;
      quad.render(renderer);
      renderer.autoClear = clear;
    },
    resize(width, height, pixelRatio) {
      // A quarter of the picture each way, and never more than 480 lines: the blur hides the difference.
      const scale = Math.min(0.25, 480 / Math.max(1, height * pixelRatio));
      const w = Math.max(2, Math.round(width * pixelRatio * scale));
      const h = Math.max(2, Math.round(height * pixelRatio * scale));
      a.setSize(w, h);
      b.setSize(w, h);
    },
    grade(g) {
      look = g;
    },
    mark(root) {
      lights = [];
      root.traverse((o) => {
        const material = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        const first = Array.isArray(material) ? material[0] : material;
        const color = (first as THREE.MeshBasicMaterial | undefined)?.color;
        if (first instanceof THREE.MeshBasicMaterial && color && Math.max(color.r, color.g, color.b) > 1.001) o.layers.enable(GLOW_LAYER);
        if (o.layers.isEnabled(GLOW_LAYER) && (o as THREE.Mesh).geometry) lights.push(o);
      });
    },
    dispose() {
      a.dispose();
      b.dispose();
      blur.dispose();
      dark.dispose();
      finish.dispose();
      quad.dispose();
    },
  };
}
