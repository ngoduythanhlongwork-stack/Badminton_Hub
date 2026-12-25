/*
 * Reading the YOLOX person detector (Megvii, Apache-2.0; the "tiny" model at 416 × 416). The model
 * takes one square picture, padded grey, as BGR numbers 0–255, and answers one row per grid cell:
 * centre x, centre y, width, height, objectness, then a score for each of the 80 COCO classes.
 * Class 0 is "person", the only one used here. Nothing in this file touches the browser.
 */

export const INPUT_SIZE = 416;
export const PAD_VALUE = 114;
const STRIDES = [8, 16, 32];
const ROW = 85;
const PERSON = 5;

/** A person in the picture the frame was cut from, in that picture's pixels. */
export type Box = { x: number; y: number; width: number; height: number; score: number };

/** How a width × height picture fits the model's square: scaled to fit, anchored top left, the rest padded. */
export function letterbox(width: number, height: number): { scale: number; width: number; height: number } {
  const scale = Math.min(INPUT_SIZE / width, INPUT_SIZE / height);
  return { scale, width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Canvas pixels (RGBA, row by row) to the model's input: three planes in B, G, R order, values 0–255. */
export function toInput(rgba: Uint8ClampedArray | Uint8Array): Float32Array {
  const plane = INPUT_SIZE * INPUT_SIZE;
  const input = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i += 1) {
    input[i] = rgba[i * 4 + 2];
    input[plane + i] = rgba[i * 4 + 1];
    input[2 * plane + i] = rgba[i * 4];
  }
  return input;
}

function overlap(a: Box, b: Box): number {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  if (width <= 0 || height <= 0) return 0;
  const shared = width * height;
  return shared / (a.width * a.height + b.width * b.height - shared);
}

/** Keeps the best box of every group that covers the same person (overlap above `limit`). */
export function suppress(boxes: Box[], limit = 0.45): Box[] {
  const kept: Box[] = [];
  for (const box of [...boxes].sort((a, b) => b.score - a.score)) {
    if (kept.every((other) => overlap(box, other) <= limit)) kept.push(box);
  }
  return kept;
}

/**
 * The model's answer as people. `scale` is the letterbox scale, so boxes come back in the pixels of
 * the picture that was fed in. Rows below `minScore` (objectness × person score) are dropped.
 */
export function decodePeople(output: Float32Array, scale: number, minScore = 0.3): Box[] {
  const boxes: Box[] = [];
  let row = 0;
  for (const stride of STRIDES) {
    const cells = INPUT_SIZE / stride;
    for (let gridY = 0; gridY < cells; gridY += 1) {
      for (let gridX = 0; gridX < cells; gridX += 1) {
        const at = row * ROW;
        row += 1;
        const score = output[at + 4] * output[at + PERSON];
        if (score < minScore) continue;
        const width = Math.exp(output[at + 2]) * stride;
        const height = Math.exp(output[at + 3]) * stride;
        const centreX = (output[at] + gridX) * stride;
        const centreY = (output[at + 1] + gridY) * stride;
        boxes.push({
          x: (centreX - width / 2) / scale,
          y: (centreY - height / 2) / scale,
          width: width / scale,
          height: height / scale,
          score,
        });
      }
    }
  }
  return suppress(boxes);
}

/** Rows the model answers for one picture: every cell of the three grids. */
export const OUTPUT_ROWS = STRIDES.reduce((sum, stride) => sum + (INPUT_SIZE / stride) ** 2, 0);
export const OUTPUT_ROW_LENGTH = ROW;
