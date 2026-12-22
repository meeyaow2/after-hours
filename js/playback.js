import { RECORDS, JAZZ } from './catalogue.js';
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
   status: empty | loading | ready | playing | paused | ended | spotify | error */
export function createRecordPlayer(onChange) {
  const audio = new Audio();
  audio.preload = 'metadata';
  const fade = fader(audio);
  let index = -1, status = 'empty', muted = false;
  const level = () => (muted ? 0 : settings.recordVolume);
  const set = next => { if (status !== next) { status = next; onChange(); } };

  audio.addEventListener('playing', () => set('playing'));
  audio.addEventListener('waiting', () => { if (status === 'playing') set('loading'); });
  audio.addEventListener('pause', () => { if (!audio.ended && (status === 'playing' || status === 'loading')) set('paused'); });
  audio.addEventListener('ended', () => set('ended'));
  audio.addEventListener('loadedmetadata', () => { if (status === 'loading') set(audio.paused ? 'ready' : 'loading'); onChange(); });
  audio.addEventListener('durationchange', onChange);
  audio.addEventListener('error', () => { if (index >= 0 && audio.getAttribute('src')) set(audio.error?.code === 4 ? 'spotify' : 'error'); });

  function rewind() { try { audio.currentTime = 0; } catch { /* not loaded yet */ } }
  return {
    audio,
    get index() { return index; },
    get status() { return status; },
    get muted() { return muted; },
    get position() { return audio.currentTime || 0; },
    get duration() { return Number.isFinite(audio.duration) ? audio.duration : 0; },
    load(next) {
      audio.pause();
      index = next;
      const file = RECORDS[next].audio;
      if (!file) { audio.removeAttribute('src'); audio.load(); status = 'spotify'; onChange(); return; }
      audio.src = file;
      audio.load();
      status = 'loading';
      onChange();
    },
    async play() {
      if (index < 0 || status === 'spotify') return false;
      if (status === 'error') audio.load();
      if (volumeIsAdjustable) audio.volume = 0;
      try {
        await audio.play();
        fade(level(), 900);                // up with the needle
        return true;
      } catch (error) {
        if (error.name === 'NotAllowedError') set('ready');
        return false;
      }
    },
    pause() { audio.pause(); },
    stop() {
      if (index < 0 || status === 'spotify') return;
      audio.pause(); rewind();
      set(audio.readyState ? 'ready' : 'loading');
    },
    eject() {
      audio.pause(); index = -1;
      audio.removeAttribute('src'); audio.load();
      set('empty');
    },
    seek(fraction) { if (this.duration) audio.currentTime = this.duration * fraction; },
    setVolume(value) { save({ recordVolume: value }); muted = false; audio.muted = false; fade(value, 0); onChange(); },
    toggleMute() { muted = !muted; audio.muted = muted; fade(level(), 0); onChange(); },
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

  function source() { audio.src = JAZZ[settings.jazzTrack].url; }
  async function start(ms = 1200) {
    wanted = true; heldByRecord = false;
    if (!audio.getAttribute('src')) source();
    if (volumeIsAdjustable) audio.volume = 0;
    set('loading');
    try { await audio.play(); fade(settings.jazzVolume, ms); } catch (error) {
      if (error.name === 'NotAllowedError') { wanted = false; set('off'); }
    }
  }
  function next() { save({ jazzTrack: (settings.jazzTrack + 1) % JAZZ.length }); source(); start(0); }

  audio.addEventListener('playing', () => { failed = 0; set('playing'); });
  audio.addEventListener('pause', () => { if (!audio.ended && status !== 'error') set('off'); });
  audio.addEventListener('ended', next);
  audio.addEventListener('error', () => {
    if (!wanted) return;
    if (++failed < JAZZ.length) next(); else { wanted = false; failed = 0; set('error'); }
  });
  return {
    audio,
    get status() { return status; },
    get playing() { return status === 'playing' || status === 'loading'; },
    start,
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
