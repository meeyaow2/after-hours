import { test as base, expect } from '@playwright/test';
export { expect };

/* Every test runs offline and fails on any uncaught page error. The jazz is
   answered with a local file, so nothing depends on another website. */
export const test = base.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route(url => url.hostname !== '127.0.0.1', route =>
      (route.request().url().includes('incompetech.com')
        ? route.fulfill({ path: 'assets/audio/no-guidance-is-it-a-crime.mp3', contentType: 'audio/mpeg' })
        : route.abort()));
    await use(page);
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

/* Stops the live loop so a test can step time by hand, frame by frame. */
export const takeOverClock = page => page.evaluate(() => new Promise(done => {
  requestAnimationFrame(() => { window.requestAnimationFrame = () => 0; done(); });
}));
