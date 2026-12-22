/* Room sound. Everything here is made in the browser as it plays: there are no
   recordings, so nothing to license or download, and it never loops. */
const between = (a, b) => a + Math.random() * (b - a);

function kit(ctx, out) {
  const noise = ctx.createBuffer(2, ctx.sampleRate * 5, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = noise.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const room = ctx.createBuffer(2, ctx.sampleRate * 1.6, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = room.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; }
  const echo = ctx.createConvolver(); echo.buffer = room;
  const wet = ctx.createGain(); wet.gain.value = .35;
  echo.connect(wet).connect(out);
  const sources = [];
  const gain = value => { const g = ctx.createGain(); g.gain.value = value; return g; };
  const filter = (type, frequency, Q = .7) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.Q.value = Q; return f; };
  const pan = value => { const p = ctx.createStereoPanner(); p.pan.value = value; return p; };
  const chain = (...nodes) => nodes.reduce((a, b) => a.connect(b));
  return {
    ctx, out, echo, sources, gain, filter, pan, chain,
    // A steady bed of filtered noise that slowly swells and settles.
    bed(level, swell, rate, ...filters) {
      const source = ctx.createBufferSource(); source.buffer = noise; source.loop = true;
      const g = gain(level), lfo = ctx.createOscillator(), depth = gain(level * swell);
      lfo.frequency.value = rate; lfo.connect(depth).connect(g.gain);
      chain(source, ...filters, g, out);
      source.start(0, Math.random() * 4); lfo.start();
      sources.push(source, lfo);
      return g;
    },
    // One short sound with its own envelope, gone when it ends.
    note(at, length, level, frequency, { to = frequency, side = 0, attack = .01, far = false, type = 'sine' } = {}) {
      const o = ctx.createOscillator(), g = gain(0), p = pan(side);
      o.type = type;
      o.frequency.setValueAtTime(frequency, at); o.frequency.exponentialRampToValueAtTime(to, at + length);
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(level, at + attack); g.gain.exponentialRampToValueAtTime(.00001, at + length);
      chain(o, g, p, out); if (far) p.connect(echo);
      o.start(at); o.stop(at + length + .02);
    },
    drop(at, level, frequency, side) {
      const s = ctx.createBufferSource(), g = gain(0), length = between(.008, .03); s.buffer = noise;
      g.gain.setValueAtTime(level, at); g.gain.exponentialRampToValueAtTime(.00001, at + length);
      chain(s, filter('bandpass', frequency, 3), g, pan(side), out);
      s.start(at, Math.random() * 4, length + .02);
    },
  };
}

/* Each scene starts its beds, then returns a function that fills in the small
   events between two moments. */
export const SOUNDS = {
  'rainy-night': { name: 'Rain on the window', build(k) {
    k.bed(.050, .25, .07, k.filter('highpass', 900), k.filter('lowpass', 7500));
    k.bed(.16, .3, .045, k.filter('lowpass', 420));
    let next = 0;
    return (from, to) => { for (next = Math.max(next, from); next < to; next += -Math.log(1 - Math.random()) * .045) k.drop(next, between(.02, .16) ** 1.3, between(1200, 5200), between(-.9, .7)); };
  } },
  'golden-hour': { name: 'Evening insects and a breeze', build(k) {
    k.bed(.075, .6, .06, k.filter('lowpass', 520), k.filter('highpass', 90));
    k.bed(.007, .7, .09, k.filter('bandpass', 2600, .5));
    const singers = [[4150, -.6, 0], [4480, .5, 0], [3890, .15, 0]];
    return (from, to) => {
      for (const s of singers) for (s[2] = Math.max(s[2], from + Math.random()); s[2] < to; s[2] += between(1.5, 4.2)) {
        const pulses = Math.round(between(9, 22)), level = between(.003, .009);
        for (let i = 0; i < pulses; i++) k.note(s[2] + i * .034, .026, level * Math.sin((i + 1) / (pulses + 1) * Math.PI), s[0], { side: s[1], attack: .008, far: true });
      }
    };
  } },
  'midnight-sessions': { name: 'A quiet bar, late', build(k) {
    k.bed(.20, .2, .05, k.filter('lowpass', 170));
    k.bed(.010, .4, .08, k.filter('bandpass', 900, .6));
    // Talk from another table: too far away to have words.
    const talkers = [[310, -.5], [430, .4], [250, .7]].map(([f, side]) => {
      const g = k.bed(0, 0, .1, k.filter('bandpass', f, 2.6), k.filter('lowpass', 900), k.pan(side));
      return { g, next: 0 };
    });
    let clink = 0;
    return (from, to) => {
      for (const t of talkers) for (t.next = Math.max(t.next, from + Math.random() * 2); t.next < to; t.next += between(1.2, 5)) {
        const syllables = Math.round(between(3, 11));
        for (let i = 0; i < syllables; i++) { t.g.gain.setTargetAtTime(between(.04, .11), t.next, .035); t.next += between(.07, .16); t.g.gain.setTargetAtTime(.004, t.next, .05); t.next += between(.03, .1); }
      }
      clink = clink || from + between(4, 9);
      for (; clink < to; clink += between(9, 24)) {
        const base = between(2100, 2900), side = between(-.7, .7), level = between(.004, .012);
        [[1, 1, .7], [1.52, .5, .5], [2.44, .3, .3]].forEach(([r, l, d]) => k.note(Math.max(clink, from), d, level * l, base * r, { side, attack: .002, far: true }));
      }
    };
  } },
  'slow-mornings': { name: 'Birds and a light breeze', build(k) {
    k.bed(.060, .5, .055, k.filter('lowpass', 600), k.filter('highpass', 120));
    k.bed(.005, .7, .1, k.filter('bandpass', 3200, .5));
    const birds = [
      { next: 0, side: -.6, gap: [2.5, 7], low: 2900, high: 4600, sing: .09 },
      { next: 0, side: .5, gap: [4, 11], low: 3600, high: 5600, sing: .055 },
      { next: 0, side: .1, gap: [7, 16], low: 1900, high: 2500, sing: .19 },
    ];
    return (from, to) => {
      for (const b of birds) for (b.next = Math.max(b.next, from + Math.random() * 3); b.next < to; b.next += between(...b.gap)) {
        const level = between(.004, .014), notes = Math.round(between(2, 6)), base = between(b.low, b.high);
        for (let i = 0; i < notes; i++) {
          const f = base * between(.9, 1.12);
          k.note(b.next, b.sing * between(.8, 1.3), level, f, { to: f * between(.78, 1.25), side: b.side, attack: .015, far: true });
          b.next += b.sing * between(1.3, 2.2);
        }
      }
    };
  } },
};

export function createAmbience({ scene, volume, onChange }) {
  let ctx = null, master = null, current = null, timer = 0, on = false, silent = false, aside = false;
  const level = () => (on && !silent && !aside ? volume : 0);
  const glide = (param, value, seconds) => {
    const t = ctx.currentTime;
    param.cancelScheduledValues(t);
    param.setValueAtTime(param.value, t);
    param.linearRampToValueAtTime(value, t + seconds);
  };
  function release(layer, seconds) {
    glide(layer.fader.gain, 0, seconds);
    setTimeout(() => { layer.tools.sources.forEach(s => s.stop()); layer.fader.disconnect(); }, seconds * 1000 + 200);
  }
  function enter(id, seconds) {
    const fader = ctx.createGain(); fader.gain.value = 0; fader.connect(master);
    const tools = kit(ctx, fader);
    current = { id, fader, tools, fill: SOUNDS[id].build(tools), until: ctx.currentTime + .05 };
    glide(fader.gain, 1, seconds);
    feed();
  }
  function feed() {
    if (!current) return;
    const to = ctx.currentTime + 2.2;
    if (to > current.until) { current.fill(Math.max(current.until, ctx.currentTime + .02), to); current.until = to; }
  }
  return {
    get playing() { return on; },
    get scene() { return scene; },
    get name() { return SOUNDS[scene].name; },
    get level() { return master ? master.gain.value : 0; },
    get volume() { return volume; },
    async start() {
      if (on) return;
      on = true; onChange();
      ctx ??= new (window.AudioContext || window.webkitAudioContext)();
      if (!master) { master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination); }
      await ctx.resume();
      if (!on) return;
      if (!current) enter(scene, .1);
      clearInterval(timer); timer = setInterval(feed, 500);
      glide(master.gain, level(), 1.6);
    },
    stop() {
      if (!on) return;
      on = false; onChange();
      if (!master) return;
      glide(master.gain, 0, 1.2);
      setTimeout(() => { if (on || !current) return; clearInterval(timer); release(current, .05); current = null; ctx.suspend(); }, 1400);
    },
    setScene(id) {
      if (!SOUNDS[id] || id === scene) return;
      scene = id;
      if (on && current) { release(current, 2.6); enter(id, 2.6); }
      onChange();
    },
    setVolume(value) { volume = value; if (master) glide(master.gain, level(), .08); },
    /* Spotify's music is not to be mixed with other sound. */
    giveWay(value) { if (aside === value) return; aside = value; if (master) glide(master.gain, level(), 1); },
    silence(value) { silent = value; if (master) glide(master.gain, level(), .4); },
  };
}

/* For checking a scene without a speaker: renders it to a buffer. */
export async function renderScene(id, seconds = 20) {
  const ctx = new OfflineAudioContext(2, 44100 * seconds, 44100);
  SOUNDS[id].build(kit(ctx, ctx.destination))(.05, seconds);
  return ctx.startRendering();
}
