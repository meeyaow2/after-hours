/* Each record names its artwork. Only when that image fails to load is Apple's
   public catalogue searched for a replacement. */
const plain = v => String(v || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
const large = url => url?.replace(/\/\d+x\d+bb[^/]*\.(jpg|jpeg|png)$/i, '/600x600bb.$1') || null;

/* Apple's API sends no CORS headers for some browsers, so fall back to JSONP. */
function jsonp(url) {
  return new Promise((resolve, reject) => {
    const name = 'afterHoursCatalogue' + Math.random().toString(36).slice(2);
    const script = document.createElement('script');
    const finish = value => { clearTimeout(timer); delete window[name]; script.remove(); value ? resolve(value) : reject(new Error('No answer')); };
    const timer = setTimeout(finish, 6000);
    window[name] = finish;
    script.onerror = () => finish();
    script.src = `${url}&callback=${name}`;
    document.head.append(script);
  });
}
const ask = query => {
  const url = `https://itunes.apple.com/search?${new URLSearchParams({ country: 'US', ...query })}`;
  return fetch(url).then(r => (r.ok ? r.json() : Promise.reject())).catch(() => jsonp(url)).then(d => d.results || []);
};

async function lookUp({ song, artist, album }) {
  const lead = plain(artist.split(' and ')[0]);
  const [a, s] = [plain(album), plain(song)];
  const score = r => (plain(r.collectionName) === a ? 100 : 0) + (plain(r.trackName) === s ? 70 : 0) + (plain(r.collectionName).includes(a) ? 25 : 0);
  const [best] = (await ask({ term: `${artist} ${album} ${song}`, entity: 'song', limit: '50' }))
    .filter(r => r.artworkUrl100 && plain(r.artistName).includes(lead) && score(r) >= 25)
    .sort((x, y) => score(y) - score(x));
  return best ? large(best.artworkUrl100) : null;
}

const loads = url => new Promise(resolve => {
  const image = new Image();
  image.crossOrigin = 'anonymous';           // so the 3D room can use it as a texture
  image.onload = () => resolve(url);
  image.onerror = () => resolve(null);
  image.src = url;
});

export async function loadCovers(records, show) {
  await Promise.all(records.map(async (record, i) => {
    let url = await loads(record.cover);
    if (!url) {
      const other = await lookUp(record).catch(() => null);
      url = other && await loads(other);
    }
    if (url) show(i, url);
  }));
}
