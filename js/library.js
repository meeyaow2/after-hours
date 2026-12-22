/* The visitor's own music files. They are kept in this browser's storage
   (IndexedDB) and played from there. Nothing here makes a network request, so
   a file never leaves the device. */
const DB = 'afterhours-own', STORE = 'copies';
const wait = request => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = request.onblocked = () => reject(request.error || new Error('Storage is busy'));
});
let opening = null;
function store(mode) {
  opening ??= (async () => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    return wait(request);
  })();
  return opening.then(db => db.transaction(STORE, mode).objectStore(STORE));
}

/* Can this browser play it? Only a clear no counts: a phone saving power may not
   answer until someone presses play. */
function playable(url) {
  return new Promise(resolve => {
    const probe = new Audio();
    const finish = ok => { clearTimeout(timer); probe.onloadedmetadata = probe.onerror = null; probe.removeAttribute('src'); resolve(ok); };
    const timer = setTimeout(finish, 3000, true);
    probe.preload = 'metadata';
    probe.onloadedmetadata = () => finish(true);
    probe.onerror = () => finish(false);
    probe.src = url;
    probe.load();
  });
}

export function createLibrary() {
  const copies = new Map();                  // record id to { name, url }
  const hold = (id, name, blob) => {
    const old = copies.get(id);
    copies.set(id, { name, url: URL.createObjectURL(blob) });
    if (old) URL.revokeObjectURL(old.url);
  };
  return {
    has: id => copies.has(id),
    get: id => copies.get(id),
    async open() {
      try {
        const files = await store('readonly');
        const [ids, saved] = await Promise.all([wait(files.getAllKeys()), wait(files.getAll())]);
        ids.forEach((id, i) => { if (!copies.has(id)) hold(id, saved[i].name, new Blob([saved[i].data], { type: saved[i].type })); });
      } catch { /* private window or blocked storage: files last for this visit */ }
    },
    /* Resolves to 'kept', 'visit' (this browser will not store it) or 'unplayable'. */
    async add(id, file) {
      const url = URL.createObjectURL(file), ok = await playable(url);
      URL.revokeObjectURL(url);
      if (!ok) return 'unplayable';
      hold(id, file.name, file);
      try {
        // Some browsers never answer when storage is off, so don't wait for ever.
        // The bytes, not the file itself, which Safari's private windows refuse.
        const data = await file.arrayBuffer(), copy = { name: file.name, type: file.type, data };
        const saving = store('readwrite').then(files => wait(files.put(copy, id)));
        await Promise.race([saving, new Promise((_, reject) => setTimeout(reject, 5000, new Error('Storage did not answer')))]);
        return 'kept';
      } catch { return 'visit'; }
    },
    async remove(id) {
      const old = copies.get(id);
      copies.delete(id);
      if (old) URL.revokeObjectURL(old.url);
      try { await wait((await store('readwrite')).delete(id)); } catch { /* it was never stored */ }
    },
  };
}
