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
  let index = -1, status = 'empty', muted = false, silent = false;
  let viaSpotify = false, remote = null, heard = { position: 0, duration: 0 };
  const level = () => (muted ? 0 : settings.recordVolume);
  const set = next => { if (status !== next) { status = next; onChange(); } };

  audio.addEventListener('playing', () => set('playing'));
  audio.addEventListener('waiting', () => { if (status === 'playing') set('loading'); });
  audio.addEventListener('pause', () => { if (!audio.ended && (status === 'playing' || status === 'loading')) set('paused'); });
  audio.addEventListener('ended', () => set('ended'));
  audio.addEventListener('loadedmetadata', () => { if (status === 'loading') set(audio.paused ? 'ready' : 'loading'); onChange(); });
  audio.addEventListener('durationchange', onChange);
  audio.addEventListener('error', () => { if (index >= 0 && audio.getAttribute('src')) { viaSpotify = audio.error?.code === 4; set(viaSpotify ? 'spotify' : 'error'); } });

  function rewind() { try { audio.currentTime = 0; } catch { /* not loaded yet */ } }
  return {
    audio,
    get index() { return index; },
    get status() { return status; },
    get muted() { return muted; },
    get viaSpotify() { return viaSpotify; },
    get remote() { return !!remote; },
    get position() { return viaSpotify ? heard.position : audio.currentTime || 0; },
    get duration() { return viaSpotify ? heard.duration : Number.isFinite(audio.duration) ? audio.duration : 0; },
    /* Spotify's player, once it is ready, and what it says it is doing. */
    connect(controls) { remote = controls; onChange(); },
    report(news) {
      if (!viaSpotify) return;
      heard = news;
      const next = news.playing ? 'playing' : news.position > 0 && status !== 'spotify' ? 'paused' : status === 'playing' ? 'paused' : status;
      if (next === status) onChange(true); else set(next);
    },
    load(next) {
      audio.pause();
      index = next;
      remote = null; heard = { position: 0, duration: 0 };
      const file = RECORDS[next].audio;
      viaSpotify = !file;
      if (!file) { audio.removeAttribute('src'); audio.load(); status = 'spotify'; onChange(); return; }
      audio.src = file;
      audio.load();
      status = 'loading';
      onChange();
    },
    async play() {
      if (remote) { remote.play(); return false; }   // counts as playing once Spotify confirms it
      if (index < 0 || viaSpotify) return false;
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
    pause() { if (remote) remote.pause(); else audio.pause(); },
    stop() {
      if (remote) { remote.pause(); remote.seek(0); heard = { ...heard, position: 0 }; set('spotify'); return; }
      if (index < 0 || viaSpotify) return;
      audio.pause(); rewind();
      set(audio.readyState ? 'ready' : 'loading');
    },
    eject() {
      audio.pause(); index = -1; remote = null; viaSpotify = false;
      audio.removeAttribute('src'); audio.load();
      set('empty');
    },
    seek(fraction) { if (!this.duration) return; if (remote) remote.seek(this.duration * fraction); else audio.currentTime = this.duration * fraction; },
    setVolume(value) { save({ recordVolume: value }); muted = false; audio.muted = silent; fade(value, 0); onChange(); },
    /* Spotify can't be muted from here, so it pauses. */
    silence(value) { silent = value; audio.muted = silent || muted; if (value && remote && status === 'playing') remote.pause(); },
    toggleMute() { muted = !muted; audio.muted = muted || silent; fade(level(), 0); onChange(); },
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
    silence(value) { audio.muted = value; },
    stop() { wanted = heldByRecord = false; audio.pause(); set('off'); },
    choose(track) { save({ jazzTrack: track }); const on = this.playing; source(); if (on) start(300); else onChange(); },
    setVolume(value) { save({ jazzVolume: value }); if (this.playing) fade(value, 0); onChange(); },
    /* Spotify's music is not to be mixed with other sound, whatever the setting. */
    recordStarted({ mustYield = false } = {}) {
      if (!this.playing || (settings.whenRecordPlays === 'keep' && !mustYield)) return;
      wanted = false;
      heldByRecord = mustYield || settings.whenRecordPlays === 'pause';
      fade(0, heldByRecord ? 250 : 3500, () => audio.pause());
    },
    recordStopped() { if (heldByRecord) start(1500); },
  };
}
