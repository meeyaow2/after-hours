import * as THREE from 'three';
import { createWindowView, sunSlide } from './window.js';
import { canvasTexture, standard, matt, blank } from './materials.js';
import { createSpeaker, createLamp, createCup } from './objects.js';

/* The listening room: shelves, speakers, lantern, sideboard and screens.
   Shelf dimensions, spacing and record positions are fixed by design. Change
   them only when the composition itself is being redesigned. */
export const SLEEVE_SIZE = [1.18, 1.18, 0.075];
export const sleeveHome = i => new THREE.Vector3(-3.70 + (i % 6) * 1.48, i < 6 ? 3.32 : 1.80, -2.36);
export const SLEEVE_TURN = -0.05;

/* Earthen plaster: slow tonal drift, trowel marks and fine straw and sand. */
function plaster(tone) {
  let n = 43; const r = () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296;
  return canvasTexture(1024, 1024, (p, w, h) => {
    p.fillStyle = tone; p.fillRect(0, 0, w, h);
    // Drawn again across each edge, so the texture tiles without a seam.
    const around = (x, y, s, draw) => { for (const i of [-w, 0, w]) for (const j of [-h, 0, h]) if (x + i > -s && x + i < w + s && y + j > -s && y + j < h + s) draw(x + i, y + j); };
    for (let k = 0; k < 90; k++) {
      const s = 60 + r() * 170, v = r() > .5 ? '255,238,214' : '30,20,14', a = .015 + r() * .035;
      around(r() * w, r() * h, s, (x, y) => {
        const g = p.createRadialGradient(x, y, 0, x, y, s);
        g.addColorStop(0, `rgba(${v},${a})`); g.addColorStop(1, `rgba(${v},0)`);
        p.fillStyle = g; p.fillRect(x - s, y - s, s * 2, s * 2);
      });
    }
    p.lineCap = 'round';
    for (let k = 0; k < 420; k++) {
      const len = 30 + r() * 110, a = r() * .5 - .25;
      p.strokeStyle = r() > .5 ? `rgba(255,240,218,${r() * .035})` : `rgba(26,17,11,${r() * .05})`;
      p.lineWidth = 1 + r() * 5;
      around(r() * w, r() * h, 130, (x, y) => { p.beginPath(); p.arc(x, y + len, len, a - 1.8, a - 1.2); p.stroke(); });
    }
    for (let k = 0; k < 9000; k++) { p.fillStyle = r() > .5 ? `rgba(255,240,220,${r() * .12})` : `rgba(18,11,7,${r() * .16})`; p.fillRect(r() * w, r() * h, 1 + r() * 1.4, 1); }
  }, { srgb: true, repeat: [5, 2.4] });
}

/* Lays one continuous walnut texture across a box, sized in room units. */
function grain(geometry, along, across, offset = 0) {
  const { position: p, normal: n, uv } = geometry.attributes;
  for (let i = 0; i < p.count; i++) {
    const side = Math.abs(n.getX(i)) > .5, top = Math.abs(n.getY(i)) > .5;
    uv.setXY(i, (side ? p.getZ(i) : p.getX(i)) * along + .31 + offset, (top ? p.getZ(i) : p.getY(i)) * across + .5 + offset);
  }
}

export function createRoom(scene, materials, { cup: withCup = true } = {}) {
  const { cabinet } = materials;
  // Matt surfaces cover most of the screen, so they skip the cost of gloss.
  const glossy = (options, reflect) => {
    const material = standard(options);
    material.userData.reflect = reflect;
    materials.reflective.push(material);
    return material;
  };
  const m = (color, roughness = .8, reflect = 0) => (roughness >= .8 ? matt({ color }) : glossy({ color, roughness }, reflect));
  const wall = m('#ffffff', .95), sideWood = m('#5d4f45', .9), floorMat = m('#4a3d34', .66, .15), shelfMat = m('#87766a', .74);
  const joinery = m('#6a584c', .8);
  for (const w of [sideWood, floorMat, shelfMat, joinery]) w.map = materials.walnut.map;
  wall.map = plaster('#6b594b');
  const block = (w, h, d, material, x, y, z, cast = true) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    o.position.set(x, y, z); o.receiveShadow = true; o.castShadow = cast;
    scene.add(o);
    return o;
  };
  const point = (x, y, z, distance, decay = 2) => {
    const light = new THREE.PointLight(0xffffff, 0, distance, decay);
    light.position.set(x, y, z); scene.add(light);
    return light;
  };

  /* Walls, floor and shelves */
  block(30, 14, .34, wall, 0, 2, -3.5, false);
  const floor = block(30, .16, 25, floorMat, 0, -.12, -1.5, false).geometry;
  { const { position: p, uv } = floor.attributes; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getZ(i) * .16, p.getX(i) * 1.3); }
  block(30, .15, .05, joinery, 0, .03, -3.31, false);
  const seam = m('#120b07', 1);
  for (let x = -14; x < 15; x += .7) block(.012, .003, 24, seam, x, -.03, -1.6, false);
  grain(block(8.8, 3.2, .20, sideWood, 0, 2.6, -3.09).geometry, .24, .9, .2);
  for (const y of [1.03, 2.57, 4.1]) grain(block(8.95, .14, .48, shelfMat, 0, y, -2.79).geometry, .3, 1.3, y);
  for (const x of [-4.45, -2.967, -1.483, 0, 1.483, 2.967, 4.45]) grain(block(.13, 3.15, .52, shelfMat, x, 2.55, -2.8).geometry, 1.2, .3, x * .3);
  const shelfGlow = new THREE.MeshBasicMaterial({ map: blank, color: 0xb88251, transparent: true, opacity: .26, depthWrite: false });
  for (const y of [1.10, 2.64, 4.17]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(8.55, .018, .028), shelfGlow);
    strip.position.set(0, y, -2.50); scene.add(strip);
  }
  block(8, .025, 4.2, m('#2a241e', 1), 0, -.015, 2.4, false);

  /* Speakers */
  const speakers = [-5.6, 5.6].map(x => {
    const speaker = createSpeaker(materials);
    speaker.position.set(x, 0, -2.4);
    scene.add(speaker);
    return speaker;
  });

  /* Sideboard, globe lamp and plant */
  grain(block(2.1, .18, .78, shelfMat, 6.7, .75, -2.5).geometry, .3, 1.3);
  ['#6f5645', '#4b463c', '#93816b', '#46362e'].forEach((c, i) => block(.62, .075, .38, m(c), 6.4, .9 + i * .08, -2.4));
  const globeMat = glossy({ color: 0xffd9a2, emissive: 0xffb16b, emissiveIntensity: 1.6, roughness: 1 }, 0);
  const globe = new THREE.Mesh(new THREE.SphereGeometry(.29, 24, 14), globeMat);
  globe.position.set(7.18, 1.22, -2.3); scene.add(globe);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(.29, .29, .5, 40), joinery);
  pot.position.set(6.8, .33, -2.65); scene.add(pot);
  const leaves = m('#35473a', .8);
  for (let i = 0; i < 9; i++) {
    const a = i * Math.PI * 2 / 9;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(.15, 10, 8), leaves);
    leaf.scale.set(.42, 2.25, .58);
    leaf.position.set(6.8 + Math.sin(a) * .27, .95 + (i % 3) * .08, -2.65 + Math.cos(a) * .23);
    leaf.rotation.z = Math.sin(a) * .43;
    scene.add(leaf);
  }

  /* The window on the left, and its paper screen on the right */
  const slat = m('#33241a', .85);
  const paper = m('#a19280', 1);
  const view = createWindowView(2.63, 3.92);
  for (const [sideX, pane] of [[-8.15, view], [9.3, new THREE.Mesh(new THREE.PlaneGeometry(2.63, 3.92), paper)]]) {
    grain(block(3, 4.65, .13, joinery, sideX, 2.31, -3.20, false).geometry, .5, .16, .4);
    pane.position.set(sideX, 2.26, -3.105); scene.add(pane);
    for (let j = 0; j < 5; j++) block(2.65, .042, .035, slat, sideX, .47 + j * .89, -3.065, false);
    for (let j = -1; j <= 1; j++) block(.036, 3.96, .035, slat, sideX + j * .86, 2.26, -3.06, false);
  }

  /* Hanging lamp */
  const lamp = createLamp(materials, glossy);
  lamp.root.position.set(5.3, 3.91, -2.05);
  scene.add(lamp.root);

  /* Cabinet the turntable stands on */
  for (const [w, h, d, y] of [[5.4, .84, 2.35, .23], [5.55, .13, 2.48, .73]]) {
    grain(block(w, h, d, cabinet, 0, y, 2.4).geometry, .17, .68);
  }

  /* A cup of coffee beside the turntable */
  const cup = withCup ? createCup(glossy) : null;
  if (cup) { cup.root.position.set(1.72, .795, 2.05); scene.add(cup.root); }

  /* Where things stand, a little light is lost. */
  const contact = new THREE.MeshBasicMaterial({ map: contactShadow(), transparent: true, depthWrite: false });
  const rest = (x, y, z, w, d) => {                // w and d are the footprint
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w * 3 / 2.2, d * 2.5 / 1.72).rotateX(-Math.PI / 2), contact);
    o.position.set(x, y, z);
    scene.add(o);
  };
  rest(0, .797, 2.4, 2.2, 1.72);
  for (const x of [-5.6, 5.6]) rest(x, -.026, -2.42, .78, .72);
  if (cup) rest(cup.root.position.x, .7965, cup.root.position.z, .25, .25);

  /* Lights. Colours and levels come from the atmosphere. */
  const hemi = new THREE.HemisphereLight(); scene.add(hemi);
  const ambient = new THREE.AmbientLight(); scene.add(ambient);
  const fill = new THREE.SpotLight(0xffffff, 0, 22, Math.PI / 3.5, .76, 1);
  fill.position.set(0, 6.6, 4); fill.target.position.set(0, 1.8, -1.4);
  fill.castShadow = true;
  fill.shadow.mapSize.set(2048, 2048);
  fill.shadow.bias = -.0012; fill.shadow.normalBias = .03; fill.shadow.radius = 3;
  scene.add(fill, fill.target);
  // A narrow key from behind the deck. It rakes across the platter and stays off the shelves.
  const key = new THREE.SpotLight(0xffffff, 0, 12, .36, .85, 1.6);
  key.target.position.set(0, 1.1, 2.4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 1.5; key.shadow.camera.far = 8;
  key.shadow.bias = -.0004; key.shadow.normalBias = .004; key.shadow.radius = 4;
  scene.add(key, key.target);
  // Daylight or street light through a window out of frame, behind you.
  const sun = new THREE.SpotLight(0xffffff, 0, 0, .40, .25, 0);
  sun.target.position.set(.4, 1.9, -2.4);
  sun.map = sunSlide();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 4; sun.shadow.camera.far = 24;
  sun.shadow.bias = -.0008; sun.shadow.normalBias = .02; sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  const lights = {
    hemi, ambient, fill, key, sun,
    side: point(-6.4, 2.7, -1.3, 12),
    globe: point(7.18, 1.22, -2.3, 6), lamp: point(5.3, 3.60, -1.85, 11),
    shelfTop: point(0, 3.4, -.9, 5), shelfLow: point(0, 1.8, -.9, 5),
  };
  return { lights, shelfGlow, globeMat, view, paper, lamp, speakers, cup };
}

function contactShadow() {
  const c = document.createElement('canvas');
  c.width = 384; c.height = 320;
  const p = c.getContext('2d');
  // Only the blurred shadow of an off-canvas block is drawn. Safari has no canvas filters.
  p.shadowBlur = 26; p.shadowOffsetX = 1000; p.shadowColor = 'rgba(0,0,0,.82)';
  p.fillRect(384 * (.5 - 1.1 / 3) - 1000, 320 * (.5 - .86 / 2.5), 384 * 2.2 / 3, 320 * 1.72 / 2.5);
  return new THREE.CanvasTexture(c);
}

/* Printed card stands in until the artwork arrives, or if it never does. */
export function placeholderCover(record) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const p = c.getContext('2d');
  p.fillStyle = record.color; p.fillRect(0, 0, 512, 512);
  const g = p.createRadialGradient(320, 100, 0, 320, 100, 480);
  g.addColorStop(0, '#ffffff28'); g.addColorStop(1, '#00000055');
  p.fillStyle = g; p.fillRect(0, 0, 512, 512);
  p.fillStyle = '#f4e4cf'; p.textAlign = 'center';
  const rows = []; let line = '';
  for (const word of record.song.toUpperCase().split(' ')) {
    if (line && (line + ' ' + word).length > 14) { rows.push(line); line = word; } else line += (line ? ' ' : '') + word;
  }
  rows.push(line);
  p.font = '500 58px "Cormorant Garamond", Georgia, serif';
  rows.slice(0, 5).forEach((t, i) => p.fillText(t, 256, 268 + (i - (rows.length - 1) / 2) * 62, 470));
  p.font = '500 24px "DM Sans", Arial, sans-serif';
  p.fillText(record.artist, 256, 452, 470);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
