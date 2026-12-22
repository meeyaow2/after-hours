/* Preferences stay on this device. Playback itself is never restored: sound
   only ever starts from a press. */
const KEY = 'afterhours:settings';
const defaults = {
  atmosphere: 'midnight-sessions', quiet: false,
  recordVolume: 0.65, jazzVolume: 0.35, jazzTrack: 0,
  whenRecordPlays: 'fade',               // keep | fade | pause
};
let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* private mode */ }
export const settings = { ...defaults, ...saved };
export function save(change) {
  Object.assign(settings, change);
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* not kept, still works */ }
}
