import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { BANKS } from "../src/render/scene/arena";
import { buildStands } from "../src/render/scene/stands";
import { fitCamera, lifted } from "../src/render/camera";
import type { Reaction } from "../src/sim/reaction";

const point = (heat: number, over: Partial<Reaction> = {}): Reaction => ({ to: "A", kind: "winner", heat, final: false, ...over });

function hall() {
  const stands = buildStands(BANKS);
  const index = (side: "A" | "B") => stands.fans.map((f, i) => (f.backs === side ? i : -1)).filter((i) => i >= 0);
  /** The point is given at second 10, and the hall is drawn again `after` seconds later. */
  const at = (after: number, r: Reaction, still = false) => {
    stands.update(10, still);
    stands.react(r);
    stands.update(10 + after, still);
  };
  const armsUp = (i: number) => stands.pose(i).arms < -2;
  const clapping = (i: number) => stands.pose(i).arms < -1.2 && stands.pose(i).arms > -2.2;
  const seated = (i: number) => stands.pose(i).lift === 0;
  return { stands, at, armsUp, clapping, seated, backing: index };
}

/** The camera as the match sets it for a screen of this shape, behind the player at `end`. */
function cameraFor(aspect: number, end: 1 | -1, lift: number): THREE.PerspectiveCamera {
  const pose = lifted(fitCamera(aspect, end), lift);
  const camera = new THREE.PerspectiveCamera(pose.fovDeg, aspect, 0.1, 200);
  camera.position.set(pose.position.x, pose.position.y, pose.position.z);
  camera.lookAt(pose.target.x, pose.target.y, pose.target.z);
  camera.updateMatrixWorld();
  return camera;
}
const SHAPES = [0.46, 0.56, 0.75, 1, 1.33, 1.78, 2.2];

describe("the people in the stands", () => {
  it("fill a hall: far more of them than the yard's fifteen pupils, split between the two players", () => {
    const { stands, backing } = hall();
    expect(stands.fans.length).toBeGreaterThan(1200);
    expect(backing("A").length).toBeGreaterThan(stands.fans.length * 0.42);
    expect(backing("B").length).toBeGreaterThan(stands.fans.length * 0.42);
  });

  it("are drawn in a handful of calls however many they are", () => {
    const { stands } = hall();
    // Three meshes a bank: bodies, heads, arms.
    expect(stands.group.children.length).toBe(BANKS.length * 3);
  });

  it("sit on all four sides of the court and nowhere on it", () => {
    const { stands } = hall();
    const xs = stands.fans.map((f) => f.x);
    const zs = stands.fans.map((f) => f.z);
    expect(Math.min(...xs)).toBeLessThan(-8);
    expect(Math.max(...xs)).toBeGreaterThan(8);
    expect(Math.min(...zs)).toBeLessThan(-22);
    expect(Math.max(...zs)).toBeGreaterThan(22);
    // Nobody within the boards round the mat.
    for (const f of stands.fans) expect(Math.abs(f.x) > 7 || Math.abs(f.z) > 22).toBe(true);
  });

  it("never have the camera among them, however tall the screen and however high the shuttle", () => {
    const { stands } = hall();
    for (const aspect of [0.46, 0.56, 0.75, 1, 1.33, 1.78, 2.2]) {
      for (const end of [1, -1] as const) {
        const base = fitCamera(aspect, end);
        for (const lift of [0, 0.5, 1]) {
          const cam = lifted(base, lift).position;
          const nearest = Math.min(...stands.fans.map((f) => Math.hypot(f.x - cam.x, f.y + 1 - cam.y, f.z - cam.z)));
          expect(nearest).toBeGreaterThan(2.5);
        }
      }
    }
  });

  it("leave out of the drawing the bank behind the camera, and nobody the picture shows", () => {
    const { stands } = hall();
    const meshes = stands.group.children as THREE.InstancedMesh[];
    const picture = new THREE.Frustum();
    const at = new THREE.Vector3();
    for (const aspect of SHAPES) {
      for (const end of [1, -1] as const) {
        for (const lift of [0, 0.5, 1]) {
          const camera = cameraFor(aspect, end, lift);
          stands.update(1, false, camera);
          picture.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
          let from = 0;
          BANKS.forEach((bank, b) => {
            const drawn = meshes[b * 3]!.visible;
            expect(meshes[b * 3 + 1]!.visible).toBe(drawn);
            expect(meshes[b * 3 + 2]!.visible).toBe(drawn);
            // The bank the camera has its back to: about a third of the hall.
            if (bank.out.z * end > 0) expect(drawn).toBe(false);
            const count = meshes[b * 3]!.count;
            // Seat, head, and hands held up: if any of a spectator is in the picture, their bank is drawn.
            const inPicture = stands.fans.slice(from, from + count).some((f) => [0.3, 1.2, 2].some((h) => picture.containsPoint(at.set(f.x, f.y + h, f.z))));
            if (inPicture) expect(drawn).toBe(true);
            from += count;
          });
        }
      }
    }
  });

  it("cost a tall phone nothing when the picture shows none of them", () => {
    const { stands } = hall();
    const meshes = stands.group.children as THREE.InstancedMesh[];
    stands.update(1, false, cameraFor(0.46, 1, 0));
    const drawn = BANKS.reduce((n, _, b) => n + (meshes[b * 3]!.visible ? meshes[b * 3]!.count : 0), 0);
    expect(drawn).toBeLessThan(stands.fans.length / 2);
  });

  it("a winner brings its player's half of the hall out of their seats, and the other half stays down", () => {
    const { at, armsUp, seated, backing } = hall();
    at(1.2, point(0.7));
    const mine = backing("A");
    const up = mine.filter(armsUp).length;
    const standing = mine.filter((i) => !seated(i)).length;
    // One in three claps instead; the rest are on their feet.
    expect(up).toBeGreaterThan(mine.length * 0.5);
    expect(standing).toBeGreaterThan(mine.length * 0.5);
    for (const i of backing("B")) expect(armsUp(i)).toBe(false);
  });

  it("a small point is clapped from the seats", () => {
    const { at, clapping, seated, backing } = hall();
    at(1.0, point(0.2, { kind: "error" }));
    const mine = backing("A");
    expect(mine.filter(clapping).length).toBeGreaterThan(mine.length * 0.9);
    for (const i of mine) expect(seated(i)).toBe(true);
    for (const i of backing("B")) expect(clapping(i)).toBe(false);
  });

  it("a great rally is applauded by the loser's half of the hall as well", () => {
    const { at, clapping, backing } = hall();
    at(1.6, point(0.8));
    const theirs = backing("B");
    expect(theirs.filter(clapping).length).toBeGreaterThan(theirs.length * 0.8);
  });

  it("do not all move in the same moment", () => {
    const { at, stands, backing } = hall();
    at(0.3, point(0.7));
    const mine = backing("A");
    const moved = mine.filter((i) => stands.pose(i).arms < -0.6).length;
    expect(moved).toBeGreaterThan(mine.length * 0.1);
    expect(moved).toBeLessThan(mine.length * 0.9);
  });

  it("the whole hall is on its feet at match point, and for longer than for any other", () => {
    const { at, armsUp, backing } = hall();
    at(4.4, point(1, { final: true }));
    const mine = backing("A");
    expect(mine.filter(armsUp).length).toBeGreaterThan(mine.length * 0.9);
    const other = hall();
    other.at(4.4, point(0.7));
    expect(other.backing("A").filter(other.armsUp).length).toBe(0);
  });

  it("sit down again, and then cost nothing until the next point", () => {
    const { at, stands } = hall();
    at(9, point(1, { final: true }));
    for (let i = 0; i < stands.fans.length; i += 1) {
      expect(stands.pose(i).arms).toBeCloseTo(-0.3, 5);
      expect(stands.pose(i).lift).toBe(0);
    }
    // At rest the copies are not written again: the matrices keep the version they had.
    const versions = stands.group.children.map((m) => (m as unknown as { instanceMatrix: { version: number } }).instanceMatrix.version);
    stands.update(20, false);
    stands.update(21, false);
    expect(stands.group.children.map((m) => (m as unknown as { instanceMatrix: { version: number } }).instanceMatrix.version)).toEqual(versions);
  });

  it("hold their arms up without bouncing for a visitor who asked for less motion", () => {
    const first = hall();
    first.at(1.0, point(0.9), true);
    const second = hall();
    second.at(1.13, point(0.9), true);
    // Past the rise, two moments apart look the same: nothing oscillates.
    const late = first.backing("A").filter((i) => first.stands.fans[i]!.delay < 0.3);
    expect(late.length).toBeGreaterThan(100);
    for (const i of late.slice(0, 200)) {
      expect(second.stands.pose(i).arms).toBeCloseTo(first.stands.pose(i).arms, 5);
      expect(second.stands.pose(i).lift).toBeCloseTo(first.stands.pose(i).lift, 5);
    }
  });
});
