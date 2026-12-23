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
  test(`records ${half[0] + 1} to ${half[5] + 1} can be clicked, and carry their own album's label`, async ({ page }) => {
    await open(page);
    for (const i of half) {
      const box = await record(page, i).boundingBox();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await seated(page);
      const r = await page.evaluate(i => {
        const { flights, disc, sleeves } = afterHours.room.debug;
        return { current: flights.current, visible: flights.visibleDiscs(), album: disc.label.map === sleeves[i].material[4].map };
      }, i);
      expect(r).toEqual({ current: i, visible: [i], album: true });
      await page.keyboard.press('Escape');
      await expect(page.locator('#game')).toHaveAttribute('data-view', 'shelves');
    }
  });
}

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
    const { flights, disc: one, sleeves, advance } = afterHours.room.debug;
    const out = [];
    for (const i of [0, 5, 6, 11, 2]) {
      document.querySelector(`[data-record="${i}"]`).click();
      let last = null, before = [0, 0, 0], jump = 0, copies = 0, turnedBack = false;
      for (let k = 0; k < 700; k++) {
        advance(16);
        const disc = one.index === i ? one : null;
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

/* Watches a swap frame by frame. Each frame is named for the one thing happening in it. */
const watchSwap = (page, ms) => page.evaluate(ms => {
  const { flights, turntable, sleeves, disc, advance } = afterHours.room.debug;
  const out = { order: [], twoOut: 0, jump: 0, turn: 0, titles: [], status: [], ms: 0 };
  let last = null;
  for (let t = 0; t < ms; t += 16) {
    advance(16);
    const { spin, yaw, pitch } = turntable.state;
    const away = sleeves.map((s, i) => i).filter(i => Math.abs(sleeves[i].position.x - sleeves[i].userData.home.x) > .001 || sleeves[i].position.z - sleeves[i].userData.home.z > .17);
    const now = { spin, yaw, pitch, index: disc.index, p: flights.progress(disc.index), at: disc.group.position.clone(), q: disc.group.quaternion.clone(), shown: disc.group.visible };
    if (away.length > 1 || (away.length && away[0] !== disc.index)) out.twoOut++;
    if (last) {
      const arm = Math.abs(now.yaw - last.yaw) + Math.abs(now.pitch - last.pitch) > .0005, moved = now.index === last.index && now.p !== last.p;
      const does = [last.spin > 0 && spin < last.spin && 'slows', arm && 'arm', moved && `${now.index} ${now.p < last.p ? 'home' : 'out'}`].filter(Boolean).join(' + ');
      if (does && out.order.at(-1) !== does) out.order.push(does);
      if (now.shown && last.shown && now.index === last.index) { out.jump = Math.max(out.jump, now.at.distanceTo(last.at)); out.turn = Math.max(out.turn, now.q.angleTo(last.q)); }
    }
    for (const [list, id] of [[out.titles, 'song'], [out.status, 'playerStatus']]) { const text = document.getElementById(id).textContent; if (list.at(-1) !== text) list.push(text); }
    last = now;
    if (!out.ms && afterHours.room.seated()) out.ms = t;
  }
  return { ...out, current: flights.current, seated: afterHours.room.seated(), visible: flights.visibleDiscs(), home: sleeves.every((s, i) => i === disc.index || s.position.distanceTo(s.userData.home) < .001) };
}, ms);

/* With the clock taken over, someone has to bring the needle down. */
const needleDown = page => expect.poll(() => page.evaluate(() => { if (afterHours.player.status === 'starting') afterHours.room.debug.advance(200); return afterHours.player.status; }), { intervals: [50] }).toBe('playing');

test('swapping records happens one step at a time', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page);
  await takeOverClock(page);
  await page.evaluate(() => { document.querySelector('[data-record="3"]').click(); afterHours.room.debug.advance(6000); });
  await page.locator('#start').click();
  await needleDown(page);
  await page.evaluate(() => afterHours.room.debug.advance(6000));
  expect(await page.evaluate(() => afterHours.room.debug.turntable.needleIsDown())).toBe(true);
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.querySelector('[data-record="9"]').click());
  const r = await watchSwap(page, 14000);
  expect(r.order).toEqual(['slows', 'arm', '3 home', '9 out']);
  expect(r.twoOut).toBe(0);
  expect(r.jump).toBeLessThan(.12);
  expect(r.turn).toBeLessThan(.12);
  expect(r.titles).toEqual(['Test Of Time']);
  expect(r.status.slice(0, 2)).toEqual(['Returning Easy On Me first', 'On its way to the turntable']);
  expect(r).toMatchObject({ current: 9, seated: true, visible: [9], home: true });
  expect(r.ms).toBeLessThan(10_500);
  await expect.poll(() => status(page)).toBe('ready');
  await page.locator('#start').click();
  await needleDown(page);
});

test('choosing quickly never puts two records in the air, and the last choice wins', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page);
  await takeOverClock(page);
  const pick = async (i, ms) => {
    await page.evaluate(i => { dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); document.querySelector(`[data-record="${i}"]`).click(); }, i);
    const r = await watchSwap(page, ms);
    expect(r.twoOut, `record ${i}`).toBe(0);
    expect(r.jump, `record ${i}`).toBeLessThan(.12);
    expect(r.titles, `record ${i}`).toHaveLength(1);
    return r;
  };
  // Changing your mind on the shelf, in the air, and while the first record is going home.
  let r;
  for (const [i, ms] of [[1, 6000], [8, 400], [4, 1500], [10, 100], [2, 2600], [7, 1200], [0, 12000]]) r = await pick(i, ms);
  expect(r).toMatchObject({ current: 0, seated: true, visible: [0], home: true, titles: ['When I Was Your Man'] });
  // Going back to the record that is on its way home turns it round.
  await pick(5, 2500);
  r = await pick(0, 8000);
  expect(r.order.at(-1)).toBe('0 out');
  expect(r.order.some(x => x.startsWith('5'))).toBe(false);
  expect(r).toMatchObject({ current: 0, seated: true, visible: [0], home: true });
});

test('the record turns only while music plays, and the arm lifts, swings, then lowers', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page);
  await takeOverClock(page);
  await page.evaluate(() => { document.querySelector('[data-record="2"]').click(); afterHours.room.debug.advance(6000); });
  const arm = () => page.evaluate(() => { const { turntable, advance } = afterHours.room.debug; advance(4000); return { ...turntable.state, home: turntable.armIsHome() }; });
  expect(await arm()).toMatchObject({ spin: 0, home: true, down: false });
  await page.locator('#start').click();
  await needleDown(page);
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

/* Steps the turntable by hand in real time, noting each change. The audio element is asked,
   not the page's own status, so this is what would be heard. */
const watchNeedle = (page, ms) => page.evaluate(async ms => {
  const { turntable: { state, armIsHome }, advance } = afterHours.room.debug, { player } = afterHours, seen = [];
  let early = 0, late = 0;
  for (let t = 0; t < ms; t += 32) {
    advance(32);
    await new Promise(done => setTimeout(done, 32));
    const sounding = !player.audio.paused && !player.audio.muted, spin = state.spin === 0 ? 'still' : state.spin > 3.4 ? 'full speed' : 'part speed';
    if (sounding && !state.down) early++;
    if (state.down && !sounding && player.status === 'starting') late++;
    const now = `${sounding ? 'music' : 'silent'}, needle ${state.down ? 'down' : 'up'}, arm ${armIsHome() ? 'home' : 'out'}, ${spin}`;
    if (seen.at(-1) !== now) seen.push(now);
  }
  return { seen, early, late, heard: window.heard.splice(0) };
}, ms);
const listen = page => page.evaluate(() => {
  const { deckSounds } = afterHours, play = deckSounds.play.bind(deckSounds);
  window.heard = [];
  deckSounds.play = name => { const heard = play(name); if (heard) window.heard.push(name); return heard; };
});
const slide = (page, to) => page.evaluate(to => { const s = document.getElementById('localSeek'); s.value = to; s.dispatchEvent(new Event('input')); }, to);

test('music waits for the needle: playing, pausing, seeking, stopping and the end of a side', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page);
  await takeOverClock(page);
  await listen(page);
  await page.evaluate(() => { document.querySelector('[data-record="3"]').click(); afterHours.room.debug.advance(6000); });
  const [music, hover] = ['music, needle down, arm out, full speed', 'silent, needle up, arm out, full speed'];

  await page.locator('#start').click();
  let r = await watchNeedle(page, 4000);
  expect(r.seen.at(-1)).toBe(music);
  expect(r.seen.filter(x => x.startsWith('music'))).toEqual([music]);
  expect(r.seen).toContain('silent, needle up, arm home, part speed');            // the platter gathers speed first
  expect(r.early).toBe(0);
  expect(r.late).toBeLessThan(8);
  expect(r.heard).toEqual(['click', 'touch']);

  await page.locator('#start').click();
  r = await watchNeedle(page, 5000);
  expect(r.seen.at(-1)).toBe('silent, needle up, arm out, still');
  expect(r.heard).toEqual(['click', 'lift']);
  const at = await page.evaluate(() => afterHours.player.position);
  expect(at).toBeGreaterThan(0);

  await page.locator('#start').click();
  r = await watchNeedle(page, 3000);
  expect(r.seen.at(-1)).toBe(music);
  expect(r.early).toBe(0);
  expect(await page.evaluate(() => afterHours.player.position)).toBeGreaterThan(at);   // from where it was

  await slide(page, 700);
  r = await watchNeedle(page, 3000);
  expect(r.seen.at(-2)).toBe(hover);
  expect(r.seen.at(-1)).toBe(music);
  expect(r.early).toBe(0);
  expect(r.heard).toEqual(['lift', 'touch']);
  expect(await page.evaluate(() => afterHours.player.position / afterHours.player.duration)).toBeCloseTo(.7, 1);

  await slide(page, 998);
  await expect.poll(() => page.evaluate(() => { afterHours.room.debug.advance(100); return afterHours.player.status; })).toBe('ended');
  await page.evaluate(() => { window.heard.length = 0; });
  r = await watchNeedle(page, 8000);
  expect(r.seen).toEqual(['silent, needle down, arm out, full speed', hover, 'silent, needle up, arm home, full speed', 'silent, needle up, arm home, part speed', 'silent, needle up, arm home, still']);
  expect(r.heard).toEqual(['lift']);

  await page.locator('#start').click();
  await watchNeedle(page, 2600);
  expect(await page.evaluate(() => [afterHours.player.status, afterHours.player.position < 3])).toEqual(['playing', true]);   // from the top again
  await page.locator('#stop').click();
  r = await watchNeedle(page, 5000);
  expect(r.seen.at(-1)).toBe('silent, needle up, arm home, still');
  expect(r.heard.slice(-2)).toEqual(['click', 'lift']);
});

test('changing your mind while the needle is on its way never leaves music behind', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page);
  await takeOverClock(page);
  await listen(page);
  await page.evaluate(() => { document.querySelector('[data-record="3"]').click(); afterHours.room.debug.advance(6000); });
  for (const id of ['start', 'stop']) {                                    // press play, then cancel it either way
    await page.locator('#start').click();
    await watchNeedle(page, 700);
    await page.locator(`#${id}`).click();
    const r = await watchNeedle(page, 4500);
    expect(r.seen.some(x => x.startsWith('music')), id).toBe(false);
    expect(r.seen.at(-1), id).toBe('silent, needle up, arm home, still');
    expect(await status(page), id).toBe('ready');
  }
  await page.locator('#start').click();                                      // swap with the arm in the air
  await watchNeedle(page, 700);
  await page.evaluate(() => { document.getElementById('back').click(); document.querySelector('[data-record="9"]').click(); document.getElementById('start').click(); });
  let r = await watchNeedle(page, 800);
  expect(r.seen.some(x => x.startsWith('music'))).toBe(false);
  await page.evaluate(() => afterHours.room.debug.advance(10_000));
  r = await watchNeedle(page, 4000);
  expect(r.early).toBe(0);
  expect(await page.evaluate(() => [afterHours.player.status, afterHours.player.source.title])).toEqual(['playing', 'Test Of Time']);
  await slide(page, 998);                                                    // swap while the record turns out its last moments
  await expect.poll(() => page.evaluate(() => { afterHours.room.debug.advance(100); return afterHours.player.status; })).toBe('ended');
  await page.evaluate(() => { document.getElementById('back').click(); document.querySelector('[data-record="1"]').click(); });
  await page.evaluate(() => afterHours.room.debug.advance(14_000));
  expect(await page.evaluate(() => [afterHours.room.seated(), afterHours.player.source.title, afterHours.player.audio.paused])).toEqual([true, 'LIMBO', true]);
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
    const measure = () => page.evaluate(() => {
      const { turntable, camera, frame, THREE } = afterHours.room.debug;
      frame(); camera.updateMatrixWorld();
      const xs = [], ys = [];
      for (const x of [-1.1, 1.1]) for (const z of [-0.86, 0.86]) for (const y of [0.05, 0.62]) {
        const p = turntable.root.localToWorld(new THREE.Vector3(x, y, z)).project(camera);
        xs.push((p.x + 1) / 2 * innerWidth); ys.push((1 - p.y) / 2 * innerHeight);
      }
      return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
    });
    const check = deck => {
      expect(deck.left).toBeGreaterThanOrEqual(0);
      expect(deck.top).toBeGreaterThanOrEqual(0);
      if (width < 700) expect(deck.bottom).toBeLessThanOrEqual(panel.y); else expect(deck.right).toBeLessThanOrEqual(panel.x);
    };
    const panel = await page.locator('#player').boundingBox();
    check(await measure());
    // And from the shelves, while one record is put away for another.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await takeOverClock(page);
    await page.evaluate(() => { document.getElementById('back').click(); afterHours.room.debug.advance(3000); document.querySelector('[data-record="7"]').click(); afterHours.room.debug.advance(1600); });
    expect(await page.evaluate(() => afterHours.room.returning())).toBe(0);
    check(await measure());
  });
}
