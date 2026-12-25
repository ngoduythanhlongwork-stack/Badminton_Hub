/**
 * Sounds made on the spot with the Web Audio API; there are no sound files. The audio context is
 * created on the first tap or key press, as browsers require.
 */
import type { Grade } from "../sim/player";
import type { ShotType } from "../sim/shots";

const MUTE_KEY = "sannha.muted";
/** Sounds that may play at once. More than this is noise, and old phones start to crackle. */
export const MAX_VOICES = 24;
const MASTER = 0.9;

/** How each shot sounds off the strings: where the crack sits, how loud it is, how long it rings, and its thump. */
const SHOT_SOUND: Record<ShotType, { freq: number; gain: number; seconds: number; thump: number }> = {
  smash: { freq: 4200, gain: 0.95, seconds: 0.11, thump: 0.5 },
  drive: { freq: 3200, gain: 0.7, seconds: 0.08, thump: 0.3 },
  clear: { freq: 2400, gain: 0.62, seconds: 0.09, thump: 0.32 },
  lift: { freq: 1900, gain: 0.5, seconds: 0.08, thump: 0.22 },
  serveHigh: { freq: 2100, gain: 0.5, seconds: 0.08, thump: 0.2 },
  drop: { freq: 1500, gain: 0.3, seconds: 0.05, thump: 0.06 },
  net: { freq: 1250, gain: 0.22, seconds: 0.04, thump: 0.03 },
  serveShort: { freq: 1300, gain: 0.24, seconds: 0.04, thump: 0.04 },
};

export function createSfx(view: Window | null) {
  let ctx: AudioContext | null = null;
  let noise: AudioBuffer | null = null;
  let master: GainNode | null = null;
  let ambience: { stop: () => void } | null = null;
  let voices = 0;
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
      if (ctx.state === "suspended" && !away) void ctx.resume().catch(() => undefined);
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
    master.connect(audio.destination);
    if (audio.state === "suspended") void audio.resume().catch(() => undefined);
    ambience = startAmbience(audio, buffer, master);
  };
  // pointerup and touchend count as gestures everywhere; pointerdown does not on iOS.
  const GESTURES = ["pointerdown", "pointerup", "touchend", "keydown"] as const;
  for (const type of GESTURES) view?.addEventListener(type, unlock, { passive: true });

  /** Takes a voice if one is free. The source gives it back when it ends. */
  const voice = (src: AudioScheduledSourceNode): boolean => {
    if (voices >= MAX_VOICES) return false;
    voices += 1;
    src.onended = () => {
      voices = Math.max(0, voices - 1);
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
    src.connect(filter).connect(amp).connect(master);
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
    osc.connect(amp).connect(master);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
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
      if (grade === "perfect") tone(1960 + 500 * k, 0.16 + 0.12 * k, 0.28);
      if (!clean) tone(520, 0.2, 0.05, 0, 300, "triangle");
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
      tone(2350, 0.16, 0.24);
      tone(2480, 0.12, 0.24, 0.008);
    },
    /** A shoe coming down on the painted court. `weight` is 0 to 1: the far player's steps are fainter. */
    step(weight = 1) {
      burst(190 + Math.random() * 90, 1.4, 0.16 * weight, 0.05, 0, "lowpass");
    },
    /** Rubber on paint when a player stops hard. */
    squeak() {
      const f = 2300 + Math.random() * 500;
      tone(f, 0.055, 0.09, 0, f * 1.22, "triangle");
    },
    /** The pupils on the benches: an "ồ" and clapping, longer and louder after a long rally. */
    cheer(rallyHits: number) {
      const k = Math.min(1, rallyHits / 12);
      for (const [f, d] of [
        [205, 0],
        [262, 0.03],
        [318, 0.05],
      ] as const) {
        tone(f * 1.25, 0.035 + 0.04 * k, 0.5 + 0.5 * k, d, f, "sawtooth");
      }
      const claps = Math.round(8 + 30 * k);
      for (let i = 0; i < claps; i += 1) burst(1500 + Math.random() * 1300, 1.6, 0.05 + 0.07 * k, 0.03, 0.12 + Math.random() * (0.7 + 0.9 * k));
    },
    /** A menu button. */
    click() {
      burst(3000, 3, 0.12, 0.025);
    },
    isMuted: () => muted,
    /** Called when the page goes to the background and when it comes back: nothing sounds while it is away. */
    setAway(hidden: boolean) {
      away = hidden;
      if (!ctx) return;
      if (hidden && ctx.state === "running") void ctx.suspend().catch(() => undefined);
      if (!hidden && ctx.state === "suspended") void ctx.resume().catch(() => undefined);
    },
    setMuted(next: boolean) {
      muted = next;
      if (master && ctx) master.gain.setValueAtTime(next ? 0 : MASTER, ctx.currentTime);
      try {
        view?.localStorage.setItem(MUTE_KEY, next ? "1" : "0");
      } catch {
        // Not remembered, nothing else to do.
      }
    },
    dispose() {
      for (const type of GESTURES) view?.removeEventListener(type, unlock);
      ambience?.stop();
      void ctx?.close();
      ctx = null;
      master = null;
    },
  };
}

/**
 * The yard in the late afternoon, very quietly and for as long as the page is open: cicadas in the flame trees
 * (a high band of noise that pulses) and a breeze (a low band that swells and fades).
 */
function startAmbience(ctx: AudioContext, noise: AudioBuffer, out: AudioNode): { stop: () => void } {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;

  const cicada = ctx.createBiquadFilter();
  cicada.type = "bandpass";
  cicada.frequency.value = 5600;
  cicada.Q.value = 9;
  const pulse = ctx.createGain();
  pulse.gain.value = 0.5;
  const rattle = ctx.createOscillator();
  rattle.type = "square";
  rattle.frequency.value = 46;
  const rattleDepth = ctx.createGain();
  rattleDepth.gain.value = 0.5;
  rattle.connect(rattleDepth).connect(pulse.gain);
  const swell = ctx.createGain();
  swell.gain.value = 0.012;
  const slow = ctx.createOscillator();
  slow.frequency.value = 0.11;
  const slowDepth = ctx.createGain();
  slowDepth.gain.value = 0.009;
  slow.connect(slowDepth).connect(swell.gain);
  src.connect(cicada).connect(pulse).connect(swell).connect(out);

  const breeze = ctx.createBiquadFilter();
  breeze.type = "lowpass";
  breeze.frequency.value = 420;
  const breezeAmp = ctx.createGain();
  breezeAmp.gain.value = 0.02;
  const gust = ctx.createOscillator();
  gust.frequency.value = 0.07;
  const gustDepth = ctx.createGain();
  gustDepth.gain.value = 0.014;
  gust.connect(gustDepth).connect(breezeAmp.gain);
  src.connect(breeze).connect(breezeAmp).connect(out);

  const running = [src, rattle, slow, gust];
  for (const node of running) node.start();
  return {
    stop() {
      for (const node of running) {
        try {
          node.stop();
        } catch {
          // Already stopped with the context.
        }
      }
    },
  };
}
