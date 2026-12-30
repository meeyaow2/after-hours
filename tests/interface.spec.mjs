import AxeBuilder from '@axe-core/playwright';
import { test, expect, open, record, seated, status, tone } from './helpers.mjs';

/* The flat room and everything around the scene. Runs in all three engines. */
// No 3D here, so an ordinary browser. The software 3D renderer the scene tests
// need can hold a flat page still for seconds at a time.
test.use({ launchOptions: {} });
const FLAT = '?view=flat';
const IMPORT_ONLY = '?view=flat&songs=off';                 // exercise the optional import-only mode
const audible = async page => page.evaluate(() => new Audio().canPlayType('audio/mpeg') !== '');

test('without WebGL the flat room opens and every record can be taken', async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return /webgl/.test(type) ? null : real.call(this, type, ...rest); };
  });
  await open(page);
  await expect(page.locator('html')).not.toHaveClass(/three-ready/);
  for (let i = 0; i < 12; i++) {
    await record(page, i).click();
    await seated(page);
    await expect(page.locator('#song')).toHaveText(await record(page, i).locator('strong').textContent());
    await page.locator('#back').click();
  }
});

test('covers show at once, and a missing one is found by search', async ({ page }) => {
  const art = { contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="teal"/></svg>' };
  const found = 'https://is1-ssl.mzstatic.com/found/600x600bb.jpg';
  const searches = [];
  await page.route('https://is1-ssl.mzstatic.com/**', r => (r.request().url().includes('e2de9860') ? r.fulfill({ status: 404 }) : r.fulfill(art)));
  await page.route('https://itunes.apple.com/**', r => {
    searches.push(r.request().url());
    return r.fulfill({ json: { results: [{ artistName: 'keshi', collectionName: 'GABRIEL', trackName: 'LIMBO', artworkUrl100: found }] }, headers: { 'access-control-allow-origin': '*' } });
  });
  await open(page, FLAT);
  await expect(page.locator('.sleeve img:not([hidden])')).toHaveCount(12);
  await expect(record(page, 1).locator('img')).toHaveAttribute('src', found);
  expect(searches).toHaveLength(1);
});

const jazz = page => page.evaluate(() => { const { jazz: j } = afterHours; return { on: j.playing, sounding: !j.audio.paused, level: Math.round(j.level.volume * 100) }; });
const jazzUp = (page, level = 35) => expect.poll(() => jazz(page)).toEqual({ on: true, sounding: true, level });
const jazzGone = page => expect.poll(() => jazz(page)).toEqual({ on: false, sounding: false, level: 0 });
/* A browser that holds sound back until the page has been pressed: by refusing, as
   Chromium does, or by letting it begin in silence and pausing it once it is audible,
   as Safari and Firefox do. */
const strict = (page, refuse) => page.addInitScript(refuse => {
  let pressed = false;
  for (const e of ['pointerup', 'keydown']) window.addEventListener(e, () => { pressed = true; }, true);
  const media = HTMLMediaElement.prototype, play = media.play, volume = Object.getOwnPropertyDescriptor(media, 'volume');
  media.play = function () {
    if (!pressed && (refuse || this.volume > 0)) return Promise.reject(new DOMException('Press first', 'NotAllowedError'));
    if (!pressed) window.letIn = true;
    return play.call(this);
  };
  Object.defineProperty(media, 'volume', { get: volume.get, set(v) { volume.set.call(this, v); if (v > 0 && !pressed) this.pause(); } });
}, refuse);

for (const refuse of [true, false]) test(`the jazz comes on softly at the first press if the browser ${refuse ? 'refuses' : 'silences'} it, but a record never starts by itself`, async ({ playwright, browserName, baseURL }) => {
  // Its own browser: Chromium has to be told to let a silent start through at all.
  const browser = await playwright[browserName].launch(browserName === 'chromium' ? { args: ['--autoplay-policy=no-user-gesture-required'] } : {});
  const page = await browser.newPage({ baseURL, viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await page.route(url => /^https?:$/.test(url.protocol) && url.hostname !== '127.0.0.1', route => route.abort());
  await strict(page, refuse);
  await open(page, FLAT);
  test.skip(!await audible(page), 'No MP3 support in this browser build');
  await expect.poll(async () => (await jazz(page)).on).toBe(false);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => Boolean(window.letIn))).toBe(!refuse);
  await expect(page.locator('#jazzOn')).toBeVisible();
  await page.mouse.click(700, 60);                                           // the first press anywhere
  await expect(page.locator('#jazzOn')).toBeHidden();
  const early = await jazz(page);
  expect(early.level).toBeLessThan(20);                                      // it fades in
  await jazzUp(page);
  await record(page, 2).click();
  await seated(page);
  expect(await page.evaluate(() => afterHours.player.audio.paused)).toBe(true);
  expect((await jazz(page)).on).toBe(true);
  await browser.close();
});

test('the jazz fades out for a record, and back in after it is stopped or over', async ({ page }) => {
  await open(page, FLAT);
  test.skip(!await audible(page), 'No MP3 support in this browser build');
  await page.mouse.click(700, 60);
  await jazzUp(page);
  await record(page, 2).click();
  await seated(page);
  await page.evaluate(() => { window.levels = []; setInterval(() => window.levels.push(afterHours.jazz.level.volume), 50); });
  await page.locator('#start').click();
  await jazzGone(page);
  const steps = await page.evaluate(() => window.levels.filter(v => v > .02 && v < .33).length);
  expect(steps).toBeGreaterThan(5);                                          // gently, not cut
  await expect.poll(() => status(page)).toBe('playing');
  await page.locator('#start').click();
  await expect.poll(() => status(page)).toBe('paused');
  await page.waitForTimeout(400);
  expect((await jazz(page)).on).toBe(false);                                 // a pause keeps the room for the record
  await page.locator('#stop').click();
  await jazzUp(page);
  await page.locator('#start').click();
  await expect.poll(() => status(page)).toBe('playing');
  await jazzGone(page);
  await page.locator('#localSeek').press('End');
  await expect.poll(() => status(page)).toBe('ended');
  await jazzUp(page);
  await page.locator('#start').click();                                      // and swapping records brings it back too
  await expect.poll(() => status(page)).toBe('playing');
  await page.locator('#back').click();
  await record(page, 4).click();
  await jazzUp(page);
});

const decks = page => page.evaluate(() => Object.fromEntries(afterHours.jazz.decks.filter(d => !d.audio.paused).map(d => [d.audio.src.split('/').pop().split(/[.#]/)[0], Math.round(d.level.volume * 100)])));
const atmosphere = (page, id) => page.evaluate(id => document.querySelector(`#roomPanel [value="${id}"]`).click(), id);
const OWN = { 'golden-hour': 'long-stroll', 'rainy-night': 'night-on-the-docks-sax', 'midnight-sessions': 'just-as-soon', 'slow-mornings': 'cool-vibes' };

test('each atmosphere has its own jazz, and one fades into the other', async ({ page }) => {
  await open(page, FLAT);
  test.skip(!await audible(page), 'No MP3 support in this browser build');
  await page.mouse.click(700, 60);
  await jazzUp(page);
  let last = 'midnight-sessions';
  expect(Object.keys(await decks(page))).toEqual([OWN[last]]);
  for (const id of ['rainy-night', 'golden-hour', 'slow-mornings', 'midnight-sessions']) {
    await atmosphere(page, id);
    await expect.poll(async () => { const d = await decks(page); return d[OWN[last]] > 3 && d[OWN[last]] < 32 && d[OWN[id]] > 3 && d[OWN[id]] < 32; }, { intervals: [60] }).toBe(true);   // both heard, neither in full
    await expect.poll(() => decks(page)).toEqual({ [OWN[id]]: 35 });
    last = id;
  }
  for (const id of ['rainy-night', 'golden-hour', 'slow-mornings', 'rainy-night']) await atmosphere(page, id);   // quicker than the fade
  await expect.poll(() => decks(page)).toEqual({ [OWN['rainy-night']]: 35 });
  await page.reload();
  await expect(page.locator('#game')).toHaveClass(/scene-settled/);
  await page.mouse.click(700, 60);
  await expect.poll(() => decks(page)).toEqual({ [OWN['rainy-night']]: 35 });   // the next visit opens with it
});

test('a jazz track chosen by hand stays through every atmosphere, until it is asked to follow again', async ({ page }) => {
  await open(page, FLAT);
  test.skip(!await audible(page), 'No MP3 support in this browser build');
  await page.locator('#soundToggle').click();
  await expect(page.locator('#jazzTrack')).toHaveValue('');
  await page.locator('#jazzTrack').selectOption({ label: 'Night on the Docks, trumpet, Kevin MacLeod' });
  const picked = { 'night-on-the-docks-trumpet': 35 };
  await expect.poll(() => decks(page)).toEqual(picked);
  await expect(page.locator('#jazzState')).toHaveText('Playing Night on the Docks, trumpet.');
  await atmosphere(page, 'slow-mornings');
  await page.waitForTimeout(500);
  expect(await decks(page)).toEqual(picked);
  await page.reload();
  await expect(page.locator('#game')).toHaveClass(/scene-settled/);
  await page.locator('#soundToggle').click();
  await expect.poll(() => decks(page)).toEqual(picked);
  await page.locator('#jazzTrack').selectOption('');
  await expect.poll(() => decks(page)).toEqual({ [OWN['slow-mornings']]: 35 });
});

test('changing atmosphere while a record plays leaves the record alone, and its jazz comes after', async ({ page }) => {
  await open(page, FLAT);
  test.skip(!await audible(page), 'No MP3 support in this browser build');
  await record(page, 2).click();
  await seated(page);
  await page.locator('#start').click();
  await expect.poll(() => status(page)).toBe('playing');
  await jazzGone(page);
  const at = await page.evaluate(() => afterHours.player.audio.currentTime);
  await atmosphere(page, 'golden-hour');
  await page.waitForTimeout(600);
  expect(await decks(page)).toEqual({});
  expect(await status(page)).toBe('playing');
  expect(await page.evaluate(() => afterHours.player.audio.currentTime)).toBeGreaterThan(at);
  await page.locator('#stop').click();
  await expect.poll(() => decks(page)).toEqual({ [OWN['golden-hour']]: 35 });
});

test('when a piece is over the next takes its turn', async ({ page }) => {
  await open(page, FLAT);
  test.skip(!await audible(page), 'No MP3 support in this browser build');
  await page.mouse.click(700, 60);
  await jazzUp(page);
  await page.evaluate(() => { const { audio } = afterHours.jazz; audio.currentTime = audio.duration - .5; });
  await expect.poll(() => decks(page)).toEqual({ 'night-on-the-docks-trumpet': 35 });
});

test('the jazz stays off if it was turned off, muted or in Quiet mode, and keeps its own volume', async ({ page }) => {
  await open(page, FLAT);
  test.skip(!await audible(page), 'No MP3 support in this browser build');
  const visit = async () => { await page.reload(); await expect(page.locator('#game')).toHaveClass(/scene-settled/); await page.mouse.click(700, 60); };
  await page.mouse.click(700, 60);
  await jazzUp(page);
  await page.locator('#quietSwitch').click();
  await jazzGone(page);
  await visit();
  await page.waitForTimeout(500);
  expect((await jazz(page)).on).toBe(false);
  await page.locator('#soundToggle').click();
  await expect(page.locator('#jazzState')).toHaveText('Quiet mode keeps it from starting by itself.');
  await page.locator('#jazzToggle').click();                                 // still there for the asking
  await jazzUp(page);
  await page.keyboard.press('Escape');
  await page.locator('#quietSwitch').click();
  await page.locator('#soundToggle').click();
  await page.locator('#jazzVolume').fill('20');
  await jazzUp(page, 20);
  await expect(page.locator('#mixRecord')).toHaveValue('65');
  await page.locator('#muteAll').click();
  await visit();
  await page.waitForTimeout(500);
  expect((await jazz(page)).on).toBe(false);
  await page.locator('#soundToggle').click();
  await page.locator('#muteAll').click();
  await jazzUp(page, 20);
  await page.locator('#jazzToggle').click();
  await jazzGone(page);
  await visit();
  await page.waitForTimeout(500);
  expect((await jazz(page)).on).toBe(false);
});

test('on a busy iPhone, where sound is slow to wake after the press, the jazz still comes on', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(HTMLMediaElement.prototype, 'volume', { get: () => 1, set() {} });
    let pressed; const press = new Promise(done => { pressed = done; });
    addEventListener('pointerup', () => setTimeout(pressed, 1500), true);
    const { resume } = AudioContext.prototype, state = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'state');
    let awake = false;
    press.then(() => { awake = true; });
    Object.defineProperty(AudioContext.prototype, 'state', { get() { return awake ? state.get.call(this) : 'suspended'; } });
    AudioContext.prototype.resume = function () { return press.then(() => resume.call(this)); };
  });
  await open(page, FLAT);
  test.skip(!await audible(page), 'No MP3 support in this browser build');
  await page.waitForTimeout(800);
  await page.mouse.click(700, 60);                                           // one press is enough
  await jazzUp(page);
});

test('where the page cannot set a volume, as on an iPhone, the jazz still has its own', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(HTMLMediaElement.prototype, 'volume', { get: () => 1, set() {} }));
  await open(page, FLAT);
  test.skip(!await audible(page), 'No MP3 support in this browser build');
  await page.mouse.click(700, 60);
  await jazzUp(page);
  await page.locator('#soundToggle').click();
  await page.locator('#jazzVolume').fill('10');
  await jazzUp(page, 10);
  await atmosphere(page, 'rainy-night');
  await expect.poll(() => decks(page)).toEqual({ [OWN['rainy-night']]: 10 });
  await page.keyboard.press('Escape');
  await record(page, 2).click();
  await seated(page);
  await page.locator('#start').click();
  await jazzGone(page);
});

test('music carries on at the shelves until stopped or swapped', async ({ page }) => {
  await open(page, FLAT);
  test.skip(!await audible(page), 'No MP3 support in this browser build');
  await record(page, 2).click();
  await page.locator('#start').click();                       // before it has landed
  await expect.poll(() => status(page)).toBe('playing');
  await page.locator('#minimise').click();
  await expect(page.locator('#player')).toBeHidden();
  await expect(page.locator('#nowSong')).toHaveText(await page.evaluate(() => afterHours.player.source.title));
  await page.keyboard.press('Escape');
  await expect(page.locator('#game')).toHaveAttribute('data-view', 'shelves');
  expect(await status(page), await page.evaluate(() => afterHours.player.audio.error?.message)).toBe('playing');
  await page.locator('#nowStart').click();
  await expect.poll(() => status(page)).toBe('paused');
  await page.locator('#nowStart').click();
  await expect.poll(() => status(page)).toBe('playing');
  await record(page, 7).click();
  await expect(page.locator('#song')).toHaveText('Someone Like You');
  await expect.poll(() => page.evaluate(() => afterHours.player.audio.paused), { timeout: 3000 }).toBe(true);   // it fades first
});

test('swapping just as a song starts still stops it', async ({ page }) => {
  await open(page, FLAT);
  test.skip(!await audible(page), 'No MP3 support in this browser build');
  await page.evaluate(() => {                                 // the browser reports the start late, as a busy one can
    const { audio } = afterHours.player, play = audio.play.bind(audio);
    audio.play = () => play().then(() => new Promise(done => setTimeout(done, 400)));
  });
  await record(page, 2).click();
  await seated(page);
  await page.evaluate(() => {
    afterHours.player.audio.addEventListener('playing', () => { document.getElementById('back').click(); document.querySelector('[data-record="7"]').click(); }, { once: true });
    document.getElementById('start').click();
  });
  await expect(page.locator('#song')).toHaveText('Someone Like You');
  await expect.poll(() => page.evaluate(() => [afterHours.player.audio.paused, afterHours.player.audio.src.includes('someone-like-you')])).toEqual([true, true]);
});

test('the flat room changes records one at a time, and the last choice wins', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page, FLAT);
  await record(page, 3).click();
  await seated(page);
  const label = await page.locator('#label').getAttribute('style');
  await page.evaluate(() => { for (const i of [5, 8, 9]) { document.getElementById('back').click(); document.querySelector(`[data-record="${i}"]`).click(); } });
  await expect(page.locator('#song')).toHaveText('Test Of Time');
  await expect(page.locator('#playerStatus')).toHaveText('Returning Easy On Me first');
  expect(await page.locator('#label').getAttribute('style')).toBe(label);          // still the old record's
  await page.locator('#start').click();                                              // asked for early, so it plays on landing
  await seated(page);
  expect(await page.locator('#label').getAttribute('style')).not.toBe(label);
  expect(await page.evaluate(() => afterHours.loaded)).toBe(9);
  await expect(page.locator('#playerStatus')).toHaveText(await audible(page) ? 'Playing' : /./);
});

test('a browser that never says playing, and a pause in the first instant, are both understood', async ({ page }) => {
  await page.addInitScript(() => {                             // as Safari's engine can
    const add = HTMLMediaElement.prototype.addEventListener;
    HTMLMediaElement.prototype.addEventListener = function (type, ...rest) { if (type !== 'playing') add.call(this, type, ...rest); };
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { play.call(this).catch(() => {}); return new Promise(() => {}); };   // nor confirms it
  });
  await open(page, FLAT);
  test.skip(!await audible(page), 'No MP3 support in this browser build');
  await record(page, 2).click();
  await seated(page);
  await page.locator('#start').click();
  await expect.poll(() => status(page)).toBe('playing');
  await expect.poll(() => page.evaluate(() => [afterHours.player.audio.muted, afterHours.player.audio.volume > .5])).toEqual([false, true]);
  await page.locator('#stop').click();
  expect(await status(page)).toBe('ready');
  expect(await page.evaluate(async () => {
    const { player } = afterHours;
    await player.play();
    player.begin();
    player.pause();
    return player.status;
  })).toBe('paused');
  await page.evaluate(() => afterHours.player.play());                     // and an old pause notice arriving late
  await page.evaluate(() => afterHours.player.begin());
  await expect.poll(() => status(page)).toBe('playing');
  expect(await page.evaluate(() => { afterHours.player.audio.dispatchEvent(new Event('pause')); return afterHours.player.status; })).toBe('playing');
});

test('the flat turntable waits for its needle too, and moving through a song lifts it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page, FLAT);
  test.skip(!await audible(page), 'No MP3 support in this browser build');
  await page.evaluate(() => {
    window.early = 0;
    const { audio } = afterHours.player;
    setInterval(() => { if (!audio.paused && !audio.muted && !document.getElementById('tonearm').classList.contains('down')) window.early++; }, 5);
  });
  await record(page, 2).click();
  await seated(page);
  await page.locator('#start').click();
  await expect(page.locator('#playerStatus')).toHaveText('Lowering the needle…');
  await expect(page.locator('#vinyl')).toHaveClass(/spinning/);
  await expect.poll(() => status(page)).toBe('playing');
  const bar = await page.locator('#localSeek').boundingBox();
  await page.mouse.move(bar.x + 10, bar.y + bar.height / 2);
  await page.mouse.down();
  await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2, { steps: 4 });
  expect(await status(page)).toBe('playing');                                // nothing moves until it is let go
  await page.mouse.up();
  expect(await status(page)).toBe('starting');
  await expect.poll(() => status(page)).toBe('playing');
  expect(await page.evaluate(() => afterHours.player.position / afterHours.player.duration)).toBeCloseTo(.5, 1);
  await page.locator('#localSeek').press('End');
  await expect.poll(() => status(page)).toBe('ended');
  await expect(page.locator('#tonearm')).not.toHaveClass(/down|cued/);
  await expect(page.locator('#vinyl')).not.toHaveClass(/spinning/);
  expect(await page.evaluate(() => window.early)).toBe(0);
});

test('record and jazz volumes are separate, and jazz yields as chosen', async ({ page }) => {
  await open(page, FLAT);
  test.skip(!await audible(page), 'No MP3 support in this browser build');
  await page.locator('#soundToggle').click();
  await page.locator('#jazzWhen').selectOption('stop');
  await expect.poll(() => page.evaluate(() => afterHours.jazz.status)).toBe('playing');
  await page.locator('#jazzVolume').fill('20');
  await page.keyboard.press('Escape');
  await record(page, 0).click();
  await seated(page);
  await page.locator('#masterVolume').fill('80');
  const jazz = await page.evaluate(() => ({ volume: afterHours.jazz.audio.volume, playing: afterHours.jazz.playing }));
  expect(jazz.volume).toBeCloseTo(0.2, 3);
  expect(jazz.playing).toBe(true);
  await page.locator('#start').click();
  await expect.poll(() => page.evaluate(() => afterHours.jazz.audio.paused)).toBe(true);
  await expect.poll(() => page.evaluate(() => afterHours.player.audio.volume)).toBeCloseTo(0.8, 3);
  await page.locator('#stop').click();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => afterHours.jazz.playing)).toBe(false);     // left off, as chosen
  await page.reload();
  await expect(page.locator('#masterVolume')).toHaveValue('80');
  await expect(page.locator('#jazzWhen')).toHaveValue('stop');
});

const NEEDS = "This song can't be played here yet";
const SONGS = [
  ["When I Was Your Man", 'Bruno Mars', 'bruno-mars-when-i-was-your-man.mp3'], ['LIMBO', 'keshi', 'keshi-limbo.mp3'],
  ['BIRDS OF A FEATHER', 'Billie Eilish', 'Billie-Eilish-birds-of-a-feather.mp3'], ['Easy On Me', 'Adele', 'Adele-Easy-On-Me.mp3'],
  ['Die With A Smile', 'Lady Gaga and Bruno Mars', 'bruno-mars-lady-gaga-Die-With-A-Smile.mp3'], ['Soft Spot', 'keshi', 'keshi-Soft-Spot.mp3'],
  ['ocean eyes', 'Billie Eilish', 'ocean-eyes.mp3'], ['Someone Like You', 'Adele', 'adele-someone-like-you.mp3'],
  ['Is It A Crime?', 'No Guidnce', 'no-guidance-is-it-a-crime.mp3'], ['Test Of Time', 'OSA', 'Test Of Time.mp3'],
  ['Heartbreak Anniversary', 'GIVĒON', 'GIVĒON- Heartbreak-Anniversary.mp3'], ['SLOW DANCING IN THE DARK', 'Joji', 'Joji - SLOW DANCING IN THE DARK.mp3'],
];
test('in a fresh browser every record plays its own existing site file, and its label wears its own cover', async ({ page }) => {
  await open(page, FLAT);
  test.skip(!await audible(page), 'No MP3 support in this browser build');
  for (const [i, [song, artist, file]] of SONGS.entries()) {
    await record(page, i).click();
    await seated(page);
    await expect(page.locator('#song')).toHaveText(song);
    await expect(page.locator('#artist')).toHaveText(artist);
    await page.locator('#start').click();
    await expect.poll(() => status(page), song).toBe('playing');
    expect(decodeURIComponent(await page.evaluate(() => afterHours.player.audio.src))).toMatch(new RegExp(`/assets/audio/${file.replace(/[.?]/g, '\\$&')}$`));
    expect(await page.evaluate(() => afterHours.jazz.playing)).toBe(false);
    await page.locator('#stop').click();
    await page.locator('#back').click();
  }
  await expect(page.locator('iframe')).toHaveCount(0);
  expect(await page.content()).not.toMatch(/spotify/i);
});

test('the deployed preview shares the parent audio directory without importing or duplicating files', async ({ page }) => {
  await page.goto('/preview/?view=flat');
  await expect(page.locator('#game')).toHaveClass(/scene-settled/, { timeout: 45_000 });
  test.skip(!await audible(page), 'No MP3 support in this browser build');
  for (const i of [8, 9, 10, 11]) {
    const [song, , file] = SONGS[i];
    await record(page, i).click();
    await seated(page);
    await expect(page.locator('#song')).toHaveText(song);
    await page.locator('#start').click();
    await expect.poll(() => status(page), song).toBe('playing');
    const src = await page.evaluate(() => afterHours.player.audio.src);
    expect(new URL(src).pathname).toBe('/assets/audio/' + encodeURIComponent(file));
    await page.locator('#stop').click();
    await page.locator('#back').click();
  }
});

test('in import-only mode a record is silent until its own copy is added, and never asks for the project files', async ({ page }) => {
  const asked = [];
  page.on('request', r => asked.push(r.url()));
  await open(page, IMPORT_ONLY);
  for (const [i, [song, artist]] of SONGS.entries()) {
    await record(page, i).click();
    await seated(page);
    await expect(page.locator('#song')).toHaveText(song);
    await expect(page.locator('#artist')).toHaveText(artist);
    await expect(page.locator('#playerStatus')).toHaveText(NEEDS);
    await page.locator('#start').click();
    await expect(page.locator('#addCopy')).toBeFocused();
    await expect(page.locator('#vinyl')).not.toHaveClass(/spinning/);
    await page.locator('#stop').click();
    expect(await status(page)).toBe('missing');
    await page.locator('#back').click();
  }
  expect(asked.filter(u => u.includes('/assets/audio/'))).toEqual([]);
});

test('a record cleared for the public plays its own file for everyone, with nothing to add', async ({ page }) => {
  const file = 'keshi-limbo.mp3';
  await page.route('**/js/catalogue.js', async route => {
    const real = await route.fetch(), body = await real.text();
    await route.fulfill({ response: real, body: body.replace(`file: "${file}"`, '$&, cleared: true') });
  });
  await open(page, IMPORT_ONLY);
  test.skip(!await audible(page), 'No MP3 support in this browser build');
  await record(page, 1).click();
  await seated(page);
  await page.locator('#start').click();
  await expect.poll(() => status(page)).toBe('playing');
  expect(await page.evaluate(() => afterHours.player.audio.src)).toContain(`/assets/audio/${file}`);
});

test('the button turns the jazz on, and is only there while the browser holds it back', async ({ page }) => {
  await strict(page, true);
  await open(page, FLAT);
  test.skip(!await audible(page), 'No MP3 support in this browser build');
  await page.getByRole('button', { name: 'Turn on the jazz' }).focus();
  await page.keyboard.press('Enter');
  await jazzUp(page);
  await expect(page.locator('#jazzOn')).toBeHidden();
  await expect(page.locator('#soundToggle')).toBeFocused();
  await page.locator('#jazzToggle').evaluate(b => b.click());                // turned off, so the next visit does not offer it
  await page.reload();
  await page.waitForFunction(() => window.afterHours);
  await page.waitForTimeout(300);
  await expect(page.locator('#jazzOn')).toBeHidden();
});

test('all twelve songs can be added once from the player, and a record asked to play then starts', async ({ page }) => {
  await open(page, IMPORT_ONLY);
  await record(page, 3).click();
  await seated(page);
  await page.locator('#start').click();
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#addCopy').click()]);
  expect(picker.isMultiple()).toBe(true);
  await picker.setFiles(SONGS.map(([, , file]) => tone(file, 3)));
  await expect(page.locator('#copyNote')).toHaveText('12 matched. Every record is ready to play.');
  await expect.poll(() => page.evaluate(() => afterHours.player.audio.currentTime)).toBeGreaterThan(0);   // without pressing play again
  await expect(page.locator('#addCopy')).toHaveText('Change file');
  // Next visit: play pressed before the kept songs have been read still plays, and never says one is missing.
  await page.addInitScript(() => {
    const real = IDBObjectStore.prototype.getAllKeys;
    IDBObjectStore.prototype.getAllKeys = function (...a) { const r = real.apply(this, a); const held = { get result() { return r.result; }, set onsuccess(f) { r.onsuccess = () => { window.readSongs = f; }; }, set onerror(f) { r.onerror = f; } }; return held; };
  });
  await page.reload();
  await page.waitForFunction(() => window.afterHours);
  await record(page, 9).click();
  await seated(page);
  await expect(page.locator('#playerStatus')).toHaveText('Loading…');
  await page.locator('#start').click();
  await page.evaluate(() => window.readSongs());
  await expect.poll(() => page.evaluate(() => [afterHours.player.source.title, afterHours.player.audio.currentTime > 0])).toEqual(['Test Of Time', true]);
});

const openMusic = async page => { await page.locator('#soundToggle').click(); await page.locator('#myMusic summary').click(); };
const choices = page => page.evaluate(() => [...document.querySelectorAll('#musicList li')].map(li => [li.querySelector('label').textContent, li.querySelector('select').selectedOptions[0].text]));

test('songs can be added by dropping them or their folder, and nothing on the shelves asks for them', async ({ page }) => {
  await open(page, IMPORT_ONLY);
  await expect(page.locator('.dock')).not.toContainText(/add|import/i);
  await expect(page.locator('#setupPanel')).toBeHidden();
  await page.locator('#setupFiles').setInputFiles(SONGS.slice(0, 9).map(([, , file]) => tone(file, .5)));
  await expect(page.locator('#setupNote')).toHaveText('9 matched. Still to add: Test Of Time, Heartbreak Anniversary, SLOW DANCING IN THE DARK.');
  await page.locator('#setupDone').click();
  await expect(page.locator('#setupPanel')).toBeHidden();
  await page.evaluate(([names, bytes]) => {                                  // a folder, as the browser hands it over
    const file = (name, type) => ({ isFile: true, file: ok => ok(new File([new Uint8Array(bytes)], name, { type })) });
    let given = false;
    const inside = [...names.map(n => file(n, 'audio/wav')), file('notes.txt', 'text/plain'), file('night-on-the-docks-sax.mp3', 'audio/mpeg')];
    const folder = { isDirectory: true, createReader: () => ({ readEntries: ok => { ok(given ? [] : inside); given = true; } }) };
    const send = type => { const e = new Event(type, { bubbles: true, cancelable: true }); e.dataTransfer = { types: ['Files'], items: [{ kind: 'file', webkitGetAsEntry: () => folder }] }; document.body.dispatchEvent(e); };
    send('dragover');
    window.showed = getComputedStyle(document.querySelector('.drop-here')).display;
    send('drop');
  }, [SONGS.slice(9).map(([, , file]) => file), [...tone('', .5).buffer]]);
  await expect(page.locator('#setupNote')).toHaveText('3 matched. Every record is ready to play.');
  expect(await page.evaluate(() => window.showed)).toBe('grid');
  await expect(page.locator('#musicCount')).toHaveText('12 of 12');
  await page.reload();
  await expect(page.locator('#musicCount')).toHaveText('12 of 12');
});

test('My music matches many files at once, and remembers them all', async ({ page }) => {
  const sent = [];
  page.on('request', r => sent.push(`${r.method()} ${r.url()} ${r.postData() ?? ''}`.trim()));
  await open(page, IMPORT_ONLY);
  await openMusic(page);
  await expect(page.locator('#musicCount')).toHaveText('None yet');
  const before = sent.length;
  await page.locator('#musicFiles').setInputFiles([...SONGS.map(([, , file]) => tone(file, .5)), tone('holiday.wav', .5), { name: 'notes.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('not music') }]);
  await expect(page.locator('#musicNote')).toHaveText("12 matched. 1 needs a record. Choose below. This browser can't play notes.mp3. Every record is ready to play.");
  // Showing the list may load the site's own font for a letter such as Ē.
  expect(sent.slice(before).filter(r => !/^GET (blob:\S+|http:\/\/127\.0\.0\.1:\d+\/assets\/fonts\/[\w-]+\.woff2)$/.test(r))).toEqual([]);
  await expect(page.locator('#musicCount')).toHaveText('12 of 12, 1 to match');
  const expected = [['holiday.wav', 'Choose a record'], ...SONGS.map(([song, , file]) => [file, song])];
  expect(await choices(page)).toEqual(expected);
  await page.reload();
  await expect(page.locator('#musicCount')).toHaveText('12 of 12, 1 to match');
  await openMusic(page);
  expect(await choices(page)).toEqual(expected);
  await page.keyboard.press('Escape');
  for (const i of [0, 10]) {
    await record(page, i).click();
    await seated(page);
    await expect(page.locator('#sleeveText')).toHaveText(`Playing from your file, ${SONGS[i][2]}.`);
    await page.locator('#start').click();
    await expect.poll(() => status(page)).toMatch(/playing|ended/);
    await page.locator('#back').click();
  }
});

test('imported songs survive a closed browser, and a newer version of the site', async ({ playwright, browserName, launchOptions, baseURL }, info) => {
  const visit = async run => {
    const context = await playwright[browserName].launchPersistentContext(info.outputPath('profile'), { ...launchOptions, baseURL, viewport: { width: 1000, height: 700 }, reducedMotion: 'reduce' });
    const page = context.pages()[0] ?? await context.newPage();
    await page.route(url => /^https?:$/.test(url.protocol) && url.hostname !== '127.0.0.1', route => route.abort());
    try { await run(page); } finally { await context.close(); }
  };
  const all = page => expect(page.locator('#musicCount')).toHaveText('12 of 12');
  // Files exactly as the first version stored them. If this fails, visitors would lose their music.
  await visit(async page => {
    await page.goto('/css/app.css');
    await page.evaluate(async ([songs, bytes]) => {
      const done = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
      const opening = indexedDB.open('afterhours-own', 1);
      opening.onupgradeneeded = () => opening.result.createObjectStore('copies');
      const db = await done(opening), files = db.transaction('copies', 'readwrite').objectStore('copies');
      for (const [song, artist, name] of songs) files.put({ name, type: 'audio/wav', data: new Uint8Array(bytes).buffer }, `${artist} / ${song}`);
      await new Promise((ok, no) => { files.transaction.oncomplete = ok; files.transaction.onabort = no; });
    }, [SONGS.filter((_, i) => i !== 5), [...tone('', .5).buffer]]);
  });
  await visit(async page => {
    await open(page, IMPORT_ONLY);
    await expect(page.locator('#musicCount')).toHaveText('11 of 12');
    await record(page, 5).click();
    await seated(page);
    await page.locator('#copyFile').setInputFiles(tone('soft spot.wav', .5));
    await expect(page.locator('#copyNote')).toHaveText('Added. It stays on this device.');
    await all(page);
  });
  await visit(async page => {
    await open(page, IMPORT_ONLY);
    await all(page);
    for (const i of [0, 5, 10]) {
      await record(page, i).click();
      await seated(page);
      await expect(page.locator('#playerStatus')).toHaveText('Ready to play');
      await page.locator('#start').click();
      await expect.poll(() => status(page)).toMatch(/playing|ended/);
      await page.locator('#back').click();
    }
  });
});

test('a file the browser fails to finish saving is not called saved', async ({ page }) => {
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;            // as on a full disk
    IDBObjectStore.prototype.put = function (...args) { const r = put.apply(this, args); r.addEventListener('success', () => this.transaction.abort()); return r; };
  });
  await open(page, IMPORT_ONLY);
  await openMusic(page);
  await page.locator('#musicFiles').setInputFiles(tone('LIMBO.wav', .5));
  await expect(page.locator('#musicNote')).toHaveText("1 matched. This browser won't store files, so they last for this visit.");
});

test('My music: a file can be given a record, moved, freed and removed by hand', async ({ page }) => {
  await open(page, IMPORT_ONLY);
  await record(page, 1).click();
  await seated(page);
  await openMusic(page);
  await page.locator('#musicFiles').setInputFiles([tone('track 01.wav'), tone('LIMBO.wav')]);
  await expect(page.locator('#musicNote')).toHaveText('1 matched. 1 needs a record. Choose below.');
  await expect(page.locator('#playerStatus')).toHaveText('Ready to play');
  const first = page.locator('#music0'), second = page.locator('#music1');
  await expect(first.locator('option', { hasText: 'LIMBO' })).toBeDisabled();       // taken, so nothing is overwritten
  await second.selectOption({ label: 'ocean eyes' });                               // move the matched one
  await expect(second).toBeFocused();
  await expect(page.locator('#playerStatus')).toHaveText(NEEDS);
  await first.selectOption({ label: 'LIMBO' });
  await expect(page.locator('#playerStatus')).toHaveText('Ready to play');
  await expect(page.locator('#sleeveText')).toHaveText('Playing from your file, track 01.wav.');
  await expect.poll(() => choices(page)).toEqual([['track 01.wav', 'LIMBO'], ['LIMBO.wav', 'ocean eyes']]);
  await page.locator('#musicFiles').setInputFiles(tone('LIMBO.wav'));               // the visitor's choice outlasts the name
  await expect(page.locator('#musicNote')).toHaveText('1 matched.');
  await expect(page.locator('#musicCount')).toHaveText('2 of 12');
  await page.waitForTimeout(300);
  await page.reload();
  await expect(page.locator('#musicCount')).toHaveText('2 of 12');
  await openMusic(page);
  expect(await choices(page)).toEqual([['track 01.wav', 'LIMBO'], ['LIMBO.wav', 'ocean eyes']]);
  await page.locator('#music0').selectOption({ label: 'Choose a record' });
  await expect(page.locator('#musicCount')).toHaveText('1 of 12, 1 to match');
  await page.getByRole('button', { name: 'Remove track 01.wav' }).click();
  await page.getByRole('button', { name: 'Remove LIMBO.wav' }).click();
  await expect(page.locator('#importMusic')).toBeFocused();
  await expect(page.locator('#musicCount')).toHaveText('None yet');
  await page.waitForTimeout(300);
  await page.reload();
  await expect(page.locator('#game')).toHaveClass(/scene-settled/);
  await expect(page.locator('#musicCount')).toHaveText('None yet');
});

test('files are matched by name, or by the title inside an MP3', async ({ page }) => {
  await open(page, IMPORT_ONLY);
  const found = await page.evaluate(async () => {
    const { recordFor } = await import('/js/catalogue.js'), { titleInside } = await import('/js/library.js');
    const tag = (version, encoding, bytes) => { const n = bytes.length + 1; return new File([new Uint8Array([0x49, 0x44, 0x33, version, 0, 0, 0, 0, 0, n + 10, 0x54, 0x49, 0x54, 0x32, 0, 0, 0, n, 0, 0, encoding, ...bytes])], '01.mp3'); };
    const wide = [0xff, 0xfe, ...[...'ocean eyes'].flatMap(c => [c.charCodeAt(0), 0])];
    return {
      names: ['03 Limbo.m4a', 'Giveon - Heartbreak Anniversary (Official Audio).mp3', 'billie eilish - OCEAN EYES.flac', 'timeless.mp3'].map(recordFor),
      titles: [await titleInside(tag(4, 3, new TextEncoder().encode('Easy On Me'))), await titleInside(tag(3, 1, wide)), await titleInside(new File(['no tag here'], 'x.mp3'))],
    };
  });
  expect(found).toEqual({ names: [1, 10, 6, -1], titles: ['Easy On Me', 'ocean eyes', ''] });
});

test('all the music comes from this site, with no accounts or outside players', async ({ page }) => {
  const asked = [];
  page.on('request', r => asked.push(r.url()));
  await open(page, `${IMPORT_ONLY}&covers=own`);
  await record(page, 0).click();
  await seated(page);
  await page.locator('#start').click();
  await page.waitForTimeout(500);
  expect(asked.filter(u => !/^(http:\/\/127\.0\.0\.1|blob:|data:)/.test(u))).toEqual([]);
  expect(asked.filter(u => u.includes('/assets/audio/'))).toEqual([]);
  expect(asked.some(u => u.includes('/assets/music/')), 'background jazz').toBe(true);
  const credits = await page.evaluate(async () => { const { MUSIC } = await import('/js/catalogue.js'); return MUSIC.every(m => m.licence && m.source && document.getElementById('soundPanel').textContent.includes(m.name)); });
  expect(credits).toBe(true);
});

test("a visitor's own file plays, stays on the device, is remembered and can be removed", async ({ page }) => {
  await open(page, IMPORT_ONLY);
  await record(page, 3).click();
  await seated(page);
  const sent = [];
  page.on('request', r => sent.push(`${r.method()} ${r.url()} ${r.postData() ?? ''}`.trim()));
  await page.locator('#copyFile').setInputFiles(tone('my easy on me.wav'));
  await expect(page.locator('#copyNote')).toHaveText('Added. It stays on this device.');
  await expect(page.locator('#playerStatus')).toHaveText('Ready to play');
  await expect(page.locator('#song')).toHaveText('Easy On Me');
  await expect(page.locator('#sleeveText')).toHaveText('Playing from your file, my easy on me.wav.');
  await page.locator('#start').click();
  await expect.poll(() => status(page)).toBe('playing');
  expect(await page.evaluate(() => afterHours.player.audio.src)).toMatch(/^blob:/);
  expect(sent.filter(r => !/^GET blob:\S+$/.test(r))).toEqual([]);
  await page.locator('#back').click();
  await record(page, 4).click();
  await expect(page.locator('#playerStatus')).toHaveText(NEEDS);       // only the record it was added to
  await page.reload();
  await expect(page.locator('#game')).toHaveClass(/scene-settled/);
  await expect.poll(() => page.evaluate(() => afterHours.library.has('Adele / Easy On Me'))).toBe(true);
  await record(page, 3).click();
  await expect(page.locator('#playerStatus')).toHaveText('Ready to play');
  await seated(page);
  await page.locator('#start').click();                                 // still plays after a reload
  await expect.poll(() => status(page)).toBe('playing');
  await page.locator('#removeCopy').click();
  await expect(page.locator('#playerStatus')).toHaveText(NEEDS);
  await expect(page.locator('#removeCopy')).toBeHidden();
  await page.reload();
  await record(page, 3).click();
  await expect(page.locator('#playerStatus')).toHaveText(NEEDS);
  // Reloading fetches the site and looks up covers. Nothing is uploaded, and
  // nothing asked for outside the browser mentions the file.
  const outside = sent.filter(r => !/^GET blob:/.test(r));
  expect(outside.length).toBeGreaterThan(0);
  expect(outside.filter(r => !/^GET \S+$/.test(r) || /my\W*(20)?easy|\.wav/i.test(r))).toEqual([]);
});

test('a file the browser cannot play is refused, and the record on the platter is kept', async ({ page }) => {
  await open(page, FLAT);
  await record(page, 5).click();
  await seated(page);
  const before = await page.locator('#song').textContent();
  await page.locator('#copyFile').setInputFiles({ name: 'notes.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('not music at all') });
  await expect(page.locator('#copyNote')).toContainText("This browser can't play notes.mp3");
  await expect(page.locator('#song')).toHaveText(before);
  await expect(page.locator('#playerStatus')).toHaveText('Ready to play');
});

test('if the music cannot load, the turntable stays still and says why', async ({ page }) => {
  await page.route('**/assets/audio/**', r => r.fulfill({ status: 404, body: '' }));
  await open(page, FLAT);
  await record(page, 9).click();
  await expect(page.locator('#playerStatus')).toContainText('The music stopped loading');
  await page.locator('#start').click();
  await expect(page.locator('#vinyl')).not.toHaveClass(/spinning/);
});

test('keyboard: browse, take, return, and focus follows', async ({ page, browserName }) => {
  await open(page, FLAT);
  await record(page, 0).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await expect(record(page, 7)).toBeFocused();
  await expect(page.locator('#marqueeText')).toHaveText('Someone Like You, Adele');
  await page.keyboard.press('Enter');
  await expect(page.locator('#song')).toBeFocused();
  await seated(page);
  await expect(page.locator('#live')).toContainText('On the turntable: Someone Like You by Adele.');
  if (browserName !== 'webkit') {                              // Safari tabs to buttons only when set to
    await page.keyboard.press('Tab');
    await expect(page.locator('#minimise')).toBeFocused();
  }
  await page.keyboard.press('Escape');
  await expect(record(page, 7)).toBeFocused();
});

test('quiet mode clears prompts, tucks the player away and is remembered', async ({ page }) => {
  await open(page, FLAT);
  await page.locator('#quietSwitch').click();
  await expect(page.locator('#marquee')).toHaveCSS('opacity', '0');
  await record(page, 1).click();
  await expect(page.locator('#player')).toBeHidden();
  await expect(page.locator('#now')).toBeVisible();
  await page.locator('#quietSwitch').click();
  await expect(page.locator('#player')).toBeVisible();
  await page.locator('#quietSwitch').click();
  await page.reload();
  await expect(page.locator('#quietSwitch')).toHaveAttribute('aria-pressed', 'true');
});

for (const [width, height] of [[320, 640], [375, 667], [390, 844], [430, 932], [768, 1024], [1440, 900], [1920, 1080]]) {
  test(`layout holds at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, FLAT);
    const check = async view => {
      const problems = await page.evaluate(() => {
        const visible = [...document.querySelectorAll('button,a,select,input')].filter(e => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !e.closest('[inert]'));
        const out = [];
        const box = e => e.getBoundingClientRect();
        const name = e => e.id || e.dataset.record || e.textContent;
        const fixed = visible.filter(e => !e.closest('.shelves'));
        for (const e of fixed) {
          const b = box(e);
          if (b.left < 0 || b.right > innerWidth + .5 || b.top < 0 || b.bottom > innerHeight + .5) out.push(`${name(e)} leaves the screen`);
          if (e.tagName === 'BUTTON' && (b.height < 43.5 || b.width < 43.5)) out.push(`${name(e)} is ${b.width}x${b.height}`);
        }
        fixed.forEach((a, i) => fixed.slice(i + 1).forEach(b => {
          const [p, q] = [box(a), box(b)];
          if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) out.push(`${name(a)} overlaps ${name(b)}`);
        }));
        if (document.documentElement.scrollWidth > innerWidth) out.push('page scrolls sideways');
        return out;
      });
      expect(problems, view).toEqual([]);
    };
    await check('shelves');
    await record(page, 11).scrollIntoViewIfNeeded();
    await record(page, 11).click();
    await seated(page);
    await check('turntable');
    await page.locator('#back').click();
    await check('shelves with a record loaded');
    await page.locator('#soundToggle').click();
    await expect(page.locator('#soundPanel')).toBeInViewport({ ratio: 0.99 });
    await page.locator('#myMusic summary').click();
    await page.locator('#musicFiles').setInputFiles([tone('a very long file name from an old computer that never ends.wav', .5), tone('LIMBO.wav', .5)]);
    await expect(page.locator('#musicCount')).toHaveText('1 of 12, 1 to match');
    await expect(page.locator('#soundPanel')).toBeInViewport({ ratio: 0.99 });
    expect(await page.evaluate(() => {
      const panel = document.getElementById('soundPanel');
      return [panel.scrollWidth <= panel.clientWidth, ...[...document.querySelectorAll('#musicList select,#musicList button,#myMusic summary')].map(e => { const b = e.getBoundingClientRect(); return b.height >= 43.5 && b.width >= 43.5; })];
    })).toEqual([true, true, true, true, true, true]);
    await page.locator('#roomToggle').click();
    await expect(page.locator('#soundPanel')).toBeHidden();
    await expect(page.locator('#roomPanel')).toBeInViewport({ ratio: 0.99 });
  });
}

test('longer text in the phone player scrolls, and never slides under the buttons', async ({ page }) => {
  await page.route('**/*.woff2', r => r.abort());                       // wider stand-in fonts too
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, FLAT);
  await record(page, 11).click();
  await seated(page);
  await page.evaluate(() => { document.getElementById('sleeveText').textContent += ' One more line of words, and then another line of words after it.'; });
  for (const id of ['addCopy', 'soundToggle', 'roomToggle', 'back']) {
    await page.locator(`#${id}`).scrollIntoViewIfNeeded();
    expect(await page.evaluate(id => {
      const b = document.getElementById(id).getBoundingClientRect();
      return [.1, .5, .9].every(y => document.elementFromPoint(b.x + b.width / 2, b.y + b.height * y)?.closest(`#${id}`));
    }, id), `${id} can be pressed`).toBe(true);
  }
  const [player, dock] = await page.evaluate(() => {
    const p = document.querySelector('.player'), edge = parseFloat(getComputedStyle(p).borderBottomWidth);
    return [p.getBoundingClientRect().bottom - edge, document.getElementById('soundToggle').getBoundingClientRect().top];
  });
  expect(player, 'text stops above the buttons').toBeLessThanOrEqual(dock);
});

test('the atmosphere is chosen by keyboard, remembered, and keeps its own lamp', async ({ page }) => {
  await open(page, FLAT);
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-atmosphere', 'midnight-sessions');
  await page.locator('#roomToggle').click();
  await expect(page.locator('[value=midnight-sessions]')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#roomName')).toHaveText('Slow Mornings');
  await expect(page.locator('#lampSwitch')).not.toBeChecked();
  await page.locator('#lampSwitch').check();
  await page.locator('[value=rainy-night]').check();
  await page.locator('#lampSwitch').uncheck();
  await page.keyboard.press('Escape');
  await expect(page.locator('#roomPanel')).toBeHidden();
  await expect(page.locator('#roomToggle')).toBeFocused();
  await page.reload();
  await expect(html).toHaveAttribute('data-atmosphere', 'rainy-night');
  await expect(html).toHaveAttribute('data-lamp', 'off');
  await page.locator('#roomToggle').click();
  await page.locator('[value=slow-mornings]').check();
  await expect(html).toHaveAttribute('data-lamp', 'on');
});

test('record, jazz and room sound are independent, and changing atmosphere stops none of them', async ({ page }) => {
  await open(page, FLAT);
  test.skip(!await audible(page), 'No MP3 support in this browser build');
  const now = () => page.evaluate(() => ({ record: afterHours.player.status, jazz: afterHours.jazz.status, room: afterHours.ambience.playing, scene: afterHours.ambience.scene, level: afterHours.ambience.level }));
  await page.mouse.click(700, 60);
  await expect.poll(async () => (await now()).jazz).toBe('playing');
  expect(await now()).toMatchObject({ room: false, level: 0 });
  await page.locator('#soundToggle').click();
  await page.locator('#jazzWhen').selectOption('keep');
  await page.locator('#ambienceToggle').click();
  await page.locator('#ambienceVolume').fill('40');
  await expect.poll(async () => (await now()).level).toBeCloseTo(0.4, 2);
  await record(page, 2).click();
  await page.locator('#start').click();
  await expect.poll(async () => (await now()).record).toBe('playing');
  await page.locator('#roomToggle').click();
  await page.locator('[value=rainy-night]').check();
  await expect.poll(async () => (await now()).jazz).toBe('playing');
  expect(await now()).toMatchObject({ record: 'playing', room: true, scene: 'rainy-night' });
  await page.locator('#soundToggle').click();
  await expect(page.locator('#ambienceName')).toHaveText('Rain on the window');
  await page.locator('#ambienceToggle').click();
  await expect.poll(async () => (await now()).level).toBe(0);
  expect(await now()).toMatchObject({ record: 'playing', jazz: 'playing', room: false });
  await page.locator('#muteAll').click();
  expect(await page.evaluate(() => [afterHours.player.audio.muted, afterHours.jazz.audio.muted])).toEqual([true, true]);
  await page.locator('#muteAll').click();
  expect(await page.evaluate(() => [afterHours.player.audio.muted, afterHours.jazz.audio.muted])).toEqual([false, false]);
});

test('no accessibility violations at the shelves, the turntable or either panel, by day or night', async ({ page }) => {
  await open(page, FLAT);
  await expect(page.locator('#startupVeil')).toHaveCount(0);
  const scan = async () => (await new AxeBuilder({ page }).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(', ')}`);
  expect(await scan()).toEqual([]);
  await page.locator('#soundToggle').click();
  expect(await scan()).toEqual([]);
  await page.locator('#myMusic summary').click();
  await page.locator('#musicFiles').setInputFiles([tone('holiday.wav', .5), tone('LIMBO.wav', .5)]);
  await expect(page.locator('#musicCount')).toHaveText('1 of 12, 1 to match');
  expect(await scan()).toEqual([]);
  await page.locator('#roomToggle').click();
  expect(await scan()).toEqual([]);
  await page.locator('[value=slow-mornings]').check();
  await page.keyboard.press('Escape');
  expect(await scan()).toEqual([]);
  await record(page, 5).click();
  await seated(page);
  expect(await scan()).toEqual([]);
});
