import { test, expect, open, record, seated, status, takeOverClock } from './helpers.mjs';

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
  test(`records ${half[0] + 1} to ${half[5] + 1} can be clicked and carry their own label`, async ({ page }) => {
    await open(page);
    for (const i of half) {
      const box = await record(page, i).boundingBox();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await seated(page);
      const r = await page.evaluate(i => {
        const { flights, discs, sleeves } = afterHours.room.debug;
        const disc = discs.find(d => d.index === i);
        return { current: flights.current, visible: flights.visibleDiscs(), match: disc.label.map === sleeves[i].material[4].map };
      }, i);
      expect(r).toEqual({ current: i, visible: [i], match: true });
      await page.keyboard.press('Escape');
      await expect(page.locator('#game')).toHaveAttribute('data-view', 'shelves');
    }
  });
}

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

test('changing atmosphere keeps the record and the music', async ({ page }) => {
  await open(page);
  await record(page, 3).click();
  await seated(page);
  await page.locator('#start').click();
  await expect.poll(() => status(page)).toBe('playing');
  for (const a of ['golden-hour', 'rainy-night', 'slow-mornings', 'midnight-sessions']) {
    await page.evaluate(a => afterHours.room.setAtmosphere(a), a);
    expect(await page.evaluate(() => [afterHours.loaded, afterHours.player.status, afterHours.room.seated()])).toEqual([3, 'playing', true]);
  }
});

test('no frames are drawn while nothing moves', async ({ page }) => {
  await open(page);
  await page.waitForTimeout(2500);
  const count = () => page.evaluate(() => afterHours.room.debug.stats.frames);
  const before = await count();
  await page.waitForTimeout(1500);
  expect(await count()).toBe(before);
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
