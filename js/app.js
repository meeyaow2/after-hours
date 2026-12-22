import { RECORDS, MUSIC, recordId, recordFor } from './catalogue.js';
import { settings, save } from './settings.js';
import { createRecordPlayer, createJazz, volumeIsAdjustable } from './playback.js';
import { createFlatRoom } from './flat.js';
import { stillFits, sleeveSpots } from './still.js';
import { loadCovers } from './covers.js';
import { createAmbience } from './ambience.js';
import { createLibrary } from './library.js';
import { ATMOSPHERES, DEFAULT_ATMOSPHERE } from './scene/atmospheres.js';

const $ = id => document.getElementById(id);
const game = $('game');
const params = new URLSearchParams(location.search);
const WELCOME = $('marqueeText').textContent;

let room = null;                 // 3D scene or flat room; both share one interface
let view = 'shelves';            // shelves | deck
let loaded = -1;                 // record on, or on its way to, the platter
let minimised = false;
let wantsPlay = false;           // play was pressed before the record landed
let atmosphere = [params.get('atmosphere'), settings.atmosphere, DEFAULT_ATMOSPHERE].find(id => Object.hasOwn(ATMOSPHERES, id));
const lampIsOn = () => settings.lamps[atmosphere] ?? ATMOSPHERES[atmosphere].lit;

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
  $('marqueeText').textContent = typeof i === 'string' ? i : i >= 0 ? `${RECORDS[i].song}, ${RECORDS[i].artist}` : greeted ? '' : WELCOME;
}

const waiting = () => document.documentElement.classList.contains('waiting');
function placeButtons() {
  if (room?.kind !== '3d' && !waiting()) return;
  (waiting() ? sleeveSpots(innerWidth, innerHeight) : room.sleeveRects()).forEach((r, i) => {
    const style = buttons[i].style;
    style.setProperty('--x', `${r.x}px`); style.setProperty('--y', `${r.y}px`);
    style.setProperty('--w', `${r.w}px`); style.setProperty('--h', `${r.h}px`);
  });
}

/* The lamp, speakers and cup are buttons too, laid over the objects. */
const lampWords = () => `Switch the lamp ${lampIsOn() ? 'off' : 'on'}`;
const PROPS = {
  lamp: { label: lampWords, press: () => setLamp(!lampIsOn()) },
  left: { label: () => 'Speakers', press: () => openSound(true, true) },
  right: { label: () => 'Speakers', press: () => openSound(true, true), spare: true },
  cup: { label: () => 'Refill the cup', press: () => { room.warmCup(); announce('A fresh cup, still steaming.'); } },
};
for (const [name, prop] of Object.entries(PROPS)) {
  const b = prop.button = document.createElement('button');
  b.type = 'button'; b.className = 'prop'; b.dataset.prop = name;
  if (prop.spare) b.tabIndex = -1;            // the other speaker does the same thing
  const name_ = () => { if (room?.kind === '3d') marquee(prop.label()); };
  b.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') name_(); });
  b.addEventListener('focus', () => { if (b.matches(':focus-visible')) name_(); });
  for (const t of ['pointerleave', 'blur']) b.addEventListener(t, () => marquee(-1));
  b.addEventListener('click', () => { prop.press(); b.setAttribute('aria-label', prop.label()); if (b.matches(':hover,:focus-visible')) name_(); });
  $('props').append(b);
}
function placeProps() {
  const rects = room?.kind === '3d' ? room.propRects() : {};
  for (const [name, { button, label }] of Object.entries(PROPS)) {
    const r = rects[name];
    button.hidden = !r;
    button.setAttribute('aria-label', label());
    if (r) Object.assign(button.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
  }
}

const shown = [];                 // artwork that has loaded, by record
function setCover(i, url) {
  shown[i] = url;
  const img = buttons[i].querySelector('img');
  img.src = url;
  img.hidden = false;
  room?.setCover(i, url);
}

/* ---------- Taking and returning a record ---------- */
const player = createRecordPlayer(progressOnly => (progressOnly === true ? progress() : render()));
const jazz = createJazz(renderSound);
const library = createLibrary();
const ambience = createAmbience({ scene: atmosphere, volume: settings.roomVolume, onChange: renderSound });

/* Every record plays its own song and nothing else: the visitor's own copy or,
   while the site runs on your computer, the file in assets/audio. Without either
   it stays silent. ?songs=off shows what the public would get. */
const ON_THIS_COMPUTER = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && params.get('songs') !== 'off';
function sourceFor(i) {
  const { song, artist, file } = RECORDS[i], copy = library.get(recordId(RECORDS[i]));
  if (copy) return { kind: 'own', title: song, artist, file: copy.name, url: copy.url };
  if (ON_THIS_COMPUTER) return { kind: 'project', title: song, artist, file, url: `assets/audio/${encodeURIComponent(file)}` };
  return { kind: 'none', title: song, artist };
}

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
    player.load(sourceFor(i));
    $('copyNote').textContent = '';
    announce(`Taking the ${RECORDS[i].song} sleeve from the shelf.`);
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
    loaded = -1;
    wantsPlay = false;
    player.eject();
    announce('Record returned to the shelf.');
  }
  goTo('shelves', { focus: false });
  buttons[Math.max(0, at)].focus({ preventScroll: true });
}

function onSeated(i) {
  if (i !== loaded) return;
  const { title, artist, url } = player.source;
  if (wantsPlay) { wantsPlay = false; startRecord(); } else announce(`On the turntable: ${title} by ${artist}.${url ? '' : ' It needs your own copy to play.'}`);
  render();
}

/* ---------- Transport ---------- */
async function startRecord() {
  if (loaded < 0) return;
  if (!room.seated()) { wantsPlay = true; render(); return; }
  if (!player.source.url) {                  // nothing to play, so offer the way to add it
    minimised = false;
    if (view !== 'deck') goTo('deck', { focus: false }); else render();
    $('addCopy').focus({ preventScroll: true });
    announce(`${player.source.title} needs your own copy to play.`);
    return;
  }
  if (player.status === 'playing') { player.pause(); announce('Paused.'); return; }
  if (await player.play()) { jazz.recordStarted(); announce(`Playing ${player.source.title} by ${player.source.artist}.`); }
}
function stopRecord() {
  wantsPlay = false;
  player.stop();
  announce('Stopped. The needle is up.');
  render();
}
let wasSounding = false;
function followJazz() {
  const sounding = ['playing', 'loading', 'paused'].includes(player.status);
  if (wasSounding && !sounding) jazz.recordStopped();
  wasSounding = sounding;
}

/* ---------- The visitor's own copies ---------- */
async function addCopy(file) {
  const i = loaded, { song } = RECORDS[i], tell = text => { if (loaded === i) $('copyNote').textContent = text; };
  tell('Opening your file…');
  const result = await library.add(recordId(RECORDS[i]), file);
  if (result === 'unplayable') { tell(`This browser can't play ${file.name}. Try an MP3, M4A or WAV file.`); return; }
  tell(result === 'kept' ? 'Added. It stays on this device.' : 'Added for this visit. This browser won\'t store it for next time.');
  announce(`Your copy of ${song} is ready to play.`);
  copiesChanged(i);
}
async function removeCopy() {
  const i = loaded;
  await library.remove(recordId(RECORDS[i]));
  if (loaded === i) $('copyNote').textContent = 'Removed from this browser. Your original file is untouched.';
  copiesChanged(i);
}
/* One file goes on the record in hand. Several are matched to records by name. */
async function addCopies(files) {
  if (files.length === 1) return addCopy(files[0]);
  const tell = text => { $('copyNote').textContent = text; };
  tell(`Opening ${files.length} files…`);
  const left = [], added = new Set();
  let visit = false;
  for (const file of files) {
    const i = recordFor(file.name), result = i < 0 ? 'unknown' : await library.add(recordId(RECORDS[i]), file);
    if (result === 'unknown' || result === 'unplayable') left.push(file.name); else added.add(i);
    visit ||= result === 'visit';
  }
  const names = left.length > 3 ? `${left.slice(0, 3).join(', ')} and ${left.length - 3} more` : left.join(', ');
  tell([
    added.size && `${added.size} of ${RECORDS.length} records added. ${visit ? 'This browser keeps them for this visit only.' : 'They stay on this device.'}`,
    left.length && `Not added: ${names}. Take the record first, then add its file alone.`,
  ].filter(Boolean).join(' '));
  if (added.has(loaded)) copiesChanged(loaded);
}
function copiesChanged(i) {
  if (loaded === i) { wantsPlay = false; player.load(sourceFor(i)); jazz.recordStopped(); }
  render();
}

/* ---------- Drawing the interface ---------- */
const clockTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const STATUS = {
  loading: 'Loading…', ready: 'Ready to play', playing: 'Playing', paused: 'Paused, needle lifted', ended: 'Side finished',
  error: 'The music stopped loading. Check your connection, then press play.', missing: 'Needs your own copy to play',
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
    const { title, artist, kind, file } = player.source;
    $('song').textContent = $('nowSong').textContent = title;
    $('artist').textContent = artist;
    const text = !room.seated() ? (wantsPlay ? 'Plays as soon as it lands' : 'On its way to the turntable')
      : status === 'error' && kind === 'own' ? 'This file could not be played.' : STATUS[status] || '';
    $('playerStatus').textContent = text;
    $('nowState').textContent = status === 'error' ? 'Could not load' : text;
    $('kind').textContent = record.album === title ? '' : `From ${record.album}`;
    $('sleeveText').textContent = {
      own: `Playing from your file, ${file}.`,
      project: 'Playing the project\'s file, on this computer only.',
      none: 'Add your own copy, or choose files for several records at once. They stay on this device.',
    }[kind];
    $('addCopy').textContent = kind === 'own' ? 'Change file' : 'Add your own copy';
    $('removeCopy').hidden = kind !== 'own';
    $('listen').href = `https://open.spotify.com/${record.spotify}`;
    $('listen').setAttribute('aria-label', `Listen on Spotify: ${record.song}, opens in a new tab`);
    $('nowOpen').setAttribute('aria-label', `Open the player for ${title}`);
    for (const id of ['start', 'nowStart']) {
      $(id).setAttribute('aria-label', active ? 'Pause' : 'Play');
      $(id).classList.toggle('is-on', active);
    }
    $('localSeek').disabled = !player.duration;
  }
  $('props').inert = onDeck;
  $('mixRecordLevel').hidden = !volumeIsAdjustable;
  $('recordState').textContent = !has ? 'Nothing on the turntable yet.' : `${player.source.title}, ${player.source.artist}`;
  $('masterVolume').value = $('mixRecord').value = player.muted ? 0 : Math.round(settings.recordVolume * 100);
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

function renderSound() {
  const on = jazz.playing;
  $('jazzToggle').textContent = on ? 'Stop' : 'Play';
  $('jazzToggle').setAttribute('aria-pressed', String(on));
  $('jazzTrack').value = settings.jazzTrack;
  $('jazzVolume').value = Math.round(settings.jazzVolume * 100);
  $('jazzWhen').value = settings.whenRecordPlays;
  $('jazzToggle').setAttribute('aria-label', `${on ? 'Stop' : 'Play'} background jazz`);
  $('ambienceToggle').textContent = ambience.playing ? 'Stop' : 'Play';
  $('ambienceToggle').setAttribute('aria-pressed', String(ambience.playing));
  $('ambienceToggle').setAttribute('aria-label', `${ambience.playing ? 'Stop' : 'Play'} room sound`);
  $('ambienceName').textContent = ambience.name;
  $('ambienceVolume').value = Math.round(settings.roomVolume * 100);
  $('soundToggle').classList.toggle('is-on', on || ambience.playing);
  $('jazzState').textContent = jazz.status === 'error' ? 'The jazz could not be reached. Try again in a moment.' : jazz.status === 'loading' ? 'Loading…' : '';
}

let announceTimer = 0;
function announce(text) { clearTimeout(announceTimer); announceTimer = setTimeout(() => { $('live').textContent = text; }, 60); }

function openSound(open, focus = false) {
  if (open) openRoom(false);
  const was = !$('soundPanel').hidden;
  $('soundPanel').hidden = !open;
  $('soundToggle').setAttribute('aria-expanded', String(open));
  if (was && !open && $('soundPanel').contains(document.activeElement)) $('soundToggle').focus();
  if (open && focus) $('soundTitle').focus({ preventScroll: true });
}

/* ---------- Atmosphere ---------- */
function openRoom(open) {
  const was = !$('roomPanel').hidden;
  if (open) openSound(false);
  $('roomPanel').hidden = !open;
  $('roomToggle').setAttribute('aria-expanded', String(open));
  if (open) $('roomPanel').querySelector('input:checked').focus({ preventScroll: true });
  else if (was && $('roomPanel').contains(document.activeElement)) $('roomToggle').focus();
}
function renderRoom() {
  document.documentElement.dataset.atmosphere = atmosphere;
  document.documentElement.dataset.lamp = lampIsOn() ? 'on' : 'off';
  const choice = $('roomPanel').querySelector(`[value="${atmosphere}"]`);
  choice.checked = true;
  $('roomIcon').replaceChildren(choice.parentElement.querySelector('svg').cloneNode(true));
  $('roomName').textContent = ATMOSPHERES[atmosphere].name;
  $('lampSwitch').checked = lampIsOn();
  PROPS.lamp.button.setAttribute('aria-label', lampWords());
}
/* Light and room sound change. The record, its position and the jazz do not. */
function setAtmosphere(id) {
  atmosphere = id;
  save({ atmosphere: id });
  room.setAtmosphere(id);
  room.setLamp(lampIsOn());
  ambience.setScene(id);
  renderRoom();
}
function setLamp(on) {
  save({ lamps: { ...settings.lamps, [atmosphere]: on } });
  room.setLamp(on);
  renderRoom();
  announce(`Lamp ${on ? 'on' : 'off'}.`);
}
function silence(on) {
  for (const channel of [player, jazz, ambience]) channel.silence(on);
  $('muteAll').setAttribute('aria-pressed', String(on));
  $('soundToggle').classList.toggle('is-muted', on);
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
$('addCopy').addEventListener('click', () => $('copyFile').click());
$('copyFile').addEventListener('change', e => { const files = [...e.target.files]; e.target.value = ''; if (files.length && loaded >= 0) addCopies(files); });
$('removeCopy').addEventListener('click', removeCopy);
$('masterVolume').addEventListener('input', e => player.setVolume(e.target.value / 100));
$('muteVolume').addEventListener('click', () => player.toggleMute());
player.audio.addEventListener('timeupdate', () => { if (room) progress(); });

MUSIC.forEach((t, i) => $('jazzTrack').add(new Option(`${t.name}, ${t.artist}`, i)));
$('jazzToggle').addEventListener('click', () => (jazz.playing ? jazz.stop() : jazz.start()));
$('jazzTrack').addEventListener('change', e => jazz.choose(Number(e.target.value)));
$('jazzVolume').addEventListener('input', e => jazz.setVolume(e.target.value / 100));
$('jazzWhen').addEventListener('change', e => save({ whenRecordPlays: e.target.value }));
$('soundToggle').addEventListener('click', () => openSound($('soundPanel').hidden));
$('muteAll').addEventListener('click', () => silence($('muteAll').getAttribute('aria-pressed') !== 'true'));
$('mixRecord').addEventListener('input', e => player.setVolume(e.target.value / 100));
$('ambienceToggle').addEventListener('click', () => (ambience.playing ? ambience.stop() : ambience.start()));
$('ambienceVolume').addEventListener('input', e => { save({ roomVolume: e.target.value / 100 }); ambience.setVolume(settings.roomVolume); });
$('roomToggle').addEventListener('click', () => openRoom($('roomPanel').hidden));
$('roomPanel').addEventListener('change', e => { if (e.target.name === 'atmosphere') setAtmosphere(e.target.value); });
$('lampSwitch').addEventListener('change', e => setLamp(e.target.checked));
document.addEventListener('pointerdown', e => {
  if (!e.target.closest('#soundPanel,#soundToggle,.prop')) openSound(false);
  if (!e.target.closest('#roomPanel,#roomToggle,[data-prop=lamp]')) openRoom(false);
});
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
  if (event.key === 'Escape') { if (!$('soundPanel').hidden) openSound(false); else if (!$('roomPanel').hidden) openRoom(false); else leave(); return; }
  if (event.key === ' ' && loaded >= 0 && !event.target.closest('button,a,input,select')) { event.preventDefault(); startRecord(); }
});

/* ---------- Opening the room ----------
   The flat room opens first and works at once, behind a still of the 3D room on
   wide screens. The 3D room is built behind it and takes over when it is ready,
   with whatever is on the turntable. */
const VEIL = 900;                 // a quick device shows the 3D room straight away
const shared = {
  host: game, before: $('marquee'), records: RECORDS,
  onSeated, onLeave: leave,
  onDeck: () => { if (loaded >= 0) goTo('deck'); },
  onControl: name => (name === 'stop' ? stopRecord() : startRecord()),
  onResize: () => { if (room?.kind === '3d') { placeButtons(); placeProps(); reportInset(); } },
  onLost: () => { enter(createFlatRoom(shared)); document.getElementById('world3d')?.remove(); },
  getProgress: () => (player.duration ? player.position / player.duration : 0),
};

/* Moves everything into another room without touching the music. */
function enter(next) {
  const seated = room ? room.seated() : false;
  room?.leave?.();
  room = next;
  // The still matches the 3D shelves, so there is nothing to fade between.
  document.getElementById('world3d')?.classList.toggle('at-once', waiting() && view === 'shelves');
  document.documentElement.classList.remove('waiting');
  document.documentElement.classList.toggle('three-ready', room.kind === '3d');
  room.setView(view);
  if (loaded >= 0) {
    room.restore(loaded);
    if (!seated) onSeated(loaded);           // a record still in the air lands now
  }
  placeButtons();
  placeProps();
  render();
}

const settled = () => new Promise(done => {   // never swap rooms with a record in the air
  const check = () => (loaded < 0 || room.seated() ? done() : setTimeout(check, 80));
  check();
});

async function open() {
  enter(createFlatRoom(shared));
  setQuiet(settings.quiet);
  renderRoom();
  renderSound();
  marquee(-1);
  window.afterHours = { get room() { return room; }, player, jazz, ambience, library, get atmosphere() { return atmosphere; }, get loaded() { return loaded; } };
  const showStill = () => {
    if (room.kind === '3d') return;
    document.documentElement.classList.toggle('waiting', stillFits(innerWidth, innerHeight));
    placeButtons();
  };
  const lift = () => { game.classList.add('is-open'); setTimeout(() => $('startupVeil')?.remove(), 900); };
  const flat = params.get('view') === 'flat';
  if (!flat && params.get('still') !== 'off') {
    showStill();
    addEventListener('resize', () => { if (waiting()) showStill(); });
  }
  const timer = setTimeout(lift, flat ? 0 : Math.max(0, VEIL - performance.now()));
  library.open().then(() => {
    if (loaded >= 0 && ['missing', 'loading', 'ready'].includes(player.status) && library.has(recordId(RECORDS[loaded]))) player.load(sourceFor(loaded));
    render();
  });
  if (params.get('covers') !== 'own') loadCovers(RECORDS, setCover);
  if (!flat) {
    try {
      // On a phone the shelves are not in 3D, so the covers can load first.
      if (innerWidth < 700) await new Promise(done => (document.readyState === 'complete' ? done() : addEventListener('load', done, { once: true })));
      const built = [atmosphere, lampIsOn()];
      const [{ createScene }] = await Promise.all([import('./scene/index.js'), ...['500 58px "Cormorant Garamond"', '500 24px "DM Sans"'].map(f => document.fonts.load(f))]);
      const scene = await createScene({ ...shared, atmosphere, lampOn: lampIsOn(), cup: params.get('cup') !== 'off' });
      await settled();
      if (built[0] !== atmosphere) scene.setAtmosphere(atmosphere, { immediate: true });
      if (built[1] !== lampIsOn()) scene.setLamp(lampIsOn(), { immediate: true });
      const sent = [...shown], covers = Promise.all(sent.map((url, i) => url && scene.setCover(i, url)));
      await Promise.race([covers, new Promise(done => setTimeout(done, 1500))]);
      enter(scene);
      shown.forEach((url, i) => { if (url !== sent[i]) scene.setCover(i, url); });   // arrived meanwhile
    } catch (error) {
      console.info('After Hours is using its flat room:', error.message);
      document.documentElement.classList.remove('waiting');
      document.getElementById('world3d')?.remove();
    }
  }
  clearTimeout(timer);
  lift();
  game.classList.add('scene-settled');
}
open();
