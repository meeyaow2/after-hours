# After Hours

A little listening room in the browser. Twelve records on a shelf, one turntable, and nothing asking for your attention.

**Live site:** https://meeyaow2.github.io/after-hours/

Plain HTML, CSS and JavaScript modules with Three.js. No build step, no back end, no paid services. GitHub Pages publishes `main` as it is.

## Run it

```bash
npm start
```

Then open http://127.0.0.1:4173. Opening `index.html` as a file won't work, because browsers block modules there.

These help when reviewing:

- `?atmosphere=golden-hour`, `rainy-night`, `midnight-sessions` or `slow-mornings` opens in that light, whatever was chosen last.
- `?source=spotify` plays the records through Spotify and ignores the hosted files.
- `?cup=off` leaves the coffee cup out.
- `?view=flat` shows the room that visitors without WebGL get.

## Test it

```bash
npm install
```

```bash
npx playwright install chromium firefox webkit
```

```bash
npm test
```

- `tests/scene.spec.mjs` covers the 3D room: shelf layout, picking every record, labels, motion, swaps, the tonearm, atmospheres, the lamp, and lost graphics.
- `tests/interface.spec.mjs` covers everything around it: playback, Spotify, sound, atmosphere choice, keyboard, Quiet mode, layout from 320 to 1920 pixels, the flat room and accessibility rules.

Tests run on every push except to `main`, and on pull requests. Firefox and WebKit run the interface tests only.

## Where things are

| Path | What it holds |
| --- | --- |
| `index.html`, `css/` | Page structure and styles. `css/flat.css` is the room without WebGL. |
| `js/catalogue.js` | The records and jazz tracks. **Edit this to change the collection.** |
| `js/app.js` | Connects the page, the room and the players. |
| `js/playback.js` | The record player and the jazz, each with its own volume. |
| `js/spotify.js` | Spotify's official player, and what it reports. |
| `js/ambience.js` | Room sound, generated as it plays. |
| `js/covers.js` | Loads artwork, and searches Apple's catalogue if an image has gone. |
| `js/scene/turntable.js` | The turntable: geometry, tonearm and moving parts. |
| `js/scene/room.js` | Walls, shelves, furniture and lights. |
| `js/scene/objects.js` | Speakers, hanging lamp and cup. |
| `js/scene/window.js` | The view outside, rain on the glass and the sunlight's pattern. |
| `js/scene/choreography.js` | A record's path between shelf and platter. |
| `js/scene/atmospheres.js` | The four atmospheres: every light, colour and level. |
| `js/scene/materials.js` | Walnut, brushed metal and vinyl. |
| `js/flat.js` | The flat room, with the same interface as the 3D one. |
| `tools/make-walnut.py` | Generates the walnut textures. |

Design decisions are in [`DESIGN_NOTES.md`](DESIGN_NOTES.md). The audit and phased plan are in [`docs/PLAN.md`](docs/PLAN.md). Sources and licences are in [`docs/CREDITS.md`](docs/CREDITS.md).

## Music rights

`assets/audio/` holds full commercial recordings, and anyone can download them from a public site. That needs permission from the rights holders. [`docs/MUSIC.md`](docs/MUSIC.md) lists the files and recommends playing them through Spotify instead.
