import * as THREE from 'three';

/* The listening room: shelves, speakers, lantern, sideboard and screens.
   Shelf dimensions, spacing and record positions are fixed by design. Change
   them only when the composition itself is being redesigned. */
export const SLEEVE_SIZE = [1.18, 1.18, 0.075];
export const sleeveHome = i => new THREE.Vector3(-3.70 + (i % 6) * 1.48, i < 6 ? 3.32 : 1.80, -2.36);
export const SLEEVE_TURN = -0.05;

function makeWoodgrain() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const p = c.getContext('2d');
  p.fillStyle = '#76543a'; p.fillRect(0, 0, 512, 256);
  let n = 43;
  const rand = () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 700; i++) {
    const x = rand() * 512, y = rand() * 256;
    p.strokeStyle = rand() > .45 ? '#d8a77d22' : '#27150e42';
    p.lineWidth = rand() * 1.3 + .2;
    p.beginPath(); p.moveTo(x, y);
    p.bezierCurveTo(x + 100, y + rand() * 3, x + 260, y - 3 + rand() * 6, 512, y);
    p.stroke();
  }
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1.5, 1);
  return texture;
}

export function createRoom(scene, cabinet) {
  const m = (color, roughness = .8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const wood = m('#3c2619'), sideWood = m('#281710'), floorMat = m('#2a1c14'), shelfMat = m('#53351f');
  wood.map = shelfMat.map = makeWoodgrain();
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
  block(30, 14, .34, wood, 0, 2, -3.5, false);
  block(30, .16, 25, floorMat, 0, -.12, -1.5, false);
  const seam = m('#120b07', 1);
  for (let x = -14; x < 15; x += .7) block(.012, .003, 24, seam, x, -.03, -1.6, false);
  block(8.8, 3.2, .20, sideWood, 0, 2.6, -3.09);
  for (const y of [1.03, 2.57, 4.1]) block(8.95, .14, .48, shelfMat, 0, y, -2.79);
  for (const x of [-4.45, -2.967, -1.483, 0, 1.483, 2.967, 4.45]) block(.13, 3.15, .52, shelfMat, x, 2.55, -2.8);
  const shelfGlow = new THREE.MeshBasicMaterial({ color: 0xb88251, transparent: true, opacity: .26, depthWrite: false });
  for (const y of [1.10, 2.64, 4.17]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(8.55, .018, .028), shelfGlow);
    strip.position.set(0, y, -2.50); scene.add(strip);
  }
  block(8, .025, 4.2, m('#4c352c', .95), 0, -.015, 2.4, false);

  /* Speakers */
  const cone = m('#101013');
  for (const x of [-5.6, 5.6]) {
    block(.83, 1.55, .75, m('#29221d'), x, .93, -2.4);
    const speaker = new THREE.Mesh(new THREE.TorusGeometry(.25, .052, 10, 32), cone);
    speaker.position.set(x, 1.15, -1.99); scene.add(speaker);
    const tweeter = new THREE.Mesh(new THREE.SphereGeometry(.10, 16, 12), cone);
    tweeter.position.set(x, 1.64, -1.99); scene.add(tweeter);
  }

  /* Sideboard, globe lamp and plant */
  block(2.1, .18, .78, m('#74523b'), 6.7, .75, -2.5);
  ['#99745a', '#5b5346', '#c7a37e', '#584238'].forEach((c, i) => block(.62, .075, .38, m(c), 6.4, .9 + i * .08, -2.4));
  const globeMat = new THREE.MeshStandardMaterial({ color: 0xffd9a2, emissive: 0xffb16b, emissiveIntensity: 1.6, roughness: 1 });
  const globe = new THREE.Mesh(new THREE.SphereGeometry(.29, 24, 14), globeMat);
  globe.position.set(7.18, 1.22, -2.3); scene.add(globe);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(.29, .29, .5, 40), m('#78543a'));
  pot.position.set(6.8, .33, -2.65); scene.add(pot);
  const leaves = m('#47604a', .93);
  for (let i = 0; i < 9; i++) {
    const a = i * Math.PI * 2 / 9;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(.15, 10, 8), leaves);
    leaf.scale.set(.42, 2.25, .58);
    leaf.position.set(6.8 + Math.sin(a) * .27, .95 + (i % 3) * .08, -2.65 + Math.cos(a) * .23);
    leaf.rotation.z = Math.sin(a) * .43;
    scene.add(leaf);
  }

  /* Paper screens */
  const naturalWall = m('#493329', .97), slat = m('#33241a', .85);
  for (const sideX of [-9.3, 9.3]) {
    block(3, 4.65, .13, naturalWall, sideX, 2.31, -3.20, false);
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(2.63, 3.92),
      new THREE.MeshStandardMaterial({ color: 0xcbb8a0, roughness: 1, transparent: true, opacity: .56, side: THREE.DoubleSide }));
    paper.position.set(sideX, 2.26, -3.105); scene.add(paper);
    for (let j = 0; j < 5; j++) block(2.65, .042, .035, slat, sideX, .47 + j * .89, -3.065, false);
    for (let j = -1; j <= 1; j++) block(.036, 3.96, .035, slat, sideX + j * .86, 2.26, -3.06, false);
  }

  /* Hanging lantern */
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(.011, .011, .95, 10), slat);
  wire.position.set(5.3, 4.55, -2.05); scene.add(wire);
  const lanternMat = new THREE.MeshStandardMaterial({ color: '#c09b6d', roughness: .84, emissive: '#ffb877', emissiveIntensity: 0 });
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(.38, .27, .55, 28, 1), lanternMat);
  lantern.position.set(5.3, 3.91, -2.05); scene.add(lantern);

  /* Cabinet the turntable stands on */
  for (const [w, h, d, y] of [[5.4, .84, 2.35, .23], [5.55, .13, 2.48, .73]]) {
    const { geometry } = block(w, h, d, cabinet, 0, y, 2.4), { position: p, normal: n, uv } = geometry.attributes;
    for (let i = 0; i < p.count; i++) {
      const side = Math.abs(n.getX(i)) > .5, top = Math.abs(n.getY(i)) > .5;
      uv.setXY(i, (side ? p.getZ(i) : p.getX(i)) * .17 + .31, (top ? p.getZ(i) : p.getY(i)) * .68 + .5);
    }
  }

  /* Lights. Colours and levels come from the atmosphere. */
  const hemi = new THREE.HemisphereLight(); scene.add(hemi);
  const ambient = new THREE.AmbientLight(); scene.add(ambient);
  const lamp = new THREE.SpotLight(0xffffff, 0, 22, Math.PI / 3.5, .76, 1);
  lamp.position.set(0, 6.6, 4); lamp.target.position.set(0, 1.8, -1.4);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  lamp.shadow.bias = -.0012; lamp.shadow.normalBias = .03; lamp.shadow.radius = 3;
  scene.add(lamp, lamp.target);
  // A narrow key from behind the deck. It rakes across the platter and stays off the shelves.
  const key = new THREE.SpotLight(0xffffff, 0, 12, .36, .85, 1.6);
  key.target.position.set(0, 1.1, 2.4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 1.5; key.shadow.camera.far = 8;
  key.shadow.bias = -.0004; key.shadow.normalBias = .004; key.shadow.radius = 4;
  scene.add(key, key.target);
  const lights = {
    hemi, ambient, lamp, key,
    side: point(-4, 2.5, 3.4, 9), glow: point(-5, 3.2, .6, 9),
    globe: point(7.18, 1.22, -2.3, 6), lantern: point(5.3, 3.73, -1.95, 9),
    shelfTop: point(0, 3.4, -.9, 5), shelfLow: point(0, 1.8, -.9, 5),
  };
  return { lights, shelfGlow, lanternMat, globeMat };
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
