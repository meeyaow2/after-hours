import * as THREE from 'three';
import { RoundedBoxGeometry } from '../../vendor/RoundedBoxGeometry.js';
import { canvasTexture, inward } from './materials.js';

const lathe = (points, segments = 64) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);
// The same, for profiles listed from the middle outwards or the top down.
const dish = (points, segments) => lathe([...points].reverse(), segments);
const mesh = (parent, geometry, material, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(geometry, material);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
};

/* Two-way bookshelf speaker on a low stand. Same cabinet size as before. */
export function createSpeaker(m) {
  const root = new THREE.Group();
  const cabinet = new RoundedBoxGeometry(.83, 1.55, .75, 3, .014);
  const inside = new THREE.Mesh(new THREE.PlaneGeometry(.74, 1.44), m.recess);
  // Veneer grain runs up the cabinet.
  const { position: p, normal: n, uv } = cabinet.attributes;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getY(i) * .34 + .2, (Math.abs(n.getX(i)) > .5 ? p.getZ(i) : p.getX(i)) * .55 + .4);
  // The cabinet stops short of the front board, so the cones sit in real depth.
  for (let i = 0; i < p.count; i++) if (p.getZ(i) > .3) p.setZ(i, p.getZ(i) - .13);
  mesh(root, cabinet, m.speakerWood, 0, .93, 0);
  inside.position.set(0, .93, .246); root.add(inside);
  for (const [w, h, x, y] of [[.032, 1.55, -.399, 0], [.032, 1.55, .399, 0], [.77, .032, 0, .759], [.77, .032, 0, -.759]]) {
    const rail = new RoundedBoxGeometry(w, h, .14, 2, .006), q = rail.attributes;
    for (let i = 0; i < q.position.count; i++) q.uv.setXY(i, q.position.getY(i) * .34 + y * .34 + .2, (Math.abs(q.normal.getX(i)) > .5 ? q.position.getZ(i) + .305 : q.position.getX(i) + x) * .55 + .4);
    mesh(root, rail, m.speakerWood, x, .93 + y, .305);
  }
  mesh(root, new RoundedBoxGeometry(.70, .19, .62, 2, .01), m.black, 0, .057, -.02);
  // The front board, with real openings for the drivers and the port
  const board = new THREE.Shape([[-.383, -.743], [.383, -.743], [.383, .743], [-.383, .743]].map(([x, y]) => new THREE.Vector2(x, y)));
  for (const [y, r] of [[-.16, .262], [.455, .062], [-.60, .06]]) board.holes.push(new THREE.Path().absarc(0, y, r, 0, Math.PI * 2, true));
  mesh(root, new THREE.ExtrudeGeometry(board, { depth: .006, bevelThickness: .003, bevelSize: .003, bevelSegments: 2, curveSegments: 48 }), m.baffle, 0, .93, .373);

  const face = new THREE.Group();              // built facing up, then turned to the room
  face.rotation.x = Math.PI / 2;
  face.position.set(0, .93, .382);
  root.add(face);
  const at = (geometry, material, up, height = 0, x = 0) => mesh(face, geometry, material, x, height, -up);
  const screws = (up, r, count) => {
    for (let i = 0; i < count; i++) {
      const a = (i + .5) / count * Math.PI * 2;
      at(new THREE.CylinderGeometry(.009, .009, .006, 14), m.satin, up + Math.sin(a) * r, .012, Math.cos(a) * r);
    }
  };
  // Woofer: cast ring, rubber roll surround, paper cone, dust cap
  const low = -.16;
  at(dish([[.262, .002], [.268, .010], [.312, .010], [.318, .004], [.318, 0]]), m.blackMetal, low);
  at(new THREE.TorusGeometry(.238, .024, 14, 72).rotateX(Math.PI / 2).scale(1, .8, 1), m.rubber, low, .004);
  at(dish([[.012, -.098], [.07, -.092], [.13, -.062], [.19, -.026], [.222, -.002]]), m.paperCone, low);
  at(new THREE.SphereGeometry(.10, 36, 12, 0, Math.PI * 2, 0, Math.PI / 3.4).translate(0, -.142, 0), m.dustCap, low);
  screws(low, .29, 6);
  // Tweeter: machined plate, shallow horn, soft dome
  const high = .455;
  at(dish([[.060, -.012], [.082, 0], [.098, .008], [.138, .008], [.143, .003], [.143, 0]]), m.blackMetal, high);
  at(new THREE.SphereGeometry(.052, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .62, 1).translate(0, -.012, 0), m.dustCap, high);
  screws(high, .122, 4);
  // Reflex port
  at(dish([[.05, -.09], [.052, -.02], [.062, .002], [.074, .006], [.08, 0]]), m.black, -.60, 0, .0);
  at(new THREE.CircleGeometry(.055, 32).rotateX(-Math.PI / 2), m.recess, -.60, -.085, .0);
  at(new RoundedBoxGeometry(.15, .006, .022, 2, .002), m.satin, .66, .004);
  return root;
}

/* Hanging lamp: linen shade on brass rings, a real bulb inside. */
export function createLamp(m, glossy) {
  const root = new THREE.Group();
  const linen = canvasTexture(512, 256, (p, w, h) => {
    p.fillStyle = '#cdbb9d'; p.fillRect(0, 0, w, h);
    let n = 71; const r = () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < 1500; i++) {
      p.fillStyle = r() > .5 ? `rgba(255,246,224,${r() * .16})` : `rgba(84,62,36,${r() * .16})`;
      if (r() > .5) p.fillRect(r() * w, r() * h, 20 + r() * 90, 1); else p.fillRect(r() * w, r() * h, 1, 14 + r() * 60);
    }
  }, { srgb: true });
  // Brightest level with the bulb, falling away towards both rims.
  const glow = canvasTexture(4, 128, (p, w, h) => {
    const g = p.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#55402c'); g.addColorStop(.55, '#ffffff'); g.addColorStop(1, '#a58a66');
    p.fillStyle = g; p.fillRect(0, 0, w, h);
  }, { srgb: true });
  const shade = glossy({ color: 0xcfc4b2, map: linen, roughness: .95, emissive: '#ffbd80', emissiveMap: glow, emissiveIntensity: 0 }, 0);
  const bulb = glossy({ color: 0xf2e7d2, roughness: .3, emissive: '#ffd6a0', emissiveIntensity: 0 }, .4);
  const cloth = new THREE.CylinderGeometry(.27, .38, .55, 64, 1, true);
  for (const side of [cloth, inward(cloth)]) mesh(root, side, shade).castShadow = false;
  for (const [r, y] of [[.27, .275], [.38, -.275]]) mesh(root, new THREE.TorusGeometry(r, .008, 8, 64).rotateX(Math.PI / 2), m.brass, 0, y);
  for (let i = 0; i < 3; i++) {
    const arm = mesh(root, new THREE.CylinderGeometry(.004, .004, .26, 8).rotateZ(Math.PI / 2).translate(.13, 0, 0), m.brass, 0, .262);
    arm.rotation.y = i * Math.PI * 2 / 3;
  }
  mesh(root, dish([[0, .33], [.022, .33], [.034, .30], [.034, .17], [.028, .15], [0, .15]], 32), m.brass);
  mesh(root, new THREE.SphereGeometry(.075, 24, 18).translate(0, .06, 0), bulb).castShadow = false;
  mesh(root, new THREE.CylinderGeometry(.009, .009, 3.4, 10), m.black, 0, 2.02);
  return { root, shade, bulb };
}

/* A small stoneware cup, thrown by hand. The steam fades as the coffee cools. */
export function createCup(glossy) {
  const root = new THREE.Group();
  const seeded = n => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296;
  // Dark glaze over a bare foot, breaking to the clay at the lip.
  const glaze = canvasTexture(512, 256, (p, w, h) => {
    const g = p.createLinearGradient(0, 0, 0, h), r = seeded(5);
    [[0, '#4a4139'], [.40, '#443b34'], [.47, '#4d4239'], [.495, '#74614c'], [.52, '#574a3f'], [.60, '#40382f'], [.84, '#352e29'], [.875, '#2a2420'], [.89, '#6f5c48'], [1, '#64523f']].forEach(x => g.addColorStop(...x));
    p.fillStyle = g; p.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 2) {               // the glaze stops short of the foot, unevenly
      const run = 5 + 4 * Math.sin(x * Math.PI * 6 / w) + 3 * Math.sin(x * Math.PI * 14 / w + 1);
      p.fillStyle = '#3a322c'; p.fillRect(x, h * .87, 2, run);
    }
    for (let i = 0; i < 1500; i++) { const k = r(); p.fillStyle = k > .3 ? `rgba(22,15,11,${r() * .45})` : `rgba(232,214,186,${r() * .3})`; p.fillRect(r() * w, r() * h, 1 + r() * 1.3, 1 + r() * .8); }
  }, { srgb: true });
  const sheen = canvasTexture(256, 128, (p, w, h) => {
    const r = seeded(17);
    p.fillStyle = '#7a7a7a'; p.fillRect(0, 0, w, h);
    p.fillStyle = '#f2f2f2'; p.fillRect(0, h * .89, w, h);
    for (let i = 0; i < 260; i++) { const v = 90 + r() * 90; p.fillStyle = `rgba(${v},${v},${v},.35)`; p.fillRect(r() * w, r() * h * .86, 4 + r() * 26, 1 + r() * 2); }
  });
  // Foot, belly with faint throwing rings, rounded lip, then down the inside.
  const wall = [[.001, 0], [.088, 0], [.094, .004], [.094, .014], [.104, .020]];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26, y = .026 + t * .264;
    wall.push([.108 + .052 * Math.sin(Math.min(1, t * 1.12) * Math.PI / 2) + .0009 * Math.sin(t * 46), y]);
  }
  wall.push([.1595, .297], [.1570, .3015], [.1535, .3025], [.1505, .3005], [.1490, .295], [.1475, .27], [.144, .20], [.128, .10]);
  mesh(root, lathe(wall, 96), glossy({ map: glaze, roughnessMap: sheen, roughness: .82 }, .55));
  const coffee = canvasTexture(256, 256, (p, w) => {
    const c = w / 2, g = p.createRadialGradient(c, c, 0, c, c, c), r = seeded(29);
    [[0, '#1b0d06'], [.80, '#1f1008'], [.92, '#3a1f0f'], [.965, '#7a4a25'], [1, '#2a160b']].forEach(x => g.addColorStop(...x));
    p.fillStyle = g; p.fillRect(0, 0, w, w);
    for (let i = 0; i < 46; i++) { const a = 2.2 + r() * 1.7, d = c * (.86 + r() * .1); p.strokeStyle = `rgba(190,130,76,${.2 + r() * .4})`; p.beginPath(); p.arc(c + Math.cos(a) * d, c + Math.sin(a) * d, 1 + r() * 2.4, 0, 7); p.stroke(); }
  }, { srgb: true });
  mesh(root, new THREE.CircleGeometry(.1478, 64).rotateX(-Math.PI / 2), glossy({ map: coffee, roughness: .16 }, .15), 0, .262).castShadow = false;
  const steam = new THREE.Mesh(new THREE.PlaneGeometry(.46, .92).translate(0, .46, 0), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: { value: 0 }, heat: { value: 1 }, tint: { value: new THREE.Color(1, 1, 1) } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    // Two thin ribbons that rise, fold over one another and thin out.
    fragmentShader: `
uniform float time, heat; uniform vec3 tint; varying vec2 vUv;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
float ribbon(float seed, float lean) {
  float y = vUv.y, rise = time * .24;
  float path = (noise(vec2(y * 1.7 - rise, seed)) - .5) * y * .75 + (noise(vec2(y * 4.6 - rise * 1.9, seed + 4.)) - .5) * y * .22 + lean * (1. - y * .6);
  float x = vUv.x - .5 - path, wide = .030 + y * .115;
  float edge = noise(vec2(x * 13. + seed, y * 5. - time * .42));
  float body = exp(-x * x / (wide * wide)) * (.45 + .55 * edge);
  float crease = exp(-pow((x - wide * .55 * sin(y * 7. - time * .5 + seed)) / (wide * .30), 2.)) * .55;
  return (body * .6 + crease) * smoothstep(.12, .62, noise(vec2(seed * 3., y * 2.6 - time * .34)) + .22);
}
void main() {
  float a = ribbon(2., -.07) + ribbon(9., .06) * .8;
  a *= smoothstep(0., .10, vUv.y) * pow(1. - vUv.y, 1.6) * smoothstep(.5, .36, abs(vUv.x - .5));
  gl_FragColor = vec4(tint, clamp(a * heat * .42, 0., .5));
  #include <colorspace_fragment>
}`,
  }));
  steam.position.y = .27;
  steam.renderOrder = 5;
  root.add(steam);
  return { root, steam };
}
