import { RECORDS, MUSIC, recordId, recordFor } from './catalogue.js?v=20261230-mood2';
import { settings, save } from './settings.js';
import { createRecordPlayer, createJazz, volumeIsAdjustable } from './playback.js?v=20261230-mood2';
import { createFlatRoom } from './flat.js';
import { stillFits, sleeveSpots } from './still.js';
import { loadCovers } from './covers.js';
import { createAmbience } from './ambience.js';
import { createLibrary, isLoose, titleInside, musicDropped } from './library.js';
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
const jazzFor = id => MUSIC.findIndex(t => t.home === id);
const library = createLibrary();
const ambience = createAmbience({ scene: atmosphere, volume: settings.roomVolume, onChange: renderSound });

/* Use the project's existing audio assets by default on both the live site and preview.
   Imported files remain an optional per-record override. The preview points at the
   parent site's assets rather than copying them. ?songs=off exercises import-only mode
   for records without a documented clearance. This routing is not a licence assertion. */
const SITE_AUDIO = params.get('songs') !== 'off';
const audioBase = new URL(document.querySelector('meta[name="afterhours-audio-base"]')?.content || 'assets/audio/', document.baseURI);
function sourceFor(i) {
  const { song, artist, file, cleared } = RECORDS[i], copy = library.get(recordId(RECORDS[i]));
  if (copy) return { kind: 'own', title: song, artist, file: copy.name, url: copy.url };
  if (file && (SITE_AUDIO || cleared)) return { kind: 'site', title: song, artist, file, url: new URL(encodeURIComponent(file), audioBase).href };
  return { kind: 'none', title: song, artist };
}

function choose(i) {
  if (!room) return;
  greeted = true;
  marquee(-1);
  openSound(false);
  if (loaded !== i) {
    room.fetch(i);                           // puts away the record that is out, if any, first
    const old = room.returning();
    wantsPlay = false;
    loaded = i;
    player.load(sourceFor(i), { fade: true });
    $('copyNote').textContent = '';
    announce(old >= 0 ? `Returning ${RECORDS[old].song}, then taking ${RECORDS[i].song}.` : `Taking the ${RECORDS[i].song} sleeve from the shelf.`);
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
  if (!player.source?.url) wantsPlay = false;
  goTo('shelves', { focus: false });
  buttons[Math.max(0, at)].focus({ preventScroll: true });
}

function onSeated(i) {
  if (i !== loaded) return;
  const { title, artist, url } = player.source;
  if (wantsPlay) { wantsPlay = false; startRecord(); } else announce(`On the turntable: ${title} by ${artist}.${url ? '' : ' It has no song yet.'}`);
  render();
}

/* ---------- Transport ---------- */
async function startRecord() {
  if (loaded < 0) return;
  if (!room.seated()) { wantsPlay = true; render(); return; }
  if (!player.source.url) {                  // it will play as soon as its song arrives
    wantsPlay = true;
    if (!library.opened) { render(); return; }
    minimised = false;                       // nothing to play, so offer the way to add it
    if (view !== 'deck') goTo('deck', { focus: false }); else render();
    $('addCopy').focus({ preventScroll: true });
    announce(`${player.source.title} can't be played here yet. You can add your own copy.`);
    return;
  }
  if (player.running) { player.pause(); announce('Paused.'); return; }
  if (await player.play()) { announce(`Playing ${player.source.title} by ${player.source.artist}.`); }
}
function stopRecord() {
  wantsPlay = false;
  player.stop();
  announce('Stopped. The needle is up.');
  render();
}
/* After the song: the record turns quietly for a moment, then the arm goes home. */
const RUNOUT = 1800;
let ending = '', endTimer = 0;               // '' | runout | ending
function followEnding() {
  if (player.status !== 'ended') { ending = ''; clearTimeout(endTimer); return; }
  if (ending) return;
  ending = 'runout';
  endTimer = setTimeout(() => { ending = 'ending'; render(); }, RUNOUT);
}
/* The room says when the needle lands. A hidden tab draws nothing, and a very slow
   device could take an age, so the music never waits on the picture for long. */
let needleTimer = 0;
function followNeedle() {
  const due = player.status === 'starting';
  if (due && document.hidden) player.begin();
  else if (due && !needleTimer) needleTimer = setTimeout(() => { needleTimer = 0; player.begin(); }, 12_000);
  else if (!due) { clearTimeout(needleTimer); needleTimer = 0; }
}
document.addEventListener('visibilitychange', followNeedle);

/* The jazz makes way from the press of play until the record is over or stopped. */
let wasSounding = false;
function followJazz() {
  const sounding = (wantsPlay && Boolean(player.source?.url)) || player.running || player.buffering || player.status === 'paused' || ending === 'runout';
  if (sounding && !wasSounding) jazz.recordStarted();
  if (wasSounding && !sounding) jazz.recordStopped();
  wasSounding = sounding;
}

/* ---------- The visitor's own copies ----------
   One at a time in the player, or many at once under My music in the Sound menu. */
const STAYS = { kept: 'stays on this device', visit: 'lasts for this visit, because this browser won\'t store it' };
/* Asks the browser not to clear the files when it runs short of space. */
const protect = () => navigator.storage?.persist?.().catch(() => {});
async function addCopy(file) {
  const i = loaded, { song } = RECORDS[i], tell = text => { if (loaded === i) $('copyNote').textContent = text; };
  tell('Opening your file…');
  if (!await library.canPlay(file)) { tell(`This browser can't play ${file.name}. Try an MP3, M4A or WAV file.`); return; }
  const kept = await library.add(recordId(RECORDS[i]), file);
  if (kept === 'kept') protect();
  tell(`Added. It ${STAYS[kept]}.`);
  announce(`Your copy of ${song} is ready to play.`);
  musicChanged(true);
}
async function removeCopy() {
  await library.remove(recordId(RECORDS[loaded]));
  $('copyNote').textContent = 'Removed from this browser. Your original file is untouched.';
  musicChanged(true);
}

/* Where an imported file goes: back where it was, if it has been here before;
   to the record it names, if that is free; or to wait for the visitor to choose. */
async function placeFor(file) {
  const before = library.all().find(f => f.name === file.name);
  if (before) return before.id;
  let i = recordFor(file.name);
  if (i < 0) i = recordFor(await titleInside(file));
  return i >= 0 && !library.has(recordId(RECORDS[i])) ? recordId(RECORDS[i]) : library.looseId();
}
let importing = false;
async function importMusic(files, note = $('musicNote')) {
  if (importing) return;
  importing = true;
  const refused = [];
  let placed = 0, loose = 0, visit = false;
  for (const [n, file] of files.entries()) {
    note.textContent = `Adding ${n + 1} of ${files.length}…`;
    if (!await library.canPlay(file)) { refused.push(file.name); continue; }
    const id = await placeFor(file);
    if (await library.add(id, file) === 'visit') visit = true;
    if (isLoose(id)) loose++; else placed++;
    musicChanged(true);
  }
  importing = false;
  if (placed + loose && !visit) protect();
  const missing = RECORDS.filter(r => !library.has(recordId(r))).map(r => r.song);
  note.textContent = [
    placed && `${placed} matched.`,
    loose && `${loose} ${loose === 1 ? 'needs' : 'need'} a record. ${note === $('musicNote') ? 'Choose below.' : 'Choose in the Sound menu, under My music.'}`,
    refused.length && `This browser can't play ${refused.slice(0, 3).join(', ')}${refused.length > 3 ? ` and ${refused.length - 3} more` : ''}.`,
    missing.length > 0 && missing.length < 7 && `Still to add: ${missing.join(', ')}.`,
    !missing.length && 'Every record is ready to play.',
    visit && 'This browser won\'t store files, so they last for this visit.',
  ].filter(Boolean).join(' ');
}

/* After any change: the record in hand gets its new source, and the list follows.
   Rows keep their place while someone is working through them. */
function musicChanged(sort = false) {
  if (loaded >= 0 && sourceFor(loaded).url !== player.source.url) {
    const asked = wantsPlay && !player.source.url;   // play was pressed before the song was here
    wantsPlay = asked;
    player.load(sourceFor(loaded));
    if (asked && room.seated()) { wantsPlay = false; startRecord(); }
  }
  render();
  renderMusic(sort);
}
let rows = [];                                // ids, in the order shown
function renderMusic(sort = false) {
  const files = library.all(), at = id => RECORDS.findIndex(r => recordId(r) === id);
  const held = files.filter(f => !isLoose(f.id)).length, loose = files.length - held;
  $('musicCount').textContent = files.length ? `${held} of ${RECORDS.length}${loose ? `, ${loose} to match` : ''}` : 'None yet';
  if (sort) rows = files.map(f => f.id).sort((a, b) => at(a) - at(b));
  $('musicList').replaceChildren(...rows.map((id, n) => {
    const name = library.get(id).name, row = document.createElement('li'), label = document.createElement('label');
    const select = document.createElement('select'), remove = document.createElement('button');
    label.textContent = label.title = name;
    label.htmlFor = select.id = `music${n}`;
    select.add(new Option('Choose a record', '', true));
    RECORDS.forEach((r, i) => {
      const option = new Option(r.song, i, false, recordId(r) === id);
      option.disabled = library.has(recordId(r)) && recordId(r) !== id;      // free it first
      select.add(option);
    });
    select.addEventListener('change', () => {
      const to = select.value === '' ? library.looseId() : recordId(RECORDS[select.value]);
      const done = library.move(id, to);
      rows[n] = to;
      musicChanged();
      $(`music${n}`).focus();
      announce(select.value === '' ? `${name} has no record.` : `${name} now plays on ${RECORDS[select.value].song}.`);
      return done;
    });
    remove.type = 'button';
    remove.className = 'icon';
    remove.setAttribute('aria-label', `Remove ${name}`);
    remove.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 6l8 8M14 6l-8 8"/></svg>';
    remove.addEventListener('click', () => {
      library.remove(id);
      rows.splice(n, 1);
      musicChanged();
      $('musicNote').textContent = `${name} removed from this browser. Your original file is untouched.`;
      ($(`music${Math.min(n, rows.length - 1)}`) || $('importMusic')).focus();
    });
    row.append(label, select, remove);
    return row;
  }));
}

/* ---------- Drawing the interface ---------- */
const clockTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const STATUS = {
  loading: 'Loading…', starting: 'Lowering the needle…', ready: 'Ready to play', playing: 'Playing', paused: 'Paused, needle lifted', ended: 'Side finished',
  error: 'The music stopped loading. Check your connection, then press play.', missing: "This song can't be played here yet",
};
function render() {
  if (!room) return;
  const onDeck = view === 'deck', has = loaded >= 0, record = RECORDS[loaded];
  const status = player.status, active = player.running;
  followEnding();
  followNeedle();
  followJazz();
  room.setMotor(!has || !room.seated() ? 'stopped' : status === 'starting' || status === 'paused' ? status : status === 'playing' || player.buffering ? 'playing' : ending || 'stopped');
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
    const old = room.returning();
    const text = !room.seated() ? (wantsPlay ? 'Plays as soon as it lands' : old >= 0 ? `Returning ${RECORDS[old].song} first` : 'On its way to the turntable')
      : status === 'missing' && !library.opened ? STATUS.loading
      : status === 'error' && kind === 'own' ? 'This file could not be played.' : status === 'playing' && settings.mutedAll ? 'Playing, but all sound is muted' : STATUS[status] || '';
    $('playerStatus').textContent = text;
    $('nowState').textContent = status === 'error' ? 'Could not load' : text;
    $('kind').textContent = record.album === title ? '' : `From ${record.album}`;
    $('sleeveText').textContent = {
      own: `Playing from your file, ${file}.`,
      site: '',
      none: library.opened ? 'If you have it, you can play your own copy. Choosing several files at once works too.' : '',
    }[kind];
    $('addCopy').textContent = { own: 'Change file', site: 'Use your own copy', none: 'Play your own copy' }[kind];
    $('addCopy').hidden = !library.opened;
    $('copyFile').multiple = kind === 'none';
    $('removeCopy').hidden = kind !== 'own';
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
  const { duration } = player, position = dragged === null ? player.position : duration * dragged / 1000;
  $('elapsed').textContent = clockTime(position);
  $('duration').textContent = clockTime(duration);
  if (dragged === null && !seeking) $('localSeek').value = duration ? Math.round(position / duration * 1000) : 0;
  $('localSeek').setAttribute('aria-valuetext', `${clockTime(position)} of ${clockTime(duration)}`);
}
let seeking = false, dragged = null;

/* Tell the scene how much room the player takes, so nothing sits behind it. */
function reportInset() {
  const box = $('player').getBoundingClientRect(), open = !$('player').hidden;
  const sheet = innerWidth < 700;
  room.setInset(!open ? { right: 0, bottom: view === 'deck' ? 70 : 0 }
    : sheet ? { right: 0, bottom: innerHeight - box.top } : { right: innerWidth - box.left, bottom: 0 });
}

function renderSound() {
  const on = jazz.playing;
  const focused = document.activeElement === $('jazzOn');
  $('jazzOn').hidden = !jazz.waiting;
  if (focused && $('jazzOn').hidden) $('soundToggle').focus();
  $('jazzToggle').textContent = on ? 'Stop' : 'Play';
  $('jazzToggle').setAttribute('aria-pressed', String(on));
  $('jazzTrack').value = MUSIC[settings.jazzPick] ? settings.jazzPick : '';
  $('jazzVolume').value = Math.round(settings.jazzVolume * 100);
  $('jazzWhen').value = settings.whenRecordPlays;
  $('jazzToggle').setAttribute('aria-label', `${on ? 'Stop' : 'Play'} background jazz`);
  $('ambienceToggle').textContent = ambience.playing ? 'Stop' : 'Play';
  $('ambienceToggle').setAttribute('aria-pressed', String(ambience.playing));
  $('ambienceToggle').setAttribute('aria-label', `${ambience.playing ? 'Stop' : 'Play'} room sound`);
  $('ambienceName').textContent = ambience.name;
  $('ambienceVolume').value = Math.round(settings.roomVolume * 100);
  $('soundToggle').classList.toggle('is-on', on || ambience.playing);
  $('jazzState').textContent = jazz.status === 'error' ? 'The jazz could not be reached. Try again in a moment.' : jazz.status === 'loading' ? 'Loading…'
    : jazz.held ? (settings.whenRecordPlays === 'stop' ? '' : 'Comes back after the record.')
    : settings.jazzOn && settings.quiet && !on ? 'Quiet mode keeps it from starting by itself.'
    : on ? `Playing ${MUSIC[jazz.track].name}.` : '';
}

let announceTimer = 0;
function announce(text) { clearTimeout(announceTimer); announceTimer = setTimeout(() => { $('live').textContent = text; }, 60); }

function openSound(open, focus = false) {
  if (open) { openRoom(false); openSetup(false); }
  const was = !$('soundPanel').hidden;
  $('soundPanel').hidden = !open;
  $('soundToggle').setAttribute('aria-expanded', String(open));
  if (was && !open && $('soundPanel').contains(document.activeElement)) $('soundToggle').focus();
  if (open && focus) $('soundTitle').focus({ preventScroll: true });
}

/* ---------- Adding the twelve songs, once ----------
   Optional. By dropping the files or their folder anywhere on the page. */
function openSetup(open) {
  const was = !$('setupPanel').hidden;
  if (open) { openSound(false); openRoom(false); }
  $('setupPanel').hidden = !open;
  if (open && !was) $('setupTitle').focus({ preventScroll: true });
  else if (was && !open && $('setupPanel').contains(document.activeElement)) $('soundToggle').focus();
}
const JAZZ_FILES = MUSIC.map(t => t.url.split('/').pop().split('#')[0]);
async function setUp(files) {
  if (!files.length) return;
  openSetup(true);
  await importMusic(files, $('setupNote'));
  if (!$('setupPanel').hidden) $('setupDone').focus();
}
const carriesFiles = e => e.dataTransfer?.types.includes('Files');
addEventListener('dragover', e => { if (carriesFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; game.classList.add('dropping'); } });
addEventListener('dragleave', e => { if (!e.relatedTarget) game.classList.remove('dropping'); });
addEventListener('drop', async e => {
  if (!carriesFiles(e)) return;
  e.preventDefault();
  game.classList.remove('dropping');
  const files = (await musicDropped(e.dataTransfer)).filter(f => !JAZZ_FILES.includes(f.name));
  if (files.length) setUp(files); else { openSetup(true); $('setupNote').textContent = 'There was no music in that. Try the songs themselves, or the folder they are in.'; }
});

/* ---------- Atmosphere ---------- */
function openRoom(open) {
  const was = !$('roomPanel').hidden;
  if (open) { openSound(false); openSetup(false); }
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
/* Light, room sound and the jazz change. The record and its position do not. */
function setAtmosphere(id) {
  atmosphere = id;
  save({ atmosphere: id });
  room.setAtmosphere(id);
  room.setLamp(lampIsOn());
  ambience.setScene(id);
  jazz.follow(jazzFor(id));
  renderRoom();
}
function setLamp(on) {
  save({ lamps: { ...settings.lamps, [atmosphere]: on } });
  room.setLamp(on);
  renderRoom();
  announce(`Lamp ${on ? 'on' : 'off'}.`);
}
function silence(on) {
  save({ mutedAll: on });
  for (const channel of [player, jazz, ambience]) channel.silence(on);
  $('muteAll').setAttribute('aria-pressed', String(on));
  $('soundToggle').classList.toggle('is-muted', on);
  render();
}

/* ---------- Controls ---------- */
$('start').addEventListener('click', () => { room.press(player.running ? 'stop' : 'start'); startRecord(); });
$('nowStart').addEventListener('click', () => startRecord());
$('stop').addEventListener('click', () => { room.press('stop'); stopRecord(); });
$('nowStop').addEventListener('click', stopRecord);
$('back').addEventListener('click', leave);
$('nowOpen').addEventListener('click', () => { minimised = false; goTo('deck'); $('song').focus({ preventScroll: true }); });
$('minimise').addEventListener('click', () => { minimised = true; render(); $('nowOpen').focus(); });
/* Dragging shows the time; the needle moves once, when the slider is let go. */
$('localSeek').addEventListener('pointerdown', () => { seeking = true; });
for (const end of ['pointerup', 'pointercancel']) addEventListener(end, () => { seeking = false; });
const seekTo = value => { dragged = null; player.seek(value / 1000); room.refresh(); };
$('localSeek').addEventListener('input', e => { if (seeking) { dragged = Number(e.target.value); progress(); } else seekTo(e.target.value); });
$('localSeek').addEventListener('change', () => { if (dragged !== null) seekTo(dragged); });
$('addCopy').addEventListener('click', () => $('copyFile').click());
$('copyFile').addEventListener('change', e => {
  const files = [...e.target.files];
  e.target.value = '';
  if (files.length > 1) importMusic(files, $('copyNote')); else if (files.length && loaded >= 0) addCopy(files[0]);
});
$('removeCopy').addEventListener('click', removeCopy);
$('importMusic').addEventListener('click', () => $('musicFiles').click());
$('musicFiles').addEventListener('change', e => { const files = [...e.target.files]; e.target.value = ''; if (files.length) importMusic(files); });
$('setupChoose').addEventListener('click', () => $('setupFiles').click());
$('setupFiles').addEventListener('change', e => { const files = [...e.target.files]; e.target.value = ''; setUp(files); });
$('setupDone').addEventListener('click', () => openSetup(false));
$('masterVolume').addEventListener('input', e => player.setVolume(e.target.value / 100));
$('muteVolume').addEventListener('click', () => player.toggleMute());
player.audio.addEventListener('timeupdate', () => { if (room) progress(); });

$('jazzTrack').add(new Option('Goes with the atmosphere', ''));
MUSIC.forEach((t, i) => $('jazzTrack').add(new Option(`${t.name}, ${t.artist}`, i)));
$('jazzToggle').addEventListener('click', () => (jazz.playing ? jazz.stop() : jazz.start()));
$('jazzTrack').addEventListener('change', e => jazz.choose(e.target.value === '' ? null : Number(e.target.value)));
$('jazzVolume').addEventListener('input', e => jazz.setVolume(e.target.value / 100));
for (const press of ['pointerup', 'click', 'keydown']) addEventListener(press, () => jazz.nudge(), true);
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
  if (!importing && !e.target.closest('#setupPanel')) openSetup(false);
  if (!e.target.closest('#roomPanel,#roomToggle,[data-prop=lamp]')) openRoom(false);
});
if (!volumeIsAdjustable) { $('recordLevel').classList.add('fixed-volume'); $('volumeNote').hidden = false; }

function setQuiet(on) {
  save({ quiet: on });
  game.classList.toggle('quiet-active', on);
  $('quietSwitch').setAttribute('aria-pressed', String(on));
  jazz.quietChanged();
  if (view === 'deck') { minimised = on; render(); }
}
$('quietSwitch').addEventListener('click', () => setQuiet(!settings.quiet));

addEventListener('keydown', event => {
  if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
  if (event.key === 'Escape') { if (!$('soundPanel').hidden) openSound(false); else if (!$('setupPanel').hidden) openSetup(false); else if (!$('roomPanel').hidden) openRoom(false); else leave(); return; }
  if (event.key === ' ' && loaded >= 0 && !event.target.closest('button,a,input,select')) { event.preventDefault(); startRecord(); }
});

/* ---------- Opening the room ----------
   The flat room opens first and works at once, behind a still of the 3D room on
   wide screens. The 3D room is built behind it and takes over when it is ready,
   with whatever is on the turntable. */
const VEIL = 900;                 // a quick device shows the 3D room straight away
const shared = {
  host: game, before: $('marquee'), records: RECORDS,
  onSeated, onReturned: render, onLeave: leave,
  onNeedle: () => player.begin(),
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
  silence(settings.mutedAll);
  jazz.follow(jazzFor(atmosphere));
  jazz.enter();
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
  renderMusic();
  library.open(() => {
    if (loaded >= 0 && !['missing', 'loading', 'ready'].includes(player.status)) renderMusic(true);
    else musicChanged(true);
  }).then(() => {
    render();
    if (wantsPlay && room.seated() && !player.source?.url) startRecord();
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

