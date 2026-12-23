/* Each atmosphere is a set of real light sources: what comes through the
   window, which lamps are lit, and what the metal has to reflect. Levels belong
   to the lights created in scene/room.js; every value blends when switching.
     sun     light through a window behind you, on the left
     fill    the soft spot over the room      hemi, ambient   sky and bounce
     lamp    hanging lamp   globe  small lamp on the sideboard
     strip   light under the shelves          key   the light over the turntable
     bounce  how much of the room's fill comes from the hanging lamp
     lit     whether that lamp starts switched on */
export const ATMOSPHERES = {
  'golden-hour': {
    name: 'Golden Hour', view: 'golden', viewGain: 1.5, rain: 0, lit: false, bounce: .12,
    exposure: 1.02, background: '#2a1b10', fog: .012,
    hemi: ['#ffe2bd', '#6b5038', 1.7], ambient: ['#ffe3c2', .2],
    sun: ['#ffc37c', 5.2, [-10.5, 3.7, 6.2]], fill: ['#ffe0b8', 15, [-3.6, 6.2, 4.4]],
    side: ['#ffc27c', 7, [-6.6, 2.6, -1.2]], lamp: ['#ffc58c', 9], globe: ['#ffdcb4', .6], strip: ['#ffd9ae', .3],
    key: ['#ffcf94', 50, [-3.9, 2.55, 2.1]],
    env: { apartment: '#ffdcae', softbox: '#ffc988', softboxLevel: 8 }, envLevel: .78,
  },
  'rainy-night': {
    name: 'Rainy Night', view: 'rain', viewGain: .62, rain: 1, lit: true, bounce: .3,
    exposure: 1, background: '#10161c', fog: .022,
    hemi: ['#a3b6c8', '#2c343c', 1.4], ambient: ['#97abbf', .25],
    sun: ['#8fabc6', .55, [-10, 5.2, 6]], fill: ['#c3d2e0', 18, [-1.8, 6.6, 4]],
    side: ['#8aa8c6', 13, [-6.4, 2.7, -1.3]], lamp: ['#ffb877', 22], globe: ['#ffbe84', 9], strip: ['#ffc88f', .8],
    key: ['#ffc78e', 34, [-3.2, 4, 1.5]],
    env: { hall: '#a9b7c6', softbox: '#e2dfdc', softboxLevel: 3 }, envLevel: .55,
  },
  'midnight-sessions': {
    name: 'Midnight Sessions', view: 'midnight', viewGain: .8, rain: 0, lit: true, bounce: .4,
    exposure: .95, background: '#0b0807', fog: .03,
    hemi: ['#d9b48c', '#15161b', .3], ambient: ['#c9a98a', .1],
    sun: ['#7f92b4', 0, [-10, 5.2, 6]], fill: ['#ffd3a2', 13, [0, 6.6, 4]],
    side: ['#6f83a6', 2, [-6.4, 2.7, -1.3]], lamp: ['#ffa95f', 19], globe: ['#ffb673', 6], strip: ['#ffb066', 2.7],
    key: ['#ffd2a0', 24, [-3.2, 4, 1.6]],
    env: { hall: '#e0bf9b', softbox: '#ffc68d', softboxLevel: 5 }, envLevel: .42,
  },
  'slow-mornings': {
    name: 'Slow Mornings', view: 'morning', viewGain: 1.7, rain: 0, lit: false, bounce: .03,
    exposure: 1.2, background: '#a39b90', fog: .006,
    hemi: ['#f4f7fa', '#b5a898', 5.2], ambient: ['#f5f3ee', 1.5],
    sun: ['#fff3e0', 3.2, [-9, 7.4, 7.5]], fill: ['#fdfbf6', 17, [-3.4, 6.8, 5.4]],
    side: ['#eef4fa', 16, [-6.4, 2.9, -1]], lamp: ['#ffdcb0', 8], globe: ['#fff0dc', .2], strip: ['#fff0dc', .1],
    key: ['#fffaf0', 17, [-3.3, 4.6, 1.9]],
    env: { apartment: '#ffffff', softbox: '#f3f6ff', softboxLevel: 6 }, envLevel: .82,
  },
};
export const DEFAULT_ATMOSPHERE = 'midnight-sessions';
