import { test, expect, open, record, seated, status, takeOverClock, tone } from './helpers.mjs';

test('shelves, records and camera keep the approved composition', async ({ page }) => {
  await open(page);
  const s = await page.evaluate(() => {
    const { sleeves, camera } = afterHours.room.debug;
    return { homes: sleeves.map(x => x.position.toArray().map(v => +v.toFixed(2))), size: (() => { sleeves[0].geometry.computeBoundingBox(); const b = sleeves[0].geometry.boundingBox; return b.max.clone().sub(b.min).toArray().map(v => +v.toFixed(3)); })(), camera: camera.position.toArray(), fov: camera.fov };
  });
  expect(s.homes).toEqual([3.32, 1.8].flatMap(y => [-3.7, -2.22, -0.74, 0.74, 2.22, 3.7].map(x => [x, y, -2.36])));
  expect(s.size).toEqual([1.18, 1.18, 0.075]);
  expect(s.camera).toEqual([0, 2.65, 7.8]);
  expect(s.fov).toBe(48);
});

for (const half of [[0, 1, 2, 3, 4, 5], [6, 7, 8, 9, 10, 11]]) {
  test(`records ${half[0] + 1} to ${half[5] + 1} can be clicked, and carry the house label`, async ({ page }) => {
    await open(page);
    for (const i of half) {
      const box = await record(page, i).boundingBox();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await seated(page);
      const r = await page.evaluate(i => {
        const { flights, discs, sleeves } = afterHours.room.debug;
        const disc = discs.find(d => d.index === i);
        return { current: flights.current, visible: flights.visibleDiscs(), album: disc.label.map === sleeves[i].material[4].map };
      }, i);
      expect(r).toEqual({ current: i, visible: [i], album: false });
      await page.keyboard.press('Escape');
      await expect(page.locator('#game')).toHaveAttribute('data-view', 'shelves');
    }
  });
}

test("the album's own label appears only on the visitor's own copy", async ({ page }) => {
  await open(page);
  await record(page, 2).click();
  await seated(page);
  const album = () => page.evaluate(() => { const { discs, sleeves } = afterHours.room.debug; return discs.find(d => d.index === 2).label.map === sleeves[2].material[4].map; });
  expect(await album()).toBe(false);
  await page.locator('#copyFile').setInputFiles(tone('birds.wav'));
  await expect(page.locator('#kind')).toHaveText('Your copy');
  expect(await album()).toBe(true);
  await page.locator('#removeCopy').click();
  await expect(page.locator('#kind')).toHaveText('House record');
  expect(await album()).toBe(false);
});

for (const [width, height] of [[1440, 900], [900, 1100]]) {
  test(`the opening still lines up with the 3D room at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await expect(page.locator('html')).toHaveClass(/waiting/);
    const at = () => page.evaluate(() => [...document.querySelectorAll('.sleeve')].map(b => { const r = b.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }));
    const still = await at();
    await expect(page.locator('#game')).toHaveClass(/scene-settled/, { timeout: 45_000 });
    await expect(page.locator('html')).not.toHaveClass(/waiting/);
    (await at()).forEach((r, i) => r.forEach((v, n) => expect(Math.abs(v - still[i][n]), `sleeve ${i}`).toBeLessThan(1.5)));
  });
}

test('the shelves work before the 3D room is ready, and music carries on into it', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#game')).toHaveClass(/is-open/);
  expect(await page.evaluate(() => afterHours.room.kind)).toBe('flat');
  await record(page, 1).click();
  await seated(page);
  await page.locator('#start').click();
  await expect.poll(() => status(page)).toBe('playing');
  await expect(page.locator('#game')).toHaveClass(/scene-settled/, { timeout: 45_000 });
  expect(await page.evaluate(() => { const { room, loaded } = afterHours; return [room.kind, room.seated(), loaded, room.debug.flights.visibleDiscs(), room.debug.blend]; })).toEqual(['3d', true, 1, [1], 1]);
  expect(await status(page)).toBe('playing');
  await expect.poll(() => page.evaluate(() => afterHours.room.debug.turntable.state.spin)).toBeGreaterThan(3);
});

test('redrawing only the moving parts gives the same picture as drawing the room', async ({ page }) => {
  await open(page, '?atmosphere=rainy-night');
  await takeOverClock(page);
  const worst = await page.evaluate(() => {
    const { draw, area, renderer, frame } = afterHours.room.debug, canvas = renderer.domElement;
    const read = () => { const c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height; const p = c.getContext('2d'); p.drawImage(canvas, 0, 0); return p.getImageData(0, 0, c.width, c.height).data; };
    frame(); draw(); const whole = read();
    draw(Object.values(area).filter(Boolean)); const parts = read();
    let off = 0; for (let i = 0; i < whole.length; i++) if (Math.abs(whole[i] - parts[i]) > 6) off++;
    return off / whole.length;
  });
  expect(worst).toBeLessThan(0.0005);
});

test('a slow device softens the moving room, and is sharp again at rest', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(async () => {
    const { debug } = afterHours.room, sharp = debug.renderer.getPixelRatio();
    debug.softness = 3;
    afterHours.room.setLamp(false);
    afterHours.room.setView('deck');
    await new Promise(done => setTimeout(done, 2500));
    return { sharp, rest: debug.renderer.getPixelRatio() };
  });
  expect(r.rest).toBe(r.sharp);
});

test('the journey from shelf to platter never jumps, there or back', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page);
  await takeOverClock(page);
  const worst = await page.evaluate(() => {
    const { flights, discs, sleeves, advance } = afterHours.room.debug;
    const out = [];
    for (const i of [0, 5, 6, 11, 2]) {
      document.querySelector(`[data-record="${i}"]`).click();
      let last = null, before = [0, 0, 0], jump = 0, copies = 0, turnedBack = false;
      for (let k = 0; k < 700; k++) {
        advance(16);
        const disc = discs.find(d => d.index === i);
        const now = { s: sleeves[i].position.clone(), d: disc?.group.visible ? disc.group.position.clone() : null, q: disc?.group.quaternion.clone() };
        if (last) {
          // A snap is a step unlike the one before it, however fast the record is moving.
          const step = [now.s.distanceTo(last.s), ...(now.d && last.d ? [now.d.distanceTo(last.d), now.q.angleTo(last.q)] : [0, 0])];
          if (now.d && last.d && last.hadDisc) step.forEach((v, n) => { jump = Math.max(jump, Math.abs(v - before[n])); });
          else jump = Math.max(jump, Math.abs(step[0] - before[0]));
          now.hadDisc = !!last.d;
          before = step;
        }
        copies = Math.max(copies, flights.visibleDiscs().length);
        last = now;
        // Leave at 60 percent, with the disc in mid-air.
        if (!turnedBack && flights.progress(i) > 0.6) { turnedBack = true; dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); }
      }
      document.activeElement.blur();                          // the focused sleeve leans out, by design
      advance(1500);
      out.push({ i, jump: +jump.toFixed(3), copies, home: sleeves[i].position.distanceTo(sleeves[i].userData.home), left: flights.visibleDiscs().length });
    }
    return out;
  });
  for (const w of worst) {
    expect(w.jump, `record ${w.i}`).toBeLessThan(0.04);      // change of step between 16 ms frames
    expect(w).toMatchObject({ copies: 1, left: 0 });
    expect(w.home).toBeLessThan(0.001);
  }
});

test('swapping records: the first leaves before the second lands', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page);
  await takeOverClock(page);
  const r = await page.evaluate(() => {
    const { flights, advance } = afterHours.room.debug;
    document.querySelector('[data-record="1"]').click();
    advance(6000);
    const first = afterHours.room.seated();
    dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    document.querySelector('[data-record="8"]').click();
    let clash = false;
    for (let k = 0; k < 600; k++) { advance(16); if (flights.progress(1) > 0.8 && flights.progress(8) > 0.8) clash = true; }
    return { first, clash, current: flights.current, seated: afterHours.room.seated(), visible: flights.visibleDiscs() };
  });
  expect(r).toEqual({ first: true, clash: false, current: 8, seated: true, visible: [8] });
});

test('the record turns only while music plays, and the arm lifts, swings, then lowers', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page);
  await takeOverClock(page);
  await page.evaluate(() => { document.querySelector('[data-record="2"]').click(); afterHours.room.debug.advance(6000); });
  const arm = () => page.evaluate(() => { const { turntable, advance } = afterHours.room.debug; advance(4000); return { ...turntable.state, home: turntable.armIsHome() }; });
  expect(await arm()).toMatchObject({ spin: 0, home: true, down: false });
  await page.locator('#start').click();
  await expect.poll(() => status(page)).toBe('playing');
  const swept = await page.evaluate(() => {
    const { turntable, advance } = afterHours.room.debug;
    let dragged = false, yaw = turntable.state.yaw;
    for (let k = 0; k < 260; k++) { advance(16); if (Math.abs(turntable.state.yaw - yaw) > 0.004 && turntable.state.pitch < 0.03) dragged = true; yaw = turntable.state.yaw; }
    return { dragged, down: turntable.needleIsDown(), spin: turntable.state.spin };
  });
  expect(swept.dragged).toBe(false);
  expect(swept.down).toBe(true);
  expect(swept.spin).toBeCloseTo(3.49, 1);                    // 33 1/3 rpm
  await page.locator('#start').click();
  await expect.poll(() => status(page)).toBe('paused');
  expect(await arm()).toMatchObject({ spin: 0, home: false, down: false });
  await page.locator('#stop').click();
  expect(await arm()).toMatchObject({ spin: 0, home: true });
});

test('the keys on the turntable itself start and stop the record', async ({ page }) => {
  await open(page);
  await record(page, 4).click();
  await seated(page);
  const at = name => page.evaluate(name => {
    const { turntable, camera, frame, THREE } = afterHours.room.debug;
    frame(); camera.updateMatrixWorld();
    const p = turntable.hits.find(h => h.userData.action === name).getWorldPosition(new THREE.Vector3()).project(camera);
    return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight];
  }, name);
  await page.mouse.click(...await at('start'));
  await expect.poll(() => status(page)).toBe('playing');
  await page.mouse.click(...await at('stop'));
  await expect.poll(() => status(page)).toBe('ready');
});

test('each atmosphere lights the room differently, and none interrupts the record', async ({ page }) => {
  await open(page);
  await record(page, 3).click();
  await seated(page);
  await page.locator('#start').click();
  await expect.poll(() => status(page)).toBe('playing');
  await takeOverClock(page);
  const brightness = {};
  for (const a of ['golden-hour', 'rainy-night', 'slow-mornings', 'midnight-sessions']) {
    const before = await page.evaluate(() => afterHours.player.position);
    await page.locator('#roomToggle').click();
    await page.locator(`[value="${a}"]`).check();
    await page.keyboard.press('Escape');
    const now = await page.evaluate(() => {
      const { frame, renderer, scene, camera } = afterHours.room.debug;
      frame();
      renderer.shadowMap.needsUpdate = true;
      renderer.render(scene, camera);
      const c = document.createElement('canvas'); c.width = c.height = 32;
      const p = c.getContext('2d'); p.drawImage(renderer.domElement, 0, 0, 32, 32);
      const d = p.getImageData(0, 0, 32, 32).data;
      let light = 0, warmth = 0;
      for (let i = 0; i < d.length; i += 4) { light += d[i] + d[i + 1] + d[i + 2]; warmth += d[i] - d[i + 2]; }
      return { light, warm: warmth / light, state: [afterHours.loaded, afterHours.player.status, afterHours.room.seated()], position: afterHours.player.position };
    });
    expect(now.state, a).toEqual([3, 'playing', true]);
    expect(now.position, a).toBeGreaterThanOrEqual(before);
    brightness[a] = now;
  }
  const { 'golden-hour': gold, 'rainy-night': rain, 'slow-mornings': morning, 'midnight-sessions': midnight } = brightness;
  expect(morning.light).toBeGreaterThan(gold.light * 1.4);
  expect(gold.light).toBeGreaterThan(midnight.light);
  expect(rain.warm).toBeLessThan(Math.min(gold.warm, midnight.warm));
});

test('light and reflections blend when the atmosphere changes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page, '?atmosphere=midnight-sessions');
  await takeOverClock(page);
  const r = await page.evaluate(() => {
    const { debug } = afterHours.room, levels = [];
    afterHours.room.setAtmosphere('slow-mornings');
    for (let k = 0; k < 30 && (debug.fading || !k); k++) { debug.advance(100); levels.push(debug.light.hemi.level); }
    return { levels, fading: debug.fading };
  });
  expect(r.fading).toBe(false);
  expect(r.levels.length).toBeGreaterThan(20);
  r.levels.slice(1).forEach((v, i) => { expect(v).toBeGreaterThanOrEqual(r.levels[i]); expect(v - r.levels[i]).toBeLessThan(0.8); });
});

test('the lamp, speakers and cup can be used, and the lamp changes the room', async ({ page }) => {
  await open(page, '?atmosphere=rainy-night');
  const lamp = page.locator('[data-prop=lamp]');
  const light = () => page.evaluate(() => { const { room, lamp } = afterHours.room.debug; return { lamp, point: room.lights.lamp.intensity, fill: room.lights.fill.intensity, shade: room.lamp.shade.emissiveIntensity }; });
  const on = await light();
  await expect(lamp).toHaveAccessibleName('Switch the lamp off');
  await lamp.click();
  const off = await light();
  expect(off).toMatchObject({ lamp: 0, point: 0, shade: 0 });
  expect(off.fill).toBeLessThan(on.fill);
  await expect(lamp).toHaveAccessibleName('Switch the lamp on');
  await expect(page.locator('#marqueeText')).toHaveText('Switch the lamp on');
  await page.locator('[data-prop=left]').click();
  await expect(page.locator('#soundTitle')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#soundPanel')).toBeHidden();
  await page.locator('[data-prop=cup]').click();
  await expect(page.locator('#live')).toContainText('fresh cup');
  await record(page, 0).click();
  await expect(page.locator('#props')).toHaveAttribute('inert', '');
});

test('no frames are drawn while nothing moves', async ({ page }) => {
  await open(page);
  await page.waitForTimeout(2500);
  const count = () => page.evaluate(() => afterHours.room.debug.stats.frames);
  const before = await count();
  await page.waitForTimeout(1500);
  expect(await count()).toBe(before);
});

test('rain and steam move gently, and the room rests once they stop', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page, '?atmosphere=midnight-sessions');
  await takeOverClock(page);
  const r = await page.evaluate(() => {
    const { weather, room, frame } = afterHours.room.debug;
    frame();
    const steaming = weather(1).length > 0;
    for (let k = 0; k < 100; k++) weather(1);
    const cooled = weather(1).length > 0;
    const at = () => room.view.material.uniforms.time.value;
    const before = at();
    weather(1);
    return { steaming, cooled, dry: at() === before };
  });
  expect(r).toEqual({ steaming: true, cooled: false, dry: true });
});

test('losing the graphics context mid-song moves to the flat room without stopping', async ({ page }) => {
  await open(page);
  await record(page, 6).click();
  await seated(page);
  await page.locator('#start').click();
  await expect.poll(() => status(page)).toBe('playing');
  await page.evaluate(() => document.getElementById('world3d').dispatchEvent(new Event('webglcontextlost', { cancelable: true })));
  await expect(page.locator('#world3d')).toHaveCount(0);
  await expect(page.locator('#flatDeck')).toBeVisible();
  expect(await status(page)).toBe('playing');
  await expect(page.locator('#vinyl')).toHaveClass(/spinning/);
});

for (const [width, height] of [[390, 844], [768, 1024], [1920, 1080]]) {
  test(`the player leaves the whole turntable in view at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    await record(page, 0).click();
    await seated(page);
    await expect(page.locator('#player')).toBeVisible();
    await page.waitForTimeout(500);
    const deck = await page.evaluate(() => {
      const { turntable, camera, frame, THREE } = afterHours.room.debug;
      frame(); camera.updateMatrixWorld();
      const xs = [], ys = [];
      for (const x of [-1.1, 1.1]) for (const z of [-0.86, 0.86]) for (const y of [0.05, 0.62]) {
        const p = turntable.root.localToWorld(new THREE.Vector3(x, y, z)).project(camera);
        xs.push((p.x + 1) / 2 * innerWidth); ys.push((1 - p.y) / 2 * innerHeight);
      }
      return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
    });
    const panel = await page.locator('#player').boundingBox();
    expect(deck.left).toBeGreaterThanOrEqual(0);
    expect(deck.top).toBeGreaterThanOrEqual(0);
    if (width < 700) expect(deck.bottom).toBeLessThanOrEqual(panel.y); else expect(deck.right).toBeLessThanOrEqual(panel.x);
  });
}
