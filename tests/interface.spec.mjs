import AxeBuilder from '@axe-core/playwright';
import { test, expect, open, record, seated, status } from './helpers.mjs';

/* The flat room and everything around the scene. Runs in all three engines. */
const FLAT = '?view=flat';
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

test('nothing plays until asked', async ({ page }) => {
  await open(page, FLAT);
  await page.mouse.click(700, 60);
  await page.keyboard.press('Tab');
  await record(page, 2).click();
  await seated(page);
  expect(await page.evaluate(() => [afterHours.jazz.playing, afterHours.player.audio.paused])).toEqual([false, true]);
});

test('music carries on at the shelves until stopped or swapped', async ({ page }) => {
  await open(page, FLAT);
  test.skip(!await audible(page), 'No MP3 support in this browser build');
  await record(page, 2).click();
  await page.locator('#start').click();                       // before it has landed
  await expect.poll(() => status(page)).toBe('playing');
  await page.locator('#minimise').click();
  await expect(page.locator('#player')).toBeHidden();
  await expect(page.locator('#nowSong')).toHaveText('BIRDS OF A FEATHER');
  await page.keyboard.press('Escape');
  await expect(page.locator('#game')).toHaveAttribute('data-view', 'shelves');
  expect(await status(page), await page.evaluate(() => afterHours.player.audio.error?.message)).toBe('playing');
  await page.locator('#nowStart').click();
  await expect.poll(() => status(page)).toBe('paused');
  await page.locator('#nowStart').click();
  await expect.poll(() => status(page)).toBe('playing');
  await record(page, 7).click();
  await expect(page.locator('#song')).toHaveText('Someone Like You');
  expect(await page.evaluate(() => afterHours.player.audio.paused)).toBe(true);
});

test('record and jazz volumes are separate, and jazz yields as chosen', async ({ page }) => {
  await open(page, FLAT);
  test.skip(!await audible(page), 'No MP3 support in this browser build');
  await page.locator('#soundToggle').click();
  await page.locator('#jazzWhen').selectOption('pause');
  await page.locator('#jazzToggle').click();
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
  await expect.poll(() => page.evaluate(() => afterHours.jazz.status)).toBe('playing');
  await page.reload();
  await expect(page.locator('#masterVolume')).toHaveValue('80');
  await expect(page.locator('#jazzWhen')).toHaveValue('pause');
});

test('a record without audio says so and offers Spotify; the turntable stays still', async ({ page }) => {
  await page.route('**/Test%20Of%20Time.mp3', r => r.fulfill({ status: 404, body: '' }));
  await open(page, FLAT);
  await record(page, 9).click();
  await expect(page.locator('#playerStatus')).toContainText('plays through Spotify');
  await expect(page.locator('#transport')).toBeHidden();
  await expect(page.locator('#spotifyMount iframe')).toHaveAttribute('src', /open\.spotify\.com\/embed\/album\/2xARgsu8biG9O45h0twQPP/);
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
  await expect(page.locator('#live')).toContainText('on the turntable');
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
    await page.locator('#roomToggle').click();
    await expect(page.locator('#soundPanel')).toBeHidden();
    await expect(page.locator('#roomPanel')).toBeInViewport({ ratio: 0.99 });
  });
}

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
  expect(await now()).toMatchObject({ jazz: 'off', room: false, level: 0 });
  await page.locator('#soundToggle').click();
  await page.locator('#jazzWhen').selectOption('keep');
  await page.locator('#jazzToggle').click();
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

test('with Spotify, the turntable turns only once Spotify says it is playing', async ({ page }) => {
  await page.route('https://open.spotify.com/embed/iframe-api/v1', r => r.fulfill({ contentType: 'text/javascript', body: `
    setTimeout(() => window.onSpotifyIframeApiReady({ createController(slot, options, done) {
      const frame = document.createElement('iframe'); slot.replaceWith(frame);
      const on = {}, calls = [];
      window.spotify = { calls, uri: options.uri, say: data => on.playback_update({ data }) };
      const note = name => (...a) => calls.push([name, ...a]);
      done({ addListener: (n, f) => { on[n] = f; if (n === 'ready') setTimeout(f); }, play: note('play'), pause: note('pause'), resume: note('resume'), seek: note('seek'), destroy: note('destroy') });
    } }))` }));
  await open(page, `${FLAT}&source=spotify`);
  await record(page, 2).click();
  const disc = page.locator('#vinyl');
  await page.locator('#soundToggle').click();
  await page.locator('#ambienceToggle').click();
  await expect.poll(() => page.evaluate(() => afterHours.ambience.level)).toBeGreaterThan(0.5);
  await page.keyboard.press('Escape');
  await expect(page.locator('#playerStatus')).toHaveText('Ready to play on Spotify');
  await expect(page.locator('#recordLevel')).toBeHidden();
  await page.locator('#start').click();
  expect(await page.evaluate(() => spotify.calls)).toEqual([['play']]);
  await expect(disc).not.toHaveClass(/spinning/);              // asked for, not yet confirmed
  await page.evaluate(() => spotify.say({ isPaused: false, isBuffering: false, position: 1200, duration: 210000 }));
  await expect(disc).toHaveClass(/spinning/);
  await expect(page.locator('#elapsed')).toHaveText('0:01');
  await expect.poll(() => page.evaluate(() => afterHours.ambience.level)).toBe(0);   // Spotify is never mixed
  await expect(page.locator('#jazzToggle')).toBeDisabled();
  await page.evaluate(() => spotify.say({ isPaused: true, isBuffering: false, position: 5000, duration: 210000 }));
  await expect(disc).not.toHaveClass(/spinning/);
  await expect(page.locator('#playerStatus')).toHaveText('Paused, needle lifted');
  await page.locator('#start').click();
  await page.locator('#stop').click();
  expect(await page.evaluate(() => spotify.calls.slice(1))).toEqual([['resume'], ['pause'], ['seek', 0]]);
  await page.locator('#back').click();
  await record(page, 3).click();
  expect(await page.evaluate(() => spotify.calls.at(-1))).toEqual(['destroy']);
});

test('no accessibility violations at the shelves, the turntable or either panel, by day or night', async ({ page }) => {
  await open(page, FLAT);
  await expect(page.locator('#startupVeil')).toHaveCount(0);
  const scan = async () => (await new AxeBuilder({ page }).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(', ')}`);
  expect(await scan()).toEqual([]);
  await page.locator('#soundToggle').click();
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
