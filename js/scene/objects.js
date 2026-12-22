import * as THREE from 'three';
import { RoundedBoxGeometry } from '../../vendor/RoundedBoxGeometry.js';
import { canvasTexture } from './materials.js';

const lathe = (points, segments = 64) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);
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
  at(lathe([[.262, .002], [.268, .010], [.312, .010], [.318, .004], [.318, 0]]), m.blackMetal, low);
  at(new THREE.TorusGeometry(.238, .024, 14, 72).rotateX(Math.PI / 2).scale(1, .8, 1), m.rubber, low, .004);
  at(lathe([[.012, -.098], [.07, -.092], [.13, -.062], [.19, -.026], [.222, -.002]]), m.paperCone, low);
  at(new THREE.SphereGeometry(.10, 36, 12, 0, Math.PI * 2, 0, Math.PI / 3.4).translate(0, -.142, 0), m.dustCap, low);
  screws(low, .29, 6);
  // Tweeter: machined plate, shallow horn, soft dome
  const high = .455;
  at(lathe([[.060, -.012], [.082, 0], [.098, .008], [.138, .008], [.143, .003], [.143, 0]]), m.blackMetal, high);
  at(new THREE.SphereGeometry(.052, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .62, 1).translate(0, -.012, 0), m.dustCap, high);
  screws(high, .122, 4);
  // Reflex port
  at(lathe([[.05, -.09], [.052, -.02], [.062, .002], [.074, .006], [.08, 0]]), m.black, -.60, 0, .0);
  at(new THREE.CircleGeometry(.055, 32).rotateX(-Math.PI / 2), m.recess, -.60, -.085, .0);
  at(new RoundedBoxGeometry(.15, .006, .022, 2, .002), m.satin, .66, .004);
  return root;
}

/* Hanging lamp: linen shade on brass rings, a real bulb inside. */
export function createLamp(m) {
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
  const shade = new THREE.MeshStandardMaterial({ color: 0xcfc4b2, map: linen, roughness: .95, side: THREE.DoubleSide, emissive: '#ffbd80', emissiveMap: glow, emissiveIntensity: 0 });
  const bulb = new THREE.MeshStandardMaterial({ color: 0xf2e7d2, roughness: .3, emissive: '#ffd6a0', emissiveIntensity: 0 });
  mesh(root, new THREE.CylinderGeometry(.27, .38, .55, 64, 1, true), shade).castShadow = false;
  for (const [r, y] of [[.27, .275], [.38, -.275]]) mesh(root, new THREE.TorusGeometry(r, .008, 8, 64).rotateX(Math.PI / 2), m.brass, 0, y);
  for (let i = 0; i < 3; i++) {
    const arm = mesh(root, new THREE.CylinderGeometry(.004, .004, .26, 8).rotateZ(Math.PI / 2).translate(.13, 0, 0), m.brass, 0, .262);
    arm.rotation.y = i * Math.PI * 2 / 3;
  }
  mesh(root, lathe([[0, .33], [.022, .33], [.034, .30], [.034, .17], [.028, .15], [0, .15]], 32), m.brass);
  mesh(root, new THREE.SphereGeometry(.075, 24, 18).translate(0, .06, 0), bulb).castShadow = false;
  mesh(root, new THREE.CylinderGeometry(.009, .009, 3.4, 10), m.black, 0, 2.02);
  return { root, shade, bulb };
}

/* A small stoneware cup. The steam fades as the coffee cools. */
export function createCup() {
  const root = new THREE.Group();
  const speckle = canvasTexture(256, 128, (p, w, h) => {
    const g = p.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#8d8172'); g.addColorStop(.18, '#5a5148'); g.addColorStop(.72, '#48413b'); g.addColorStop(.76, '#8a745c'); g.addColorStop(1, '#8a745c');
    p.fillStyle = g; p.fillRect(0, 0, w, h);
    let n = 5; const r = () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < 700; i++) { p.fillStyle = r() > .4 ? `rgba(20,14,10,${r() * .5})` : `rgba(226,208,178,${r() * .3})`; p.fillRect(r() * w, r() * h, 1 + r(), 1); }
  }, { srgb: true });
  const clay = new THREE.MeshStandardMaterial({ map: speckle, roughness: .5, side: THREE.DoubleSide });
  mesh(root, lathe([[0, 0], [.095, 0], [.108, .012], [.135, .06], [.156, .16], [.160, .29], [.157, .302], [.150, .302], [.147, .29], [.142, .17], [.12, .07]]), clay);
  mesh(root, new THREE.CircleGeometry(.146, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1c0f08, roughness: .12 }), 0, .255).castShadow = false;
  const steam = new THREE.Mesh(new THREE.PlaneGeometry(.42, .82).translate(0, .41, 0), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: { value: 0 }, heat: { value: 1 }, tint: { value: new THREE.Color(1, 1, 1) } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
uniform float time, heat; uniform vec3 tint; varying vec2 vUv;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
void main() {
  float sway = (noise(vec2(vUv.y * 2.2 - time * .32, 3.)) - .5) * vUv.y * .8;
  float x = (vUv.x - .5 + sway) / (.13 + vUv.y * .22);
  float wisp = noise(vec2(x * 2.1 + 9., vUv.y * 3.4 - time * .5)) * noise(vec2(x * 4. + 2., vUv.y * 6. - time * .8));
  float a = smoothstep(.10, .55, wisp) * exp(-x * x * 1.9) * smoothstep(0., .12, vUv.y) * pow(1. - vUv.y, 1.4);
  gl_FragColor = vec4(tint, a * heat * .34);
  #include <colorspace_fragment>
}`,
  }));
  steam.position.y = .27;
  steam.renderOrder = 5;
  root.add(steam);
  return { root, steam };
}
