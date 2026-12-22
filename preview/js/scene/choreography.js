import * as THREE from 'three';

/* Every record's journey is a pure function of one number, p:
     0    in the shelf
     0.24 sleeve held in front of you
     0.52 disc clear of the sleeve, sleeve on its way back
     0.84 disc level above the spindle
     1    seated on the platter
   p only ever moves smoothly, in either direction. Leaving halfway simply runs
   the same path backwards, so nothing can snap, teleport or appear twice. */
const FORWARD = 3.5, BACK = 2.8;             // seconds for the full journey
const HOLD = 0.70;                           // wait here until the platter is free
const DISC_IN_SLEEVE = 0.80;                 // disc scale that fits a 1.18 sleeve
export const TURN_TO_DECK = 0.44;            // camera starts to follow from here

const clamp01 = x => Math.min(1, Math.max(0, x));
const ease = x => { const t = clamp01(x); return t * t * t * (t * (t * 6 - 15) + 10); };
const span = (p, a, b) => ease((p - a) / (b - a));
const upright = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
const flat = new THREE.Quaternion();
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Quaternion();

export function createChoreography({ sleeves, discs, seat, turn, onSeated }) {
  const flights = new Map();                 // record index to { p, v, goal, disc }
  let current = -1;

  const freeDisc = () => discs.find(d => d.index < 0);

  function poseSleeve(sleeve, p) {
    const home = sleeve.userData.home;
    const forward = span(p, 0, 0.17), across = span(p, 0.07, 0.25), back = span(p, 0.52, 0.84);
    const out = forward * (1 - span(p, 0.60, 0.84)), side = across * (1 - span(p, 0.52, 0.74));
    sleeve.position.set(
      THREE.MathUtils.lerp(home.x, home.x * 0.19 - 0.25, side),
      THREE.MathUtils.lerp(home.y, 2.40, side),
      THREE.MathUtils.lerp(home.z, 0.42, out * (0.22 + 0.78 * side)),
    );
    sleeve.rotation.set(-0.07 * side, turn + 0.13 * side, 0);
    sleeve.scale.setScalar(1 + 0.12 * side * (1 - back));
  }

  function poseDisc(flight, sleeve, p) {
    const { group } = flight.disc;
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
    group.quaternion.copy(q);
    group.scale.setScalar(THREE.MathUtils.lerp(DISC_IN_SLEEVE * sleeve.scale.x, 1, travel));
    if (p < 0.5) group.scale.setScalar(DISC_IN_SLEEVE * 1.12);
  }

  return {
    get current() { return current; },
    get busy() { for (const f of flights.values()) if (f.p !== f.goal) return true; return false; },
    progress: index => flights.get(index)?.p ?? 0,
    isTravelling: index => { const f = flights.get(index); return !!f && f.p > 0 && f.p < 1; },
    has: index => flights.has(index),
    seated: () => flights.get(current)?.p === 1,
    visibleDiscs: () => discs.filter(d => d.group.visible).map(d => d.index),

    /* Bring a record to the platter. Any other record heads home first. */
    fetch(index, setLabel) {
      for (const [i, f] of flights) if (i !== index) f.goal = 0;
      let flight = flights.get(index);
      if (!flight) {
        const disc = freeDisc();
        if (!disc) return false;
        disc.index = index;
        setLabel(disc, index);
        flight = { p: 0, v: 0, goal: 1, disc };
        flights.set(index, flight);
      }
      flight.goal = 1;
      current = index;
      return true;
    },
    putBack() {
      for (const f of flights.values()) f.goal = 0;
      current = -1;
    },

    /* armClear: the tonearm is parked, so a disc may be lifted off. */
    update(dt, { armClear, instant }) {
      let moved = false;
      let platterBusy = false;
      for (const [i, f] of flights) if (i !== current && f.p > 0.62) platterBusy = true;
      for (const [i, f] of flights) {
        if (f.p === f.goal) continue;
        moved = true;
        let goal = f.goal;
        if (goal === 1 && platterBusy) goal = Math.max(Math.min(HOLD, goal), Math.min(f.p, HOLD));
        if (goal === 0 && f.p === 1 && !armClear) continue;
        const top = goal > f.p ? 1 / FORWARD : 1 / BACK;
        const wanted = Math.sign(goal - f.p) * Math.min(top, Math.abs(goal - f.p) * 7 + 0.03);
        f.v = instant ? wanted : THREE.MathUtils.damp(f.v, wanted, 9, dt);
        const before = f.p;
        f.p = instant ? goal : clamp01(f.p + f.v * dt);
        if (Math.abs(f.p - goal) < 0.002 || (before - goal) * (f.p - goal) < 0) { f.p = goal; f.v = 0; }
        const sleeve = sleeves[i];
        poseSleeve(sleeve, f.p);
        poseDisc(f, sleeve, f.p);
        if (f.p === 1 && f.goal === 1) onSeated?.(i);
        if (f.p === 0 && f.goal === 0) {
          f.disc.group.visible = false;
          f.disc.index = -1;
          flights.delete(i);
        }
      }
      return moved;
    },
  };
}
