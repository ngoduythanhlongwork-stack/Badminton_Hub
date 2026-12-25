/**
 * The game's sound. The rackets, the shuttle, the shoes and the whistle are made on the spot with the Web Audio
 * API. The pupils on the benches and the music are recordings (see licences.txt), fetched after the first tap or key
 * press, which is also when the audio context is created, as browsers require.
 */
import type { Grade } from "../sim/player";
import type { Reaction } from "../sim/reaction";
import type { ShotType } from "../sim/shots";
import cheerChildren from "./samples/cheer-children.mp3?url";
import cheerSmall from "./samples/cheer-small.mp3?url";
import cheerStudents from "./samples/cheer-students.mp3?url";
import claps from "./samples/claps-kids.mp3?url";
import groan from "./samples/groan.mp3?url";
import music from "./samples/music-loop.mp3?url";

const MUTE_KEY = "sannha.muted";
/** Sounds that may play at once. More than this is noise, and old phones start to crackle. */
export const MAX_VOICES = 24;
/**
 * Recordings from the benches that may play at once: enough for the end of one cheer to run under the start of the
 * next. They are counted apart, so a cheer never costs a racket its crack.
 */
export const CROWD_VOICES = 8;
const ROOM = { play: MAX_VOICES, crowd: CROWD_VOICES } as const;
const MASTER = 0.9;
/** The benches stand back from the court: a little quieter than the rackets. */
const CROWD_LEVEL = 0.8;
/** How loud the music is behind the menus and during a match, where it must stay under the rackets and the benches. */
const MUSIC_LEVEL = { menu: 0.16, match: 0.065 } as const;
export type Scene = keyof typeof MUSIC_LEVEL;

/**
 * The recordings. The pupils: a school hall cheering (ten seconds, loudest at the start), a handful of people
 * cheering and clapping, small children cheering indoors (much the loudest file), children clapping, and a
 * disappointed "ồ". And one piece of music that joins its own beginning.
 */
const RECORDINGS = { cheerStudents, cheerSmall, cheerChildren, claps, groan, music } as const;
type Recording = keyof typeof RECORDINGS;

/** How each shot sounds off the strings: where the crack sits, how loud it is, how long it rings, and its thump. */
const SHOT_SOUND: Record<ShotType, { freq: number; gain: number; seconds: number; thump: number }> = {
  smash: { freq: 4200, gain: 0.95, seconds: 0.11, thump: 0.5 },
  drive: { freq: 3200, gain: 0.7, seconds: 0.08, thump: 0.3 },
  clear: { freq: 2400, gain: 0.62, seconds: 0.09, thump: 0.32 },
  lift: { freq: 1900, gain: 0.5, seconds: 0.08, thump: 0.22 },
  serveHigh: { freq: 2100, gain: 0.5, seconds: 0.08, thump: 0.2 },
  // The soft shots are still the sound of the game half the time: quiet next to a smash, not lost under the music.
  drop: { freq: 1500, gain: 0.45, seconds: 0.05, thump: 0.06 },
  net: { freq: 1250, gain: 0.35, seconds: 0.04, thump: 0.03 },
  serveShort: { freq: 1300, gain: 0.4, seconds: 0.04, thump: 0.04 },
};

/** Joins nodes in a row. One at a time: before Safari 14.1, `connect` hands nothing back to chain on. */
const chain = (...nodes: AudioNode[]): void => {
  for (let i = 0; i + 1 < nodes.length; i += 1) nodes[i]!.connect(nodes[i + 1]!);
};
/** A context that could play but is not playing: suspended, or "interrupted" as iPhones call it after a call or Siri. */
const asleep = (audio: AudioContext): boolean => audio.state !== "running" && audio.state !== "closed";

export function createSfx(view: Window | null) {
  let ctx: AudioContext | null = null;
  let noise: AudioBuffer | null = null;
  let master: GainNode | null = null;
  /** Where every sound from the benches goes before the master. */
  let crowdBus: GainNode | null = null;
  let musicLevel: GainNode | null = null;
  let musicSource: AudioBufferSourceNode | null = null;
  let scene: Scene = "menu";
  const loaded: Partial<Record<Recording, AudioBuffer>> = {};
  let asked = false;
  const busy = { play: 0, crowd: 0 };
  let muted = false;
  /** The page is in the background. */
  let away = false;
  try {
    muted = view?.localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    // Storage can be blocked; sound simply starts on.
  }

  const unlock = () => {
    if (!view) return;
    if (ctx) {
      // Safari starts a context suspended unless it was made in a "real" gesture, and suspends it again when the
      // page goes to the background. Any later tap or key brings it back.
      if (asleep(ctx) && !away) void ctx.resume().catch(() => undefined);
      return;
    }
    const w = view as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    if (!Ctor) return;
    let audio: AudioContext;
    try {
      audio = new Ctor();
    } catch {
      // The browser has no audio device to give, or too many contexts are open. The game is played in silence.
      return;
    }
    const buffer = audio.createBuffer(1, Math.floor(audio.sampleRate * 2), audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    ctx = audio;
    noise = buffer;
    master = audio.createGain();
    master.gain.value = muted ? 0 : MASTER;
    // A smash, the whistle and a cheer can land together. The limiter keeps that from clipping.
    const limiter = audio.createDynamicsCompressor?.();
    if (limiter) {
      limiter.threshold.value = -9;
      limiter.knee.value = 6;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.16;
      chain(master, limiter, audio.destination);
    } else {
      master.connect(audio.destination);
    }
    if (asleep(audio)) void audio.resume().catch(() => undefined);
    crowdBus = audio.createGain();
    crowdBus.gain.value = CROWD_LEVEL;
    crowdBus.connect(master);
    musicLevel = audio.createGain();
    musicLevel.gain.value = 0;
    musicLevel.connect(master);
    if (!muted) load();
  };

  /** Starts the music if it has arrived. It is not one of the game's voices: it runs under all of them. */
  const startMusic = () => {
    if (!ctx || !musicLevel || musicSource || !loaded.music) return;
    const src = ctx.createBufferSource();
    src.buffer = loaded.music;
    src.loop = true;
    src.connect(musicLevel);
    // It comes in gently: a visitor is in the middle of choosing something when it arrives.
    musicLevel.gain.setTargetAtTime(MUSIC_LEVEL[scene], ctx.currentTime, 0.5);
    src.start();
    musicSource = src;
  };

  /**
   * Fetches the recordings, once. A visitor with the sound off does not pay for them until they turn it on. One that
   * will not load or decode is simply not heard: the game's own sounds need nothing from the network.
   */
  const load = () => {
    const audio = ctx;
    if (!audio || asked || !view || typeof view.fetch !== "function") return;
    asked = true;
    for (const name of Object.keys(RECORDINGS) as Recording[]) {
      view
        .fetch(RECORDINGS[name])
        .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`HTTP ${res.status}`))))
        .then(
          (data) =>
            new Promise<AudioBuffer>((ok, fail) => {
              // The callbacks are for Safari before 14.1 (not tried on one); where a promise comes back as well, they
              // have already answered.
              const answer = audio.decodeAudioData(data, ok, fail) as Promise<AudioBuffer> | undefined;
              answer?.catch(() => undefined);
            }),
        )
        .then((buffer) => {
          if (ctx !== audio) return;
          loaded[name] = buffer;
          if (name === "music") startMusic();
        })
        .catch(() => undefined);
    }
  };
  // pointerup and touchend count as gestures everywhere; pointerdown does not on iOS.
  const GESTURES = ["pointerdown", "pointerup", "touchend", "keydown"] as const;
  for (const type of GESTURES) view?.addEventListener(type, unlock, { passive: true });

  /** Takes a voice if one is free. The source gives it back when it ends. */
  const voice = (src: AudioScheduledSourceNode, pool: keyof typeof ROOM = "play"): boolean => {
    if (busy[pool] >= ROOM[pool]) return false;
    busy[pool] += 1;
    src.onended = () => {
      busy[pool] = Math.max(0, busy[pool] - 1);
    };
    return true;
  };

  // A sound asked for while the context is stopped would never end: it would keep its voice, and all of them would
  // go off together when the context woke. So nothing is scheduled unless the context is running.

  /** A short burst of filtered noise: every tick, tap, swish and crack is one of these. */
  const burst = (freq: number, q: number, gain: number, seconds: number, delay = 0, type: BiquadFilterType = "bandpass") => {
    if (!ctx || !noise || !master || muted || ctx.state !== "running") return;
    const src = ctx.createBufferSource();
    if (!voice(src)) return;
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const amp = ctx.createGain();
    const t = ctx.currentTime + delay;
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    chain(src, filter, amp, master);
    src.start(t, Math.random() * 1.5);
    src.stop(t + seconds + 0.02);
  };

  /** A pitched note that may slide from `freq` to `to`. */
  const tone = (freq: number, gain: number, seconds: number, delay = 0, to = freq, type: OscillatorType = "sine") => {
    if (!ctx || !master || muted || ctx.state !== "running") return;
    const osc = ctx.createOscillator();
    if (!voice(osc)) return;
    osc.type = type;
    const t = ctx.currentTime + delay;
    osc.frequency.setValueAtTime(freq, t);
    if (to !== freq) osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    chain(osc, amp, master);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  };

  /**
   * Plays part of a recording from the benches: from `offset` seconds in, for `seconds` as heard, faded in and out
   * so that it never starts or stops with a click. No two plays are quite alike: each starts at a slightly
   * different place and runs a touch faster or slower.
   */
  const recording = (name: Exclude<Recording, "music">, o: { at: number; gain: number; seconds?: number; offset?: number; fadeIn?: number; fadeOut?: number }) => {
    const buffer = loaded[name];
    if (!ctx || !crowdBus || !buffer || muted || ctx.state !== "running") return;
    const src = ctx.createBufferSource();
    if (!voice(src, "crowd")) return;
    src.buffer = buffer;
    const rate = 0.96 + Math.random() * 0.09;
    src.playbackRate.value = rate;
    const offset = Math.min(o.offset ?? Math.random() * 0.15, buffer.duration);
    // `span` is how much of the recording is used; at this rate it is heard for `span / rate` seconds.
    const span = Math.min((o.seconds ?? Infinity) * rate, buffer.duration - offset);
    const seconds = span / rate;
    const fadeIn = Math.min(o.fadeIn ?? 0.04, seconds * 0.3);
    const fadeOut = Math.min(o.fadeOut ?? 0.5, seconds * 0.5);
    const t = ctx.currentTime + o.at;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(o.gain, t + fadeIn);
    amp.gain.setValueAtTime(o.gain, t + seconds - fadeOut);
    amp.gain.linearRampToValueAtTime(0.0001, t + seconds);
    chain(src, amp, crowdBus);
    src.start(t, offset, span);
  };

  return {
    /** For the first gesture; also called by the listeners above. */
    unlock,
    /**
     * Strings on cork. The shot sets the character of the sound, the timing colours it: a perfect hit rings,
     * a mistimed one comes off the frame with a dull knock.
     */
    hit(shot: ShotType, grade: Grade, speed: number) {
      const s = SHOT_SOUND[shot];
      const k = Math.min(1, speed / 50);
      const clean = grade === "perfect" || grade === "good";
      burst(clean ? s.freq : s.freq * 0.45, clean ? 2.2 : 1.1, s.gain * (clean ? 1 : 0.8) * (0.75 + 0.25 * k), s.seconds);
      if (s.thump > 0.05) tone(170 + 110 * k, s.thump, 0.07, 0, 90);
      // The ring sits well under the whistle (2350 Hz), so the two are never taken for each other.
      if (grade === "perfect") tone(1300 + 450 * k, 0.16 + 0.12 * k, 0.28);
      // The knock of the frame colours a mistimed hit; it must not make it louder than a clean one.
      if (!clean) tone(520, 0.06, 0.05, 0, 300, "triangle");
    },
    land() {
      burst(380, 1.2, 0.3, 0.09);
      burst(2400, 1.5, 0.08, 0.03);
    },
    /** The shuttle catching the tape. */
    net() {
      burst(900, 0.8, 0.24, 0.16);
      tone(240, 0.1, 0.12, 0, 180);
    },
    swish() {
      burst(2600, 0.9, 0.07, 0.12);
    },
    whistle() {
      tone(2350, 0.1, 0.24);
      tone(2480, 0.075, 0.24, 0.008);
    },
    /** A shoe coming down on the painted court. `weight` is 0 to 1: the far player's steps are fainter. */
    step(weight = 1) {
      burst(190 + Math.random() * 90, 1.4, 0.28 * weight, 0.05, 0, "lowpass");
    },
    /** Rubber on paint when a player stops hard. */
    squeak() {
      const f = 2300 + Math.random() * 500;
      tone(f, 0.055, 0.09, 0, f * 1.22, "triangle");
    },
    /**
     * The pupils on the benches answer a point, a moment after the shuttle is down, because nobody reacts on the
     * instant. A mistake gets a groan and a few people clapping; a point well won gets the school hall; a great
     * rally gets the hall at full voice with the little ones over it; and the last point of the match gets
     * everything, for as long as the recording lasts.
     */
    crowd(r: Reaction) {
      const k = r.heat;
      const at = 0.14 + Math.random() * 0.1;
      const sorry = r.final ? 0.4 : r.kind === "error" ? 0.55 : 0.2;
      // Only the first second and a half of that file is the groan.
      recording("groan", { at, gain: sorry, offset: 0.2, seconds: 1.4, fadeOut: 0.4 });
      if (r.final) {
        recording("cheerStudents", { at, gain: 1, seconds: 8.4, fadeOut: 2.5 });
        recording("cheerChildren", { at: at + 0.4, gain: 0.24, offset: 0.8, seconds: 4.5, fadeIn: 0.4, fadeOut: 1.6 });
        recording("claps", { at: at + 0.25, gain: 0.8 });
        return;
      }
      if (k < 0.4) {
        recording("cheerSmall", { at, gain: 0.28 + 0.5 * k });
        recording("claps", { at: at + 0.1, gain: 0.3 + 0.5 * k });
        return;
      }
      recording("cheerStudents", { at, gain: 0.4 + 0.5 * k, seconds: 2.2 + 3 * k, fadeOut: 1.2 });
      recording("claps", { at: at + 0.2, gain: 0.55 });
      if (k >= 0.75) recording("cheerChildren", { at: at + 0.3, gain: 0.2, offset: 1.2, seconds: 2.6, fadeIn: 0.3, fadeOut: 1 });
    },
    /** The music is softer during a match than behind the menus. */
    setScene(next: Scene) {
      scene = next;
      if (ctx && musicLevel && musicSource) musicLevel.gain.setTargetAtTime(MUSIC_LEVEL[next], ctx.currentTime, 0.25);
    },
    /** A menu button. */
    click() {
      burst(3000, 3, 0.25, 0.025);
    },
    isMuted: () => muted,
    /** Called when the page goes to the background and when it comes back: nothing sounds while it is away. */
    setAway(hidden: boolean) {
      away = hidden;
      if (!ctx) return;
      if (hidden && ctx.state === "running") void ctx.suspend().catch(() => undefined);
      if (!hidden && asleep(ctx)) void ctx.resume().catch(() => undefined);
    },
    setMuted(next: boolean) {
      muted = next;
      if (master && ctx) master.gain.setValueAtTime(next ? 0 : MASTER, ctx.currentTime);
      if (!next) load();
      try {
        view?.localStorage.setItem(MUTE_KEY, next ? "1" : "0");
      } catch {
        // Not remembered, nothing else to do.
      }
    },
    dispose() {
      for (const type of GESTURES) view?.removeEventListener(type, unlock);
      try {
        musicSource?.stop();
      } catch {
        // Already stopped with the context.
      }
      void ctx?.close();
      ctx = null;
      master = null;
      crowdBus = null;
      musicLevel = null;
      musicSource = null;
    },
  };
}
