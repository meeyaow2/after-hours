import * as THREE from 'three';
import { RoundedBoxGeometry } from '../../vendor/RoundedBoxGeometry.js';
import { canvasTexture, standard } from './materials.js';

/* A belt-drive deck in the manner of the early 1970s.
   One unit is 217 mm, which makes the 12-inch record 0.692 in radius. Every
   other part is sized from the real thing at that scale. */
export const RECORD_RADIUS = 0.692;
const LABEL_RADIUS = 0.2306;          // 100 mm label
const WIDTH = 2.2, DEPTH = 1.72;      // 477 x 373 mm plinth
const PLINTH_BOTTOM = 0.05, PLINTH_TOP = 0.32;
const PLATE_TOP = 0.333;
const RECORD_Y = 0.468;
const RECORD_TOP = RECORD_Y + 0.006;

export const SPINDLE = new THREE.Vector3(-0.28, 0, 0);
export const SEAT = new THREE.Vector3(SPINDLE.x, RECORD_Y, SPINDLE.z);

/* Tonearm geometry: 230 mm effective length, 215 mm pivot to spindle. */
const PIVOT = new THREE.Vector3(0.55, 0.592, -0.544);
const ARM_LENGTH = 1.06;
const PIVOT_TO_SPINDLE = Math.hypot(PIVOT.x - SPINDLE.x, PIVOT.z - SPINDLE.z);
const SPINDLE_BEARING = Math.atan2(-(SPINDLE.z - PIVOT.z), SPINDLE.x - PIVOT.x);
const REST_YAW = -Math.PI / 2;
const LIFTED = 0.055, RESTING = 0.012;
const LEAD_IN = 0.668, RUN_OUT = 0.272;

function yawForRadius(r) {
  const cos = (PIVOT_TO_SPINDLE ** 2 + ARM_LENGTH ** 2 - r ** 2) / (2 * PIVOT_TO_SPINDLE * ARM_LENGTH);
  return SPINDLE_BEARING + Math.acos(cos);
}
// Offset angle that keeps the cartridge tangential to the groove mid-record.
const OFFSET = Math.asin((ARM_LENGTH ** 2 + 0.46 ** 2 - PIVOT_TO_SPINDLE ** 2) / (2 * ARM_LENGTH * 0.46));

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* Turned part: profile is [radius, height] pairs from the outside in. */
function turned(profile, segments = 96) {
  return aroundAxis(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments));
}

/* Exact tangents around the axis. Without them the renderer estimates one per
   triangle, and brushed highlights break into spokes. */
function aroundAxis(geometry) {
  const p = geometry.attributes.position, n = geometry.attributes.normal;
  const t = new Float32Array(p.count * 4), uv = geometry.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const a = uv.getX(i) * Math.PI * 2, lathe = geometry.type === 'LatheGeometry';
    const x = lathe ? Math.cos(a) : -Math.sin(a), z = lathe ? -Math.sin(a) : Math.cos(a);
    t.set([x, 0, z, 1], i * 4);
  }
  geometry.setAttribute('tangent', new THREE.BufferAttribute(t, 4));
  return geometry;
}

/* Cylinder with a real chamfer top and bottom. */
function puck(r, h, bevel = Math.min(r, h) * 0.14, segments = 64) {
  return turned([
    [0, 0], [r - bevel, 0], [r - bevel * 0.3, bevel * 0.3], [r, bevel],
    [r, h - bevel], [r - bevel * 0.3, h - bevel * 0.3], [r - bevel, h], [0, h],
  ], segments);
}

/* Flat ring facing up, with u around the disc and v from inner to outer edge. */
function polarRing(inner, outer, segments = 128) {
  const pos = [], uv = [], nor = [], idx = [];
  for (let i = 0; i <= segments; i++) {
    const a = i / segments * Math.PI * 2;
    for (const [r, v] of [[inner, 0], [outer, 1]]) {
      pos.push(Math.cos(a) * r, 0, Math.sin(a) * r);
      uv.push(i / segments, v);
      nor.push(0, 1, 0);
    }
    if (i < segments) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return aroundAxis(g);
}

function roundedRect(w, h, r) {
  const s = new THREE.Shape(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r)
    .lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y).lineTo(-x + r, y)
    .quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
}

/* Horizontal plate lying in x/z with its top face at y = 0. */
function plateGeometry(shape, depth, bevel) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: depth - bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 10,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, -depth, 0);
  return g;
}

/* Wood grain follows the length of each face, as a veneered plinth would. */
function grainUVs(geometry, scale = 0.3) {
  const p = geometry.attributes.position, n = geometry.attributes.normal, uv = geometry.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    // The texture is four times as long as it is wide.
    if (ay > ax && ay > az) uv.setXY(i, p.getX(i) * scale + 0.13, p.getZ(i) * scale * 4 + 0.5);
    else if (az > ax) uv.setXY(i, p.getX(i) * scale + 0.13, p.getY(i) * scale * 4 + 0.42);
    else uv.setXY(i, p.getZ(i) * scale + 0.57, p.getY(i) * scale * 4 + 0.62);
  }
  return geometry;
}

/* ---------- Record ---------- */
const ringGeometry = polarRing(LABEL_RADIUS, RECORD_RADIUS - 0.006, 160);
const rimGeometry = turned([
  [RECORD_RADIUS - 0.0065, -0.0052], [RECORD_RADIUS - 0.002, -0.0045], [RECORD_RADIUS, 0],
  [RECORD_RADIUS - 0.002, 0.0045], [RECORD_RADIUS - 0.0065, 0.0052],
], 160);
const labelGeometry = new THREE.CircleGeometry(LABEL_RADIUS, 72).rotateX(-Math.PI / 2);
const pressingRing = new THREE.TorusGeometry(LABEL_RADIUS * 0.42, 0.0012, 4, 64).rotateX(Math.PI / 2);

export function createDisc(materials) {
  const group = new THREE.Group();
  group.name = 'Disc';
  const label = standard({ roughness: 0.78 });
  materials.reflective.push(label);
  for (const side of [1, -1]) {
    const face = new THREE.Group();
    const grooves = new THREE.Mesh(ringGeometry, materials.vinyl);
    const paper = new THREE.Mesh(labelGeometry, label);
    const ring = new THREE.Mesh(pressingRing, label);
    paper.position.y = ring.position.y = 0.0012;
    grooves.receiveShadow = paper.receiveShadow = true;
    grooves.castShadow = side === 1;
    face.add(grooves, paper, ring);
    face.position.y = 0.0052 * side;
    if (side === -1) face.rotation.x = Math.PI;
    group.add(face);
  }
  const rim = new THREE.Mesh(rimGeometry, materials.vinylEdge);
  rim.castShadow = true;
  group.add(rim);
  group.visible = false;
  return { group, label, index: -1 };
}

/* ---------- Deck ---------- */
function screenPrint(p, w, h) {
  const sx = w / 1.98, sz = h / 1.5;
  const at = (x, z) => [w / 2 + x * sx, h / 2 + z * sz];
  // Contact shadows, softer the further the part stands off the plate.
  const shade = (x, z, r, a, spread) => {
    const [cx, cy] = at(x, z);
    const g = p.createRadialGradient(cx, cy, r * sx * 0.82, cx, cy, (r + spread) * sx);
    g.addColorStop(0, `rgba(0,0,0,${a})`);
    g.addColorStop(0.35, `rgba(0,0,0,${a * 0.5})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    p.fillStyle = g;
    p.fillRect(0, 0, w, h);
  };
  shade(SPINDLE.x, 0, 0.766, 0.85, 0.085);
  shade(PIVOT.x, PIVOT.z, 0.165, 0.75, 0.06);
  shade(-0.88, 0.61, 0.082, 0.7, 0.045);
  shade(-0.88, -0.61, 0.095, 0.6, 0.03);
  shade(0.83, -0.60, 0.05, 0.6, 0.03);
  shade(0.83, -0.33, 0.045, 0.6, 0.03);
  shade(0.565, -0.03, 0.022, 0.6, 0.03);
  p.fillStyle = p.strokeStyle = '#1b1a18';
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  const text = (s, x, z, size, font = '500 SIZEpx "DM Sans", Arial, sans-serif', gap = '3px') => {
    p.font = font.replace('SIZE', size);
    p.letterSpacing = gap;
    p.fillText(s, ...at(x, z));
  };
  text('START', 0.70, 0.522, 21);
  text('STOP', 0.875, 0.522, 21);
  text('33', -0.955, 0.505, 23);
  text('45', -0.805, 0.505, 23);
  text('ANTI-SKATE', 0.83, -0.515, 17);
  text('LIFT', 0.905, -0.40, 17);
  text('PLAY', 0.905, -0.26, 17);
  text('after hours', 0.80, 0.20, 50, '500 SIZEpx "Cormorant Garamond", Georgia, serif', '0px');
  text('BELT DRIVE  33 / 45', 0.80, 0.252, 15);
  p.lineWidth = 2.2;
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * (0.75 + i * 0.1875), [cx, cy] = at(0.83, -0.60);
    p.beginPath();
    p.moveTo(cx + Math.cos(a) * 60, cy + Math.sin(a) * 60);
    p.lineTo(cx + Math.cos(a) * 70, cy + Math.sin(a) * 70);
    p.stroke();
  }
}

function strobeDots(p, w, h) {
  p.fillStyle = '#c9c7c1';
  p.fillRect(0, 0, w, h);
  p.fillStyle = '#121212';
  [[24, 0.2], [20, 0.5], [18, 0.8]].forEach(([count, y]) => {
    for (let i = 0; i < count; i++) p.fillRect((i + 0.25) * w / count, h * (y - 0.09), w / count * 0.5, h * 0.18);
  });
}

function weightScale(p, w, h) {
  p.fillStyle = '#0f0f10';
  p.fillRect(0, 0, w, h);
  p.fillStyle = '#d8d5cc';
  p.font = '600 44px "DM Sans", Arial';
  p.textAlign = 'center';
  for (let i = 0; i < 20; i++) {
    const x = (i + 0.5) * w / 20;
    p.fillRect(x - 1.5, h - (i % 5 ? 22 : 34), 3, 34);
    if (i % 5 === 0) p.fillText(String(i / 5), x, h * 0.55);
  }
}

export function createTurntable(materials) {
  const m = materials;
  const root = new THREE.Group();
  root.name = 'AfterHoursTurntable';
  const add = (geometry, material, x = 0, y = 0, z = 0, parent = root, cast = true) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const rod = (a, b, r, material, parent = root, segments = 16) => {
    const d = b.clone().sub(a);
    const mesh = add(new THREE.CylinderGeometry(r, r, d.length(), segments), material, 0, 0, 0, parent);
    mesh.position.copy(a).addScaledVector(d, 0.5);
    mesh.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
    return mesh;
  };
  const screw = (x, y, z, r = 0.02, parent = root, turn = 0.6) => {
    add(puck(r, 0.007, 0.002, 24), m.satin, x, y, z, parent, false);
    const slot = add(new THREE.BoxGeometry(r * 1.5, 0.0015, r * 0.24), m.recess, x, y + 0.0068, z, parent, false);
    slot.rotation.y = turn;
  };

  /* Plinth, isolation feet, dust-cover hinges */
  const plinth = grainUVs(new RoundedBoxGeometry(WIDTH, PLINTH_TOP - PLINTH_BOTTOM, DEPTH, 5, 0.022));
  add(plinth, m.walnut, 0, (PLINTH_TOP + PLINTH_BOTTOM) / 2, 0).name = 'Plinth';
  // Mitred top rails, each with its grain running lengthways.
  const rail = (length, depth, x, z, turnBy, offset) => {
    const inner = length / 2 - depth, s = new THREE.Shape();
    s.moveTo(-length / 2 + 0.001, 0).lineTo(length / 2 - 0.001, 0).lineTo(inner - 0.001, depth).lineTo(-inner + 0.001, depth).closePath();
    const g = plateGeometry(s, 0.007, 0.0012), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) * 0.3 + offset, p.getZ(i) * 1.2 + offset * 1.7);
    const mesh = add(g, m.walnut, x, PLINTH_TOP + 0.0055, z);
    mesh.rotation.y = turnBy;
  };
  const railW = WIDTH - 0.03, railD = DEPTH - 0.03, railT = 0.083;
  rail(railW, railT, 0, railD / 2, 0, 0.21);
  rail(railW, railT, 0, -railD / 2, Math.PI, 0.37);
  rail(railD, railT, railW / 2, 0, Math.PI / 2, 0.08);
  rail(railD, railT, -railW / 2, 0, -Math.PI / 2, 0.52);
  add(new RoundedBoxGeometry(WIDTH - 0.06, 0.03, DEPTH - 0.06, 2, 0.008), m.recess, 0, 0.043, 0);
  for (const x of [-0.92, 0.92]) for (const z of [-0.7, 0.7]) {
    add(turned([[0, 0], [0.078, 0], [0.086, 0.008], [0.086, 0.02], [0.07, 0.026], [0.07, 0.04], [0, 0.04]], 40), m.black, x, 0, z);
  }
  for (const x of [-0.72, 0.72]) {
    add(new RoundedBoxGeometry(0.15, 0.07, 0.03, 3, 0.008), m.blackMetal, x, 0.255, -DEPTH / 2 - 0.012);
    rod(V(x - 0.06, 0.295, -DEPTH / 2 - 0.02), V(x + 0.06, 0.295, -DEPTH / 2 - 0.02), 0.013, m.satin);
  }

  /* Brushed top plate, inset with a shadow gap */
  add(plateGeometry(roundedRect(2.0, 1.52, 0.035), 0.004, 0.001), m.recess, 0, PLINTH_TOP + 0.002, 0, root, false);
  add(plateGeometry(roundedRect(1.976, 1.496, 0.028), 0.012, 0.004), m.plate, 0, PLATE_TOP, 0).name = 'TopPlate';
  const ink = standard({
    map: canvasTexture(2048, 1552, screenPrint, { srgb: true }), transparent: true, depthWrite: false, roughness: 0.8,
    polygonOffset: true, polygonOffsetFactor: -2,
  });
  ink.userData.reflect = 0;
  m.reflective.push(ink);
  const print = add(new THREE.PlaneGeometry(1.98, 1.5).rotateX(-Math.PI / 2), ink, 0, PLATE_TOP + 0.0012, 0, root, false);
  print.renderOrder = 1;
  for (const [x, z, t] of [[-0.95, -0.71, 0.4], [0.95, -0.71, 1.9], [-0.95, 0.71, 2.6], [0.95, 0.71, 1.1]]) screw(x, PLATE_TOP, z, 0.017, root, t);

  /* Platter: turned aluminium, strobe band, rubber mat, spindle */
  const platter = new THREE.Group();
  platter.position.set(SPINDLE.x, 0, SPINDLE.z);
  root.add(platter);
  add(turned([[0.60, 0.345], [0.74, 0.345], [0.752, 0.352], [0.755, 0.366]], 160), m.recess, 0, 0, 0, platter);
  const strobeMaterial = m.cast.clone();
  strobeMaterial.map = canvasTexture(1024, 64, strobeDots, { srgb: true, repeat: [7, 1] });
  strobeMaterial.roughness = 0.5;
  m.reflective.push(strobeMaterial);
  add(turned([[0.757, 0.366], [0.766, 0.414]], 160), strobeMaterial, 0, 0, 0, platter);
  add(turned([
    [0.755, 0.362], [0.7585, 0.3635], [0.757, 0.366],
  ], 160), m.turned, 0, 0, 0, platter);
  add(turned([
    [0.766, 0.414], [0.7695, 0.4155], [0.7695, 0.424], [0.766, 0.4275], [0.7615, 0.4285], [0.7605, 0.4265], [0.7565, 0.4265],
    [0.7555, 0.4305], [0.7385, 0.4365], [0.7365, 0.4345], [0.733, 0.4345], [0.732, 0.438], [0.709, 0.441], [0.707, 0.436], [0.55, 0.436],
  ], 192), m.turned, 0, 0, 0, platter);
  const ribs = [[0.704, 0.436], [0.704, 0.459], [0.700, 0.4625]];
  for (let r = 0.688; r > 0.27; r -= 0.021) {
    // Four closely spaced ribs, then a plain land, like a moulded mat.
    const land = Math.round((0.688 - r) / 0.021) % 5 === 4;
    ribs.push([r, 0.4625], [r - 0.002, land ? 0.4625 : 0.4585], [r - 0.008, land ? 0.4625 : 0.4585], [r - 0.010, 0.4625]);
  }
  ribs.push([0.252, 0.4625], [0.248, 0.4575], [0.0, 0.4575]);
  add(turned(ribs, 128), m.rubber, 0, 0, 0, platter, false).name = 'Mat';
  add(turned([[0.0155, 0.455], [0.0155, 0.503], [0.012, 0.512], [0.005, 0.517], [0, 0.5175]], 24), m.chrome, 0, 0, 0, platter);

  /* Seven-inch adapter in its recess */
  add(puck(0.1, 0.003, 0.001, 48), m.recess, -0.88, PLATE_TOP - 0.0005, -0.61, root, false);
  add(turned([[0.0876, 0], [0.0876, 0.022], [0.083, 0.027], [0.055, 0.03], [0.05, 0.022], [0.024, 0.022], [0.021, 0.028], [0.0165, 0.028], [0.0165, 0]], 56), m.satin, -0.88, PLATE_TOP, -0.61);

  /* Speed selector: knurled skirt, turned cap, white pointer */
  const knob = new THREE.Group();
  knob.position.set(-0.88, PLATE_TOP, 0.61);
  root.add(knob);
  add(puck(0.086, 0.008, 0.002, 48), m.blackMetal, 0, 0, 0, knob);
  add(knurled(0.07, 0.05, 60), m.satin, 0, 0.008, 0, knob);
  add(turned([[0.066, 0.058], [0.062, 0.0635], [0.0595, 0.0635], [0.0585, 0.062], [0.0, 0.062]], 56), m.turned, 0, 0, 0, knob);
  add(new RoundedBoxGeometry(0.007, 0.003, 0.034, 1, 0.001), m.black, 0, 0.0635, -0.038, knob, false);
  knob.rotation.y = 0.62;

  /* Start and stop: square keys sunk in a shared escutcheon */
  const hits = [];
  add(plateGeometry(roundedRect(0.35, 0.156, 0.016), 0.006, 0.002), m.blackMetal, 0.7875, PLATE_TOP + 0.005, 0.645);
  const keys = {};
  for (const [name, x] of [['start', 0.70], ['stop', 0.875]]) {
    add(new RoundedBoxGeometry(0.14, 0.006, 0.128, 2, 0.002), m.recess, x, PLATE_TOP + 0.0035, 0.645, root, false);
    const key = add(new RoundedBoxGeometry(0.128, 0.044, 0.116, 4, 0.007), m.satin, x, PLATE_TOP + 0.017, 0.645);
    const dish = add(new RoundedBoxGeometry(0.1, 0.003, 0.088, 2, 0.0014), m.plate, 0, 0.0215, 0, key, false);
    key.userData.action = dish.userData.action = name;
    key.userData.rise = key.position.y;
    keys[name] = { mesh: key, press: 0 };
    hits.push(key);
  }
  const neon = add(new THREE.SphereGeometry(0.0125, 20, 12), m.lamp, 0.585, PLATE_TOP + 0.003, 0.645, root, false);
  add(new THREE.TorusGeometry(0.0145, 0.0035, 8, 28).rotateX(Math.PI / 2), m.chrome, neon.position.x, PLATE_TOP + 0.002, 0.645, root, false);

  /* Tonearm base, anti-skate dial, arm rest */
  add(puck(0.165, 0.03, 0.006, 80), m.blackMetal, PIVOT.x, PLATE_TOP, PIVOT.z);
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + 0.5;
    screw(PIVOT.x + Math.cos(a) * 0.135, PLATE_TOP + 0.03, PIVOT.z + Math.sin(a) * 0.135, 0.013, root, a * 2);
  }
  add(turned([[0.108, 0], [0.108, 0.008], [0.104, 0.012], [0.104, 0.05], [0.1, 0.054], [0.072, 0.056], [0.066, 0.062], [0.066, 0.128], [0.06, 0.134], [0, 0.134]], 72), m.turned, PIVOT.x, PLATE_TOP + 0.03, PIVOT.z);
  const lock = rod(V(PIVOT.x + 0.095, 0.40, PIVOT.z + 0.02), V(PIVOT.x + 0.15, 0.40, PIVOT.z + 0.032), 0.011, m.satin);
  lock.name = 'HeightLock';
  add(knurled(0.043, 0.032, 40), m.satin, 0.83, PLATE_TOP, -0.60);
  add(puck(0.039, 0.005, 0.002, 40), m.turned, 0.83, PLATE_TOP + 0.031, -0.60);
  add(new THREE.BoxGeometry(0.005, 0.002, 0.026), m.black, 0.83, PLATE_TOP + 0.0365, -0.622, root, false);

  add(puck(0.03, 0.008, 0.002, 32), m.blackMetal, 0.565, PLATE_TOP, -0.03);
  rod(V(0.565, PLATE_TOP, -0.03), V(0.565, 0.562, -0.03), 0.011, m.satin);
  const cradle = add(new THREE.TorusGeometry(0.029, 0.0065, 10, 28, Math.PI), m.black, 0.565, PIVOT.y + 0.002, -0.03);
  cradle.rotation.z = Math.PI;

  /* Cueing lever and lift platform */
  add(puck(0.04, 0.03, 0.006, 40), m.blackMetal, 0.83, PLATE_TOP, -0.33);
  const lever = new THREE.Group();
  lever.position.set(0.83, PLATE_TOP + 0.03, -0.33);
  root.add(lever);
  rod(V(0, 0, 0), V(0, 0.05, 0.13), 0.0075, m.chrome, lever);
  const tip = add(new THREE.CapsuleGeometry(0.0125, 0.035, 6, 16), m.black, 0, 0.056, 0.146, lever);
  tip.rotation.x = Math.PI / 2 - 0.37;
  const lift = new THREE.Group();
  root.add(lift);
  const arc = new THREE.TorusGeometry(0.2, 0.0065, 8, 32, 0.95).rotateX(Math.PI / 2);
  const bar = add(arc, m.blackMetal, PIVOT.x, 0.548, PIVOT.z, lift);
  bar.rotation.y = -Math.PI / 2 + 0.12;
  const post = -Math.PI / 2 - 0.36, [postX, postZ] = [PIVOT.x + Math.cos(post) * 0.2, PIVOT.z - Math.sin(post) * 0.2];
  rod(V(postX, 0.37, postZ), V(postX, 0.547, postZ), 0.0085, m.satin, lift);
  add(puck(0.021, 0.04, 0.004, 28), m.blackMetal, postX, PLATE_TOP, postZ);

  /* Moving arm */
  const yaw = new THREE.Group();
  yaw.position.copy(PIVOT);
  root.add(yaw);
  const pitch = new THREE.Group();
  yaw.add(pitch);

  // Gimbal: outer yoke turns with the arm, inner ring tilts with it.
  add(puck(0.05, 0.012, 0.003, 40), m.satin, 0, -0.085, 0, yaw);
  for (const s of [1, -1]) {
    add(new RoundedBoxGeometry(0.052, 0.145, 0.02, 3, 0.006), m.satin, 0, -0.012, s * 0.066, yaw);
    const cap = add(puck(0.017, 0.012, 0.003, 28), m.chrome, 0, 0.022, s * 0.076, yaw);
    cap.rotation.x = s * Math.PI / 2;
  }
  add(new RoundedBoxGeometry(0.05, 0.014, 0.15, 3, 0.005), m.satin, 0, -0.076, 0, yaw);
  add(new RoundedBoxGeometry(0.088, 0.066, 0.088, 4, 0.012), m.blackMetal, 0, 0, 0, pitch);
  const bearing = add(puck(0.024, 0.014, 0.003, 32), m.chrome, 0, 0.031, 0, pitch);
  bearing.name = 'Bearing';
  screw(0, 0.0445, 0, 0.011, pitch, 0.9);

  // S-shaped tube. The final section lines up with the offset headshell.
  const cos = Math.cos(OFFSET), sin = Math.sin(OFFSET);
  const collar = V(ARM_LENGTH - 0.262 * cos, 0, 0.262 * sin * -1);
  // One continuous bend, so highlights run along it without kinks.
  const curve = new THREE.CubicBezierCurve3(
    V(0.03, 0, 0), V(0.34, 0, 0.115), collar.clone().sub(V(0.34 * cos, 0, 0.34 * sin)), collar,
  );
  add(new THREE.TubeGeometry(curve, 180, 0.0205, 40), m.chrome, 0, 0, 0, pitch).name = 'ArmTube';
  add(puck(0.028, 0.045, 0.005, 40).rotateZ(-Math.PI / 2), m.satin, 0.042, 0, 0.001, pitch);

  // Rear stub, scale ring, counterweight
  rod(V(-0.03, 0, 0), V(-0.315, 0, 0), 0.0165, m.satin, pitch);
  const dialMaterial = m.black.clone();
  dialMaterial.color.set(0xffffff);
  dialMaterial.map = canvasTexture(1024, 96, weightScale, { srgb: true, repeat: [1, 1] });
  m.reflective.push(dialMaterial);
  add(new THREE.CylinderGeometry(0.078, 0.078, 0.034, 64, 1, true).rotateZ(Math.PI / 2), dialMaterial, -0.13, 0, 0, pitch);
  add(new THREE.RingGeometry(0.016, 0.078, 48).rotateY(Math.PI / 2), m.black, -0.113, 0, 0, pitch, false);
  const weight = turned([
    [0.02, 0], [0.084, 0], [0.09, 0.005], [0.09, 0.03], [0.087, 0.033], [0.087, 0.038], [0.09, 0.041],
    [0.09, 0.098], [0.084, 0.108], [0.05, 0.112], [0.046, 0.106], [0.02, 0.106],
  ], 80).rotateZ(Math.PI / 2);
  add(weight, m.turned, -0.148, 0, 0, pitch).name = 'Counterweight';
  add(knurled(0.0905, 0.03, 96).rotateZ(Math.PI / 2), m.satin, -0.196, 0, 0, pitch);

  // Headshell, cartridge and stylus. Origin sits at the stylus tip.
  const head = new THREE.Group();
  head.position.set(ARM_LENGTH, 0, 0);
  head.rotation.y = -OFFSET;
  pitch.add(head);
  add(knurled(0.0285, 0.03, 36).rotateZ(-Math.PI / 2), m.satin, -0.268, 0, 0, head);
  add(puck(0.021, 0.03, 0.003, 32).rotateZ(-Math.PI / 2), m.black, -0.24, 0, 0, head);
  const shell = new THREE.Shape();
  shell.moveTo(-0.215, -0.02).lineTo(-0.165, -0.043).lineTo(0.034, -0.043).quadraticCurveTo(0.046, -0.043, 0.046, -0.031)
    .lineTo(0.046, 0.031).quadraticCurveTo(0.046, 0.043, 0.034, 0.043).lineTo(-0.165, 0.043).lineTo(-0.215, 0.02).closePath();
  for (const z of [-0.024, 0.024]) {
    const slot = new THREE.Path();
    slot.moveTo(-0.075, z - 0.0055).lineTo(0.02, z - 0.0055).absarc(0.02, z, 0.0055, -Math.PI / 2, Math.PI / 2, false)
      .lineTo(-0.075, z + 0.0055).absarc(-0.075, z, 0.0055, Math.PI / 2, Math.PI * 1.5, false);
    shell.holes.push(slot);
  }
  for (const x of [-0.145, -0.115]) {
    const hole = new THREE.Path();
    hole.absarc(x, 0, 0.0095, 0, Math.PI * 2, true);
    shell.holes.push(hole);
  }
  add(plateGeometry(shell, 0.013, 0.003), m.satin, 0, 0.006, 0, head).name = 'Headshell';
  add(new RoundedBoxGeometry(0.07, 0.026, 0.036, 3, 0.006), m.satin, -0.205, 0, 0, head);
  for (const z of [-0.024, 0.024]) screw(-0.022, 0.006, z, 0.0095, head, z * 30);
  // Finger lift, on the side away from the spindle
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    V(-0.02, 0, -0.04), V(-0.02, 0.002, -0.07), V(-0.016, 0.018, -0.105), V(-0.012, 0.044, -0.124),
  ]), 20, 0.0055, 10), m.satin, 0, 0, 0, head);

  // Body and stylus guard are cut from side profiles, like a moulded cartridge.
  const profile = (points, width, bevel) => {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    return new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3 })
      .translate(0, 0, bevel - width / 2);
  };
  add(new RoundedBoxGeometry(0.1, 0.016, 0.076, 3, 0.003), m.satin, -0.03, -0.015, 0, head);
  add(profile([[-0.084, -0.022], [0.024, -0.022], [0.027, -0.046], [0.014, -0.06], [-0.022, -0.064], [-0.03, -0.09], [-0.074, -0.084], [-0.084, -0.06]], 0.062, 0.004), m.black, 0, 0, 0, head).name = 'Cartridge';
  const guard = add(profile([[-0.025, -0.061], [0.013, -0.058], [0.027, -0.066], [0.02, -0.088], [0.006, -0.097], [-0.03, -0.094]], 0.046, 0.003), standard({ color: 0x4c1b13, roughness: 0.42 }), 0, 0, 0, head);
  m.reflective.push(guard.material);
  rod(V(-0.022, -0.093, 0), V(0.0, -0.1085, 0), 0.0024, m.satin, head, 10);
  const stylus = add(new THREE.ConeGeometry(0.0028, 0.011, 12), m.chrome, 0.0005, -0.1125, 0, head);
  stylus.rotation.x = Math.PI;
  stylus.name = 'Stylus';
  [0xb7342a, 0x2f5d8c, 0xd9d4c8, 0x3d7a4a].forEach((color, i) => {
    const insulation = standard({ color, roughness: 0.6 });
    insulation.userData.reflect = 0;
    m.reflective.push(insulation);
    const z = (i - 1.5) * 0.014;
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      V(-0.215, -0.008, z * 0.5), V(-0.17, -0.028 - (i % 2) * 0.006, z * 1.1), V(-0.12, -0.036, z), V(-0.082, -0.03, z),
    ]), 14, 0.0022, 6), insulation, 0, 0, 0, head, false);
  });

  /* ---------- Motion ---------- */
  const state = { yaw: REST_YAW, pitch: RESTING, spin: 0, lift: 0, down: false, settled: false };
  const SPEED = 3.4907;                      // 33 1/3 rpm
  const damp = THREE.MathUtils.damp;
  const reach = (value, target, step) => value + Math.sign(target - value) * Math.min(Math.abs(target - value), step);
  yaw.rotation.y = state.yaw;
  pitch.rotation.z = state.pitch;

  return {
    root, platter, hits, head, state,
    press(name) { if (keys[name]) keys[name].press = 1; },
    armIsHome: () => Math.abs(state.yaw - REST_YAW) < 0.05,
    needleIsDown: () => state.down,
    /* Stopped, with the arm back on its rest: a record can be lifted off. */
    isClear: () => state.spin === 0 && Math.abs(state.yaw - REST_YAW) < 0.003 && state.pitch < RESTING + 0.004,

    /* Down, still, and in the right groove: the music can begin. */
    needleIsSettled: () => state.settled,

    /* motor, as set by the page:
         starting  up to speed, arm over, and down once the platter is
         playing   the needle follows the music
         runout    the song is over; the record turns quietly
         ending    the arm goes home, and then the platter slows
         paused    the arm waits above the record
         stopped   everything goes home
       progress: 0 to 1 through the track.
       leaving: this record is about to be put away, so the platter is braked, and
       the arm waits in the groove until it stops. */
    update(dt, { motor, leaving, progress, instant }) {
      const lowered = motor === 'starting' || motor === 'playing' || motor === 'runout';
      const overRecord = lowered || motor === 'paused';
      const turning = lowered || (motor === 'ending' && Math.abs(state.yaw - REST_YAW) > 0.003);
      const targetYaw = overRecord ? yawForRadius(THREE.MathUtils.lerp(LEAD_IN, RUN_OUT, progress)) : REST_YAW;
      // In the groove the needle goes where the music is, even after a while in a hidden tab.
      if (motor === 'playing' && state.down) state.yaw = targetYaw;
      const atTarget = Math.abs(state.yaw - targetYaw) < 0.012;
      const clearOfRest = Math.abs(state.yaw - REST_YAW) > 0.02;
      // Lift, swing, then lower. The arm never sweeps sideways while down.
      // It waits above the record until the platter is up to speed.
      const wantsDown = atTarget && (!overRecord || (lowered && (instant || state.down || state.spin > SPEED * 0.9)));
      const touching = Math.atan((PIVOT.y - 0.1185 - RECORD_TOP) / ARM_LENGTH) * -1;
      const targetPitch = wantsDown ? (overRecord ? touching : RESTING) : LIFTED;
      const waiting = leaving && !instant && state.spin > 0 && state.pitch < RESTING && clearOfRest;
      if (waiting) { /* in the groove */ } else if (instant) {
        state.yaw = targetYaw;
        state.pitch = overRecord && !lowered ? LIFTED : overRecord ? touching : RESTING;
      } else {
        const raised = state.pitch > LIFTED * 0.75;
        if (raised || atTarget || (!clearOfRest && !overRecord)) {
          const speed = Math.min(0.75, 0.06 + Math.abs(targetYaw - state.yaw) * 4.5);
          state.yaw = reach(state.yaw, targetYaw, dt * speed);
        }
        state.pitch = damp(state.pitch, targetPitch, targetPitch > state.pitch ? 9 : overRecord ? 3.6 : 5, dt);   // gently on to the record
      }
      const awayFromRest = Math.abs(state.yaw - REST_YAW) > 0.02;
      state.down = awayFromRest && (state.down ? state.pitch < touching + 0.008 : lowered && (instant || wantsDown) && state.pitch < touching + 0.0035);
      state.settled = state.down && lowered && Math.abs(state.yaw - targetYaw) < 0.012;
      yaw.rotation.y = state.yaw;
      pitch.rotation.z = state.pitch;

      const up = waiting || (wantsDown && overRecord) ? 0 : 1;
      state.lift = instant ? up : damp(state.lift, up, 8, dt);
      lever.rotation.x = -0.35 * state.lift;
      lift.position.y = -0.03 * (1 - state.lift);

      // 33 1/3 rpm, with the inertia of a heavy platter.
      const speed = turning ? SPEED : 0;
      if (instant) state.spin = speed;
      else if (turning) state.spin = reach(state.spin, SPEED, dt * Math.min(3.1, 0.08 + (SPEED - state.spin) * 6));
      else state.spin = damp(state.spin, 0, leaving ? 2.4 : 1.9, dt);
      if (leaving) state.spin = Math.max(0, state.spin - 0.6 * dt);
      if (state.spin < 0.004 && !turning) state.spin = 0;
      platter.rotation.y -= state.spin * dt;

      let moving = state.spin > 0 || Math.abs(state.yaw - targetYaw) > 0.0004 || Math.abs(state.pitch - targetPitch) > 0.0004 || Math.abs(state.lift - up) > 0.01;
      for (const key of Object.values(keys)) {
        key.press = damp(key.press, 0, 7, dt);
        key.mesh.position.y = key.mesh.userData.rise - key.press * 0.012;
        if (key.press > 0.01) moving = true;
      }
      m.lamp.emissiveIntensity = damp(m.lamp.emissiveIntensity, turning ? 2.2 : 0.12, 6, dt);
      return moving;
    },
  };
}

/* Straight-cut knurling, modelled so the edge catches light tooth by tooth. */
function knurled(radius, height, teeth) {
  const shape = new THREE.Shape();
  const n = teeth * 2;
  for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI * 2, r = i % 2 ? radius : radius * 0.955;
    shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  const bevel = height * 0.07;
  return new THREE.ExtrudeGeometry(shape, { depth: height - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 1 })
    .translate(0, 0, bevel).rotateX(-Math.PI / 2);
}
