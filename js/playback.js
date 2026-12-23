import { MUSIC } from './catalogue.js';
import { settings, save } from './settings.js';

/* iOS ignores volume set by a page. Detect it, so the controls can say so. */
export const volumeIsAdjustable = (() => {
  const probe = new Audio();
  probe.volume = 0.5;
  return probe.volume === 0.5;
})();

function fader(audio) {
  let timer = 0;
  return (to, ms, done) => {
    clearInterval(timer);
    if (!volumeIsAdjustable || !ms) { audio.volume = to; done?.(); return; }
    const from = audio.volume, start = performance.now();
    timer = setInterval(() => {
      const t = Math.min(1, (performance.now() - start) / ms);
      audio.volume = from + (to - from) * t;
      if (t === 1) { clearInterval(timer); done?.(); }
    }, 30);
  };
}

/* ---------- The record on the platter ----------
   status: empty | missing | loading | ready | starting | playing | paused | ended | error
   starting: play was pressed, or the song was moved, and the needle is on its way.
   The room calls begin() as the needle touches the record, and only then is there music.
   source: { kind, title, artist, url }. Without a url there is nothing to play. */
export function createRecordPlayer(onChange) {
  const audio = new Audio();
  audio.preload = 'auto';
  const fade = fader(audio);
  let source = null, status = 'empty', muted = false, silent = false;
  let change = null;                         // swaps the source once the last song has faded
  let begun = false;                         // the needle is in the groove
  let priming = false, primed = false, held = 0, stuckAt = 0, attempt = 0;
  const level = () => (muted ? 0 : settings.recordVolume);
  const set = next => { if (status !== next) { status = next; onChange(); } };
  const hush = () => { audio.muted = muted || silent || priming; };
  const rewind = (to = 0) => { try { audio.currentTime = to; } catch { /* not loaded yet */ } };

  audio.addEventListener('playing', () => { if (!change && begun) set('playing'); });
  audio.addEventListener('waiting', () => { if (!change && status === 'playing') { stuckAt = audio.currentTime; set('loading'); } });
  // Safari can leave out 'playing' after a hold. A song that is moving is playing.
  audio.addEventListener('timeupdate', () => { if (!change && begun && !audio.paused && audio.currentTime > stuckAt) set('playing'); });
  // Events can arrive late, so each is checked against what the song is doing now.
  audio.addEventListener('pause', () => { if (!change && begun && audio.paused && !audio.ended && (status === 'playing' || status === 'loading')) { begun = false; set('paused'); } });
  audio.addEventListener('ended', () => { if (!change && begun && audio.ended) { begun = false; set('ended'); } });
  audio.addEventListener('loadedmetadata', () => { if (status === 'loading' && !begun && !priming) set('ready'); onChange(); });
  audio.addEventListener('durationchange', onChange);
  audio.addEventListener('error', () => { if (!change && source && audio.getAttribute('src')) { cancel(); set('error'); } });

  /* Whatever was about to happen no longer will. */
  function cancel() {
    attempt++;
    begun = false;
    if (priming) { priming = false; audio.pause(); hush(); }
  }
  /* Resolves once the song is moving. Safari can play on after a rewind and never settle
     its own promise, so the song's clock counts as well. */
  function started() {
    const mine = attempt, from = audio.currentTime;
    let timer;
    const moving = new Promise(done => {
      timer = setInterval(() => { if (mine !== attempt || (!audio.paused && !audio.seeking && audio.currentTime > from)) done(); }, 40);
    });
    return Promise.race([audio.play(), moving]).finally(() => clearInterval(timer));
  }
  /* Browsers only let a page start sound from a press, and the needle lands seconds
     after one. So the song is started silently at the press and held at its place. */
  async function prime(from) {
    const mine = ++attempt;
    priming = true; held = from; hush(); onChange();
    try { await started(); } catch (error) {
      if (mine === attempt) { priming = false; hush(); if (error.name === 'NotAllowedError') set('ready'); }
      return false;
    }
    if (mine !== attempt) return false;
    audio.pause(); rewind(from);
    priming = false; primed = true; hush();
    return true;
  }
  return {
    audio,
    get source() { return source; },
    get status() { return status; },
    get muted() { return muted; },
    /* Playing, or on the way to it: the next press of play means pause. */
    get running() { return status === 'playing' || status === 'starting' || priming || begun; },
    get buffering() { return status === 'loading' && begun; },
    get position() { return change ? 0 : priming ? held : audio.currentTime || 0; },
    get duration() { return !change && Number.isFinite(audio.duration) ? audio.duration : 0; },
    /* fade: let the song that is playing die away first, as its record slows. */
    load(next, { fade: gently = false } = {}) {
      const sounding = change || (!audio.paused && !priming);
      cancel();
      source = next;
      status = next.url ? 'loading' : 'missing';
      change = () => {
        change = null;
        audio.pause();
        if (next.url) audio.src = next.url; else audio.removeAttribute('src');
        audio.load();
        onChange();
      };
      if (gently && sounding) { fade(0, 700, () => change?.()); onChange(); } else change();
    },
    /* Resolves to true once the song is ready and waiting for the needle. */
    async play() {
      if (!source?.url) return false;
      change?.();
      const from = status === 'ended' ? 0 : audio.currentTime || 0;
      if (status === 'error') { status = 'loading'; audio.load(); onChange(); }
      if (status === 'ended') rewind();
      if ((!primed || audio.readyState < 3) && !await prime(from)) return false;
      set('starting');
      return true;
    },
    /* The needle has touched the record. */
    async begin() {
      if (status !== 'starting' || begun) return;
      begun = true; stuckAt = audio.currentTime;
      const mine = attempt;
      if (volumeIsAdjustable) audio.volume = 0;
      try {
        await started();
        if (change || mine !== attempt) return;   // swapped or stopped while it was starting
        fade(level(), 120);                  // just long enough not to click
      } catch (error) {
        if (mine !== attempt) return;
        begun = false;
        if (error.name === 'NotAllowedError') set('ready');
      }
    },
    pause() {
      if (!this.running) return;
      const partWay = begun || audio.currentTime > 0;
      cancel(); audio.pause();
      set(partWay ? 'paused' : 'ready');
    },
    stop() {
      if (!source?.url || change) return;
      cancel(); audio.pause(); rewind();
      set(audio.readyState ? 'ready' : 'loading');
    },
    eject() {
      cancel();
      change = null;
      fade(audio.volume, 0);
      audio.pause(); source = null;
      audio.removeAttribute('src'); audio.load();
      set('empty');
    },
    /* While it plays, the needle has to lift and come down again in the new place. */
    seek(fraction) {
      if (!this.duration || priming) return;
      const on = this.running;
      cancel(); audio.pause();
      rewind(this.duration * Math.min(fraction, .9995));
      if (on) status = 'starting'; else if (status === 'ended') status = 'paused';
      onChange();
    },
    setVolume(value) { change?.(); save({ recordVolume: value }); muted = false; hush(); fade(value, 0); onChange(); },
    silence(value) { silent = value; hush(); },
    toggleMute() { change?.(); muted = !muted; hush(); fade(level(), 0); onChange(); },
  };
}

/* ---------- Background jazz ----------
   Independent of the record. Starts only when asked. */
export function createJazz(onChange) {
  const audio = new Audio();
  audio.preload = 'none';
  const fade = fader(audio);
  let wanted = false, failed = 0, heldByRecord = false, status = 'off';   // off | loading | playing | error
  const set = next => { status = next; onChange(); };

  function source() { audio.src = (MUSIC[settings.jazzTrack] ?? MUSIC[0]).url; }
  async function start(ms = 1200) {
    wanted = true; heldByRecord = false;
    if (!audio.getAttribute('src')) source();
    if (volumeIsAdjustable) audio.volume = 0;
    set('loading');
    try { await audio.play(); fade(settings.jazzVolume, ms); } catch (error) {
      if (error.name === 'NotAllowedError') { wanted = false; set('off'); }
    }
  }
  function next() { save({ jazzTrack: (settings.jazzTrack + 1) % MUSIC.length }); source(); start(0); }

  audio.addEventListener('playing', () => { failed = 0; set('playing'); });
  audio.addEventListener('pause', () => { if (!audio.ended && status !== 'error') set('off'); });
  audio.addEventListener('ended', next);
  audio.addEventListener('error', () => {
    if (!wanted) return;
    if (++failed < MUSIC.length) next(); else { wanted = false; failed = 0; set('error'); }
  });
  return {
    audio,
    get status() { return status; },
    get playing() { return status === 'playing' || status === 'loading'; },
    start,
    silence(value) { audio.muted = value; },
    stop() { wanted = heldByRecord = false; audio.pause(); set('off'); },
    choose(track) { save({ jazzTrack: track }); const on = this.playing; source(); if (on) start(300); else onChange(); },
    setVolume(value) { save({ jazzVolume: value }); if (this.playing) fade(value, 0); onChange(); },
    recordStarted() {
      if (!this.playing || settings.whenRecordPlays === 'keep') return;
      wanted = false;
      heldByRecord = settings.whenRecordPlays === 'pause';
      fade(0, heldByRecord ? 250 : 3500, () => audio.pause());
    },
    recordStopped() { if (heldByRecord) start(1500); },
  };
}
