import { describe, expect, it } from "vitest";
import { decodePeople, INPUT_SIZE, letterbox, OUTPUT_ROW_LENGTH, OUTPUT_ROWS, suppress, toInput } from "./yolox";

/** Rows of the answer before each grid's own: the grids follow one another, finest first. */
const GRID_STARTS: Record<number, number> = { 8: 0, 16: (INPUT_SIZE / 8) ** 2, 32: (INPUT_SIZE / 8) ** 2 + (INPUT_SIZE / 16) ** 2 };

/** An empty answer with some cells filled in; a cell is in the stride-8 grid unless it says otherwise. */
function answer(
  cells: {
    stride?: 8 | 16 | 32;
    gridX: number;
    gridY: number;
    dx: number;
    dy: number;
    logW: number;
    logH: number;
    objectness: number;
    person: number;
  }[],
) {
  const output = new Float32Array(OUTPUT_ROWS * OUTPUT_ROW_LENGTH);
  for (const cell of cells) {
    const stride = cell.stride ?? 8;
    const at = (GRID_STARTS[stride] + cell.gridY * (INPUT_SIZE / stride) + cell.gridX) * OUTPUT_ROW_LENGTH;
    output.set([cell.dx, cell.dy, cell.logW, cell.logH, cell.objectness, cell.person], at);
  }
  return output;
}

describe("letterbox", () => {
  it("fits a wide frame by its width and leaves the bottom padded", () => {
    expect(letterbox(1920, 1080)).toEqual({ scale: 416 / 1920, width: 416, height: 234 });
  });

  it("fits a tall frame by its height", () => {
    const fit = letterbox(1080, 1920);
    expect(fit.height).toBe(416);
    expect(fit.width).toBe(234);
  });
});

describe("toInput", () => {
  it("lays the picture out as blue, green and red planes, because the model was trained on BGR", () => {
    const rgba = new Uint8ClampedArray(INPUT_SIZE * INPUT_SIZE * 4);
    rgba.set([10, 20, 30, 255], 0);
    const input = toInput(rgba);
    const plane = INPUT_SIZE * INPUT_SIZE;
    expect([input[0], input[plane], input[2 * plane]]).toEqual([30, 20, 10]);
  });
});

describe("decodePeople", () => {
  it("returns a person in the pixels of the frame that was fed in, not of the model's square", () => {
    // Cell (10, 20) of the stride-8 grid, centred half a cell in: centre (84, 164), 32 × 64 in model pixels.
    const output = answer([{ gridX: 10, gridY: 20, dx: 0.5, dy: 0.5, logW: Math.log(4), logH: Math.log(8), objectness: 0.9, person: 0.9 }]);
    const [box, ...rest] = decodePeople(output, 0.5);
    expect(rest).toHaveLength(0);
    expect(box.x).toBeCloseTo((84 - 16) / 0.5, 3);
    expect(box.y).toBeCloseTo((164 - 32) / 0.5, 3);
    expect(box.width).toBeCloseTo(64, 3);
    expect(box.height).toBeCloseTo(128, 3);
    expect(box.score).toBeCloseTo(0.81, 5);
  });

  it("reads the coarser grids too, where a player close to the camera is found", () => {
    // Stride 16, cell (3, 5): centre (56, 88), 64 × 128. Stride 32, cell (10, 2): centre (336, 80), 96 × 160.
    const output = answer([
      { stride: 16, gridX: 3, gridY: 5, dx: 0.5, dy: 0.5, logW: Math.log(4), logH: Math.log(8), objectness: 0.9, person: 0.9 },
      { stride: 32, gridX: 10, gridY: 2, dx: 0.5, dy: 0.5, logW: Math.log(3), logH: Math.log(5), objectness: 0.8, person: 0.9 },
    ]);
    const [first, second, ...rest] = decodePeople(output, 1);
    expect(rest).toHaveLength(0);
    expect(first.x).toBeCloseTo(56 - 32, 3);
    expect(first.y).toBeCloseTo(88 - 64, 3);
    expect(first.width).toBeCloseTo(64, 3);
    expect(first.height).toBeCloseTo(128, 3);
    expect(second.x).toBeCloseTo(336 - 48, 3);
    expect(second.y).toBeCloseTo(80 - 80, 3);
    expect(second.width).toBeCloseTo(96, 3);
    expect(second.height).toBeCloseTo(160, 3);
  });

  it("drops what is probably not a person", () => {
    const output = answer([
      { gridX: 5, gridY: 5, dx: 0.5, dy: 0.5, logW: 1, logH: 2, objectness: 0.9, person: 0.2 },
      { gridX: 30, gridY: 30, dx: 0.5, dy: 0.5, logW: 1, logH: 2, objectness: 0.3, person: 0.9 },
    ]);
    expect(decodePeople(output, 1)).toEqual([]);
  });

  it("counts one person once when neighbouring cells both see them", () => {
    const person = { dx: 0.5, dy: 0.5, logW: Math.log(6), logH: Math.log(12), objectness: 0.9 };
    const output = answer([
      { gridX: 20, gridY: 20, ...person, person: 0.9 },
      { gridX: 21, gridY: 20, ...person, person: 0.7 },
    ]);
    const people = decodePeople(output, 1);
    expect(people).toHaveLength(1);
    expect(people[0].score).toBeCloseTo(0.81, 5);
  });
});

describe("suppress", () => {
  it("keeps two people who stand side by side", () => {
    const left = { x: 0, y: 0, width: 40, height: 100, score: 0.9 };
    const right = { x: 30, y: 0, width: 40, height: 100, score: 0.8 };
    expect(suppress([left, right])).toHaveLength(2);
  });
});
