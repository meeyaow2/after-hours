/* Spotify's official player, driven through its iFrame API. The API reports
   what is really playing, so the turntable can follow it and never pretends. */
const API = 'https://open.spotify.com/embed/iframe-api/v1';
let api = null;

function loadApi() {
  api ??= new Promise((resolve, reject) => {
    window.onSpotifyIframeApiReady = resolve;
    const script = document.createElement('script');
    script.src = API;
    script.onerror = () => { api = null; reject(new Error('Spotify could not be reached')); };
    document.head.append(script);
    setTimeout(reject, 9000, new Error('Spotify took too long'));
  });
  return api;
}

/* onReport({ playing, position, duration }) in seconds. Resolves to controls. */
export async function openSpotify(mount, path, onReport) {
  const factory = await loadApi();
  const slot = document.createElement('div');
  mount.replaceChildren(slot);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(reject, 12000, new Error('Spotify did not answer'));
    factory.createController(slot, { uri: `spotify:${path.replace('/', ':')}`, width: '100%', height: 152 }, controller => {
      let begun = false;
      controller.addListener('ready', () => {
        clearTimeout(timer);
        resolve({
          play: () => { if (begun) controller.resume(); else controller.play(); },
          pause: () => controller.pause(),
          seek: seconds => controller.seek(seconds),
          destroy: () => controller.destroy(),
        });
      });
      controller.addListener('playback_update', ({ data }) => {
        const playing = !data.isPaused && !data.isBuffering && data.position > 0;
        begun ||= playing;
        onReport({ playing, position: data.position / 1000, duration: data.duration / 1000 });
      });
    });
  });
}
