/* Serves the site on this computer: node tools/serve.mjs [port]
   Like GitHub Pages, it can send part of a file. Safari needs that to play music,
   and Python's built-in server can't do it. */
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), port = Number(process.argv[2]) || 4173;
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml',
};
createServer(async (request, response) => {
  const end = (code, headers = {}) => { response.writeHead(code, headers); response.end(); };
  try {
    let path = normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
    if (path.endsWith(sep)) path += 'index.html';
    if (path.split(sep).some(part => part === '..' || (part.startsWith('.') && part))) return end(404);
    const file = join(root, path), info = await stat(file);
    if (!info.isFile()) return end(404);
    const headers = { 'content-type': types[extname(file)] || 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': 'no-cache' };
    let start = 0, last = info.size - 1, code = 200;
    const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range || '');
    if (range && (range[1] || range[2])) {
      if (range[1]) { start = Number(range[1]); if (range[2]) last = Math.min(last, Number(range[2])); }
      else start = Math.max(0, info.size - Number(range[2]));
      if (start > last) return end(416, { 'content-range': `bytes */${info.size}` });
      code = 206;
      headers['content-range'] = `bytes ${start}-${last}/${info.size}`;
    }
    headers['content-length'] = info.size ? last - start + 1 : 0;
    response.writeHead(code, headers);
    if (request.method === 'HEAD' || !info.size) return response.end();
    createReadStream(file, { start, end: last }).on('error', () => response.destroy()).pipe(response);
  } catch { end(404); }
}).listen(port, '127.0.0.1', () => console.log(`After Hours: http://127.0.0.1:${port}`));
