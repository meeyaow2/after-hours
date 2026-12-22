import { test as base, expect } from '@playwright/test';
export { expect };

/* Every test runs offline and fails on any uncaught page error. The site hosts
   all the music it plays, so nothing depends on another website. */
export const test = base.extend({
  page: async ({ page }, use, info) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    // Web addresses only: WebKit would also block blob: files, which are on the device.
    await page.route(url => /^https?:$/.test(url.protocol) && url.hostname !== '127.0.0.1', route => route.abort());
    await use(page);
    if (info.status !== info.expectedStatus) console.log('sound when it failed: ' + await page.evaluate(async () => {
      const say = a => ({ src: a.currentSrc.split('/').pop(), paused: a.paused, at: a.currentTime, ready: a.readyState, error: a.error && `${a.error.code} ${a.error.message}` });
      const clock = new AudioContext(); clock.resume(); await new Promise(done => setTimeout(done, 1000));
      return JSON.stringify({ record: say(afterHours.player.audio), jazz: say(afterHours.jazz.audio), clock: [clock.state, clock.currentTime] });
    }).catch(e => e.message));
    expect(errors).toEqual([]);
  },
});

export async function open(page, query = '') {
  await page.goto(`/${query}`);
  await expect(page.locator('#game')).toHaveClass(/scene-settled/, { timeout: 45_000 });
}
export const record = (page, i) => page.locator(`.sleeve[data-record="${i}"]`);
export const seated = page => expect.poll(() => page.evaluate(() => afterHours.room.seated())).toBe(true);
export const status = page => page.evaluate(() => afterHours.player.status);

/* A short, quiet tone, standing in for a visitor's own music file. */
export function tone(name, seconds = 3) {
  const rate = 8000, n = rate * seconds, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(900 * Math.sin(i / rate * 440 * 2 * Math.PI)), 44 + i * 2);
  return { name, mimeType: 'audio/wav', buffer: b };
}

/* Stops the live loop so a test can step time by hand, frame by frame. */
export const takeOverClock = page => page.evaluate(() => new Promise(done => {
  requestAnimationFrame(() => { window.requestAnimationFrame = () => 0; done(); });
}));
