import { describe, expect, it } from "vitest";
import { createSfx, CROWD_VOICES, MAX_VOICES } from "../src/audio/sfx";
import type { Reaction } from "../src/sim/reaction";

/** Just enough of Web Audio to see what a sound is made of: which nodes, how loud, how bright. */
class Param {
  value = 0;
  peak = 0;
  /** Where the last ramp ends. */
  end = 0;
  setValueAtTime(v: number) {
    this.value = v;
    this.end = v;
    this.peak = Math.max(this.peak, v);
  }
  exponentialRampToValueAtTime(v: number) {
    this.end = v;
    this.peak = Math.max(this.peak, v);
  }
  linearRampToValueAtTime(v: number) {
    this.exponentialRampToValueAtTime(v);
  }
  setTargetAtTime(v: number) {
    this.setValueAtTime(v);
  }
  cancelScheduledValues() {
    this.end = this.value;
  }
}
/** What a recording decodes to here: its address and how long it is. */
type Recording = { url: string; duration: number; length: number };
class Node {
  gain = new Param();
  frequency = new Param();
  playbackRate = new Param();
  Q = new Param();
  threshold = new Param();
  knee = new Param();
  ratio = new Param();
  attack = new Param();
  release = new Param();
  type = "";
  buffer: (Partial<Recording> & { length: number }) | null = null;
  loop = false;
  onended: (() => void) | null = null;
  started = false;
  stopped = false;
  /** When it was asked to start, where in its buffer, and how much of the buffer it was given. */
  at = 0;
  offset = 0;
  seconds = Infinity;
  /** The nodes this one feeds. */
  to: unknown[] = [];
  constructor(readonly kind: string) {
    this.playbackRate.value = 1;
  }
  connect<T>(to: T): T {
    this.to.push(to);
    return to;
  }
  start(when = 0, offset = 0, seconds = Infinity) {
    this.started = true;
    this.at = when;
    this.offset = offset;
    this.seconds = seconds;
  }
  stop() {
    this.stopped = true;
  }
}
/** Lengths close to those of the real files, so a test of "how long" means something. */
const LENGTHS: Record<string, number> = {
  "cheer-students": 9.94,
  "cheer-small": 3.02,
  "cheer-children": 7.59,
  "claps-kids": 3.67,
  groan: 5.02,
  "music-loop": 72,
  "arena-cheer": 8.39,
  "arena-applause": 6.32,
  "arena-ooh": 3.98,
  "arena-roar": 20.41,
  "arena-murmur": 11.44,
  "arena-music": 61.71,
};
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
  createDynamicsCompressor = () => this.add("limiter");
  createBuffer = (channels: number, length: number) => {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { length, getChannelData: (c: number) => data[c]! };
  };
  decodeAudioData = (data: { url: string }, ok: (buffer: Recording) => void) => {
    const name = Object.keys(LENGTHS).find((n) => data.url.includes(n));
    const duration = name ? LENGTHS[name]! : 1;
    ok({ url: data.url, duration, length: Math.floor(duration * this.sampleRate) });
  };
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

/** Lets the downloads the game has asked for arrive. */
const arrive = () => new Promise<void>((done) => setTimeout(done, 0));

function setup(opts: { network?: "up" | "down" | "missing"; muted?: boolean } = {}) {
  FakeAudio.made = 0;
  const store = new Map<string, string>();
  if (opts.muted) store.set("sannha.muted", "1");
  let audio: FakeAudio | null = null;
  const asked: string[] = [];
  const view = {
    AudioContext: class extends FakeAudio {
      constructor() {
        super();
        // eslint-disable-next-line @typescript-eslint/no-this-alias
        audio = this;
      }
    },
    fetch: (url: string) => {
      asked.push(url);
      if (opts.network === "down") return Promise.reject(new Error("offline"));
      return Promise.resolve({ ok: opts.network !== "missing", status: opts.network === "missing" ? 404 : 200, arrayBuffer: () => Promise.resolve({ url }) });
    },
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) },
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  } as unknown as Window;
  const sfx = createSfx(view);
  return { sfx, store, view, asked, audio: () => audio!, mark: () => audio!.nodes.length, since: (from: number) => audio!.nodes.slice(from) };
}

/** A game whose sound is on and whose recordings have all arrived. */
async function ready() {
  const s = setup();
  s.sfx.unlock();
  await arrive();
  return s;
}

/** The loudest and the brightest a sound gets. */
const shape = (nodes: Node[]) => ({
  loud: Math.max(0, ...nodes.filter((n) => n.kind === "gain").map((n) => n.gain.peak)),
  bright: Math.max(0, ...nodes.filter((n) => n.kind === "filter").map((n) => n.frequency.value)),
  voices: nodes.filter((n) => (n.kind === "source" || n.kind === "osc") && n.started).length,
});

const point = (heat: number, over: Partial<Reaction> = {}): Reaction => ({ to: "A", kind: "winner", heat, final: false, ...over });
/** The recordings among these nodes that were set playing, by the name of their file. */
const played = (nodes: Node[], name: string) => nodes.filter((n) => n.kind === "source" && n.started && n.buffer?.url?.includes(name));
const recordings = (nodes: Node[]) => nodes.filter((n) => n.kind === "source" && n.started && n.buffer?.url !== undefined);
/** How loud a recording was played: the level of the gain it feeds. */
const level = (n: Node) => (n.to[0] as Node).gain.peak;
/** The volume the music is played at: its own fade feeds the one level that the menus and the match set. */
const musicVolume = (n: Node) => ((n.to[0] as Node).to[0] as Node).gain;
/** How long a recording is heard for. */
const heard = (n: Node) => Math.min(n.seconds, n.buffer!.duration! - n.offset) / n.playbackRate.value;

describe("sound", () => {
  it("makes nothing until the visitor has touched the page", () => {
    const { sfx, asked } = setup();
    sfx.hit("smash", "perfect", 40);
    sfx.whistle();
    // Browsers refuse audio before a gesture; asking early leaves a dead context behind on iOS.
    expect(FakeAudio.made).toBe(0);
    // And nobody pays for two megabytes of sound before they have shown they want to play.
    expect(asked).toHaveLength(0);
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
    expect(perfect.some((n) => n.kind === "osc" && n.frequency.value > 1200)).toBe(true);
    expect(late.some((n) => n.kind === "osc" && n.frequency.value > 1200)).toBe(false);
    expect(shape(late).bright).toBeLessThan(shape(perfect).bright);
    // Measured in play, a mistimed lift used to come out 4.6 dB louder than a clean one.
    expect(shape(late).loud).toBeLessThan(shape(perfect).loud);
    // And the ring keeps clear of the whistle's pitch.
    from = mark();
    sfx.whistle();
    const whistle = Math.min(...since(from).filter((n) => n.kind === "osc").map((n) => n.frequency.value));
    const ring = Math.max(...perfect.filter((n) => n.kind === "osc").map((n) => n.frequency.value));
    expect(ring).toBeLessThan(whistle * 0.8);
  });

  it("muting silences everything at once and is remembered", async () => {
    const { sfx, store, view, audio } = await ready();
    const master = audio().nodes.find((n) => n.kind === "gain")!;
    expect(master.gain.value).toBeGreaterThan(0);
    sfx.setMuted(true);
    // The music keeps running underneath, so it is the master level that must drop.
    expect(master.gain.value).toBe(0);
    expect(store.get("sannha.muted")).toBe("1");
    const from = audio().nodes.length;
    sfx.hit("smash", "perfect", 40);
    sfx.crowd(point(1));
    expect(audio().nodes.length).toBe(from);

    const again = createSfx(view);
    expect(again.isMuted()).toBe(true);
    sfx.setMuted(false);
    expect(master.gain.value).toBeGreaterThan(0);
  });

  it("does not download the recordings for a visitor who has the sound off, until they turn it on", async () => {
    const { sfx, asked } = setup({ muted: true });
    sfx.unlock();
    await arrive();
    expect(asked).toHaveLength(0);
    sfx.setMuted(false);
    await arrive();
    expect(asked).toHaveLength(6);
    // Turning it off and on again does not fetch them twice.
    sfx.setMuted(true);
    sfx.setMuted(false);
    expect(asked).toHaveLength(6);
  });

  it("never plays more than its share of sounds at once", () => {
    const { sfx, mark, since } = setup();
    sfx.unlock();
    const from = mark();
    for (let i = 0; i < 40; i += 1) {
      sfx.hit("smash", "perfect", 50);
      sfx.step();
    }
    expect(shape(since(from)).voices).toBe(MAX_VOICES);
  });

  it("is quiet between sounds: no cicadas, nothing that hums on its own", async () => {
    const { sfx, audio } = setup();
    sfx.unlock();
    // The owner heard the old yard ambience as a buzz behind the menus. Until the music arrives there is nothing.
    expect(audio().nodes.filter((n) => n.started)).toHaveLength(0);
    await arrive();
    const running = audio().nodes.filter((n) => n.started);
    expect(running).toHaveLength(1);
    expect(running[0]!.buffer?.url).toContain("music-loop");
  });

  it("plays the music round and round, softly, and more softly during a match", async () => {
    const { sfx, audio, mark, since } = await ready();
    const music = played(audio().nodes, "music-loop")[0]!;
    expect(music.loop).toBe(true);
    const volume = musicVolume(music);
    const menu = volume.value;
    expect(menu).toBeGreaterThan(0);
    // Well under a racket's crack: it is there to fill the silence, not to be listened to.
    expect(menu).toBeLessThan(0.5);
    sfx.setScene("match");
    expect(volume.value).toBeLessThan(menu * 0.7);
    expect(volume.value).toBeGreaterThan(0);
    sfx.setScene("menu");
    expect(volume.value).toBe(menu);
    // The music is not one of the game's voices: a full house of rackets still sounds over it.
    const from = mark();
    for (let i = 0; i < 40; i += 1) sfx.click();
    expect(shape(since(from)).voices).toBe(MAX_VOICES);
  });

  it("remembers that a match is on when the music arrives late", async () => {
    const { sfx, audio } = setup();
    sfx.unlock();
    sfx.setScene("match");
    await arrive();
    const late = musicVolume(played(audio().nodes, "music-loop")[0]!).value;
    const { audio: other } = await ready();
    expect(late).toBeLessThan(musicVolume(played(other().nodes, "music-loop")[0]!).value);
  });

  it("answers every point from the benches, a small one too", async () => {
    const { sfx, audio, mark, since } = await ready();
    const from = mark();
    sfx.crowd(point(0.15, { kind: "error" }));
    const out = since(from);
    // Real voices and real hands: a point that passes in silence is what the owner asked to be rid of.
    expect(played(out, "cheer-small")).toHaveLength(1);
    expect(played(out, "claps-kids")).toHaveLength(1);
    expect(played(out, "groan")).toHaveLength(1);
    // Nobody reacts on the instant: it begins a moment after the shuttle is down.
    for (const n of recordings(out)) expect(n.at).toBeGreaterThan(audio().currentTime + 0.1);
  });

  it("gives a great rally the whole school, louder and for longer", async () => {
    const { sfx, mark, since } = await ready();
    let from = mark();
    sfx.crowd(point(0.2));
    const small = since(from);
    for (const n of small) n.onended?.();
    from = mark();
    sfx.crowd(point(0.55));
    const good = since(from);
    for (const n of good) n.onended?.();
    from = mark();
    sfx.crowd(point(1));
    const great = since(from);

    expect(played(small, "cheer-students")).toHaveLength(0);
    const hall = played(good, "cheer-students")[0]!;
    const full = played(great, "cheer-students")[0]!;
    expect(level(full)).toBeGreaterThan(level(hall));
    expect(heard(full)).toBeGreaterThan(heard(hall) + 0.8);
    expect(heard(hall)).toBeGreaterThan(Math.max(...recordings(small).map(heard)));
    // Only the best rallies bring the little ones to their feet as well.
    expect(played(good, "cheer-children")).toHaveLength(0);
    expect(played(great, "cheer-children")).toHaveLength(1);
    // That recording is far louder than the others on the disc; it is laid under the cheer, not over it.
    expect(level(played(great, "cheer-children")[0]!)).toBeLessThan(level(full) * 0.5);
  });

  it("groans louder at a mistake than at a winner", async () => {
    const { sfx, mark, since } = await ready();
    let from = mark();
    sfx.crowd(point(0.5, { kind: "error" }));
    const error = played(since(from), "groan")[0]!;
    for (const n of since(from)) n.onended?.();
    from = mark();
    sfx.crowd(point(0.5, { kind: "winner" }));
    const winner = played(since(from), "groan");
    expect(winner.every((n) => level(n) < level(error) * 0.6)).toBe(true);
    // The recording is five seconds long and only its first second and a half is the groan.
    expect(heard(error)).toBeLessThan(2);
  });

  it("the match point is cheered longest", async () => {
    const { sfx, mark, since } = await ready();
    let from = mark();
    sfx.crowd(point(1));
    const great = Math.max(...recordings(since(from)).map(heard));
    for (const n of since(from)) n.onended?.();
    from = mark();
    sfx.crowd(point(1, { final: true }));
    expect(Math.max(...recordings(since(from)).map(heard))).toBeGreaterThan(great + 2);
  });

  it("never plays a recording past its end, and fades every one out", async () => {
    const { sfx, mark, since } = await ready();
    const from = mark();
    for (const r of [point(0.15, { kind: "error" }), point(0.5), point(1), point(1, { final: true })]) {
      sfx.crowd(r);
      for (const n of since(from)) n.onended?.();
    }
    const all = recordings(since(from));
    expect(all.length).toBeGreaterThan(8);
    for (const n of all) {
      expect(n.offset + n.seconds).toBeLessThanOrEqual(n.buffer!.duration! + 1e-9);
      // A recording cut off at full level clicks.
      expect((n.to[0] as Node).gain.end).toBeLessThan(0.001);
    }
  });

  it("never lets the benches take a voice from the rackets", async () => {
    const { sfx, mark, since } = await ready();
    let from = mark();
    for (let i = 0; i < 20; i += 1) sfx.crowd(point(1, { final: true }));
    expect(recordings(since(from))).toHaveLength(CROWD_VOICES);
    from = mark();
    sfx.hit("smash", "perfect", 50);
    expect(shape(since(from)).voices).toBe(3);
  });

  it.each(["down", "missing"] as const)("plays on without the recordings when the network is %s", async (network) => {
    const { sfx, audio, mark, since } = setup({ network });
    sfx.unlock();
    await arrive();
    const from = mark();
    expect(() => sfx.crowd(point(1, { final: true }))).not.toThrow();
    expect(recordings(since(from))).toHaveLength(0);
    expect(audio().nodes.filter((n) => n.started)).toHaveLength(0);
    // The game's own sounds are made on the spot and need nothing from the network.
    sfx.hit("smash", "perfect", 50);
    expect(shape(since(from)).voices).toBe(3);
  });

  it("is silent while the page is in the background, and schedules nothing to go off on return", async () => {
    const { sfx, audio, mark, since } = await ready();
    sfx.setAway(true);
    // The context is what carries the music, so it is the context that must stop.
    expect(audio().state).toBe("suspended");
    let from = mark();
    sfx.crowd(point(1));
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

  it("comes back after a phone call or Siri has interrupted it", () => {
    const { sfx, audio } = setup();
    sfx.unlock();
    // iPhones do not call this state "suspended", and a context left in it plays nothing until it is resumed.
    audio().state = "interrupted";
    sfx.unlock();
    expect(audio().state).toBe("running");
    audio().state = "interrupted";
    sfx.setAway(false);
    expect(audio().state).toBe("running");
  });

  it("connects its nodes one at a time, for browsers whose connect() hands nothing back", () => {
    const { sfx, view, audio } = setup();
    // Safari before 14.1: a chained a.connect(b).connect(c) throws there, inside the step of the match.
    const Real = (view as unknown as { AudioContext: new () => FakeAudio }).AudioContext;
    (view as unknown as { AudioContext: unknown }).AudioContext = class extends Real {
      constructor() {
        super();
        for (const make of ["createGain", "createOscillator", "createBiquadFilter", "createBufferSource", "createDynamicsCompressor"] as const) {
          const original = this[make];
          this[make] = () => {
            const node = original();
            node.connect = (() => undefined) as never;
            return node;
          };
        }
      }
    };
    expect(() => sfx.unlock()).not.toThrow();
    expect(() => {
      sfx.hit("smash", "perfect", 50);
      sfx.whistle();
      sfx.click();
    }).not.toThrow();
    expect(audio().nodes.filter((n) => n.started).length).toBeGreaterThan(3);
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

  it("stops the music when the game is taken off the page", async () => {
    const { sfx, audio } = await ready();
    const music = played(audio().nodes, "music-loop")[0]!;
    sfx.dispose();
    expect(music.stopped).toBe(true);
  });

  describe("in the tournament hall", () => {
    /** A game that has moved to the hall, with the hall's recordings arrived. */
    async function inHall() {
      const s = await ready();
      s.sfx.setVenue("arena");
      await arrive();
      return s;
    }

    it("fetches the hall's recordings only when the hall is first looked at, and once", async () => {
      const { sfx, asked } = await ready();
      expect(asked).toHaveLength(6);
      expect(asked.filter((url) => url.includes("arena-"))).toHaveLength(0);
      sfx.setVenue("arena");
      await arrive();
      expect(asked.filter((url) => url.includes("arena-"))).toHaveLength(6);
      sfx.setVenue("yard");
      sfx.setVenue("arena");
      await arrive();
      expect(asked).toHaveLength(12);
    });

    it("does not fetch them for a visitor who has the sound off", async () => {
      const { sfx, asked } = setup({ muted: true });
      sfx.unlock();
      sfx.setVenue("arena");
      await arrive();
      expect(asked).toHaveLength(0);
      sfx.setMuted(false);
      await arrive();
      // Only the court in view: the yard's set is not paid for by somebody standing in the hall.
      expect(asked).toHaveLength(6);
      expect(asked.every((url) => url.includes("arena-"))).toBe(true);
    });

    it("changes the music: the yard's tune dies away and the hall's takes over, round and round", async () => {
      const { sfx, audio } = await ready();
      const tune = played(audio().nodes, "music-loop")[0]!;
      sfx.setVenue("arena");
      // Until the hall's music has arrived the yard's plays on: no hole in the sound.
      expect(tune.stopped).toBe(false);
      await arrive();
      expect(tune.stopped).toBe(true);
      expect((tune.to[0] as Node).gain.value).toBeLessThan(0.01);
      const match = played(audio().nodes, "arena-music");
      expect(match).toHaveLength(1);
      expect(match[0]!.loop).toBe(true);
      expect(match[0]!.stopped).toBe(false);
      expect(musicVolume(match[0]!).value).toBeGreaterThan(0);
      expect(musicVolume(match[0]!).value).toBeLessThan(0.5);
      // And back again.
      sfx.setVenue("yard");
      expect(match[0]!.stopped).toBe(true);
      expect(played(audio().nodes, "music-loop").filter((n) => !n.stopped)).toHaveLength(1);
    });

    it("murmurs under the match, lower behind the menus, and only while the hall is in view", async () => {
      const { sfx, audio } = await inHall();
      const murmur = played(audio().nodes, "arena-murmur");
      expect(murmur).toHaveLength(1);
      expect(murmur[0]!.loop).toBe(true);
      const menu = level(murmur[0]!);
      sfx.setScene("match");
      const match = (murmur[0]!.to[0] as Node).gain.value;
      expect(match).toBeGreaterThan(menu);
      sfx.setVenue("yard");
      expect(murmur[0]!.stopped).toBe(true);
      // The yard has no such thing: the owner heard a constant sound there as a buzz.
      await arrive();
      expect(audio().nodes.filter((n) => n.kind === "source" && n.started && !n.stopped && n.loop)).toHaveLength(1);
    });

    it("answers every point with the hall's own crowd, never the schoolchildren", async () => {
      const { sfx, mark, since } = await inHall();
      for (const r of [point(0.15, { kind: "error" }), point(0.5), point(0.9), point(1, { final: true })]) {
        const from = mark();
        sfx.crowd(r);
        const heardNow = recordings(since(from));
        expect(heardNow.length).toBeGreaterThanOrEqual(2);
        for (const n of heardNow) expect(n.buffer!.url).toContain("arena-");
        // Each has died away before the next point is played.
        for (const n of heardNow) n.onended?.();
      }
    });

    it("sighs at a mistake and cheers a winner", async () => {
      const { sfx, mark, since } = await inHall();
      let from = mark();
      sfx.crowd(point(0.4, { kind: "error" }));
      expect(played(since(from), "arena-ooh")).toHaveLength(1);
      expect(played(since(from), "arena-cheer")).toHaveLength(0);
      from = mark();
      sfx.crowd(point(0.4));
      expect(played(since(from), "arena-cheer")).toHaveLength(1);
      expect(played(since(from), "arena-ooh")).toHaveLength(0);
    });

    it("cheers a great rally louder and longer than a short one, and the match point longest of all", async () => {
      const { sfx, mark, since } = await inHall();
      const cheer = (r: Reaction) => {
        const from = mark();
        sfx.crowd(r);
        const all = recordings(since(from));
        return { loud: Math.max(...all.map(level)), seconds: Math.max(...all.map(heard)) };
      };
      const short = cheer(point(0.3));
      const great = cheer(point(0.9));
      const last = cheer(point(1, { final: true }));
      expect(great.loud).toBeGreaterThan(short.loud * 1.3);
      expect(great.seconds).toBeGreaterThan(short.seconds + 1.5);
      expect(last.seconds).toBeGreaterThan(great.seconds);
      expect(last.loud).toBeGreaterThanOrEqual(great.loud);
    });

    it("starts nothing of the hall's when its recordings arrive after the visitor has gone back to the yard", async () => {
      const { sfx, audio } = await ready();
      sfx.setVenue("arena");
      sfx.setVenue("yard");
      await arrive();
      expect(played(audio().nodes, "arena-")).toHaveLength(0);
      expect(played(audio().nodes, "music-loop").filter((n) => !n.stopped)).toHaveLength(1);
    });

    it("is quiet when its music will not load, instead of playing the yard's tune, and asks again at the next change of scene", async () => {
      const net: { network: "up" | "down" } = { network: "up" };
      const { sfx, audio, asked } = setup(net);
      sfx.unlock();
      await arrive();
      const tune = played(audio().nodes, "music-loop")[0]!;
      net.network = "down";
      sfx.setVenue("arena");
      await arrive();
      expect(tune.stopped).toBe(true);
      expect(played(audio().nodes, "arena-")).toHaveLength(0);
      // Not on every tap: a file that is not there would be fetched all match long.
      const before = asked.length;
      sfx.unlock();
      sfx.click();
      await arrive();
      expect(asked).toHaveLength(before);
      net.network = "up";
      sfx.setScene("match");
      await arrive();
      expect(asked).toHaveLength(before + 6);
      expect(played(audio().nodes, "arena-music").filter((n) => !n.stopped)).toHaveLength(1);
      expect(played(audio().nodes, "arena-murmur").filter((n) => !n.stopped)).toHaveLength(1);
    });

    it("does not let the hall's roar follow the visitor into the yard", async () => {
      const { sfx, mark, since } = await inHall();
      const from = mark();
      sfx.crowd(point(1, { final: true }));
      const roar = recordings(since(from));
      expect(roar.length).toBeGreaterThanOrEqual(2);
      sfx.setVenue("yard");
      for (const n of roar) {
        expect(n.stopped).toBe(true);
        expect((n.to[0] as Node).gain.value).toBeLessThan(0.01);
      }
    });

    it("never plays a hall recording past its end", async () => {
      const { sfx, mark, since } = await inHall();
      const from = mark();
      for (const r of [point(0.15, { kind: "error" }), point(0.5), point(0.9), point(1, { final: true })]) sfx.crowd(r);
      for (const n of recordings(since(from))) expect(n.offset + Math.min(n.seconds, 1e9)).toBeLessThanOrEqual(n.buffer!.duration! + 1e-6);
    });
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
