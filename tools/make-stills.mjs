/* Photographs the 3D room for assets/stills, with blank white sleeves so the page
   can lay the real covers over them. Start the site first, then:
   node tools/make-stills.mjs http://127.0.0.1:4173 */
import { writeFile, mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const site = process.argv[2] || 'http://127.0.0.1:4173';
const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
await mkdir('assets/stills', { recursive: true });
const browser = await chromium.launch({ args });
await Promise.all(['golden-hour', 'rainy-night', 'midnight-sessions', 'slow-mornings'].map(async atmosphere => {
  for (const [suffix, width, height] of [['', 2160, 900], ['-far', 1099, 687]]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: suffix ? 1.4 : 1, reducedMotion: 'reduce' });
    await page.goto(`${site}/?atmosphere=${atmosphere}&covers=own&still=off`);
    await page.waitForSelector('#game.scene-settled', { state: 'attached', timeout: 120_000 });
    const data = await page.evaluate(() => {
      const { THREE, sleeves, draw, renderer } = afterHours.room.debug;
      const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
      white.colorSpace = THREE.SRGBColorSpace; white.needsUpdate = true;
      for (const s of sleeves) s.material[4].map = white;
      draw();
      return renderer.domElement.toDataURL('image/webp', .78);
    });
    await writeFile(`assets/stills/${atmosphere}${suffix}.webp`, Buffer.from(data.split(',')[1], 'base64'));
    await page.close();
  }
}));
await browser.close();
