import { MUSIC } from './catalogue.js?v=20261230-mood2';
import { settings, save } from './settings.js';

/* iOS ignores volume set by a page. Detect it, so the controls can say so. */
export const volumeIsAdjustable = (() => {
  const probe = new Audio();
  probe.volume = 0.5;
  return probe.volume === 0.5;
})();

function fader(audio, adjustable = volumeIsAdjustable) {
  let timer = 0;
  return (to, ms, done) => {
    clearInterval(timer);
    if (!adjustable || !ms) { audio.volume = to; done?.(); return; }
    const from = audio.volume, start = performance.now();
    timer = setInterval(() => {
      const t = Math.min(1, (performance.now() - start) / ms);
      audio.volume = from + (to - from) * t;
      if (t === 1) { clearInterval(timer); done?.(); }
    }, 30);
  };
}

/* Resolves once the song is moving. Safari can play on after a rewind and never settle
   its own promise, so the song's clock counts as well. */
function started(audio, stale) {
  const from = audio.currentTime;
  let timer;
  const moving = new Promise(done => {
    timer = setInterval(() => { if (stale() || (!audio.paused && !audio.seeking && audio.currentTime > from)) done(); }, 40);
  });
  return Promise.race([audio.play(), moving]).finally(() => clearInterval(timer));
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
  /* Browsers only let a page start sound from a press, and the needle lands seconds
     after one. So the song is started silently at the press and held at its place. */
  async function prime(from) {
    const mine = ++attempt;
    priming = true; held = from; hush(); onChange();
    try { await started(audio, () => mine !== attempt); } catch (error) {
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
        await started(audio, () => mine !== attempt);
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
      onChange();                            // the status may be the same, but it no longer runs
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
   Comes on softly with the room, makes way for a record and returns after it.
   It keeps still if it was turned off, if everything is muted, or in Quiet mode
   unless it is asked for there. Where the browser wants a press first, the page
   passes on the next one: see nudge(). */
const LEAVE = 2000, RETURN = 4000;            // gone by the time the needle is down
const CROSS = 3500;                           // from one atmosphere's piece to the next
export function createJazz(onChange) {
  // Two background-only channels let a new track load before the old one fades.
  const channels = Array.from({ length: 2 }, () => {
    const audio = new Audio();
    audio.preload = 'none';
    const level = volumeIsAdjustable ? audio : throughGain(audio);
    return { audio, level, fade: fader(level, true), track: -1 };
  });
  let current = channels[0];
  let active = false, held = false, asked = false, silent = false, blocked = false, pressed = false, here = false;
  let failed = 0, attempt = 0, status = 'off';   // off | loading | playing | error
  const set = next => { status = next; onChange(); };
  // Preserve the existing manual selection mode. A removed selection returns to auto.
  let home = 0;
  const valid = track => Number.isInteger(track) && !!MUSIC[track];
  if (!valid(settings.jazzPick)) save({ jazzPick: null });
  let selected = settings.jazzPick ?? home;
  const audible = deck => !deck.audio.paused && !deck.audio.ended;
  function stopDeck(deck, ms = 0) {
    deck.fade(0, ms, () => deck.audio.pause());
  }
  function stopBoth(ms = 0) { channels.forEach(deck => stopDeck(deck, ms)); }

  /* Brings what is heard in line with what is wanted. */
  function sync(ms = RETURN) {
    const want = here && settings.jazzOn && !held && status !== 'error' && (!settings.quiet || asked) && (!silent || active);
    if (want === active) { onChange(); return; }
    active = want;
    if (want) begin(ms);
    else { attempt++; stopBoth(ms); set('off'); }
  }
  async function begin(ms, reuseCurrent = false) {
    const mine = ++attempt, before = pressed, track = selected;
    // Preserve the loudest playing deck on quick repeat selections. Reuse a deck
    // with the requested track when possible, or the idle deck for a new source.
    const keep = channels.filter(audible).sort((a, b) => b.level.volume - a.level.volume)[0];
    const deck = reuseCurrent ? current : (channels.find(d => d.track === track) || (keep ? channels.find(d => d !== keep) : current));
    const old = channels.find(d => d !== deck);
    current = deck;
    // Cancel stale fades before they can pause a newly selected track.
    old.fade(old.level.volume, 0);
    if (deck.track !== track) {
      stopDeck(deck);
      deck.track = track;
      deck.audio.src = (MUSIC[track] ?? MUSIC[0]).url;
    }
    if (deck.audio.paused) deck.fade(0, 0);
    else deck.fade(deck.level.volume, 0);
    set('loading');
    try {
      const ready = deck.level.wake?.(pressed);        // still within the user gesture when present
      await Promise.all([started(deck.audio, () => mine !== attempt), ready]);
      if (mine !== attempt) return;
      if (deck.audio.paused) {
        // Some engines briefly permit muted autoplay and then revoke it.
        holdBack();
        return;
      }
      failed = 0;
      set('playing');
      deck.fade(settings.jazzVolume, ms);
      stopDeck(old, ms);
    } catch (error) {
      if (mine !== attempt) return;
      if (error.name !== 'NotAllowedError') { playbackError(); return; }
      holdBack();
      if (pressed && !before) { blocked = false; sync(); }
    }
  }
  function holdBack() {
    active = false; blocked = true; attempt++;
    stopBoth();
    set('off');
  }
  function next() {
    selected = (selected + 1) % MUSIC.length;
    // An ended track can reuse its activated audio element on stricter browsers.
    if (active) begin(1200, true);
    else onChange();
  }
  function playbackError() {
    if (!active) return;
    if (++failed < MUSIC.length) next();
    else { active = false; failed = 0; attempt++; stopBoth(); set('error'); }
  }
  for (const deck of channels) {
    const { audio } = deck;
    audio.addEventListener('pause', () => {
      if (deck !== current || !active || !audio.paused || audio.ended || status === 'loading') return;
      // Safari and Firefox may silently revoke a background autoplay attempt.
      if (!pressed) { holdBack(); return; }
      active = false; attempt++; stopBoth(); set('off');
    });
    audio.addEventListener('ended', () => { if (deck === current && active) next(); });
    audio.addEventListener('error', () => { if (deck === current && active) playbackError(); });
  }
  function turnTo(track, ms) {
    if (!valid(track)) return;
    if (selected === track) { onChange(); return; }
    selected = track;
    if (active) begin(ms);
    else { attempt++; onChange(); }
  }
  return {
    get audio() { return current.audio; },
    get level() { return current.level; },
    get decks() { return channels; },
    get track() { return selected; },
    get status() { return status; },
    get playing() { return active; },
    get held() { return held; },
    /* The browser is holding it back until the page is pressed. */
    get waiting() { return blocked && settings.jazzOn && !settings.quiet && !silent; },
    enter() { here = true; sync(2500); },
    nudge() {
      const first = !pressed;
      pressed = true;
      // Prime both gains during a gesture, so either deck can fade on the next switch.
      for (const deck of channels) deck.level.wake?.(true).catch(() => {});
      if (blocked) { blocked = false; sync(2500); }
      else if (first && active) current.audio.play().catch(() => {});
    },
    start() {
      save({ jazzOn: true }); here = true; held = blocked = false; asked = settings.quiet;
      if (status === 'error') status = 'off';
      if (silent) { active = true; begin(1200); } else sync(1200);
    },
    stop() { save({ jazzOn: false }); sync(600); },
    follow(track) { home = valid(track) ? track : 0; if (!valid(settings.jazzPick)) turnTo(home, CROSS); },
    choose(track) { if (track !== null && !valid(track)) return; save({ jazzPick: track }); turnTo(track ?? home, 1500); },
    setVolume(value) { save({ jazzVolume: value }); if (active) current.fade(value, 0); onChange(); },
    silence(value) {
      silent = value;
      for (const deck of channels) deck.audio.muted = value;
      sync();
    },
    quietChanged() { asked = false; sync(LEAVE); },
    recordStarted() { if (settings.whenRecordPlays !== 'keep') { held = true; sync(LEAVE); } },
    recordStopped() { if (held && settings.whenRecordPlays !== 'stop') { held = false; sync(); } },
  };
}
/* iPhones ignore a page's volume, so there the jazz goes through a gain of its own.
   Only the jazz: the record keeps playing plainly, even with the screen locked. */
let ctx = null;                              // one for every deck
function throughGain(audio) {
  let gain = null, value = 0;
  return {
    get volume() { return value; },
    set volume(v) { value = v; if (gain) gain.gain.value = v; },
    /* Before a press, a refusal shows as silence, so it is taken as one after a moment.
       After a press the sound will come, however long a busy phone takes. */
    async wake(pressed) {
      ctx ??= new (window.AudioContext || window.webkitAudioContext)();
      if (!gain) {
        gain = ctx.createGain(); gain.gain.value = value;
        ctx.createMediaElementSource(audio).connect(gain).connect(ctx.destination);
      }
      if (ctx.state === 'running') return;
      await (pressed ? ctx.resume() : Promise.race([ctx.resume(), new Promise(done => setTimeout(done, 400))]));
      if (ctx.state !== 'running') throw new DOMException('Waiting for a press', 'NotAllowedError');
    },
  };
}

