import * as THREE from 'three';
import { RoundedBoxGeometry } from '../../vendor/RoundedBoxGeometry.js';
import { createRoom, placeholderCover, sleeveHome, SLEEVE_SIZE, SLEEVE_TURN } from './room.js';
import { createMaterials, createEnvironment } from './materials.js';
import { createTurntable, createDisc, SEAT } from './turntable.js';
import { createChoreography, TURN_TO_DECK } from './choreography.js';
import { ATMOSPHERES, DEFAULT_ATMOSPHERE } from './atmospheres.js';

const DECK_POSITION = new THREE.Vector3(0, 0.795, 2.4);
const ease = t => t * t * (3 - 2 * t);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

/* Builds the 3D room. Throws if WebGL is unavailable; the caller then keeps the
   flat room. Callbacks: onRecord(i), onHover(i), onControl(name), onLeave(),
   onSeated(i), onLost(), getProgress(). */
export async function createScene({ host, before, records, atmosphere, ...on }) {
  const canvas = document.createElement('canvas');
  canvas.id = 'world3d';
  canvas.setAttribute('aria-hidden', 'true');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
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
  const room = createRoom(scene, materials.cabinet);
  const turntable = createTurntable(materials);
  turntable.root.position.copy(DECK_POSITION);
  scene.add(turntable.root);
  // Soft occlusion where the plinth meets the cabinet.
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(3, 2.5), new THREE.MeshBasicMaterial({ map: contactShadow(), transparent: true, depthWrite: false }));
  contact.rotation.x = -Math.PI / 2;
  contact.position.set(0, DECK_POSITION.y + .002, DECK_POSITION.z);
  scene.add(contact);

  /* ---------- Sleeves ---------- */
  const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const board = color => new THREE.MeshStandardMaterial({ color, roughness: .9 });
  const [edge, spineBack] = [board('#d0c5b5'), board('#1b1511')];
  const sleeveGeometry = new RoundedBoxGeometry(...SLEEVE_SIZE, 2, .008);
  const covers = [];
  const sleeves = records.map((record, i) => {
    const front = new THREE.MeshStandardMaterial({ map: placeholderCover(record), roughness: .72 });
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
  const discs = [0, 1, 2].map(() => {
    const disc = createDisc(materials);
    scene.add(disc.group);
    return disc;
  });
  const setLabel = (disc, i) => { disc.label.map = covers[i]; disc.label.needsUpdate = true; };
  const seat = SEAT.clone().add(DECK_POSITION);
  const flights = createChoreography({ sleeves, discs, seat, turn: SLEEVE_TURN, onSeated: i => on.onSeated?.(i) });

  /* ---------- State ---------- */
  let motor = 'stopped', hover = -1, focused = -1, view = 'shelves', blend = 0, dirty = 3;
  let inset = { right: 0, bottom: 0 }, seatedSpin = 0, shadowsStale = true;
  const invalidate = (frames = 2) => { dirty = Math.max(dirty, frames); };
  addEventListener('afterhours:invalidate', () => invalidate());

  /* ---------- Atmosphere ---------- */
  const environment = createEnvironment(renderer, materials);
  const { lights } = room;
  let light = null, fade = null;
  const parse = def => ({
    exposure: def.exposure, fog: def.fog, envLevel: def.envLevel, background: new THREE.Color(def.background),
    ...Object.fromEntries(['hemi', 'ambient', 'lamp', 'side', 'glow', 'lantern', 'globe', 'shelf', 'key'].map(k => {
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
    shadowsStale = true;
    renderer.toneMappingExposure = s.exposure;
    scene.background.copy(s.background);
    scene.fog.color.copy(s.background);
    scene.fog.density = s.fog;
    lights.hemi.color.copy(s.hemi.color); lights.hemi.groundColor.copy(s.hemi.ground); lights.hemi.intensity = s.hemi.level;
    for (const k of ['ambient', 'lamp', 'side', 'glow', 'lantern', 'globe', 'key']) {
      lights[k].color.copy(s[k].color);
      lights[k].intensity = s[k].level;
      if (s[k].position) lights[k].position.copy(s[k].position);
    }
    for (const k of ['shelfTop', 'shelfLow']) { lights[k].color.copy(s.shelf.color); lights[k].intensity = s.shelf.level; }
    room.globeMat.emissiveIntensity = Math.min(1.2, s.globe.level * .2);
    room.lanternMat.emissiveIntensity = Math.min(.55, s.lantern.level * .055);
    environment.setIntensity(s.envLevel);
    invalidate();
  }
  async function setAtmosphere(id, { immediate = false } = {}) {
    const def = ATMOSPHERES[id] || ATMOSPHERES[DEFAULT_ATMOSPHERE];
    const target = parse(def);
    if (immediate || reduced.matches || !light) paint(target);
    else fade = { from: light, to: target, t: 0 };
    await environment.apply(def.env);
  }

  /* ---------- Framing ---------- */
  const size = { w: 1, h: 1 };
  function resize() {
    size.w = host.clientWidth || innerWidth;
    size.h = host.clientHeight || innerHeight;
    const compact = size.w < 700;
    wall.fov = compact ? 63 : 48;
    wall.position.z = size.w >= 700 && size.w < 1100 ? 11.25 : 7.8;
    renderer.setPixelRatio(Math.min(devicePixelRatio, compact ? 1.5 : 1.75));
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
    camera.setViewOffset(size.w, size.h, inset.right / 2 * t, (inset.bottom / 2 - drop) * t, size.w, size.h);
    camera.updateProjectionMatrix();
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
    const hit = pick(event, [turntable.root, ...discs.filter(d => d.group.visible).map(d => d.group)])[0];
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
    const saved = blend;
    blend = 0; frame(); camera.updateMatrixWorld();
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
    blend = saved; frame();
    return rects;
  }

  /* ---------- Loop ---------- */
  const clock = new THREE.Clock();
  let lastYaw = 0, lastPitch = 0;
  function step(dt) {
    let moving = false;
    const instant = reduced.matches;
    const mark = () => { moving = shadowsStale = true; };
    if (fade) {
      fade.t = Math.min(1, fade.t + dt / 1.8);
      paint(mix(fade.from, fade.to, ease(fade.t)));
      if (fade.t === 1) fade = null;
      mark();
    }
    if (flights.update(dt, { armClear: turntable.armIsHome(), instant })) mark();

    const playing = motor === 'playing', cued = motor === 'paused';
    if (turntable.update(dt, { playing, cued, progress: on.getProgress?.() ?? 0, instant })) moving = true;
    // A turning record casts the same shadow, so only moving parts redraw it.
    if (Math.abs(turntable.state.yaw - lastYaw) + Math.abs(turntable.state.pitch - lastPitch) > .0015) {
      lastYaw = turntable.state.yaw; lastPitch = turntable.state.pitch; mark();
    }
    for (const disc of discs) if (disc.index >= 0 && flights.progress(disc.index) === 1) {
      if (seatedSpin !== turntable.platter.rotation.y) {
        disc.group.rotation.set(0, turntable.platter.rotation.y, 0);
        seatedSpin = turntable.platter.rotation.y;
      }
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

    const follow = view === 'deck' && (flights.current < 0 || flights.progress(flights.current) > TURN_TO_DECK) ? 1 : 0;
    if (blend !== follow) {
      blend = instant ? follow : THREE.MathUtils.clamp(blend + Math.sign(follow - blend) * dt / 1.7, 0, 1);
      if (Math.abs(blend - follow) < .001) blend = follow;
      moving = true;
    }
    return moving;
  }
  function tick() {
    if (lost) return;
    requestAnimationFrame(tick);
    const moving = step(Math.min(.1, clock.getDelta()));
    if (moving) dirty = Math.max(dirty, 1);
    if (dirty <= 0) return;                  // nothing changed, so leave the GPU alone
    dirty--;
    frame();
    if (shadowsStale) { renderer.shadowMap.needsUpdate = true; shadowsStale = false; }
    renderer.render(scene, camera);
    stats.frames++;
  }
  const stats = { frames: 0 };

  resize();
  new ResizeObserver(() => { resize(); on.onResize?.(); }).observe(host);
  await setAtmosphere(atmosphere, { immediate: true });
  frame();
  renderer.shadowMap.needsUpdate = true;
  await renderer.compileAsync(scene, camera).catch(() => {});
  renderer.render(scene, camera);
  requestAnimationFrame(tick);

  const loader = new THREE.TextureLoader().setCrossOrigin('anonymous');
  return {
    kind: '3d',
    setCover(i, url) {
      loader.load(url, texture => {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = maxAnisotropy;
        covers[i]?.dispose();
        covers[i] = sleeves[i].material[4].map = texture;
        for (const d of discs) if (d.index === i) setLabel(d, i);
        invalidate();
      }, undefined, () => {});
    },
    fetch: i => { focused = hover = -1; invalidate(); return flights.fetch(i, setLabel); },
    putBack: () => { flights.putBack(); invalidate(); },
    seated: () => flights.seated(),
    setView(next) { view = next; invalidate(); },
    setInset(next) { inset = next; invalidate(); },
    setMotor(value) { motor = value; invalidate(); },
    setHover(i) { hover = i; invalidate(); },
    setFocus(i) { focused = i; invalidate(); },
    press(name) { turntable.press(name); invalidate(); },
    refresh: () => invalidate(),
    sleeveRects, setAtmosphere,
    debug: { THREE, renderer, scene, camera, sleeves, discs, flights, turntable, stats, invalidate, frame, advance(ms) { for (; ms > 0; ms -= 16) step(.016); invalidate(); }, get blend() { return blend; } },
  };
}

function contactShadow() {
  const c = document.createElement('canvas');
  c.width = 384; c.height = 320;
  const p = c.getContext('2d');
  p.filter = 'blur(12px)';
  p.fillStyle = 'rgba(0,0,0,.82)';
  p.fillRect(384 * (.5 - 1.1 / 3), 320 * (.5 - .86 / 2.5), 384 * 2.2 / 3, 320 * 1.72 / 2.5);
  return new THREE.CanvasTexture(c);
}
