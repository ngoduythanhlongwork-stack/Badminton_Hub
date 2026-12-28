/**
 * The game's sound. The rackets, the shuttle, the shoes and the whistle are made on the spot with the Web Audio
 * API. The people watching and the music are recordings (see licences.txt), fetched after the first tap or key
 * press, which is also when the audio context is created, as browsers require. Each court has its own set: the
 * yard's pupils and its quiet tune, the hall's crowd and its match music. A set is fetched when its court is first
 * shown.
 */
import type { Grade } from "../sim/player";
import type { Reaction } from "../sim/reaction";
import type { ShotType } from "../sim/shots";
import type { Venue } from "../venue";
import arenaApplause from "./samples/arena-applause.mp3?url";
import arenaCheer from "./samples/arena-cheer.mp3?url";
import arenaMurmur from "./samples/arena-murmur.mp3?url";
import arenaMusic from "./samples/arena-music.mp3?url";
import arenaOoh from "./samples/arena-ooh.mp3?url";
import arenaRoar from "./samples/arena-roar.mp3?url";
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
const MUSIC_LEVEL: Record<Venue, { menu: number; match: number }> = {
  yard: { menu: 0.16, match: 0.065 },
  // A fuller, busier piece than the yard's piano: set by measurement to come out at the same level.
  arena: { menu: 0.135, match: 0.08 },
};
export type Scene = "menu" | "match";
/**
 * The hall is never silent: a thousand people talking low. Under everything else, and lower still behind the menus,
 * where there is no match to wait for. The recording was made from far off and is very quiet (about -41 dB), which
 * is why these are above 1.
 */
const MURMUR_LEVEL = { menu: 0.9, match: 1.6 } as const;

/**
 * The recordings. The pupils: a school hall cheering (ten seconds, loudest at the start), a handful of people
 * cheering and clapping, small children cheering indoors (much the loudest file), children clapping, and a
 * disappointed "ồ". And one piece of music that joins its own beginning.
 */
const RECORDINGS = { cheerStudents, cheerSmall, cheerChildren, claps, groan, music, arenaCheer, arenaApplause, arenaOoh, arenaRoar, arenaMurmur, arenaMusic } as const;
type Recording = keyof typeof RECORDINGS;
/** What each court needs. The hall: a crowd cheering, applauding, sighing, erupting, and murmuring, and its music. */
const SETS: Record<Venue, Recording[]> = {
  yard: ["cheerStudents", "cheerSmall", "cheerChildren", "claps", "groan", "music"],
  arena: ["arenaCheer", "arenaApplause", "arenaOoh", "arenaRoar", "arenaMurmur", "arenaMusic"],
};
const MUSIC: Record<Venue, Recording> = { yard: "music", arena: "arenaMusic" };
/** Recordings that run on and on under the rest. */
type Bed = { name: Recording; src: AudioBufferSourceNode; level: GainNode };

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
  let playing: Bed | null = null;
  let murmur: Bed | null = null;
  let scene: Scene = "menu";
  let venue: Venue = "yard";
  const loaded: Partial<Record<Recording, AudioBuffer>> = {};
  const asked = new Set<Venue>();
  /** The recordings from the benches that are sounding now. */
  const cheering = new Set<{ src: AudioBufferSourceNode; amp: GainNode }>();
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

  /** Sets a recording going round and round, coming in gently. Not one of the game's voices: it runs under them. */
  const bed = (name: Recording, into: AudioNode, level: number): Bed | null => {
    const buffer = loaded[name];
    if (!ctx || !buffer) return null;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const own = ctx.createGain();
    own.gain.setValueAtTime(0.0001, ctx.currentTime);
    own.gain.setTargetAtTime(level, ctx.currentTime, 0.4);
    chain(src, own, into);
    src.start();
    return { name, src, level: own };
  };
  /** Lets one of those die away and then stops it. */
  const fade = (b: Bed) => {
    if (!ctx) return;
    b.level.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.25);
    try {
      b.src.stop(ctx.currentTime + 1.5);
    } catch {
      // Already stopped with the context.
    }
  };

  /**
   * Plays the music of the court in view, if it has arrived; the tune of the court just left plays on until then,
   * and gives way to the new one without a gap.
   */
  const startMusic = () => {
    const want = MUSIC[venue];
    if (!ctx || !musicLevel || playing?.name === want || !loaded[want]) return;
    if (playing) fade(playing);
    else musicLevel.gain.setValueAtTime(0, ctx.currentTime);
    // A visitor is in the middle of choosing something when it arrives.
    musicLevel.gain.setTargetAtTime(MUSIC_LEVEL[venue][scene], ctx.currentTime, 0.5);
    playing = bed(want, musicLevel, 1);
  };
  /** The hall's murmur runs while the hall is in view and at no other time. */
  const startMurmur = () => {
    if (venue !== "arena") {
      if (murmur) fade(murmur);
      murmur = null;
      return;
    }
    if (!crowdBus || murmur) return;
    murmur = bed("arenaMurmur", crowdBus, MURMUR_LEVEL[scene]);
  };

  /**
   * Fetches the recordings of the court in view, once. A visitor with the sound off does not pay for them until they
   * turn it on, and one who never looks at the hall never pays for the hall. A recording that will not load or
   * decode is simply not heard: the game's own sounds need nothing from the network. What is missing is asked for
   * again the next time the court or the scene changes, not sooner: a file that is not there must not be fetched
   * on every key press.
   */
  const load = () => {
    const audio = ctx;
    const court = venue;
    if (!audio || asked.has(court) || !view || typeof view.fetch !== "function") return;
    asked.add(court);
    for (const name of SETS[court]) {
      if (loaded[name]) continue;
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
          startMusic();
          startMurmur();
        })
        .catch(() => {
          if (ctx !== audio) return;
          asked.delete(court);
          // Without its own music a court is quiet. The other court's tune does not play on in its place.
          if (name === MUSIC[court] && venue === court && playing && playing.name !== name) {
            fade(playing);
            playing = null;
          }
        });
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
  const recording = (name: Recording, o: { at: number; gain: number; seconds?: number; offset?: number; fadeIn?: number; fadeOut?: number }) => {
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
    const live = { src, amp };
    cheering.add(live);
    const free = src.onended;
    src.onended = (e) => {
      cheering.delete(live);
      free?.call(src, e);
    };
    src.start(t, offset, span);
  };
  /** The people of the court just left fall silent: a hall's roar does not follow the visitor into the yard. */
  const hush = () => {
    if (!ctx) return;
    for (const { src, amp } of cheering) {
      amp.gain.cancelScheduledValues(ctx.currentTime);
      amp.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.12);
      try {
        src.stop(ctx.currentTime + 0.7);
      } catch {
        // Already stopped with the context.
      }
    }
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
      if (venue === "arena") {
        // A hall answers more slowly than a bench and for longer, and it never claps a small point as if it were a
        // great one: a mistake gets a sigh and polite hands, a winner a cheer that grows with the rally, and the
        // last point the roof.
        if (r.final) {
          // The stadium recording, for as long as a result takes to sink in, with the hall's own cheer over its start.
          recording("arenaRoar", { at, gain: 0.9, offset: 0, seconds: 14, fadeIn: 0.15, fadeOut: 4 });
          recording("arenaCheer", { at: at + 0.1, gain: 0.7, fadeOut: 2.5 });
          recording("arenaApplause", { at: at + 1.5, gain: 0.9, fadeIn: 0.5, fadeOut: 2.5 });
          return;
        }
        if (r.kind === "error") {
          // The sigh itself is half a second into that file, and what follows it is only the stadium going on.
          recording("arenaOoh", { at, gain: 0.4 + 0.3 * k, offset: 0.5, seconds: 2.4, fadeIn: 0.1, fadeOut: 1 });
          recording("arenaApplause", { at: at + 0.7, gain: 0.4 + 0.4 * k, seconds: 2.5 + 2 * k, fadeIn: 0.3, fadeOut: 1.4 });
          return;
        }
        recording("arenaCheer", { at, gain: 0.4 + 0.5 * k, seconds: 3 + 4 * k, fadeOut: 1.6 });
        // The applause was recorded quietly: it needs more than the cheer to be heard under it.
        recording("arenaApplause", { at: at + 0.4, gain: 0.5 + 0.4 * k, seconds: 3 + 3 * k, fadeIn: 0.3, fadeOut: 1.6 });
        if (k >= 0.75) recording("arenaRoar", { at: at + 0.2, gain: 0.35, offset: 1 + Math.random() * 3, seconds: 5.5, fadeIn: 0.3, fadeOut: 2.2 });
        return;
      }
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
      if (!muted) load();
      if (ctx && musicLevel && playing) musicLevel.gain.setTargetAtTime(MUSIC_LEVEL[venue][next], ctx.currentTime, 0.25);
      if (ctx && murmur) murmur.level.gain.setTargetAtTime(MURMUR_LEVEL[next], ctx.currentTime, 0.4);
    },
    /** The court in view has changed: its people and its music take over. */
    setVenue(next: Venue) {
      if (next === venue) return;
      venue = next;
      hush();
      if (!muted) load();
      startMusic();
      startMurmur();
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
      for (const b of [playing, murmur]) {
        try {
          b?.src.stop();
        } catch {
          // Already stopped with the context.
        }
      }
      void ctx?.close();
      ctx = null;
      master = null;
      crowdBus = null;
      musicLevel = null;
      playing = null;
      murmur = null;
    },
  };
}
