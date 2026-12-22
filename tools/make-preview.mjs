/* Builds the public preview: node tools/make-preview.mjs <new folder>
   It is the current site without anything that isn't cleared for the public: no
   songs from assets/audio, and no album covers or links to them. The sleeves
   drawn for this project take the covers' place. See docs/LAUNCH.md */
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const from = fileURLToPath(new URL('..', import.meta.url)), to = process.argv[2];
if (!to || existsSync(to)) throw new Error('Give the name of a folder that does not exist yet');
for (const part of ['index.html', 'css', 'js', 'vendor', 'assets/fonts', 'assets/hdri', 'assets/music', 'assets/stills', 'assets/textures']) {
  cpSync(join(from, part), join(to, part), { recursive: true, filter: path => !path.endsWith('covers.js') });
}
/* Every change must find its place, so nothing is left in by accident. */
function change(file, changes) {
  let text = readFileSync(join(to, file), 'utf8');
  for (const [find, put] of changes) {
    if (!text.match(find)) throw new Error(`${file} no longer contains ${find}`);
    text = text.replace(find, put);
  }
  writeFileSync(join(to, file), text);
}
change('index.html', [[/<title>.*<\/title>/, '<title>After Hours preview</title>\n<meta name="robots" content="noindex">']]);
change('js/catalogue.js', [
  [/^\/\*[^]*?\*\//, '/* The collection. This public preview holds no songs and no album covers. */'],
  [/^ {4}cover: .*\n/gm, ''],
]);
change('js/app.js', [
  [/^import \{ loadCovers \}.*\n/m, ''],
  [/^.*loadCovers\(RECORDS, setCover\);\n/m, ''],
  [/^const ON_THIS_COMPUTER = .*$/m, 'const ON_THIS_COMPUTER = false;'],
]);
