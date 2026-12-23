import * as THREE from 'three';

/* Every record's journey is a pure function of one number, p:
     0    in the shelf
     0.24 sleeve held in front of you
     0.52 disc clear of the sleeve, sleeve on its way back
     0.84 disc level above the spindle
     1    seated on the platter
   p only ever moves smoothly, in either direction. Leaving halfway simply runs
   the same path backwards, so nothing can snap, teleport or appear twice.

   Only one record is ever out of the shelf. Choosing another sends the first one
   home, and the new one sets off once that sleeve is back in its compartment.
   Choosing again meanwhile only changes which record is next. */
const FORWARD = 3.5, BACK = 2.8;             // seconds for the full journey
const DISC_IN_SLEEVE = 0.80;                 // disc scale that fits a 1.18 sleeve
export const TURN_TO_DECK = 0.44;            // camera starts to follow from here

const clamp01 = x => Math.min(1, Math.max(0, x));
const ease = x => { const t = clamp01(x); return t * t * t * (t * (t * 6 - 15) + 10); };
const span = (p, a, b) => ease((p - a) / (b - a));
const upright = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
const flat = new THREE.Quaternion();
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Quaternion(), turned = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

/* disc: the one record out of its sleeve. platterAngle: where the platter has stopped. */
export function createChoreography({ sleeves, disc, seat, turn, platterAngle, onSeated, onReturned }) {
  let flight = null;                         // { index, p, v, goal, angle, lean, grow }
  let current = -1;                          // the record asked for last; it may still be waiting

  function poseSleeve({ index, p, lean, grow }) {
    const sleeve = sleeves[index], leaning = 1 - span(p, 0, 0.17);
    const home = sleeve.userData.home;
    const forward = span(p, 0, 0.17), across = span(p, 0.07, 0.25), back = span(p, 0.52, 0.84);
    const out = forward * (1 - span(p, 0.60, 0.84)), side = across * (1 - span(p, 0.52, 0.74));
    sleeve.position.set(
      THREE.MathUtils.lerp(home.x, home.x * 0.19 - 0.25, side),
      THREE.MathUtils.lerp(home.y, 2.40, side),
      THREE.MathUtils.lerp(home.z, 0.42, out * (0.22 + 0.78 * side)) + lean * leaning,
    );
    sleeve.rotation.set(-0.07 * side, turn + 0.13 * side, 0);
    sleeve.scale.setScalar(1 + 0.12 * side * (1 - back) + grow * leaning);
  }

  function poseDisc({ index, p, angle }) {
    const { group } = disc, sleeve = sleeves[index];
    group.visible = p > 0.2;
    if (!group.visible) return;
    // Where the sleeve was when the disc left it, so the two part cleanly.
    const held = Math.min(p, 0.52);
    const slide = span(p, 0.23, 0.52);
    a.set(sleeve.userData.home.x * 0.19 - 0.25, 2.40, 0.42);
    if (held < 0.25) a.copy(sleeve.position);
    a.x += slide * 1.32;
    a.y += slide * 0.03;
    a.z += slide * 0.05;
    const travel = span(p, 0.50, 0.86), lower = span(p, 0.85, 1);
    b.copy(seat); b.y += 0.34;
    c.set((a.x + b.x) / 2 + 0.15, Math.max(a.y, b.y) + 0.12, 1.75);
    const t = travel, u = 1 - t;
    group.position.set(
      u * u * a.x + 2 * u * t * c.x + t * t * b.x,
      u * u * a.y + 2 * u * t * c.y + t * t * b.y - lower * 0.34,
      u * u * a.z + 2 * u * t * c.z + t * t * b.z,
    );
    q.copy(upright).slerp(flat, span(p, 0.52, 0.83));
    group.quaternion.copy(q).multiply(turned.setFromAxisAngle(UP, angle * span(p, 0.52, 0.83)));   // lands, and lifts, at the platter's own angle
    group.scale.setScalar(THREE.MathUtils.lerp(DISC_IN_SLEEVE * sleeve.scale.x, 1, travel));
    if (p < 0.5) group.scale.setScalar(DISC_IN_SLEEVE * 1.12);
  }

  const nearest = angle => Math.atan2(Math.sin(angle), Math.cos(angle));   // the short way round
  function start(index, setLabel) {
    const sleeve = sleeves[index];
    disc.index = index;
    setLabel(disc, index);
    // It may still be leaning out under the pointer, so it leaves from there.
    flight = { index, p: 0, v: 0, goal: 1, angle: nearest(platterAngle()), lean: sleeve.position.z - sleeve.userData.home.z, grow: sleeve.scale.x - 1 };
  }

  return {
    get current() { return current; },
    progress: index => (flight?.index === index ? flight.p : 0),
    has: index => flight?.index === index,
    seated: () => !!flight && flight.index === current && flight.p === 1,
    /* The record on its way home while another waits, or -1. */
    returning: () => (flight && current >= 0 && flight.index !== current ? flight.index : -1),
    /* Asked to go home, but still on the platter. */
    leaving: () => !!flight && flight.p === 1 && flight.goal === 0,
    visibleDiscs: () => (disc.group.visible ? [disc.index] : []),

    fetch(index, setLabel) {
      current = index;
      if (!flight) start(index, setLabel);
      else flight.goal = flight.index === index ? 1 : 0;
    },
    putBack() {
      current = -1;
      if (flight) flight.goal = 0;
    },

    /* platterClear: the platter has stopped and the tonearm is on its rest, so
       the record may be lifted off. */
    update(dt, { platterClear, instant, setLabel }) {
      const f = flight;
      if (!f || f.p === f.goal) return false;
      if (f.goal === 0 && f.p === 1) {
        if (!platterClear) return true;
        f.angle = nearest(platterAngle());
      }
      const top = f.goal > f.p ? 1 / FORWARD : 1 / BACK;
      const wanted = Math.sign(f.goal - f.p) * Math.min(top, Math.abs(f.goal - f.p) * 7 + 0.03);
      f.v = instant ? wanted : THREE.MathUtils.damp(f.v, wanted, 9, dt);
      const before = f.p;
      f.p = instant ? f.goal : clamp01(f.p + f.v * dt);
      if (Math.abs(f.p - f.goal) < 0.002 || (before - f.goal) * (f.p - f.goal) < 0) { f.p = f.goal; f.v = 0; }
      if (f.p > 0.2) f.lean = f.grow = 0;      // it goes home upright, not leaning
      poseSleeve(f);
      poseDisc(f);
      if (f.p === 1) onSeated?.(f.index);
      if (f.p === 0) {
        disc.index = -1;
        flight = null;
        if (current >= 0) { start(current, setLabel); onReturned?.(f.index); }
      }
      return true;
    },
  };
}
