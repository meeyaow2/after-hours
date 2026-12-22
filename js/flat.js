/* The room without WebGL. Same interface as the 3D scene, drawn in CSS. */
export function createFlatRoom({ onSeated }) {
  const disc = document.getElementById('vinyl');
  const label = document.getElementById('label');
  const arm = document.getElementById('tonearm');
  const art = i => document.querySelector(`.sleeve[data-record="${i}"] .art`);
  let current = -1, seated = false, timer = 0, ownCopy = () => false;

  function paintLabel() {
    label.classList.toggle('house', current >= 0 && !ownCopy(current));
    const img = current >= 0 && art(current).querySelector('img:not([hidden])');
    const button = art(Math.max(0, current)).parentElement;
    label.style.background = img ? `center/cover url("${img.src}")` : button.style.getPropertyValue('--art');
  }
  return {
    kind: 'flat',
    fetch(i, { instant = false } = {}) {
      clearTimeout(timer);
      current = i; seated = instant;
      paintLabel();
      disc.classList.remove('landed');
      const land = () => { seated = true; disc.classList.add('landed'); if (!instant) onSeated(i); };
      if (instant) land(); else timer = setTimeout(land, matchMedia('(prefers-reduced-motion: reduce)').matches ? 60 : 900);
      return true;
    },
    restore(i) { this.fetch(i, { instant: true }); },
    leave() { clearTimeout(timer); disc.classList.remove('landed', 'spinning'); },
    putBack() { clearTimeout(timer); current = -1; seated = false; disc.classList.remove('landed'); },
    seated: () => seated,
    setMotor(state) {
      disc.classList.toggle('spinning', state === 'playing');
      arm.classList.toggle('down', state === 'playing');
      arm.classList.toggle('cued', state === 'paused');
    },
    setOwnCopies(test) { ownCopy = test; if (current >= 0) paintLabel(); },
    setCover() { if (current >= 0) requestAnimationFrame(paintLabel); },
    setView() {}, setInset() {}, setHover() {}, setFocus() {}, press() {}, refresh() {}, setAtmosphere() {}, setLamp() {}, warmCup() {},   // css/flat.css draws these
  };
}
