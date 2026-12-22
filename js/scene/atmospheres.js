/* Each atmosphere sets real light sources, exposure and reflections.
   Intensities belong to the lights created in scene/room.js. */
export const ATMOSPHERES = {
  'golden-hour': {
    name: 'Golden Hour',
    exposure: 1.08, background: '#231811', fog: 0.018,
    hemi: ['#ffeacb', '#4a3a2c', 1.5], ambient: ['#f3dfc6', 0.22],
    lamp: ['#ffe6c4', 42, [-3.6, 6.2, 4.4]], side: ['#ffcf98', 9], glow: ['#ffcd98', 5],
    lantern: ['#ffd9b4', 2.5], globe: ['#ffdcb4', 2.5], shelf: ['#ffd9ae', 0.9],
    key: ['#ffe2bd', 32, [-3.6, 3.5, 1.9]],
    env: { hdri: 'apartment', tint: '#ffe6c6', softbox: '#ffddb4', softboxLevel: 7, rotation: 2.2 }, envLevel: 0.62,
  },
  'rainy-night': {
    name: 'Rainy Night',
    exposure: 0.98, background: '#0e1318', fog: 0.026,
    hemi: ['#b7c8da', '#1a2028', 1.3], ambient: ['#a5b8cc', 0.26],
    lamp: ['#dbe4ee', 32, [-1.8, 6.6, 4]], side: ['#7f9dbf', 9], glow: ['#7c98b8', 6],
    lantern: ['#ffc48c', 10], globe: ['#ffc793', 8], shelf: ['#ffd3a3', 1.2],
    key: ['#ffd6a8', 26, [-3.2, 4.0, 1.5]],
    env: { hdri: 'hall', tint: '#9fb8d6', softbox: '#c4d6ee', softboxLevel: 4, rotation: 0.6 }, envLevel: 0.55,
  },
  'midnight-sessions': {
    name: 'Midnight Sessions',
    exposure: 0.95, background: '#140f0c', fog: 0.025,
    hemi: ['#ead9c6', '#1f2024', 0.92], ambient: ['#e3d5c8', 0.24],
    lamp: ['#ffe0bf', 40, [0, 6.6, 4]], side: ['#eec6a2', 7], glow: ['#f5c79c', 5],
    lantern: ['#ffcf9f', 7], globe: ['#ffd1a4', 5.5], shelf: ['#ffd2a2', 1],
    key: ['#ffdcb8', 22, [-3.2, 4.0, 1.6]],
    env: { hdri: 'hall', tint: '#e8d6c2', softbox: '#ffd9ae', softboxLevel: 5, rotation: 0.6 }, envLevel: 0.5,
  },
  'slow-mornings': {
    name: 'Slow Mornings',
    exposure: 1.12, background: '#38332d', fog: 0.012,
    hemi: ['#f4f4f0', '#6a6056', 3.1], ambient: ['#eeebe4', 0.7],
    lamp: ['#fff8ee', 34, [-2.6, 6.8, 4.6]], side: ['#f2efe6', 9], glow: ['#eef0ee', 6],
    lantern: ['#fff0dc', 0.6], globe: ['#fff0dc', 0.6], shelf: ['#fff0dc', 0.6],
    key: ['#fff7ea', 26, [-3.3, 4.2, 1.7]],
    env: { hdri: 'apartment', tint: '#ffffff', softbox: '#f3f6ff', softboxLevel: 6, rotation: 2.2 }, envLevel: 0.8,
  },
};
export const DEFAULT_ATMOSPHERE = 'midnight-sessions';
