/** A drawn heart's sound: lub, then dub. Synthesised, so there is nothing to download; it is an illustration timed to
 *  the recording's beats, not a recording of a chest.
 *  Lub (the valves closing as the ventricles squeeze) is long and low; dub (closing again at the end of the T wave) is
 *  shorter and a little higher. Both sink in pitch, wobble slightly, pick up warm overtones so small speakers can carry
 *  them, and echo once in a chest-sized space. */
type Ctor = typeof AudioContext;
export type HeartVoice = { beat: (o?: { s2?: number; level?: number; pitch?: number; delay?: number }) => void; thud: (level: number, pitch?: number) => void; resume: () => void; close: () => void };

function ctor(): Ctor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { AudioContext?: Ctor; webkitAudioContext?: Ctor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}
export const canSound = () => ctor() !== null;

/** Seconds from the R peak to the second sound when the T wave was not measured: about 0.4 of a second at rest,
 *  shorter as the heart speeds up (after Weissler 1968). */
export const s2After = (bpm: number) => Math.min(0.42, Math.max(0.2, 0.5 - 0.0019 * bpm));

export function createHeartVoice(volume = 0.9): HeartVoice | null {
  const C = ctor(); if (!C) return null;
  const ctx = new C();
  const drive = ctx.createWaveShaper(), curve = new Float32Array(513);
  for (let i = 0; i < 513; i++) { const x = i / 256 - 1; curve[i] = Math.tanh(2.6 * x) / Math.tanh(2.6); }
  drive.curve = curve;
  const body = ctx.createBiquadFilter(); body.type = "lowpass"; body.frequency.value = 340; body.Q.value = 0.8;
  const chest = ctx.createDelay(0.2), back = ctx.createGain(), dark = ctx.createBiquadFilter();
  chest.delayTime.value = 0.062; back.gain.value = 0.26; dark.type = "lowpass"; dark.frequency.value = 150;
  const squeeze = ctx.createDynamicsCompressor(), out = ctx.createGain(); out.gain.value = volume;
  drive.connect(body); body.connect(squeeze); body.connect(chest); chest.connect(dark); dark.connect(back); back.connect(chest); dark.connect(squeeze);
  squeeze.connect(out); out.connect(ctx.destination);

  const hiss = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.3), ctx.sampleRate), d = hiss.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  /** One soft thump: a sinking tone, its octave, and a breath of low noise as the valve shuts. */
  function thump(at: number, from: number, to: number, long: number, level: number) {
    if (level <= 0.01) return;
    const env = ctx.createGain(); env.connect(drive);
    env.gain.setValueAtTime(0.0001, at); env.gain.exponentialRampToValueAtTime(level, at + 0.014); env.gain.exponentialRampToValueAtTime(0.0001, at + long);
    const wob = ctx.createOscillator(), depth = ctx.createGain(); wob.frequency.value = 11; depth.gain.value = 60; wob.connect(depth); wob.start(at); wob.stop(at + long);
    for (const [k, g] of [[1, 1], [2, 0.4]] as const) {
      const o = ctx.createOscillator(), v = ctx.createGain(); v.gain.value = g; o.type = "sine";
      o.frequency.setValueAtTime(from * k, at); o.frequency.exponentialRampToValueAtTime(to * k, at + long * 0.75);
      depth.connect(o.detune); o.connect(v); v.connect(env); o.start(at); o.stop(at + long);
    }
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), ng = ctx.createGain(); n.buffer = hiss; f.type = "lowpass"; f.frequency.value = from * 2.4;
    ng.gain.setValueAtTime(level * 0.5, at); ng.gain.exponentialRampToValueAtTime(0.0001, at + 0.06); n.connect(f); f.connect(ng); ng.connect(drive); n.start(at); n.stop(at + 0.08);
  }
  return {
    beat: ({ s2 = 0.36, level = 1, pitch = 1, delay = 0 } = {}) => {
      const t = ctx.currentTime + 0.01 + delay;
      thump(t, 74 * pitch, 40 * pitch, 0.26, level); thump(t + s2, 98 * pitch, 58 * pitch, 0.17, level * 0.62);
    },
    thud: (level, pitch = 1) => thump(ctx.currentTime + 0.01, 84 * pitch, 50 * pitch, 0.12, level),
    resume: () => { void ctx.resume(); },
    close: () => { void ctx.close(); },
  };
}
