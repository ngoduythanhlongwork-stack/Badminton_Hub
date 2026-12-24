import type { Point, Quad } from "./court";
import type { Colour } from "./tracking";
import { INPUT_SIZE, type Box } from "./yolox";

/*
 * Which part of a video frame the detector looks at. The model sees 416 pixels a side, so the frame
 * is cut down to the court and the people standing on it first: the far players come out larger
 * and the neighbouring courts mostly drop out of the picture.
 */

export type Rect = { x: number; y: number; width: number; height: number };

/** Room around the marked court, as shares of its own width and height in the frame. */
const SIDE_ROOM = 0.12;
/** Above the far baseline: the far players' bodies, a raised racket, a jump. */
const TOP_ROOM = 0.35;
const BOTTOM_ROOM = 0.06;

/** The part of a frame to cut out for the detector, in frame pixels, kept inside the frame. */
export function cropFor(corners: Quad, frameWidth: number, frameHeight: number): Rect {
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  const width = Math.max(...xs) - Math.min(...xs);
  const height = Math.max(...ys) - Math.min(...ys);
  const left = Math.max(0, Math.floor(Math.min(...xs) - width * SIDE_ROOM));
  const right = Math.min(frameWidth, Math.ceil(Math.max(...xs) + width * SIDE_ROOM));
  const top = Math.max(0, Math.floor(Math.min(...ys) - height * TOP_ROOM));
  const bottom = Math.min(frameHeight, Math.ceil(Math.max(...ys) + height * BOTTOM_ROOM));
  return { x: left, y: top, width: Math.max(1, right - left), height: Math.max(1, bottom - top) };
}

/** Where a person's feet meet the floor: the middle of the bottom edge of their box. */
export function feetOf(box: Box): Point {
  return { x: box.x + box.width / 2, y: box.y + box.height };
}

/**
 * The mean colour of a person's shirt, read from the model's input picture (RGBA, 416 a side):
 * the middle of the box across, from a fifth to half of the way down. `box` is in that picture's pixels.
 */
export function shirtColour(rgba: Uint8ClampedArray | Uint8Array, box: Rect): Colour | undefined {
  const left = Math.max(0, Math.round(box.x + box.width * 0.3));
  const right = Math.min(INPUT_SIZE, Math.round(box.x + box.width * 0.7));
  const top = Math.max(0, Math.round(box.y + box.height * 0.2));
  const bottom = Math.min(INPUT_SIZE, Math.round(box.y + box.height * 0.5));
  let red = 0;
  let green = 0;
  let blue = 0;
  let count = 0;
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const at = (y * INPUT_SIZE + x) * 4;
      red += rgba[at];
      green += rgba[at + 1];
      blue += rgba[at + 2];
      count += 1;
    }
  }
  return count === 0 ? undefined : [red / count, green / count, blue / count];
}
