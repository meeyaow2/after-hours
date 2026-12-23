import * as THREE from 'three';

/* The view through the window: four out-of-focus scenes that blend into one
   another, with rain on the glass when the weather calls for it. */
export const VIEWS = ['golden', 'rain', 'midnight', 'morning'];

function seeded(n) { return () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296; }

/* Painted small and enlarged, which gives the softness of a distant background. */
function backdrop(draw) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 192;
  const p = c.getContext('2d');
  const sky = (...stops) => {
    const g = p.createLinearGradient(0, 0, 0, 192);
    stops.forEach(([at, color]) => g.addColorStop(at, color));
    p.fillStyle = g; p.fillRect(0, 0, 128, 192);
  };
  const blob = (x, y, r, rgb, a) => {
    const g = p.createRadialGradient(x, y, r * .15, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
    p.fillStyle = g; p.fillRect(x - r, y - r, r * 2, r * 2);
  };
  // A light out of focus: an even disc, a touch brighter at the rim.
  const bokeh = (x, y, r, rgb, a) => {
    const g = p.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${a * .75})`); g.addColorStop(.78, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
    p.fillStyle = g; p.fillRect(x - r, y - r, r * 2, r * 2);
  };
  draw({ p, sky, blob, bokeh });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  return t;
}

const PAINT = {
  golden({ sky, blob }) {
    const r = seeded(4);
    sky([0, '#e9cf9f'], [.42, '#f0bf7c'], [.68, '#c98a4d'], [1, '#4b3520']);
    blob(92, 78, 62, '255,236,190', .85);
    for (let i = 0; i < 46; i++) blob(r() * 128, 112 + r() * 84, 12 + r() * 20, r() > .5 ? '92,72,36' : '58,46,27', .5);
    for (let i = 0; i < 26; i++) blob(r() * 60 - 8, r() * 90, 8 + r() * 15, '112,84,40', .42);
    for (let i = 0; i < 20; i++) blob(r() * 128, 90 + r() * 60, 4 + r() * 6, '255,214,140', .35);
  },
  rain({ p, sky, blob, bokeh }) {
    const r = seeded(9);
    sky([0, '#76858f'], [.45, '#5b6b78'], [1, '#27323c']);
    for (let i = 0; i < 9; i++) { p.fillStyle = `rgba(34,45,55,${.25 + r() * .3})`; p.fillRect(r() * 128 - 10, 74 + r() * 50, 14 + r() * 22, 130); }
    for (let i = 0; i < 20; i++) blob(r() * 128, 60 + r() * 130, 16 + r() * 22, '58,72,84', .4);
    // Windows across the street, then one street lamp, its halo in the wet air
    // and its light lying along the road.
    p.fillStyle = 'rgba(250,206,146,.34)';
    for (const [x, y] of [[14, 92], [21, 92], [14, 104], [106, 84], [113, 96], [106, 108]]) p.fillRect(x, y, 4, 6);
    blob(74, 84, 58, '246,190,122', .34); blob(74, 84, 20, '255,214,154', .6); bokeh(74, 84, 5, '255,232,190', .95);
    p.fillStyle = 'rgba(20,27,33,.75)'; p.fillRect(73, 88, 1.6, 84);
    for (let i = 0; i < 26; i++) { const y = 160 + i * 1.3, w = 3 + r() * 13; p.fillStyle = `rgba(250,200,136,${.05 + r() * .14})`; p.fillRect(74 - w / 2 + (r() - .5) * 5, y, w, 1); }
    for (let i = 0; i < 8; i++) bokeh(r() * 128, 126 + r() * 40, 2.5 + r() * 4, i % 3 ? '244,186,118' : '186,208,220', .22 + r() * .26);
  },
  midnight({ p, sky, blob, bokeh }) {
    const r = seeded(21);
    sky([0, '#0b111d'], [.5, '#131a28'], [1, '#0a0c12']);
    for (let i = 0; i < 8; i++) { p.fillStyle = `rgba(6,8,13,${.4 + r() * .4})`; p.fillRect(r() * 128 - 10, 70 + r() * 60, 14 + r() * 24, 130); }
    blob(64, 120, 70, '70,58,56', .3);
    for (let i = 0; i < 12; i++) bokeh(r() * 128, 92 + r() * 82, 2.5 + r() * 4, i % 4 ? '226,160,92' : '150,170,200', .18 + r() * .34);
  },
  morning({ sky, blob }) {
    const r = seeded(33);
    sky([0, '#f4f6f5'], [.5, '#e9eeea'], [1, '#b9c4b0']);
    for (let i = 0; i < 30; i++) blob(r() * 128, 126 + r() * 70, 14 + r() * 20, r() > .4 ? '158,176,142' : '190,203,176', .5);
    for (let i = 0; i < 22; i++) blob(78 + r() * 56, r() * 76, 7 + r() * 14, '172,190,156', .36);
    for (let i = 0; i < 20; i++) blob(r() * 128, 40 + r() * 100, 10 + r() * 16, '255,255,252', .35);
  },
};

const fragment = `
uniform sampler2D views[4];
uniform vec4 weight;
uniform float gain, rain, time;
varying vec2 vUv;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float within(float r, float soft, float d) { return r < .004 ? 0. : 1. - smoothstep(r * soft, r, d); }
vec3 look(vec2 uv) {
  return texture2D(views[0], uv).rgb * weight.x + texture2D(views[1], uv).rgb * weight.y
       + texture2D(views[2], uv).rgb * weight.z + texture2D(views[3], uv).rgb * weight.w;
}
// Beads that gather, sit and dry. Returns the slope of the drop, and coverage.
vec3 beads(vec2 uv, float scale) {
  vec2 g = uv * vec2(scale, scale * 1.49), id = floor(g), f = fract(g) - .5;
  float a = hash(id), b = hash(id + 7.31), life = fract(time * .035 * (.5 + a) + b);
  float r = (.10 + .24 * a * a) * smoothstep(0., .2, life) * (1. - smoothstep(.85, 1., life)) * step(.42, hash(id + 3.7));
  vec2 d = f - (vec2(b, a) - .5) * .5;
  d.x *= 1.12;
  float m = within(r, .6, length(d));
  return vec3(d / max(r, .02) * m, m);
}
// Drops heavy enough to run, pausing on the way and leaving a thin wet track.
vec3 runners(vec2 uv, float columns) {
  float col = floor(uv.x * columns), a = hash(vec2(col, 1.7));
  float run = time * (.045 + .05 * a) + a * 9., k = floor(run), q = run - k, b = hash(vec2(col, k));
  float y = 1.08 - 1.25 * (q + .045 * sin(q * 26.));
  float x = (b - .5) * .55 + .07 * sin(uv.y * 17. + b * 9.);
  float dx = fract(uv.x * columns) - .5 - x, dy = (uv.y - y) * columns * 1.49;
  float on = step(.5, b);
  float headD = length(vec2(dx, dy * (dy > 0. ? .55 : 1.)));
  float head = within(.15, .6, headD);
  float track = within(.055, .3, abs(dx)) * step(y, uv.y) * (1. - smoothstep(y, y + .5, uv.y)) * .55;
  float m = max(head, track) * on;
  return vec3(vec2(dx, dy) / .15 * m, m);
}
// Rain falling outside, seen only where a light catches it.
float falling(vec2 uv, float across, float speed) {
  uv.x += uv.y * .05;
  float col = floor(uv.x * across), a = hash(vec2(col, 5.1));
  float y = fract(uv.y * (1.1 + a) + time * speed * (.8 + a * .4) + a * 7.);
  float x = abs(fract(uv.x * across) - .5);
  return smoothstep(.16, .0, x) * smoothstep(0., .03, y) * smoothstep(.17, .03, y) * step(.35, hash(vec2(col, floor(uv.y * (1.1 + a) + time * speed * (.8 + a * .4) + a * 7.))));
}
void main() {
  vec3 color = look(vUv);
  if (rain > .01) {
    float lit = smoothstep(.10, .55, dot(color, vec3(.33)));
    color += (falling(vUv, 46., 1.5) * .10 + falling(vUv + .31, 78., 1.1) * .06) * (.35 + 1.6 * lit) * vec3(1., .95, .88) * rain;
    vec3 d = beads(vUv, 15.) + beads(vUv + .37, 27.) * .8;
    vec3 e = runners(vUv, 7.);
    vec2 slope = d.xy + e.xy;
    float m = clamp(max(d.z, e.z), 0., 1.);
    // Condensation between the drops, a clear and inverted view inside them.
    vec3 misted = mix(color, vec3(dot(color, vec3(.33))) * vec3(.94, 1., 1.06), .35);
    vec3 inside = look(clamp(vUv - slope * .16, 0., 1.)) * (1.12 - slope.y * .3);
    color = mix(color, mix(misted, inside, m), rain);
  }
  gl_FragColor = vec4(color * gain, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createWindowView(width, height) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      views: { value: VIEWS.map(v => backdrop(PAINT[v])) },
      weight: { value: new THREE.Vector4() }, gain: { value: 1 }, rain: { value: 0 }, time: { value: 40 },
    },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: fragment,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
}

/* What the window throws into the room: panes, glazing bars and a little
   foliage. Used as the slide in the sunlight's projector. */
export function sunSlide() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const p = c.getContext('2d'), r = seeded(12);
  p.fillStyle = '#000'; p.fillRect(0, 0, 256, 256);
  p.shadowColor = '#fff'; p.shadowBlur = 5; p.fillStyle = '#fff';
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) p.fillRect(22 + i * 54, 26 + j * 52, 46, 44);
  p.shadowBlur = 0;
  for (let i = 0; i < 90; i++) {
    const x = r() < .6 ? r() * 110 : 60 + r() * 190, y = r() * 256, s = 5 + r() * 13;
    const g = p.createRadialGradient(x, y, 0, x, y, s);
    g.addColorStop(0, `rgba(0,0,0,${.12 + r() * .3})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    p.fillStyle = g; p.fillRect(x - s, y - s, s * 2, s * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
