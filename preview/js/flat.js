/* The room without WebGL. Same interface as the 3D scene, drawn in CSS. */
export function createFlatRoom({ onSeated, onReturned }) {
  const disc = document.getElementById('vinyl');
  const label = document.getElementById('label');
  const arm = document.getElementById('tonearm');
  const art = i => document.querySelector(`.sleeve[data-record="${i}"] .art`);
  let current = -1, out = -1, seated = false, timer = 0;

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
    leave() { clearTimeout(timer); disc.classList.remove('landed', 'spinning'); },
    putBack() {
      clearTimeout(timer); current = -1; seated = false; disc.classList.remove('landed');
      timer = setTimeout(() => { out = -1; }, 500);
    },
    seated: () => seated,
    returning: () => (current >= 0 && out >= 0 && out !== current ? out : -1),
    setMotor(state) {
      disc.classList.toggle('spinning', state === 'playing');
      arm.classList.toggle('down', state === 'playing');
      arm.classList.toggle('cued', state === 'paused');
    },
    setCover() { if (out >= 0) requestAnimationFrame(paintLabel); },
    setView() {}, setInset() {}, setHover() {}, setFocus() {}, press() {}, refresh() {}, setAtmosphere() {}, setLamp() {}, warmCup() {},   // css/flat.css draws these
  };
}
