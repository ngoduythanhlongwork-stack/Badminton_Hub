/**
 * Sounds made on the spot with the Web Audio API; there are no sound files. The audio context is
 * created on the first tap or key press, as browsers require.
 */
const MUTE_KEY = "sannha.muted";

export function createSfx(view: Window | null) {
  let ctx: AudioContext | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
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
      if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
      return;
    }
    const w = view as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    if (!Ctor) return;
    const audio = new Ctor();
    const buffer = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.4), audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    ctx = audio;
    noise = buffer;
    if (audio.state === "suspended") void audio.resume().catch(() => undefined);
  };
  // pointerup and touchend count as gestures everywhere; pointerdown does not on iOS.
  const GESTURES = ["pointerdown", "pointerup", "touchend", "keydown"] as const;
  for (const type of GESTURES) view?.addEventListener(type, unlock, { passive: true });

  const burst = (freq: number, q: number, gain: number, seconds: number) => {
    if (!ctx || !noise || muted) return;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = freq;
    filter.Q.value = q;
    const amp = ctx.createGain();
    const t = ctx.currentTime;
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    src.connect(filter).connect(amp).connect(ctx.destination);
    src.start(t);
    src.stop(t + seconds + 0.02);
  };

  const tone = (freq: number, gain: number, seconds: number, delay = 0) => {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq;
    const amp = ctx.createGain();
    const t = ctx.currentTime + delay;
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  };

  return {
    /** Strings on cork: sharper and louder the harder the shot. */
    hit(speed: number) {
      const k = Math.min(1, speed / 50);
      burst(1400 + 2600 * k, 2.2, 0.25 + 0.6 * k, 0.05 + 0.05 * k);
      tone(180 + 120 * k, 0.12 + 0.25 * k, 0.06);
    },
    land() {
      burst(420, 1.2, 0.3, 0.09);
    },
    net() {
      burst(900, 0.8, 0.22, 0.16);
    },
    swish() {
      burst(2600, 0.9, 0.08, 0.12);
    },
    whistle() {
      tone(2350, 0.2, 0.22);
      tone(2480, 0.16, 0.22, 0.01);
    },
    isMuted: () => muted,
    setMuted(next: boolean) {
      muted = next;
      try {
        view?.localStorage.setItem(MUTE_KEY, next ? "1" : "0");
      } catch {
        // Not remembered, nothing else to do.
      }
    },
    dispose() {
      for (const type of GESTURES) view?.removeEventListener(type, unlock);
      void ctx?.close();
      ctx = null;
    },
  };
}
