import { settings, save } from './settings.js';

/* The small sounds a turntable makes: its keys, the needle landing and the arm
   lifting. Made in the browser as they play, like the room sound, and kept well
   under the music. They have their own switch in the Sound menu. */
const between = (a, b) => a + Math.random() * (b - a);

function hiss(ctx) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buffer.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buffer;
}
/* Each takes a kit: tick is a burst of filtered noise, knock a low, short thud. */
export const DECK_SOUNDS = {
  click(k, at) { k.tick(at, .014, .05, 2100); k.knock(at, .045, .05, 170, 95); k.tick(at + .055, .010, .018, 2800); },
  lift(k, at) { k.tick(at, .022, .038, 1300); k.knock(at, .06, .03, 105, 135); },
  touch(k, at) {
    k.knock(at, .12, .075, 72, 46); k.tick(at, .03, .035, 700);
    k.surface(at, 1.6, .010);
    for (let t = .05; t < 1.4; t += between(.06, .24)) k.tick(at + t, between(.002, .005), between(.016, .05) * (1 - t / 1.8), between(1800, 4200));
  },
};
export function kitFor(ctx, out) {
  const noise = hiss(ctx);
  const burst = (at, length, level, ...filters) => {
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = noise;
    g.gain.setValueAtTime(level, at); g.gain.exponentialRampToValueAtTime(.00001, at + length);
    [...filters, g, out].reduce((from, to) => from.connect(to), s);
    s.start(at, Math.random() * .4, length + .02);
  };
  const filter = (type, frequency, Q) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.Q.value = Q; return f; };
  return {
    tick: (at, length, level, frequency) => burst(at, length, level * 2.2, filter('bandpass', frequency, 1.1)),
    surface: (at, length, level) => burst(at, length, level, filter('highpass', 900, .5), filter('lowpass', 6000, .5)),
    knock(at, length, level, from, to) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + length);
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(level, at + .004); g.gain.exponentialRampToValueAtTime(.00001, at + length);
      o.connect(g).connect(out); o.start(at); o.stop(at + length + .02);
    },
  };
}

export function createDeckSounds({ isMuted }) {
  let ctx = null, out = null, silent = false, waking = null;
  function sound(name) {
    const level = ctx.createGain();
    level.gain.value = Math.min(1.4, settings.recordVolume / .65);
    level.connect(out);
    DECK_SOUNDS[name](kitFor(ctx, level), ctx.currentTime + .005);
    setTimeout(() => level.disconnect(), 2000);
  }
  return {
    get on() { return settings.deckSounds; },
    set on(value) { save({ deckSounds: value }); },
    silence(value) { silent = value; if (out) out.gain.value = value ? 0 : 1; },
    /* Called from a press, the only time a browser lets sound begin. */
    wake: () => (waking = (async () => {
      try {
        if (!ctx) {
          ctx = new (window.AudioContext || window.webkitAudioContext)();
          out = ctx.createGain(); out.gain.value = silent ? 0 : 1; out.connect(ctx.destination);
        }
        await ctx.resume();
      } catch { /* no sound device: the room works without */ }
    })()),
    /* True if it sounded. Follows the record's volume, so the two stay in balance. */
    play(name) {
      if (!settings.deckSounds || silent || isMuted() || !settings.recordVolume || !ctx) return false;
      if (ctx.state === 'running') { sound(name); return true; }
      // The first press may still be waking the speakers. Late by a moment is fine; later is not.
      const asked = performance.now();
      waking.then(() => { if (ctx.state === 'running' && performance.now() - asked < 400) sound(name); });
      return true;
    },
  };
}
