/* The room without WebGL. Same interface as the 3D scene, drawn in CSS. */
export function createFlatRoom({ onSeated, onReturned, onArm, onNeedle }) {
  const disc = document.getElementById('vinyl');
  const label = document.getElementById('label');
  const arm = document.getElementById('tonearm');
  const art = i => document.querySelector(`.sleeve[data-record="${i}"] .art`);
  let current = -1, out = -1, seated = false, timer = 0, needle = 0, motor = 'stopped', spin = null, ramp = 0;

  /* The platter gathers speed and slows down again, like the real one. */
  function turn(on, already = false) {
    disc.classList.toggle('spinning', on);
    clearInterval(ramp);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { spin?.pause(); return; }
    if (!spin && !on) return;
    if (!spin) { spin = label.animate([{ rotate: '0turn' }, { rotate: '1turn' }], { duration: 1800, iterations: Infinity }); spin.playbackRate = already ? 1 : 0; }
    spin.play();
    ramp = setInterval(() => {
      const rate = Math.max(0, Math.min(1, spin.playbackRate + (on ? .035 : -.03)));
      spin.playbackRate = rate;
      if (rate === (on ? 1 : 0)) { clearInterval(ramp); if (!on) spin.pause(); }
    }, 40);
  }

  function paintLabel() {
    const img = out >= 0 && art(out).querySelector('img:not([hidden])');
    const button = art(Math.max(0, out)).parentElement;
    label.style.background = img ? `center/cover url("${img.src}")` : button.style.getPropertyValue('--art');
  }
  return {
    kind: 'flat',
    /* One at a time, as in 3D: the arm goes back, the old record leaves, the new one lands. */
    fetch(i, { instant = false } = {}) {
      clearTimeout(timer);
      const quick = matchMedia('(prefers-reduced-motion: reduce)').matches;
      current = i; seated = false;
      const land = () => { seated = true; disc.classList.add('landed'); if (!instant) onSeated(i); };
      const bring = () => {
        const waited = out >= 0 && out !== i;
        out = i;
        paintLabel();
        if (waited && !instant) onReturned();
        if (instant) land(); else timer = setTimeout(land, quick ? 60 : 900);
      };
      if (instant || out < 0 || out === i) return bring();
      timer = setTimeout(() => {
        disc.classList.remove('landed');
        timer = setTimeout(bring, quick ? 0 : 500);
      }, quick || !arm.matches('.down, .cued') ? 0 : 1000);
    },
    restore(i) { this.fetch(i, { instant: true }); },
    leave() { clearTimeout(timer); clearTimeout(needle); clearInterval(ramp); spin?.cancel(); disc.classList.remove('landed', 'spinning'); arm.classList.remove('down', 'cued'); },
    putBack() {
      clearTimeout(timer); current = -1; seated = false; disc.classList.remove('landed');
      timer = setTimeout(() => { out = -1; }, 500);
    },
    seated: () => seated,
    returning: () => (current >= 0 && out >= 0 && out !== current ? out : -1),
    /* The same states as the 3D turntable; see js/scene/turntable.js. */
    setMotor(state) {
      if (state === motor) return;
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches, was = motor;
      motor = state;
      clearTimeout(needle);
      const isDown = () => arm.classList.contains('down');
      const raise = over => { if (isDown()) onArm('lift'); arm.classList.remove('down'); arm.classList.toggle('cued', over); };
      if (state === 'starting') {
        const near = arm.matches('.down, .cued');
        raise(true);
        needle = setTimeout(() => { arm.classList.replace('cued', 'down'); onArm('touch'); onNeedle(); }, still ? 0 : near ? 900 : 1500);
      } else if (state === 'playing') arm.className = 'flat-arm down';
      else if (state !== 'runout') raise(state === 'paused');
      if (state === 'ending') needle = setTimeout(turn, still ? 0 : 1000, false);   // the arm first, then the platter
      else turn(['starting', 'playing', 'runout'].includes(state), was === 'stopped' && state === 'playing');
    },
    refresh() { if (motor === 'starting' && arm.classList.contains('down')) onNeedle(); },   // moved again as it landed
    setCover() { if (out >= 0) requestAnimationFrame(paintLabel); },
    setView() {}, setInset() {}, setHover() {}, setFocus() {}, press() {}, setAtmosphere() {}, setLamp() {}, warmCup() {},   // css/flat.css draws these
  };
}
