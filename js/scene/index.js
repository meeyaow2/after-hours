import * as THREE from 'three';
import { RoundedBoxGeometry } from '../../vendor/RoundedBoxGeometry.js';
import { createRoom, placeholderCover, sleeveHome, SLEEVE_SIZE, SLEEVE_TURN } from './room.js';
import { createMaterials, createEnvironment, standard } from './materials.js';
import { createTurntable, createDisc, SEAT } from './turntable.js';
import { createChoreography, TURN_TO_DECK } from './choreography.js';
import { ATMOSPHERES, DEFAULT_ATMOSPHERE } from './atmospheres.js';
import { VIEWS } from './window.js';

const DECK_POSITION = new THREE.Vector3(0, 0.795, 2.4);
const ease = t => t * t * (3 - 2 * t);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

/* Builds the 3D room. Throws if WebGL is unavailable; the caller then keeps the
   flat room. Callbacks: onRecord(i), onHover(i), onControl(name), onLeave(),
   onSeated(i), onLost(), getProgress(). */
export async function createScene({ host, before, records, atmosphere, lampOn, cup, ...on }) {
  const canvas = document.createElement('canvas');
  canvas.id = 'world3d';
  canvas.setAttribute('aria-hidden', 'true');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  renderer.debug.checkShaderErrors = false;  // asking makes the browser wait for each one
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  host.insertBefore(canvas, before);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  scene.fog = new THREE.FogExp2('#000', .025);
  const camera = new THREE.PerspectiveCamera(48, 1, .08, 100);
  const wall = { position: new THREE.Vector3(0, 2.65, 7.8), look: new THREE.Vector3(0, 2.4, -2), fov: 48 };
  const deck = { position: new THREE.Vector3(0, 3.2, 5.95), look: new THREE.Vector3(0, 1.05, 2.42), fov: 40 };

  const materials = createMaterials();
  const room = createRoom(scene, materials, { cup });
  const turntable = createTurntable(materials);
  turntable.root.position.copy(DECK_POSITION);
  scene.add(turntable.root);

  /* ---------- Sleeves ---------- */
  const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const card = options => {
    const material = standard(options);
    material.userData.reflect = 0;
    materials.reflective.push(material);
    return material;
  };
  const board = color => card({ color, roughness: .9 });
  const [edge, spineBack] = [board('#d0c5b5'), board('#1b1511')];
  const sleeveGeometry = new RoundedBoxGeometry(...SLEEVE_SIZE, 2, .008);
  const covers = [];
  const sleeves = records.map((record, i) => {
    const front = card({ map: placeholderCover(record), roughness: .72 });
    const mesh = new THREE.Mesh(sleeveGeometry, [edge, edge, edge, edge, front, spineBack]);
    mesh.userData.record = i;
    mesh.userData.home = sleeveHome(i);
    mesh.position.copy(mesh.userData.home);
    mesh.rotation.y = SLEEVE_TURN;
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    covers[i] = front.map;
    return mesh;
  });
  const disc = createDisc(materials);        // only one record is ever out of its sleeve
  scene.add(disc.group);
  const setLabel = (disc, i) => { disc.label.map = covers[i]; };   // the album's own artwork
  const seat = SEAT.clone().add(DECK_POSITION);
  const flights = createChoreography({
    sleeves, disc, seat, turn: SLEEVE_TURN, platterAngle: () => turntable.platter.rotation.y,
    onSeated: i => { if (!restoring) on.onSeated?.(i); }, onReturned: i => on.onReturned?.(i),
  });

  /* ---------- State ---------- */
  let motor = 'stopped', hover = -1, focused = -1, view = 'shelves', blend = 0, dirty = 3;
  let inset = { right: 0, bottom: 0 }, insetGoal = inset, seatedSpin = 0, restoring = false;
  /* Three lights cast shadows. Each map is redrawn only when something in it has
     moved, and one at a time while things are moving. */
  const casters = [room.lights.fill, room.lights.key, room.lights.sun];
  const stale = new Set(casters);
  const modest = Math.min(innerWidth, innerHeight) < 700 || navigator.deviceMemory < 4;
  for (const { shadow } of casters) { shadow.autoUpdate = false; if (modest) shadow.mapSize.set(1024, 1024); }
  const shadowsMoved = () => casters.forEach(l => stale.add(l));
  const waiting = () => [...stale].filter(l => l.intensity > 0);
  function refreshShadows(some) {
    const due = waiting().slice(0, some ? 1 : 3);
    for (const light of due) { stale.delete(light); light.shadow.needsUpdate = true; }
    if (due.length) renderer.shadowMap.needsUpdate = true;
  }
  const invalidate = (frames = 2) => { dirty = Math.max(dirty, frames); };
  addEventListener('afterhours:invalidate', () => invalidate());

  /* ---------- Atmosphere ---------- */
  const environment = await createEnvironment(renderer, materials);
  const { lights } = room;
  const LIT = ['hemi', 'ambient', 'fill', 'sun', 'side', 'lamp', 'globe', 'strip', 'key'];
  let light = null, fade = null, baked = null;
  let lamp = 1, lampGoal = 1;                // 0 off, 1 on
  const tinted = (color, level = 1) => (color ? new THREE.Color(color).multiplyScalar(level) : new THREE.Color(0, 0, 0));
  const parse = def => ({
    exposure: def.exposure, fog: def.fog, envLevel: def.envLevel, background: new THREE.Color(def.background),
    rain: def.rain, viewGain: def.viewGain, bounce: def.bounce,
    view: Object.fromEntries(VIEWS.map(v => [v, v === def.view ? 1 : 0])),
    env: { apartment: tinted(def.env.apartment), hall: tinted(def.env.hall), softbox: tinted(def.env.softbox, def.env.softboxLevel) },
    ...Object.fromEntries(LIT.map(k => {
      const v = def[k], last = v[v.length - 1];
      return [k, {
        color: new THREE.Color(v[0]), ground: k === 'hemi' ? new THREE.Color(v[1]) : null,
        level: k === 'hemi' ? v[2] : v[1], position: Array.isArray(last) ? new THREE.Vector3(...last) : null,
      }];
    })),
  });
  const mix = (x, y, t) => {
    if (x === null) return null;
    if (typeof x === 'number') return x + (y - x) * t;
    if (x.isColor || x.isVector3) return x.clone().lerp(y, t);
    return Object.fromEntries(Object.keys(x).map(k => [k, mix(x[k], y[k], t)]));
  };
  function paint(s) {
    light = s;
    // The hanging lamp lights the room around it, not only its own shade.
    const spill = 1 - s.bounce * (1 - lamp);
    renderer.toneMappingExposure = s.exposure;
    scene.background.copy(s.background);
    scene.fog.color.copy(s.background);
    scene.fog.density = s.fog;
    lights.hemi.groundColor.copy(s.hemi.ground);
    for (const k of ['hemi', 'ambient', 'fill', 'sun', 'side', 'lamp', 'globe', 'key']) {
      lights[k].color.copy(s[k].color);
      lights[k].intensity = s[k].level * (k === 'lamp' ? lamp : k === 'hemi' || k === 'ambient' || k === 'fill' ? spill : 1);
      if (s[k].position && !lights[k].position.equals(s[k].position)) { lights[k].position.copy(s[k].position); if (lights[k].castShadow) stale.add(lights[k]); }
    }
    for (const k of ['shelfTop', 'shelfLow']) { lights[k].color.copy(s.strip.color); lights[k].intensity = s.strip.level; }
    room.shelfGlow.color.copy(s.strip.color);
    room.shelfGlow.opacity = Math.min(.5, .04 + s.strip.level * .15);
    room.globeMat.emissiveIntensity = Math.min(1.3, s.globe.level * .16);
    room.lamp.shade.emissive.copy(s.lamp.color);
    room.lamp.shade.emissiveIntensity = lamp * Math.min(.85, .3 + s.lamp.level * .025);
    room.lamp.bulb.emissiveIntensity = lamp * 3;
    const { uniforms } = room.view.material;
    uniforms.weight.value.set(...VIEWS.map(v => s.view[v]));
    uniforms.gain.value = s.viewGain;
    uniforms.rain.value = s.rain;
    room.cup?.steam.material.uniforms.tint.value.copy(s.fill.color).multiplyScalar(Math.min(1, .3 + s.hemi.level * .2));
    environment.setIntensity(s.envLevel * (1 - s.bounce * .5 * (1 - lamp)));
    invalidate();
  }
  function setAtmosphere(id, { immediate = false } = {}) {
    const def = ATMOSPHERES[id] || ATMOSPHERES[DEFAULT_ATMOSPHERE];
    const target = parse(def);
    if (immediate || reduced.matches || !light) {
      fade = null;
      paint(target);
      environment.bake(target.env);
    } else { fade = { from: light, to: target, t: 0 }; baked = 0; }
  }
  function setLamp(on, { immediate = false } = {}) {
    lampGoal = on ? 1 : 0;
    if (immediate || reduced.matches) { lamp = lampGoal; if (light) paint(light); }
    invalidate();
  }

  /* ---------- Framing ---------- */
  const size = { w: 1, h: 1 }, base = { x: 0, y: 0 };
  let finest = 1;
  function resize() {
    size.w = host.clientWidth || innerWidth;
    size.h = host.clientHeight || innerHeight;
    const compact = size.w < 700;
    wall.fov = compact ? 63 : 48;
    wall.position.z = size.w >= 700 && size.w < 1100 ? 11.25 : 7.8;
    finest = Math.min(devicePixelRatio, compact ? 1.5 : 1.75);
    renderer.setPixelRatio(finest);
    renderer.setSize(size.w, size.h, false);
    invalidate();
  }
  function frame() {
    const t = ease(blend);
    camera.position.lerpVectors(wall.position, deck.position, t);
    const look = wall.look.clone().lerp(deck.look, t);
    camera.lookAt(look);
    camera.aspect = size.w / size.h;
    // Fit the whole deck into the space the player leaves free.
    const freeW = Math.max(200, size.w - inset.right), freeH = Math.max(180, size.h - inset.bottom);
    const distance = deck.position.distanceTo(deck.look);
    const needed = Math.max(1.62 * size.h / freeW, 1.18 * size.h / freeH) / distance;
    const deckFov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(needed)), 30, 86);
    camera.fov = THREE.MathUtils.lerp(wall.fov, deckFov, t);
    // With height to spare, a phone shows the deck low, just above the player.
    const spare = Math.max(0, freeH - 1.18 * size.h / (Math.tan(THREE.MathUtils.degToRad(deckFov / 2)) * distance));
    const drop = size.w < 700 ? spare * 0.34 : 0;
    // The room moves over as the player opens, so the shelves stay in view too.
    base.x = inset.right / 2; base.y = inset.bottom * (.5 + .07 * (1 - t)) - drop * t;
    camera.setViewOffset(size.w, size.h, base.x, base.y, size.w, size.h);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  /* ---------- Pointer ---------- */
  const ray = new THREE.Raycaster(), point = new THREE.Vector2();
  function pick(event, targets) {
    const box = canvas.getBoundingClientRect();
    point.set((event.clientX - box.left) / box.width * 2 - 1, 1 - (event.clientY - box.top) / box.height * 2);
    ray.setFromCamera(point, camera);
    return ray.intersectObjects(targets, true);
  }
  const deckHit = event => {
    const hit = pick(event, [turntable.root, ...(disc.group.visible ? [disc.group] : [])])[0];
    if (!hit) return null;
    for (let o = hit.object; o; o = o.parent) {
      if (o.userData.action) return o.userData.action;
      if (o.name === 'Disc' || o.name === 'Headshell' || o === turntable.head) return 'record';
    }
    return 'deck';
  };
  canvas.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    const hit = deckHit(event);
    const useful = view === 'deck' ? hit && hit !== 'deck' : hit && flights.current >= 0;
    canvas.style.cursor = useful ? 'pointer' : 'default';
  });
  canvas.addEventListener('click', event => {
    const hit = deckHit(event);
    if (view === 'shelves') { if (hit) on.onDeck?.(); return; }
    if (hit === 'start' || hit === 'stop') { turntable.press(hit); on.onControl?.(hit); invalidate(); }
    else if (hit === 'record') on.onControl?.('start');
    else if (!hit) on.onLeave?.();
  });
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); lost = true; on.onLost?.(); });
  let lost = false;

  /* Screen rectangle of each sleeve in its shelf, for the real buttons on top. */
  function sleeveRects() {
    const saved = [blend, inset];
    blend = 0; inset = { right: 0, bottom: 0 }; frame(); camera.updateMatrixWorld();
    const [w, h] = SLEEVE_SIZE, corner = new THREE.Vector3();
    const rects = sleeves.map(s => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const x of [-w / 2, w / 2]) for (const y of [-h / 2, h / 2]) {
        corner.copy(s.userData.home).add(new THREE.Vector3(x, y, .04)).project(camera);
        const px = (corner.x + 1) / 2 * size.w, py = (1 - corner.y) / 2 * size.h;
        x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
      }
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    });
    [blend, inset] = saved; frame();
    return rects;
  }

  /* Where a box in the room falls on screen, or null when out of sight. */
  const corner = new THREE.Vector3();
  function onScreen({ min, max }, pad = 4) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
      corner.set(x, y, z).project(camera);
      const px = (corner.x + 1) / 2 * size.w, py = (1 - corner.y) / 2 * size.h;
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    }
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(size.w, x1 + pad); y1 = Math.min(size.h, y1 + pad);
    return x1 - x0 > 1 && y1 - y0 > 1 ? { x0, y0, x1, y1 } : null;
  }

  /* The same for the lamp, speakers and cup. Null when out of frame. */
  function propRects() {
    const saved = [blend, inset];
    blend = 0; inset = { right: 0, bottom: 0 }; frame(); camera.updateMatrixWorld();
    const corner = new THREE.Vector3();
    const measure = object => {
      if (!object) return null;
      const { min, max } = new THREE.Box3().setFromObject(object);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const x of [min.x, max.x]) for (const y of [min.y, Math.min(max.y, 4.25)]) for (const z of [min.z, max.z]) {
        corner.set(x, y, z).project(camera);
        const px = (corner.x + 1) / 2 * size.w, py = (1 - corner.y) / 2 * size.h;
        x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
      }
      return x0 < 0 || x1 > size.w ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    };
    const rects = { lamp: measure(room.lamp.root), left: measure(room.speakers[0]), right: measure(room.speakers[1]), cup: measure(room.cup && room.cup.root.children[0]) };
    [blend, inset] = saved; frame();
    return rects;
  }

  /* ---------- Loop ---------- */
  const clock = new THREE.Clock();
  let lastYaw = 0, lastPitch = 0, needle = false, arriving = false;
  const STILL = 0, TURNING = 1, MOVING = 2;  // nothing, only the turntable, or the room
  function step(dt, instant = reduced.matches) {
    let moving = STILL;
    const mark = () => { moving = MOVING; shadowsMoved(); };
    if (fade) {
      fade.t = Math.min(1, fade.t + dt / 2.6);
      paint(mix(fade.from, fade.to, ease(fade.t)));
      // Reflections are the costly part, so they follow in six steps.
      const stage = Math.ceil(fade.t * 6);
      if (stage !== baked) { baked = stage; environment.bake(light.env); }
      if (fade.t === 1) fade = null;
      moving = MOVING;
    }
    if (lamp !== lampGoal) {                 // a filament warms and cools; it does not blink
      lamp = THREE.MathUtils.damp(lamp, lampGoal, lampGoal ? 9 : 7, dt);
      if (Math.abs(lamp - lampGoal) < .004) lamp = lampGoal;
      paint(light);
      moving = MOVING;
    }
    if (flights.update(dt, { platterClear: turntable.isClear(), instant, setLabel })) mark();

    if (turntable.update(dt, { motor, leaving: flights.leaving(), progress: on.getProgress?.() ?? 0, instant })) moving ||= TURNING;
    if (turntable.needleIsDown() !== needle) { needle = !needle; on.onArm?.(needle ? 'touch' : 'lift'); }
    if (motor === 'starting' && turntable.needleIsSettled()) on.onNeedle?.();
    // A turning record casts the same shadow, so only moving parts redraw it.
    if (Math.abs(turntable.state.yaw - lastYaw) + Math.abs(turntable.state.pitch - lastPitch) > .0015) {
      lastYaw = turntable.state.yaw; lastPitch = turntable.state.pitch; shadowsMoved();
    }
    if (disc.index >= 0 && flights.progress(disc.index) === 1 && seatedSpin !== turntable.platter.rotation.y) {
      disc.group.rotation.set(0, turntable.platter.rotation.y, 0);
      seatedSpin = turntable.platter.rotation.y;
    }

    // The highlighted record eases forward on its shelf.
    sleeves.forEach((s, i) => {
      if (flights.has(i)) return;
      const active = view === 'shelves' && (i === hover || i === focused);
      const z = s.userData.home.z + (active ? .16 : 0), scale = active ? 1.055 : 1;
      if (Math.abs(s.position.z - z) < .0005 && Math.abs(s.scale.x - scale) < .0005) return;
      s.position.z = instant ? z : THREE.MathUtils.damp(s.position.z, z, 11, dt);
      s.scale.setScalar(instant ? scale : THREE.MathUtils.damp(s.scale.x, scale, 10, dt));
      mark();
    });

    if (inset !== insetGoal) {
      const { right, bottom } = insetGoal, ease = (from, to) => THREE.MathUtils.damp(from, to, 4.5, dt);
      const next = { right: ease(inset.right, right), bottom: ease(inset.bottom, bottom) };
      inset = instant || Math.abs(next.right - right) + Math.abs(next.bottom - bottom) < .5 ? insetGoal : next;
      moving = MOVING;
    }

    const follow = view === 'deck' && (flights.current < 0 || flights.progress(flights.current) > TURN_TO_DECK) ? 1 : 0;
    if (blend !== follow) {
      blend = instant ? follow : THREE.MathUtils.clamp(blend + Math.sign(follow - blend) * dt / 1.7, 0, 1);
      if (Math.abs(blend - follow) < .001) blend = follow;
      moving = MOVING;
    }
    return moving;
  }

  /* Rain and steam are gentle, so they run at 24 frames a second, and only
     while they can be seen. A device that struggles to draw them gets still
     glass and no steam instead. */
  const box = o => new THREE.Box3().setFromObject(o);
  const area = { deck: box(turntable.root).expandByVector(new THREE.Vector3(.06, .10, .06)), window: box(room.view), steam: null };
  if (room.cup) { const { x, y, z } = room.cup.root.position; area.steam = new THREE.Box3(new THREE.Vector3(x - .24, y + .26, z - .24), new THREE.Vector3(x + .24, y + 1.2, z + .24)); }
  const COOLS = 80;                          // seconds until the cup stops steaming
  let heat = COOLS, drift = 0, strain = 0, calm = false;
  function weather(dt) {
    const seen = [];
    if (reduced.matches || calm) return seen;
    const raining = light.rain > .01 && onScreen(area.window);
    if (raining) { room.view.material.uniforms.time.value += dt; seen.push(area.window); }
    if (room.cup && heat > 0) {
      heat = Math.max(0, heat - dt);
      const { uniforms } = room.cup.steam.material;
      uniforms.time.value += dt;
      uniforms.heat.value = Math.min(1, heat / 25, (COOLS - heat) / 2 + .02);
      room.cup.steam.visible = heat > 0;
      room.cup.steam.rotation.y = Math.atan2(camera.position.x - room.cup.root.position.x, camera.position.z - room.cup.root.position.z);
      if (onScreen(area.steam)) seen.push(area.steam);
    }
    return seen;
  }
  function warmCup() { heat = COOLS; invalidate(); }
  if (room.cup && reduced.matches) room.cup.steam.visible = false;

  /* Draws the whole room or, when only the rain, steam or turntable has moved,
     just those parts of the picture. */
  function draw(parts = null) {
    frame();
    if (!parts) {
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, size.w, size.h);
      renderer.render(scene, camera);
      stats.frames++;
      return;
    }
    const ratio = renderer.getPixelRatio(), { width: W, height: H } = canvas;
    renderer.setScissorTest(true);
    for (const at of parts.map(p => onScreen(p)).filter(Boolean)) {
      // Whole pixels, so each part lines up with the picture around it.
      const x = Math.floor(at.x0 * ratio), y = Math.floor(at.y0 * ratio);
      const w = Math.min(W, Math.ceil(at.x1 * ratio)) - x, h = Math.min(H, Math.ceil(at.y1 * ratio)) - y;
      for (const set of ['setViewport', 'setScissor']) renderer[set](x / ratio, (H - y - h) / ratio, w / ratio, h / ratio);
      camera.setViewOffset(size.w, size.h, base.x + x / ratio, base.y + y / ratio, w / ratio, h / ratio);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      stats.parts++;
    }
    frame();
  }

  /* While the room is moving, a slow device draws fewer pixels. The moment it
     rests it is drawn again at full sharpness. The turntable is never softened:
     if turning it is too much, it turns at half the frame rate. */
  const SOFTER = [Infinity, 1.25, 1, .75];
  let softness = 0, pace = 0, run = 0, halfRate = false, skipped = false, turned = 0;
  function measure(dt, moving) {
    run = moving ? run + 1 : 0;
    if (!run) { pace = 0; return; }
    if (run < 4) return;                     // the first frames after a rest prove nothing
    pace = pace ? pace * .85 + dt * .15 : dt;
    if (run < 14 || pace < 1 / 36) return;
    if (moving === MOVING && softness < 3) softness++;
    else if (moving === TURNING) halfRate = true;
    run = pace = 0;
  }
  function setSharpness(ratio) {
    if (Math.abs(renderer.getPixelRatio() - ratio) < .001) return;
    renderer.setPixelRatio(ratio);           // this clears the picture, so all of it is due
    dirty = Math.max(dirty, 1);
  }

  function tick() {
    if (lost) return;
    requestAnimationFrame(tick);
    const dt = Math.min(.1, clock.getDelta());
    if (!calm && !document.hidden) {
      strain = Math.max(0, strain + (dt > .06 ? 1 : -.5));
      if (strain > 40) { calm = true; if (room.cup) room.cup.steam.visible = false; invalidate(1); }
    }
    const moving = step(dt), parts = [];
    measure(dt, moving);
    if (moving === MOVING) dirty = Math.max(dirty, 1);
    else if (moving === TURNING) {
      skipped = halfRate && !skipped;
      if (!skipped) parts.push(area.deck);
      turned++;
    } else if (turned) { turned = 0; invalidate(1); }
    drift += dt;
    if (drift >= 1 / 24 && !document.hidden) { parts.push(...weather(drift)); drift = 0; }
    setSharpness(moving === MOVING ? Math.min(finest, SOFTER[softness]) : finest);
    if (!moving && waiting().length) dirty = Math.max(dirty, 1);
    if (dirty <= 0 && !parts.length) return; // nothing changed, so leave the GPU alone
    refreshShadows(!!moving);
    if (dirty > 0) { dirty--; draw(); } else draw(parts);
  }
  const stats = { frames: 0, parts: 0 };

  /* A graphics card finishes building a program the first time it is used. One
     material of each kind is drawn very small, with a pause after each, so the
     page stays quick to respond while the room gets ready behind it. */
  const drawn = () => new Promise(done => {
    const gl = renderer.getContext(), fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const check = () => (gl.isContextLost() || gl.clientWaitSync(fence, 0, 0) !== gl.TIMEOUT_EXPIRED ? done() : setTimeout(check, 6));
    setTimeout(check, 0);
  });
  async function warmUp() {
    await renderer.compileAsync(scene, camera).catch(() => {});
    const kinds = new Map(), meshes = [];
    scene.traverse(o => {
      if (!o.isMesh) return;
      meshes.push([o, o.frustumCulled]);
      for (const m of [].concat(o.material)) {
        const kind = [m.type, m.side, m.transparent, !!m.normalMap, !!m.bumpMap, m.isShaderMaterial && m.uuid].join();
        if (!kinds.has(kind)) kinds.set(kind, o);
      }
    });
    for (const [o] of meshes) o.layers.set(1);
    renderer.setViewport(0, 0, 8, 8);
    for (const o of kinds.values()) {
      o.layers.set(0); o.frustumCulled = false;
      renderer.render(scene, camera);
      await drawn();
      o.layers.set(1);
    }
    for (const [o, culled] of meshes) { o.layers.set(0); o.frustumCulled = culled; }
    renderer.setViewport(0, 0, size.w, size.h);
  }

  resize();
  new ResizeObserver(() => { resize(); on.onResize?.(); }).observe(host);
  setLamp(lampOn, { immediate: true });
  setAtmosphere(atmosphere, { immediate: true });
  frame();
  await drawn();
  await warmUp();
  refreshShadows();
  draw();
  await drawn();
  requestAnimationFrame(tick);

  const loader = new THREE.TextureLoader().setCrossOrigin('anonymous');
  return {
    kind: '3d',
    /* Resolves once the cover is in place, or has failed to load. */
    setCover: (i, url) => new Promise(done => {
      loader.load(url, texture => {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = maxAnisotropy;
        covers[i]?.dispose();
        covers[i] = sleeves[i].material[4].map = texture;
        if (disc.index === i) setLabel(disc, i);
        invalidate();
        done();
      }, undefined, done);
    }),
    /* Picks up where the flat room was: this record is already on the platter. */
    restore(i) {
      restoring = true;
      flights.fetch(i, setLabel);
      step(0, true);
      restoring = false;
      arriving = true;
      invalidate();
    },
    fetch: i => { focused = hover = -1; invalidate(); flights.fetch(i, setLabel); },
    putBack: () => { flights.putBack(); invalidate(); },
    seated: () => flights.seated(),
    returning: () => flights.returning(),
    setView(next) { view = next; invalidate(); },
    setInset(next) { if (next.right === insetGoal.right && next.bottom === insetGoal.bottom) return; insetGoal = next; invalidate(); },
    setMotor(value) {
      if (arriving && value === 'playing') {   // the music never stopped, so the needle is already down
        turntable.update(0, { motor: value, progress: on.getProgress?.() ?? 0, instant: true });
        needle = true;
      }
      arriving = false;
      if (value === motor) return;
      motor = value;
      invalidate();
    },
    setHover(i) { hover = i; invalidate(); },
    setFocus(i) { focused = i; invalidate(); },
    press(name) { turntable.press(name); invalidate(); },
    refresh: () => invalidate(),
    sleeveRects, propRects, setAtmosphere, setLamp, warmCup,
    debug: { room, weather, draw, area, get softness() { return softness; }, set softness(v) { softness = v; }, get light() { return light; }, get lamp() { return lamp; }, get fading() { return !!fade; }, THREE, renderer, scene, camera, sleeves, disc, flights, turntable, stats, invalidate, frame, advance(ms) { for (; ms > 0; ms -= 16) step(.016); invalidate(); }, get blend() { return blend; } },
  };
}
