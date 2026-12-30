/* Preferences stay on this device. A record never starts by itself. The jazz does,
   unless it was turned off, everything was muted or Quiet mode is on. */
const KEY = 'afterhours:settings';
const defaults = {
  atmosphere: 'midnight-sessions', quiet: false,
  recordVolume: 0.65, jazzVolume: 0.35, roomVolume: 0.6,
  jazzOn: true, mutedAll: false,
  jazzPick: null,                        // a track chosen by hand; otherwise the atmosphere's own
  lamps: {},                             // lamp on or off, where changed by hand
  whenRecordPlays: 'fade',               // fade, then return | stop | keep
};
let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* private mode */ }
export const settings = { ...defaults, ...saved };
if (settings.whenRecordPlays === 'pause') settings.whenRecordPlays = 'fade';   // an older name for it
export function save(change) {
  Object.assign(settings, change);
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* not kept, still works */ }
}
