import { RECORDS, JAZZ } from './catalogue.js';
import { settings, save } from './settings.js';
import { createRecordPlayer, createJazz, volumeIsAdjustable } from './playback.js';
import { createFlatRoom } from './flat.js';
import { loadCovers } from './covers.js';

const $ = id => document.getElementById(id);
const game = $('game');
const params = new URLSearchParams(location.search);
const WELCOME = $('marqueeText').textContent;

let room = null;                 // 3D scene or flat room; both share one interface
let view = 'shelves';            // shelves | deck
let loaded = -1;                 // record on, or on its way to, the platter
let minimised = false;
let wantsPlay = false;           // play was pressed before the record landed
let embed = null;

/* ---------- The shelves ---------- */
const buttons = RECORDS.map((record, i) => {
  const item = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'sleeve';
  button.dataset.record = i;
  button.style.setProperty('--art', record.color);
  button.style.setProperty('--ink', record.ink);
  button.innerHTML = '<span class="art"><span class="art-title" aria-hidden="true"></span><img alt="" crossorigin="anonymous" decoding="async" hidden></span><span class="caption"><strong></strong> <span></span></span>';
  button.querySelector('.art-title').textContent = record.song;
  button.querySelector('strong').textContent = record.song;
  button.querySelector('.caption > span').textContent = record.artist;
  button.setAttribute('aria-label', `${record.song} by ${record.artist}`);
  button.addEventListener('click', () => choose(i));
  button.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') { room?.setHover(i); marquee(i); } });
  button.addEventListener('pointerleave', () => { room?.setHover(-1); marquee(-1); });
  button.addEventListener('focus', () => { if (button.matches(':focus-visible')) { room?.setFocus(i); marquee(i); } });
  button.addEventListener('blur', () => { room?.setFocus(-1); marquee(-1); });
  item.append(button);
  $('records').append(item);
  return button;
});

/* Arrow keys follow the grid as it is laid out on screen. */
$('records').addEventListener('keydown', event => {
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
  const from = buttons.indexOf(document.activeElement);
  if (!step || from < 0) return;
  event.preventDefault();
  const columns = buttons.filter(b => Math.abs(b.getBoundingClientRect().top - buttons[0].getBoundingClientRect().top) < 8).length;
  buttons[(from + step[0] + step[1] * columns + buttons.length) % buttons.length].focus();
});

let greeted = false;
function marquee(i) {
  $('marqueeText').textContent = i >= 0 ? `${RECORDS[i].song}, ${RECORDS[i].artist}` : greeted ? '' : WELCOME;
}

function placeButtons() {
  if (room?.kind !== '3d') return;
  room.sleeveRects().forEach((r, i) => {
    const style = buttons[i].style;
    style.setProperty('--x', `${r.x}px`); style.setProperty('--y', `${r.y}px`);
    style.setProperty('--w', `${r.w}px`); style.setProperty('--h', `${r.h}px`);
  });
}

function setCover(i, url) {
  const img = buttons[i].querySelector('img');
  img.src = url;
  img.hidden = false;
  room?.setCover(i, url);
}

/* ---------- Taking and returning a record ---------- */
const player = createRecordPlayer(render);
const jazz = createJazz(renderJazz);

function choose(i) {
  if (!room) return;
  greeted = true;
  marquee(-1);
  openSound(false);
  if (loaded !== i) {
    if (!room.fetch(i)) return;             // two swaps are still in the air
    wantsPlay = false;
    jazz.recordStopped();
    loaded = i;
    clearEmbed();
    player.load(i);
    announce(`Taking ${RECORDS[i].song} from the shelf.`);
  }
  minimised = settings.quiet;                // quiet mode keeps the player tucked away
  goTo('deck');
}

function goTo(next, { focus = true } = {}) {
  if (view === next) return render();
  view = next;
  game.dataset.view = next;
  room.setView(next);
  render();
  if (!focus) return;
  if (next === 'deck') (minimised ? $('nowOpen') : $('song')).focus({ preventScroll: true });
  else buttons[Math.max(0, loaded)].focus({ preventScroll: true });
}

/* Leaving the turntable. If the record has not landed yet, it goes back in its
   sleeve; once it is on the platter it stays there and keeps playing. */
function leave() {
  if (view !== 'deck') return;
  const at = loaded;
  if (loaded >= 0 && !room.seated()) {
    room.putBack();
    player.eject();
    clearEmbed();
    loaded = -1;
    wantsPlay = false;
    announce('Record returned to the shelf.');
  }
  goTo('shelves', { focus: false });
  buttons[Math.max(0, at)].focus({ preventScroll: true });
}

function onSeated(i) {
  if (i !== loaded) return;
  if (wantsPlay) { wantsPlay = false; startRecord(); } else announce(`${RECORDS[i].song} is on the turntable.`);
  render();
}

/* ---------- Transport ---------- */
async function startRecord() {
  if (loaded < 0) return;
  if (!room.seated()) { wantsPlay = true; render(); return; }
  if (player.status === 'spotify') { showEmbed(); return; }
  if (player.status === 'playing') { player.pause(); announce('Paused.'); return; }
  if (await player.play()) { jazz.recordStarted(); announce(`Playing ${RECORDS[loaded].song} by ${RECORDS[loaded].artist}.`); }
}
function stopRecord() {
  wantsPlay = false;
  player.stop();
  clearEmbed();
  announce('Stopped. The needle is up.');
  render();
}
let wasSounding = false;
function followJazz() {
  const sounding = player.status === 'playing' || player.status === 'loading' || player.status === 'paused';
  if (wasSounding && !sounding) jazz.recordStopped();
  wasSounding = sounding;
}

/* Spotify's own player. The turntable cannot hear or control it, so it stays
   still and the page says why. */
function showEmbed() {
  if (embed) return;
  embed = document.createElement('iframe');
  embed.className = 'spotify';
  embed.title = `Spotify player for ${RECORDS[loaded].song}`;
  embed.src = `https://open.spotify.com/embed/${RECORDS[loaded].spotify}`;
  embed.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
  $('spotifyMount').replaceChildren(embed);
  render();
}
function clearEmbed() { embed = null; $('spotifyMount').replaceChildren(); }

/* ---------- Drawing the interface ---------- */
const clockTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const STATUS = {
  loading: 'Loading…', ready: 'Ready to play', playing: 'Playing', paused: 'Paused, needle lifted', ended: 'Side finished',
  error: 'The song stopped loading. Check your connection, then press play.',
  spotify: 'This song plays through Spotify. Use its player below; the turntable stays still.',
};
function render() {
  if (!room) return;
  const onDeck = view === 'deck', has = loaded >= 0, record = RECORDS[loaded];
  const status = player.status, active = status === 'playing';
  followJazz();
  room.setMotor(!has || !room.seated() ? 'stopped' : active ? 'playing' : status === 'paused' ? 'paused' : 'stopped');
  game.classList.toggle('is-playing', active);
  game.classList.toggle('playing-view', onDeck);

  $('player').hidden = !(onDeck && has && !minimised);
  $('now').hidden = !(has && (!onDeck || minimised));
  $('hint').hidden = has || onDeck;
  $('shelves').inert = onDeck;
  buttons.forEach((b, i) => { if (i === loaded) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  if (has) {
    $('song').textContent = $('nowSong').textContent = record.song;
    $('artist').textContent = record.artist;
    const text = !room.seated() ? (wantsPlay ? 'Plays as soon as it lands' : 'On its way to the turntable') : STATUS[status] || '';
    $('playerStatus').textContent = text;
    $('nowState').textContent = status === 'spotify' ? 'Spotify only' : status === 'error' ? 'Could not load' : text;
    $('nowOpen').setAttribute('aria-label', `Open the player for ${record.song}`);
    $('spotifyOpen').href = `https://open.spotify.com/${record.spotify}`;
    const viaSpotify = status === 'spotify';
    $('transport').hidden = $('recordLevel').hidden = viaSpotify;
    if (viaSpotify && onDeck && room.seated() && !embed) showEmbed();
    for (const id of ['start', 'nowStart']) {
      $(id).setAttribute('aria-label', active ? 'Pause' : 'Play');
      $(id).classList.toggle('is-on', active);
      $(id).hidden = viaSpotify;
    }
    $('nowStop').hidden = viaSpotify;
    $('localSeek').disabled = !player.duration;
  }
  $('masterVolume').value = player.muted ? 0 : Math.round(settings.recordVolume * 100);
  $('volumeValue').textContent = player.muted ? 'Muted' : `${$('masterVolume').value}%`;
  $('muteVolume').setAttribute('aria-pressed', String(player.muted));
  progress();
  reportInset();
}
function progress() {
  const { position, duration } = player;
  $('elapsed').textContent = clockTime(position);
  $('duration').textContent = clockTime(duration);
  if (document.activeElement !== $('localSeek') || !seeking) $('localSeek').value = duration ? Math.round(position / duration * 1000) : 0;
  $('localSeek').setAttribute('aria-valuetext', `${clockTime(position)} of ${clockTime(duration)}`);
}
let seeking = false;

/* Tell the scene how much room the player takes, so nothing sits behind it. */
function reportInset() {
  const box = $('player').getBoundingClientRect(), open = !$('player').hidden;
  const sheet = innerWidth < 700;
  room.setInset(!open ? { right: 0, bottom: view === 'deck' ? 70 : 0 }
    : sheet ? { right: 0, bottom: innerHeight - box.top } : { right: innerWidth - box.left, bottom: 0 });
}

function renderJazz() {
  const on = jazz.playing;
  $('jazzToggle').textContent = on ? 'Stop' : 'Play';
  $('jazzToggle').setAttribute('aria-pressed', String(on));
  $('jazzTrack').value = settings.jazzTrack;
  $('jazzVolume').value = Math.round(settings.jazzVolume * 100);
  $('jazzWhen').value = settings.whenRecordPlays;
  $('soundToggle').classList.toggle('is-on', on);
  $('jazzState').textContent = jazz.status === 'error' ? 'The jazz could not be reached. Try again in a moment.' : jazz.status === 'loading' ? 'Loading…' : '';
}

let announceTimer = 0;
function announce(text) { clearTimeout(announceTimer); announceTimer = setTimeout(() => { $('live').textContent = text; }, 60); }

function openSound(open) {
  const was = !$('soundPanel').hidden;
  $('soundPanel').hidden = !open;
  $('soundToggle').setAttribute('aria-expanded', String(open));
  if (was && !open && $('soundPanel').contains(document.activeElement)) $('soundToggle').focus();
}

/* ---------- Controls ---------- */
$('start').addEventListener('click', () => { room.press(player.status === 'playing' ? 'stop' : 'start'); startRecord(); });
$('nowStart').addEventListener('click', startRecord);
$('stop').addEventListener('click', () => { room.press('stop'); stopRecord(); });
$('nowStop').addEventListener('click', stopRecord);
$('back').addEventListener('click', leave);
$('nowOpen').addEventListener('click', () => { minimised = false; goTo('deck'); $('song').focus({ preventScroll: true }); });
$('minimise').addEventListener('click', () => { minimised = true; render(); $('nowOpen').focus(); });
$('localSeek').addEventListener('pointerdown', () => { seeking = true; });
addEventListener('pointerup', () => { seeking = false; });
$('localSeek').addEventListener('input', e => { player.seek(e.target.value / 1000); room.refresh(); });
$('masterVolume').addEventListener('input', e => player.setVolume(e.target.value / 100));
$('muteVolume').addEventListener('click', () => player.toggleMute());
player.audio.addEventListener('timeupdate', () => { if (room) progress(); });

JAZZ.forEach((t, i) => $('jazzTrack').add(new Option(`${t.name}, ${t.note}`, i)));
$('jazzToggle').addEventListener('click', () => (jazz.playing ? jazz.stop() : jazz.start()));
$('jazzTrack').addEventListener('change', e => jazz.choose(Number(e.target.value)));
$('jazzVolume').addEventListener('input', e => jazz.setVolume(e.target.value / 100));
$('jazzWhen').addEventListener('change', e => save({ whenRecordPlays: e.target.value }));
$('soundToggle').addEventListener('click', () => openSound($('soundPanel').hidden));
document.addEventListener('pointerdown', e => { if (!e.target.closest('#soundPanel,#soundToggle')) openSound(false); });
if (!volumeIsAdjustable) { $('recordLevel').classList.add('fixed-volume'); $('jazzLevel').hidden = true; $('volumeNote').hidden = false; }

function setQuiet(on) {
  save({ quiet: on });
  game.classList.toggle('quiet-active', on);
  $('quietSwitch').setAttribute('aria-pressed', String(on));
  if (view === 'deck') { minimised = on; render(); }
}
$('quietSwitch').addEventListener('click', () => setQuiet(!settings.quiet));

addEventListener('keydown', event => {
  if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
  if (event.key === 'Escape') { if (!$('soundPanel').hidden) openSound(false); else leave(); return; }
  if (event.key === ' ' && loaded >= 0 && !event.target.closest('button,a,input,select')) { event.preventDefault(); startRecord(); }
});

/* ---------- Opening the room ---------- */
async function open() {
  const shared = {
    host: game, before: $('marquee'), records: RECORDS,
    atmosphere: params.get('atmosphere') || settings.atmosphere,
    onSeated, onLeave: leave,
    onDeck: () => { if (loaded >= 0) goTo('deck'); },
    onControl: name => (name === 'stop' ? stopRecord() : startRecord()),
    onResize: () => { if (room) { placeButtons(); reportInset(); } },
    onLost: () => fallBack(shared),
    getProgress: () => (player.duration ? player.position / player.duration : 0),
  };
  setQuiet(settings.quiet);
  if (params.get('view') !== 'flat') {
    try {
      const { createScene } = await import('./scene/index.js');
      await Promise.all(['500 58px "Cormorant Garamond"', '500 24px "DM Sans"'].map(f => document.fonts.load(f)));
      room = await createScene(shared);
      document.documentElement.classList.add('three-ready');
    } catch (error) {
      console.info('After Hours is using its flat room:', error.message);
      document.getElementById('world3d')?.remove();
    }
  }
  room ??= createFlatRoom(shared);
  placeButtons();
  marquee(-1);
  render();
  renderJazz();
  window.afterHours = { room, player, jazz, get loaded() { return loaded; } };
  game.classList.add('scene-settled');
  setTimeout(() => $('startupVeil').remove(), 900);
  loadCovers(RECORDS, setCover);
}

/* The graphics context can be lost mid-visit. Carry on in the flat room with
   the same record on the platter and the music still playing. */
function fallBack(shared) {
  document.documentElement.classList.remove('three-ready');
  document.getElementById('world3d')?.remove();
  room = createFlatRoom(shared);
  if (loaded >= 0) room.fetch(loaded, { instant: true });
  room.setView(view);
  window.afterHours.room = room;
  render();
}
open();
