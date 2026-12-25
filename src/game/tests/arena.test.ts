// @vitest-environment jsdom
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { buildStage } from "../src/render/scene";
import type { Reaction } from "../src/sim/reaction";
import { POINT_PAUSE } from "../src/sim/world";
import type { Venue } from "../src/venue";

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
      // And is down again when the pause is over: after a game the players have changed ends by then.
      stage.update(10 + POINT_PAUSE, { x: 0, z: 0 }, false, 0);
      const [c, d] = hands();
      expect(Math.abs(c!.z)).toBeLessThan(0.35);
      expect(Math.abs(d!.z)).toBeLessThan(0.35);
    }
  });

  it("the umpire watches the shuttle from one end of the court to the other", () => {
    const { stage, head, scene } = hall();
    for (const z of [4, -4, 1.5]) {
      stage.update(1, { x: 0.5, z }, false, 0);
      scene.updateMatrixWorld(true);
      const eyes = head.getWorldPosition(new THREE.Vector3());
      const facing = new THREE.Vector3(0, 0, 1).transformDirection(head.matrixWorld);
      const toShuttle = new THREE.Vector3(0.5 - eyes.x, 0, z - eyes.z).normalize();
      // Looking at it, not merely turning when it moves.
      expect(facing.dot(toShuttle)).toBeGreaterThan(0.95);
    }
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

  it.each(["yard", "arena"] as Venue[])("the %s gives back everything it made when the match moves to the other court", (venue) => {
    const scene = new THREE.Scene();
    const stage = buildStage(scene, 1, venue);
    const made = new Set<{ addEventListener: (type: "dispose", heard: () => void) => void }>();
    const lights: THREE.DirectionalLight[] = [];
    if (scene.background instanceof THREE.Texture) made.add(scene.background);
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (o instanceof THREE.DirectionalLight) lights.push(o);
      if (o instanceof THREE.InstancedMesh) made.add(o);
      if (mesh.geometry) made.add(mesh.geometry);
      for (const material of mesh.material ? [mesh.material].flat() : []) {
        made.add(material);
        for (const [key, value] of Object.entries(material)) {
          // The shading ramp is shared by every toon material in the game and outlives a stage.
          if (value instanceof THREE.Texture && key !== "gradientMap") made.add(value);
        }
      }
    });
    expect(made.size).toBeGreaterThan(50);
    expect(lights).toHaveLength(1);
    const left = new Set(made);
    for (const thing of made) thing.addEventListener("dispose", () => left.delete(thing));
    // The light holds the shadow map, which is the largest single thing a stage owns.
    const shadows = lights.map((l) => vi.spyOn(l.shadow, "dispose"));
    stage.dispose();
    expect(left.size).toBe(0);
    for (const s of shadows) expect(s).toHaveBeenCalled();
  });

  it("is a different place from the yard, which is still there when asked for", () => {
    const scene = new THREE.Scene();
    const yard = buildStage(scene, 1);
    expect(scene.getObjectByName("umpire")).toBeUndefined();
    yard.dispose();
    expect(scene.children).toHaveLength(0);
  });
});
