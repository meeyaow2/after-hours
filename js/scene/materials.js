import * as THREE from 'three';
import { RGBELoader } from '../../vendor/RGBELoader.js';

const asset = path => new URL(`../../assets/${path}`, import.meta.url).href;

/* Each distinct set of texture slots makes the graphics card build another
   program, and building them was most of the opening wait. Materials without a
   texture get this white pixel instead, so they can all share one. */
export const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
blank.needsUpdate = true;
export const standard = options => new THREE.MeshStandardMaterial({ map: blank, roughnessMap: blank, emissiveMap: blank, ...options });
export const matt = options => new THREE.MeshLambertMaterial({ map: blank, ...options });

/* The same surface seen from its other side. */
export function inward(geometry) {
  const g = geometry.clone(), { index, attributes: { normal } } = g;
  for (let i = 0; i < index.count; i += 3) { const a = index.getX(i); index.setX(i, index.getX(i + 2)); index.setX(i + 2, a); }
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
  return g;
}

function seeded(seed) {
  let n = seed;
  return () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296;
}

export function canvasTexture(width, height, draw, { srgb = false, repeat } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(...repeat);
  }
  texture.anisotropy = 8;
  return texture;
}

/* Straight-grained brushing. Rows vary in tone and each scratch has a limited
   length, so highlights break up instead of reading as printed stripes. */
function brushed(seed, base, spread) {
  const rand = seeded(seed);
  return (p, w, h) => {
    p.fillStyle = `rgb(${base},${base},${base})`;
    p.fillRect(0, 0, w, h);
    for (let i = 0; i < h * 9; i++) {
      const v = Math.round(base + (rand() - 0.5) * spread);
      p.fillStyle = `rgba(${v},${v},${v},.34)`;
      p.fillRect(rand() * w - w * 0.2, rand() * h, w * (0.08 + rand() * 0.5), 1);
    }
  };
}

/* Vinyl, unwrapped: x is the angle around the disc, y runs from label to rim.
   Bands of louder and quieter grooves, plus smooth gaps between tracks. */
function vinylRoughness(p, w, h) {
  const rand = seeded(77);
  const gaps = [0.06, 0.225, 0.40, 0.555, 0.74, 0.955];
  let level = 0.5;
  for (let y = 0; y < h; y++) {
    const r = 1 - y / h;
    level += (rand() - 0.5) * 0.09 + (0.5 - level) * 0.03;
    const gap = gaps.some(g => Math.abs(g - r) < 0.0045) || r < 0.055 || r > 0.972;
    const v = gap ? 26 : 44 + level * 34 + rand() * 12;
    p.fillStyle = `rgb(${v},${v},${v})`;
    p.fillRect(0, y, w, 1);
    // Loud passages modulate the groove, so the sheen shifts as it turns.
    if (!gap) for (let k = 0; k < 5; k++) {
      p.fillStyle = `rgba(255,255,255,${rand() * 0.07})`;
      p.fillRect(rand() * w, y, 20 + rand() * 120, 1);
    }
  }
}

function vinylBump(p, w, h) {
  const rand = seeded(91);
  for (let y = 0; y < h; y++) {
    const r = 1 - y / h;
    const gap = [0.06, 0.225, 0.40, 0.555, 0.74, 0.955].some(g => Math.abs(g - r) < 0.0045);
    const v = gap ? 60 : 120 + (y % 2) * 26 + rand() * 18;
    p.fillStyle = `rgb(${v},${v},${v})`;
    p.fillRect(0, y, w, 1);
  }
}

/* A few faint fingerprints and settled dust, only in the roughness channel. */
function wear(seed, base, marks) {
  const rand = seeded(seed);
  return (p, w, h) => {
    p.fillStyle = `rgb(${base},${base},${base})`;
    p.fillRect(0, 0, w, h);
    for (let i = 0; i < marks; i++) {
      const x = rand() * w, y = rand() * h, r = 20 + rand() * 90;
      const g = p.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255,255,255,${0.03 + rand() * 0.07})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      p.fillStyle = g;
      p.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 900; i++) {
      p.fillStyle = `rgba(255,255,255,${rand() * 0.25})`;
      p.fillRect(rand() * w, rand() * h, 1, 1);
    }
  };
}

export function createMaterials() {
  const loader = new THREE.TextureLoader();
  const wood = (name, srgb) => {
    const t = loader.load(asset(`textures/walnut-${name}.webp`), () => dispatchEvent(new Event('afterhours:invalidate')));
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.MirroredRepeatWrapping;
    t.anisotropy = 8;
    return t;
  };
  const std = standard;
  const phys = options => new THREE.MeshPhysicalMaterial(options);

  const brushColor = canvasTexture(1024, 512, brushed(11, 226, 34), { srgb: true, repeat: [0.5, 1] });
  const brushRough = canvasTexture(1024, 512, brushed(12, 150, 90), { repeat: [0.5, 1] });
  const turnedRough = canvasTexture(64, 512, (p, w, h) => {
    const rand = seeded(5);
    for (let y = 0; y < h; y++) {
      const v = 95 + rand() * 80;
      p.fillStyle = `rgb(${v},${v},${v})`;
      p.fillRect(0, y, w, 1);
    }
  }, { repeat: [1, 1] });

  const m = {
    walnut: phys({
      color: 0xb3a498,
      map: wood('color', true), roughnessMap: wood('rough'), normalMap: wood('normal'),
      normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.92,
      clearcoat: 0.16, clearcoatRoughness: 0.42,
    }),
    // Satin plate: brushing runs left to right, so highlights spread front to back.
    plate: phys({
      color: 0x99958d, map: brushColor, roughnessMap: brushRough, roughness: 0.62, metalness: 1,
      anisotropy: 0.62, anisotropyRotation: Math.PI / 2,
    }),
    // Lathe-turned parts use polar UVs, so the same trick gives radial glints.
    turned: phys({
      color: 0x9c9993, map: blank, roughnessMap: turnedRough, roughness: 0.6, metalness: 1,
      anisotropy: 0.7, anisotropyRotation: Math.PI / 2,
    }),
    cast: std({ color: 0xa9a8a3, roughness: 0.46, metalness: 1 }),
    chrome: std({ color: 0xd9d8d4, roughness: 0.13, metalness: 1 }),
    satin: std({ color: 0xbdbbb5, roughness: 0.3, metalness: 1 }),
    black: std({ color: 0x141414, roughness: 0.52, metalness: 0.15 }),
    blackMetal: std({ color: 0x1d1d1e, roughness: 0.36, metalness: 0.85 }),
    recess: std({ color: 0x070707, roughness: 0.95 }),
    rubber: std({ color: 0x151515, roughness: 1, roughnessMap: canvasTexture(512, 512, wear(8, 215, 16)) }),
    vinyl: phys({
      color: 0x08080a, roughness: 0.95, metalness: 0, specularIntensity: 0.7, ior: 1.5,
      roughnessMap: canvasTexture(1024, 512, vinylRoughness),
      bumpMap: canvasTexture(4, 512, vinylBump), bumpScale: 0.35,
      anisotropy: 0.86, anisotropyRotation: Math.PI / 2,
    }),
    vinylEdge: std({ color: 0x0a0a0b, roughness: 0.3 }),
    lamp: std({ color: 0x3a1206, emissive: 0xff5a1e, emissiveIntensity: 0, roughness: 0.35 }),
  };
  m.speakerWood = std({ color: 0x8d7a6c, map: m.walnut.map, roughnessMap: m.walnut.roughnessMap, roughness: 0.85 });
  m.baffle = std({ color: 0x1c1a18, roughness: 0.72 });
  m.paperCone = std({ color: 0x4a4038, roughness: 0.92 });
  m.dustCap = std({ color: 0x39322c, roughness: 0.5 });
  m.brass = std({ color: 0x9c7a45, roughness: 0.34, metalness: 1 });
  m.cabinet = std({ color: 0x5a4a40, map: m.walnut.map, roughness: 0.66 });
  m.cabinet.userData.reflect = .3;
  m.vinyl.userData.reflect = .42;
  // Everything here reflects the HDRI. userData.reflect says how strongly.
  m.reflective = Object.values(m);
  return m;
}

/* Two HDRIs (CC0, Poly Haven) and one soft lamp, each with its own colour, are
   prefiltered together so metal and vinyl have a real room to reflect. Colours
   blend, so reflections change with the light and never pop. */
export async function createEnvironment(renderer, materials) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const load = name => new RGBELoader().loadAsync(asset(`hdri/${name}.hdr`)).then(t => { t.wrapS = THREE.RepeatWrapping; return t; }).catch(() => null);
  const [apartment, hall] = await Promise.all([load('apartment'), load('hall')]);
  const grey = new THREE.DataTexture(new Uint8Array([40, 40, 40, 255]), 1, 1);
  grey.needsUpdate = true;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, toneMapped: false, depthWrite: false,
    uniforms: { a: { value: apartment || grey }, b: { value: hall || grey }, tintA: { value: new THREE.Color() }, tintB: { value: new THREE.Color() } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D a, b; uniform vec3 tintA, tintB; varying vec2 vUv;
      void main() { gl_FragColor = vec4(texture2D(a, vUv - vec2(.3501, 0.)).rgb * tintA + texture2D(b, vUv - vec2(.0955, 0.)).rgb * tintB, 1.); }`,
  }));
  const softbox = new THREE.Mesh(new THREE.PlaneGeometry(7, 3.2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }));
  softbox.position.set(-7, 8, -9);
  softbox.lookAt(0, 0, 0);
  const stage = new THREE.Scene().add(dome, softbox);
  let target = null;

  return {
    bake({ apartment: a, hall: b, softbox: c }) {
      dome.material.uniforms.tintA.value.copy(a);
      dome.material.uniforms.tintB.value.copy(b);
      softbox.material.color.copy(c);
      const next = pmrem.fromScene(stage, 0.015);
      for (const material of materials.reflective) {
        material.envMap = next.texture;
        if (!target) material.needsUpdate = true;
      }
      target?.dispose();
      target = next;
    },
    setIntensity(value) {
      for (const material of materials.reflective) material.envMapIntensity = value * (material.userData.reflect ?? 1);
    },
  };
}
