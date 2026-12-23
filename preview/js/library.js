/* The visitor's own music files. They are kept in this browser's storage
   (IndexedDB) and played from there. Nothing here makes a network request, so
   a file never leaves the device. */
const DB = 'afterhours-own', STORE = 'copies';          // never rename: visitors' files are kept under these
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

/* The title written inside an MP3 (its ID3 tag), or ''. */
export async function titleInside(file) {
  try {
    const b = new Uint8Array(await file.slice(0, 262144).arrayBuffer()), text = (from, to) => String.fromCharCode(...b.subarray(from, to));
    if (text(0, 3) !== 'ID3' || b[3] < 3 || b[5] & 0x40) return '';
    const size = (at, bits) => (b[at] << bits * 3) | (b[at + 1] << bits * 2) | (b[at + 2] << bits) | b[at + 3];
    for (let at = 10, end = Math.min(b.length, 10 + size(6, 7)); at + 10 < end && b[at];) {
      const length = size(at + 4, b[3] === 4 ? 7 : 8);
      if (length <= 0) return '';
      if (text(at, at + 4) === 'TIT2') {
        const how = ['windows-1252', 'utf-16', 'utf-16be', 'utf-8'][b[at + 10]];
        return new TextDecoder(how).decode(b.subarray(at + 11, at + 10 + length)).replace(/\0/g, '').trim();
      }
      at += 10 + length;
    }
  } catch { /* an unusual tag; the file name will have to do */ }
  return '';
}

/* The music in whatever was dropped on the page, folders included. In a folder,
   anything that isn't music is passed over. */
export async function musicDropped(data) {
  const entries = [...data.items].filter(i => i.kind === 'file').map(i => i.webkitGetAsEntry?.() ?? i.getAsFile()).filter(Boolean);
  const files = [], read = (entry, how) => new Promise((ok, no) => entry[how](ok, no));
  async function take(entry, inside) {
    if (entry instanceof File) files.push(entry);
    else if (entry.isFile) { const file = await read(entry, 'file'); if (!inside || file.type.startsWith('audio/')) files.push(file); }
    else {
      const reader = entry.createReader();
      for (let some; (some = await read(reader, 'readEntries')).length;) for (const e of some) await take(e, true);
    }
  }
  for (const entry of entries) await take(entry, false).catch(() => {});
  return files;
}

/* Files are held under the id of the record they play on. Those with no record
   yet are 'loose', and are kept too, so they can be given one later. */
const LOOSE = 'loose:';
export const isLoose = id => id.startsWith(LOOSE);
export function createLibrary() {
  const copies = new Map();                  // id to { name, url }
  let opened = false;
  const hold = (id, name, blob) => {
    const old = copies.get(id);
    copies.set(id, { name, url: URL.createObjectURL(blob) });
    if (old) URL.revokeObjectURL(old.url);
  };
  return {
    /* False until the files kept from last time have been read. */
    get opened() { return opened; },
    has: id => copies.has(id),
    get: id => copies.get(id),
    all: () => [...copies].map(([id, { name }]) => ({ id, name })),
    looseId: () => LOOSE + crypto.randomUUID(),
    /* One file at a time, so that reading a full collection never holds up the room. */
    async open(onEach) {
      try {
        for (const id of await wait((await store('readonly')).getAllKeys())) {
          const saved = await wait((await store('readonly')).get(id));
          if (saved && !copies.has(id)) { hold(id, saved.name, new Blob([saved.data], { type: saved.type })); onEach(); }
        }
      } catch { /* private window or blocked storage: files last for this visit */ }
      opened = true;
    },
    async canPlay(file) {
      const url = URL.createObjectURL(file), ok = await playable(url);
      URL.revokeObjectURL(url);
      return ok;
    },
    /* Resolves to 'kept', or 'visit' if this browser will not store it. */
    async add(id, file) {
      hold(id, file.name, file);
      try {
        // Some browsers never answer when storage is off, so don't wait for ever.
        // The bytes, not the file itself, which Safari's private windows refuse.
        const data = await file.arrayBuffer(), copy = { name: file.name, type: file.type, data };
        // Kept means committed: a full disk is only reported at the very end.
        const saving = store('readwrite').then(files => new Promise((resolve, reject) => {
          files.put(copy, id);
          files.transaction.oncomplete = resolve;
          files.transaction.onabort = () => reject(files.transaction.error || new Error('Not stored'));
        }));
        await Promise.race([saving, new Promise((_, reject) => setTimeout(reject, 5000, new Error('Storage did not answer')))]);
        return 'kept';
      } catch { return 'visit'; }
    },
    /* Gives a file to another record. That record must not have one already. */
    async move(from, to) {
      copies.set(to, copies.get(from));
      copies.delete(from);
      try {
        const files = await store('readwrite'), saved = await wait(files.get(from));
        if (saved) { files.put(saved, to); await wait(files.delete(from)); }
      } catch { /* it was never stored */ }
    },
    async remove(id) {
      const old = copies.get(id);
      copies.delete(id);
      if (old) URL.revokeObjectURL(old.url);
      try { await wait((await store('readwrite')).delete(id)); } catch { /* it was never stored */ }
    },
  };
}
