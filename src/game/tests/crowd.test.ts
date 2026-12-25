import type * as THREE from "three";
import { describe, expect, it } from "vitest";
import { buildCrowd } from "../src/render/scene/crowd";
import type { Reaction } from "../src/sim/reaction";

/** The benches as the schoolyard places them. */
const SEATS = [
  { x: -6.9, z: -4.4, turn: Math.PI / 2 },
  { x: -6.9, z: -1.6, turn: Math.PI / 2 },
  { x: -6.9, z: 1.2, turn: Math.PI / 2 },
  { x: 6.9, z: 3.4, turn: -Math.PI / 2 },
  { x: 6.9, z: -4.6, turn: -Math.PI / 2 },
];
const SHUTTLE = { x: 0, z: 0 };
const point = (heat: number, over: Partial<Reaction> = {}): Reaction => ({ to: "A", kind: "winner", heat, final: false, ...over });

function watch() {
  const crowd = buildCrowd(SEATS);
  const pupils = crowd.group.children.map((g) => ({
    group: g,
    backs: g.userData.backs as "A" | "B",
    head: g.children[1] as THREE.Mesh,
    arms: g.children[2] as THREE.Mesh,
    floor: g.position.y,
  }));
  /** The point is given at second 10, and the yard is drawn again `after` seconds later. */
  const at = (after: number, r: Reaction, still = false) => {
    crowd.update(10, SHUTTLE, still, 0);
    crowd.react(r);
    crowd.update(10 + after, SHUTTLE, still, 0);
  };
  const armsUp = (p: (typeof pupils)[number]) => p.arms.rotation.x < -0.9;
  return { crowd, pupils, at, armsUp, backing: (side: "A" | "B") => pupils.filter((p) => p.backs === side) };
}

describe("the pupils on the benches", () => {
  it("are enough to make a noise, with backers for both players", () => {
    const { pupils, backing } = watch();
    expect(pupils.length).toBeGreaterThanOrEqual(14);
    expect(backing("A").length).toBeGreaterThanOrEqual(6);
    expect(backing("B").length).toBeGreaterThanOrEqual(6);
  });

  it("the winner's backers throw their arms up and the others hold their heads", () => {
    const { at, armsUp, backing } = watch();
    at(0.8, point(0.6));
    for (const p of backing("A")) expect(armsUp(p)).toBe(true);
    for (const p of backing("B")) {
      // Hands on the head, head down.
      expect(p.arms.rotation.x).toBeLessThan(-2.2);
      expect(p.arms.scale.x).toBeLessThan(0.8);
      expect(p.head.rotation.x).toBeGreaterThan(0.2);
    }
  });

  it("do not all cheer the same way", () => {
    const { at, backing } = watch();
    at(0.8, point(0.6));
    const poses = new Set(backing("A").map((p) => p.arms.rotation.x.toFixed(1)));
    expect(poses.size).toBeGreaterThanOrEqual(3);
  });

  it("take a moment to react, and not all in the same moment", () => {
    const { at, pupils } = watch();
    at(0.04, point(0.6));
    expect(pupils.filter((p) => p.arms.rotation.x !== 0)).toHaveLength(0);
    const second = watch();
    second.at(0.3, point(0.6));
    const moved = second.pupils.filter((p) => p.arms.rotation.x < -0.3).length;
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThan(second.pupils.length);
  });

  it("settle again, sooner after a small point than after a great one", () => {
    const small = watch();
    small.at(2.3, point(0.2));
    expect(small.pupils.filter((p) => p.arms.rotation.x !== 0)).toHaveLength(0);
    const great = watch();
    great.at(2.3, point(1));
    for (const p of great.backing("A")) expect(great.armsUp(p)).toBe(true);
  });

  it("clap a great rally even when their own player lost it", () => {
    const { at, backing } = watch();
    at(1.9, point(0.9));
    // Hands in front and together, not on the head any more.
    const clapping = backing("B").filter((p) => p.arms.rotation.x < -1.2 && p.arms.rotation.x > -2.2 && p.arms.scale.x < 0.9);
    expect(clapping.length).toBeGreaterThan(backing("B").length / 2);
  });

  it("celebrate the match point for seconds, every one of the winner's backers with arms high", () => {
    const { at, backing } = watch();
    at(3.6, point(1, { final: true }));
    for (const p of backing("A")) expect(p.arms.rotation.x).toBeLessThan(-1.6);
  });

  it("lean in as a rally grows long", () => {
    const { crowd, pupils } = watch();
    crowd.update(10, SHUTTLE, false, 0);
    const calm = pupils.map((p) => p.group.rotation.x);
    crowd.update(10.1, SHUTTLE, false, 1);
    pupils.forEach((p, i) => expect(p.group.rotation.x).toBeGreaterThan(calm[i]!));
  });

  it("with less motion asked for, raise their arms but neither bounce nor shake", () => {
    const { crowd, pupils } = watch();
    crowd.update(10, SHUTTLE, true, 0);
    crowd.react(point(1));
    const seen: string[][] = [];
    // Sampled while every pose is being held: after the slowest pupil has reacted, before the quickest lets go.
    for (const after of [0.7, 0.75, 0.8, 0.85, 0.9]) {
      crowd.update(10 + after, SHUTTLE, true, 0);
      for (const p of pupils) expect(p.group.position.y).toBe(p.floor);
      seen.push(pupils.map((p) => `${p.arms.rotation.x.toFixed(3)} ${p.arms.rotation.z.toFixed(3)} ${p.arms.scale.x.toFixed(3)}`));
    }
    expect(pupils.some((p) => p.arms.rotation.x < -0.9)).toBe(true);
    for (const frame of seen) expect(frame).toEqual(seen[0]);
  });
});
