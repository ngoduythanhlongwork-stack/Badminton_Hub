// @vitest-environment jsdom
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { buildStage } from "../src/render/scene";
import type { Reaction } from "../src/sim/reaction";

const point = (to: "A" | "B"): Reaction => ({ to, kind: "winner", heat: 0.6, final: false });

function hall() {
  const scene = new THREE.Scene();
  const stage = buildStage(scene, 1, "arena");
  const umpire = scene.getObjectByName("umpire")!;
  const [, head, plus, minus] = umpire.children as THREE.Mesh[];
  /** Where a hand is in the hall. */
  const hand = (arm: THREE.Mesh) => {
    scene.updateMatrixWorld(true);
    return new THREE.Vector3(0, -0.54, 0.035).applyMatrix4(arm.matrixWorld);
  };
  return { scene, stage, umpire, head: head!, hands: () => [hand(plus!), hand(minus!)] };
}

describe("the tournament hall", () => {
  it("seats an umpire high beside the net, at the middle of the court", () => {
    const { umpire, scene } = hall();
    scene.updateMatrixWorld(true);
    const at = umpire.getWorldPosition(new THREE.Vector3());
    expect(at.z).toBeCloseTo(0, 5);
    // Outside the doubles line, and not so far that the chair is among the boards.
    expect(Math.abs(at.x)).toBeGreaterThan(3.05 + 0.6);
    expect(Math.abs(at.x)).toBeLessThan(3.05 + 2);
    // Eyes well over the tape.
    const eyes = (umpire.children[1] as THREE.Mesh).getWorldPosition(new THREE.Vector3());
    expect(eyes.y).toBeGreaterThan(2);
  });

  it("the umpire holds an arm out to the end that won the point, and to no other", () => {
    for (const end of [1, -1] as const) {
      const { stage, hands } = hall();
      stage.update(10, { x: 0, z: 0 }, false, 0);
      stage.react(point("A"), end);
      stage.update(11.1, { x: 0, z: 0 }, false, 0);
      const [a, b] = hands();
      const out = a!.z * end > b!.z * end ? a! : b!;
      const rest = out === a ? b! : a!;
      // Held out level, towards the winner's end; the other hand stays on the knee.
      expect(out.z * end).toBeGreaterThan(0.6);
      expect(out.y).toBeGreaterThan(1.9);
      expect(Math.abs(rest.z)).toBeLessThan(0.35);
      expect(rest.y).toBeLessThan(1.9);
      // And then goes back.
      stage.update(14, { x: 0, z: 0 }, false, 0);
      const [c, d] = hands();
      expect(Math.abs(c!.z)).toBeLessThan(0.35);
      expect(Math.abs(d!.z)).toBeLessThan(0.35);
    }
  });

  it("the umpire watches the shuttle from one end of the court to the other", () => {
    const { stage, head } = hall();
    stage.update(1, { x: 0, z: 5 }, false, 0);
    const near = head.rotation.y;
    stage.update(2, { x: 0, z: -5 }, false, 0);
    expect(Math.sign(head.rotation.y)).toBe(-Math.sign(near));
    expect(Math.abs(near)).toBeGreaterThan(0.5);
  });

  it("keeps the score in lights and can be taken down without leaving anything behind", () => {
    const { stage, scene } = hall();
    expect(() => stage.chalk(11, 9)).not.toThrow();
    expect(scene.background).not.toBeNull();
    stage.dispose();
    expect(scene.children).toHaveLength(0);
    expect(scene.background).toBeNull();
    expect(scene.fog).toBeNull();
  });

  it("is a different place from the yard, which is still there when asked for", () => {
    const scene = new THREE.Scene();
    const yard = buildStage(scene, 1);
    expect(scene.getObjectByName("umpire")).toBeUndefined();
    yard.dispose();
    expect(scene.children).toHaveLength(0);
  });
});
