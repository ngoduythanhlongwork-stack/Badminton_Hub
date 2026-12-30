import { seeded } from "../look";
import { CAST } from "./light";

type Point = [number, number];

/**
 * The shadows of everything that never moves, painted into the ground once instead of being worked out every
 * frame: the sun's shadow map is then left with only the players and the pupils to draw. Whatever is built says
 * here what it stands on; the ground and the court each paint the list into their own picture.
 */
export interface Shade {
  /** A box `w` by `d` and `h` tall, its foot `lift` metres off the ground, turned `turn` radians about y. */
  box: (x: number, z: number, w: number, d: number, h: number, turn?: number, lift?: number) => void;
  /** An upright pole of radius `r` and height `h`. */
  post: (x: number, z: number, r: number, h: number) => void;
  /** Something upright and thin between two points on the ground, from `low` to `high` metres up; `weight` 0 to 1 is how much light it stops. */
  sheet: (a: Point, b: Point, low: number, high: number, weight: number) => void;
  /** A tree's crown: `r` across its half-width, its middle `y` metres up. */
  crown: (x: number, z: number, y: number, r: number, seed: number) => void;
  /** The dark that gathers where something meets the ground, whatever the light: a footprint `w` by `d`. */
  contact: (x: number, z: number, w: number, d: number, turn?: number, weight?: number) => void;
  /** True where a crown keeps the sun off the ground. */
  under: (x: number, z: number) => boolean;
  /** Paints everything into `c`, which must already be scaled so that one unit is a metre (x across, z down). */
  paint: (c: CanvasRenderingContext2D) => void;
}

/** What a full shadow does to the colour under it. */
const DARK = "rgb(132, 139, 158)";

const cross = (o: Point, a: Point, b: Point): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
/** The outline round a set of points. */
function hull(points: Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Point[]): Point[] => {
    const out: Point[] = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2]!, out[out.length - 1]!, p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

const thrown = (x: number, z: number, y: number): Point => [x + CAST.x * y, z + CAST.z * y];

export function createShade(): Shade {
  const solids: Array<{ outline: Point[]; tall: boolean }> = [];
  const sheets: Array<{ outline: Point[]; weight: number }> = [];
  const crowns: Array<{ x: number; z: number; r: number; seed: number }> = [];
  const contacts: Array<{ x: number; z: number; w: number; d: number; turn: number; weight: number }> = [];

  return {
    box(x, z, w, d, h, turn = 0, lift = 0) {
      const cos = Math.cos(turn);
      const sin = Math.sin(turn);
      const points: Point[] = [];
      for (const [ox, oz] of [
        [-w / 2, -d / 2],
        [w / 2, -d / 2],
        [w / 2, d / 2],
        [-w / 2, d / 2],
      ] as const) {
        const px = x + ox * cos + oz * sin;
        const pz = z - ox * sin + oz * cos;
        points.push(thrown(px, pz, lift), thrown(px, pz, lift + h));
      }
      // The higher the thing, the softer the edge of what it throws.
      solids.push({ outline: hull(points), tall: lift + h > 1.5 });
    },
    post(x, z, r, h) {
      const [tx, tz] = thrown(x, z, h);
      const len = Math.hypot(tx - x, tz - z) || 1;
      const nx = (-(tz - z) / len) * r;
      const nz = ((tx - x) / len) * r;
      solids.push({
        outline: [
          [x + nx, z + nz],
          [tx + nx, tz + nz],
          [tx - nx, tz - nz],
          [x - nx, z - nz],
        ],
        tall: h > 1.5,
      });
    },
    sheet(a, b, low, high, weight) {
      sheets.push({ outline: [thrown(a[0], a[1], low), thrown(b[0], b[1], low), thrown(b[0], b[1], high), thrown(a[0], a[1], high)], weight });
    },
    crown(x, z, y, r, seed) {
      const [cx, cz] = thrown(x, z, y);
      crowns.push({ x: cx, z: cz, r, seed });
    },
    contact(x, z, w, d, turn = 0, weight = 1) {
      contacts.push({ x, z, w, d, turn, weight });
    },
    under: (x, z) => crowns.some((k) => Math.hypot(x - k.x, z - k.z) < k.r * 0.86),
    paint(c) {
      const to = c.getTransform();
      const { width, height } = c.canvas;
      /**
       * Soft edges without asking the canvas to blur anything, which is slow on a picture this size: the shapes
       * are drawn hard-edged on a much smaller canvas, and stretching that back over the picture blurs them.
       * `soft` is roughly how wide the edge comes out, in metres.
       */
      const layer = (soft: number, ground: string, blend: GlobalCompositeOperation, draw: (l: CanvasRenderingContext2D) => void) => {
        const shrink = Math.max(1, soft * to.a);
        const small = document.createElement("canvas");
        small.width = Math.ceil(width / shrink);
        small.height = Math.ceil(height / shrink);
        const l = small.getContext("2d");
        if (!l) return;
        l.fillStyle = ground;
        l.fillRect(0, 0, small.width, small.height);
        l.setTransform(to.a / shrink, 0, 0, to.d / shrink, to.e / shrink, to.f / shrink);
        draw(l);
        c.save();
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.globalCompositeOperation = blend;
        c.imageSmoothingQuality = "high";
        c.drawImage(small, 0, 0, small.width * shrink, small.height * shrink);
        c.restore();
      };
      const trace = (l: CanvasRenderingContext2D, outline: Point[]) => {
        l.beginPath();
        outline.forEach(([x, z], i) => (i === 0 ? l.moveTo(x, z) : l.lineTo(x, z)));
        l.closePath();
        l.fill();
      };
      const oval = (l: CanvasRenderingContext2D, x: number, z: number, rx: number, rz: number, turn: number) => {
        l.beginPath();
        l.ellipse(x, z, rx, rz, turn, 0, Math.PI * 2);
        l.fill();
      };

      // Where things meet the ground. These build up where they overlap.
      layer(0.2, "#fff", "multiply", (l) => {
        l.globalCompositeOperation = "multiply";
        for (const k of contacts) {
          const tone = Math.round(255 - 62 * k.weight);
          l.fillStyle = `rgb(${tone}, ${tone - 5}, ${tone - 8})`;
          l.save();
          l.translate(k.x, k.z);
          l.rotate(-k.turn);
          l.fillRect(-k.w / 2, -k.d / 2, k.w, k.d);
          l.restore();
        }
      });
      // Shade under the trees: loose clumps of leaves round the edge, the body of the crown over them.
      layer(0.11, "#fff", "multiply", (l) => {
        for (const k of crowns) {
          const rnd = seeded(k.seed * 7 + 1);
          l.fillStyle = "rgb(196, 200, 213)";
          for (let i = 0; i < 60; i += 1) {
            const a = rnd() * Math.PI * 2;
            const d = k.r * (0.72 + rnd() * 0.3);
            const r = k.r * (0.08 + rnd() * 0.1);
            oval(l, k.x + Math.cos(a) * d, k.z + Math.sin(a) * d, r, r * (0.55 + rnd() * 0.45), rnd() * 3);
          }
        }
        l.fillStyle = "rgb(154, 160, 178)";
        for (const k of crowns) oval(l, k.x, k.z, k.r * 0.84, k.r * 0.78, 0.6);
      });
      // Sun let through between the leaves.
      layer(0.07, "#000", "lighter", (l) => {
        l.fillStyle = "rgb(40, 35, 22)";
        for (const k of crowns) {
          const rnd = seeded(k.seed * 13 + 5);
          for (let i = 0; i < 40; i += 1) {
            const a = rnd() * Math.PI * 2;
            const d = k.r * Math.sqrt(rnd()) * 0.74;
            const r = k.r * (0.03 + rnd() * 0.045);
            oval(l, k.x + Math.cos(a) * d, k.z + Math.sin(a) * d, r * 1.5, r, 0.6 + (rnd() - 0.5));
          }
        }
      });
      // What stands in the sun's way: thin things first, then the solid ones, soft-edged if they are tall.
      layer(0.05, "#fff", "multiply", (l) => {
        for (const s of sheets) {
          const tone = Math.round(255 - 100 * s.weight);
          l.fillStyle = `rgb(${tone}, ${tone + 3}, ${Math.min(255, tone + 14)})`;
          trace(l, s.outline);
        }
        l.fillStyle = DARK;
        for (const s of solids) if (!s.tall) trace(l, s.outline);
      });
      layer(0.13, "#fff", "multiply", (l) => {
        l.fillStyle = DARK;
        for (const s of solids) if (s.tall) trace(l, s.outline);
      });
    },
  };
}
