import { describe, expect, it } from "vitest";
import { createSfx, MAX_VOICES } from "../src/audio/sfx";

/** Just enough of Web Audio to see what a sound is made of: which nodes, how loud, how bright. */
class Param {
  value = 0;
  peak = 0;
  setValueAtTime(v: number) {
    this.value = v;
    this.peak = Math.max(this.peak, v);
  }
  exponentialRampToValueAtTime(v: number) {
    this.peak = Math.max(this.peak, v);
  }
}
class Node {
  gain = new Param();
  frequency = new Param();
  Q = new Param();
  type = "";
  buffer: unknown = null;
  loop = false;
  onended: (() => void) | null = null;
  started = false;
  constructor(readonly kind: string) {}
  connect(to: Node) {
    return to;
  }
  start() {
    this.started = true;
  }
  stop() {}
}
class FakeAudio {
  static made = 0;
  nodes: Node[] = [];
  currentTime = 0;
  sampleRate = 8000;
  state = "running";
  destination = new Node("destination");
  constructor() {
    FakeAudio.made += 1;
  }
  private add(kind: string) {
    const n = new Node(kind);
    this.nodes.push(n);
    return n;
  }
  createGain = () => this.add("gain");
  createOscillator = () => this.add("osc");
  createBiquadFilter = () => this.add("filter");
  createBufferSource = () => this.add("source");
  createBuffer = (_c: number, length: number) => ({ getChannelData: () => new Float32Array(length) });
  resume = () => {
    this.state = "running";
    return Promise.resolve();
  };
  suspend = () => {
    this.state = "suspended";
    return Promise.resolve();
  };
  close = () => Promise.resolve();
}

function setup() {
  FakeAudio.made = 0;
  const store = new Map<string, string>();
  let audio: FakeAudio | null = null;
  const view = {
    AudioContext: class extends FakeAudio {
      constructor() {
        super();
        // eslint-disable-next-line @typescript-eslint/no-this-alias
        audio = this;
      }
    },
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) },
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  } as unknown as Window;
  const sfx = createSfx(view);
  return { sfx, store, view, audio: () => audio!, mark: () => audio!.nodes.length, since: (from: number) => audio!.nodes.slice(from) };
}

/** The loudest and the brightest a sound gets. */
const shape = (nodes: Node[]) => ({
  loud: Math.max(0, ...nodes.filter((n) => n.kind === "gain").map((n) => n.gain.peak)),
  bright: Math.max(0, ...nodes.filter((n) => n.kind === "filter").map((n) => n.frequency.value)),
  voices: nodes.filter((n) => (n.kind === "source" || n.kind === "osc") && n.started).length,
});

describe("sound", () => {
  it("makes nothing until the visitor has touched the page", () => {
    const { sfx } = setup();
    sfx.hit("smash", "perfect", 40);
    sfx.whistle();
    // Browsers refuse audio before a gesture; asking early leaves a dead context behind on iOS.
    expect(FakeAudio.made).toBe(0);
    sfx.unlock();
    expect(FakeAudio.made).toBe(1);
    sfx.unlock();
    expect(FakeAudio.made).toBe(1);
  });

  it("a smash is louder and brighter than a net shot", () => {
    const { sfx, mark, since } = setup();
    sfx.unlock();
    let from = mark();
    sfx.hit("smash", "good", 45);
    const smash = shape(since(from));
    from = mark();
    sfx.hit("net", "good", 6);
    const net = shape(since(from));
    expect(smash.loud).toBeGreaterThan(net.loud * 2);
    expect(smash.bright).toBeGreaterThan(net.bright * 2);
    expect(smash.voices).toBeGreaterThan(net.voices);
  });

  it("tells a perfect hit from a mistimed one by ear", () => {
    const { sfx, mark, since } = setup();
    sfx.unlock();
    let from = mark();
    sfx.hit("clear", "perfect", 30);
    const perfect = since(from);
    from = mark();
    sfx.hit("clear", "late", 30);
    const late = since(from);
    // The ring of a clean hit is a high note; a late one is duller than the same shot struck well.
    expect(perfect.some((n) => n.kind === "osc" && n.frequency.value > 1800)).toBe(true);
    expect(late.some((n) => n.kind === "osc" && n.frequency.value > 1800)).toBe(false);
    expect(shape(late).bright).toBeLessThan(shape(perfect).bright);
  });

  it("muting silences everything at once and is remembered", () => {
    const { sfx, store, view, audio } = setup();
    sfx.unlock();
    const master = audio().nodes.find((n) => n.kind === "gain")!;
    expect(master.gain.value).toBeGreaterThan(0);
    sfx.setMuted(true);
    // The ambience keeps running underneath, so it is the master level that must drop.
    expect(master.gain.value).toBe(0);
    expect(store.get("sannha.muted")).toBe("1");
    const from = audio().nodes.length;
    sfx.hit("smash", "perfect", 40);
    expect(audio().nodes.length).toBe(from);

    const again = createSfx(view);
    expect(again.isMuted()).toBe(true);
    sfx.setMuted(false);
    expect(master.gain.value).toBeGreaterThan(0);
  });

  it("never plays more than its share of sounds at once", () => {
    const { sfx, mark, since } = setup();
    sfx.unlock();
    const from = mark();
    for (let i = 0; i < 40; i += 1) {
      sfx.cheer(30);
      sfx.hit("smash", "perfect", 50);
      sfx.step();
    }
    expect(shape(since(from)).voices).toBe(MAX_VOICES);
  });

  it("is silent while the page is in the background, and schedules nothing to go off on return", () => {
    const { sfx, audio, mark, since } = setup();
    sfx.unlock();
    sfx.setAway(true);
    // The context is what carries the cicadas, so it is the context that must stop.
    expect(audio().state).toBe("suspended");
    let from = mark();
    sfx.cheer(30);
    sfx.whistle();
    // A sound scheduled on a stopped context never ends: it would hold its voice and burst out on return.
    expect(since(from)).toHaveLength(0);
    // A key pressed in another window must not wake it either.
    sfx.unlock();
    expect(audio().state).toBe("suspended");

    sfx.setAway(false);
    expect(audio().state).toBe("running");
    from = mark();
    sfx.click();
    expect(shape(since(from)).voices).toBe(1);
  });

  it("plays on in silence when the browser will not give it an audio context", () => {
    const view = {
      AudioContext: class {
        constructor() {
          throw new Error("no audio device");
        }
      },
      localStorage: { getItem: () => null, setItem: () => undefined },
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    } as unknown as Window;
    const sfx = createSfx(view);
    // This runs inside the listener for every tap and key press: an error here would be thrown on each of them.
    expect(() => sfx.unlock()).not.toThrow();
    expect(() => sfx.hit("smash", "perfect", 40)).not.toThrow();
  });

  it("frees a voice when its sound has ended", () => {
    const { sfx, mark, since } = setup();
    sfx.unlock();
    let from = mark();
    for (let i = 0; i < 60; i += 1) sfx.click();
    const first = since(from).filter((n) => n.kind === "source" && n.started);
    expect(first).toHaveLength(MAX_VOICES);
    for (const n of first) n.onended?.();
    from = mark();
    sfx.click();
    expect(shape(since(from)).voices).toBe(1);
  });
});
