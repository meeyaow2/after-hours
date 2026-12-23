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
   status: empty | missing | loading | ready | playing | paused | ended | error
   source: { kind, title, artist, url }. Without a url there is nothing to play. */
export function createRecordPlayer(onChange) {
  const audio = new Audio();
  audio.preload = 'metadata';
  const fade = fader(audio);
  let source = null, status = 'empty', muted = false, silent = false;
  let change = null;                         // swaps the source once the last song has faded
  const level = () => (muted ? 0 : settings.recordVolume);
  const set = next => { if (status !== next) { status = next; onChange(); } };

  audio.addEventListener('playing', () => { if (!change) set('playing'); });
  audio.addEventListener('waiting', () => { if (!change && status === 'playing') set('loading'); });
  audio.addEventListener('pause', () => { if (!change && !audio.ended && (status === 'playing' || status === 'loading')) set('paused'); });
  audio.addEventListener('ended', () => { if (!change) set('ended'); });
  audio.addEventListener('loadedmetadata', () => { if (status === 'loading') set(audio.paused ? 'ready' : 'loading'); onChange(); });
  audio.addEventListener('durationchange', onChange);
  audio.addEventListener('error', () => { if (!change && source && audio.getAttribute('src')) set('error'); });

  function rewind() { try { audio.currentTime = 0; } catch { /* not loaded yet */ } }
  return {
    audio,
    get source() { return source; },
    get status() { return status; },
    get muted() { return muted; },
    get position() { return change ? 0 : audio.currentTime || 0; },
    get duration() { return !change && Number.isFinite(audio.duration) ? audio.duration : 0; },
    /* fade: let the song that is playing die away first, as its record slows. */
    load(next, { fade: gently = false } = {}) {
      const sounding = change || !audio.paused;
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
    async play() {
      if (!source?.url) return false;
      change?.();
      if (status === 'error') audio.load();
      if (volumeIsAdjustable) audio.volume = 0;
      try {
        await audio.play();
        if (change) return false;          // swapped while it was starting; leave it to fade out
        fade(level(), 900);                // up with the needle
        return true;
      } catch (error) {
        if (error.name === 'NotAllowedError') set('ready');
        return false;
      }
    },
    pause() { audio.pause(); },
    stop() {
      if (!source?.url || change) return;
      audio.pause(); rewind();
      set(audio.readyState ? 'ready' : 'loading');
    },
    eject() {
      change = null;
      fade(audio.volume, 0);
      audio.pause(); source = null;
      audio.removeAttribute('src'); audio.load();
      set('empty');
    },
    seek(fraction) { if (this.duration) audio.currentTime = this.duration * fraction; },
    setVolume(value) { change?.(); save({ recordVolume: value }); muted = false; audio.muted = silent; fade(value, 0); onChange(); },
    silence(value) { silent = value; audio.muted = silent || muted; },
    toggleMute() { change?.(); muted = !muted; audio.muted = muted || silent; fade(level(), 0); onChange(); },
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
