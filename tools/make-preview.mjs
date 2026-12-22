/* Builds the public preview: node tools/make-preview.mjs <new folder>
   It is this site, file for file, without the songs in assets/audio. Records there
   play the files kept in the visitor's own browser. See docs/LAUNCH.md */
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const from = fileURLToPath(new URL('..', import.meta.url)), to = process.argv[2];
if (!to || existsSync(to)) throw new Error('Give the name of a folder that does not exist yet');
for (const part of ['index.html', 'css', 'js', 'vendor', 'assets/fonts', 'assets/hdri', 'assets/music', 'assets/stills', 'assets/textures']) {
  cpSync(join(from, part), join(to, part), { recursive: true });
}
// The one change: search engines are asked not to list it.
const page = join(to, 'index.html'), html = readFileSync(page, 'utf8'), title = /<title>.*<\/title>/;
if (!title.test(html)) throw new Error('index.html has no title');
writeFileSync(page, html.replace(title, '$&\n<meta name="robots" content="noindex">'));
