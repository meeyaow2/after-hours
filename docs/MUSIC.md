# Music

Each record plays its own song. Background jazz is separate, with its own controls. No account, sign-in or streaming service is involved. This is a practical summary, not legal advice.

## Where a record's song comes from

| Where the site runs | What the record plays |
| --- | --- |
| On your own computer (`npm start`) | The original file in `assets/audio/` |
| Live GitHub Pages site and its preview | The original project file in the site's existing `assets/audio/` directory; no import is needed |

- A visitor's own copy always comes first, on your computer too.
- No other music is ever put in a record's place.
- The disc's centre label always carries the album's own cover.
- `?songs=off` exercises import-only mode for recordings without a documented clearance.
- Nothing on the page links or connects to a streaming service.

### Playback configuration and permissions

The project owner requested direct playback from the existing project files. No new recordings were uploaded or duplicated. This is a playback configuration change, not evidence of permission: the recordings' rights remain unresolved. Do not mark a track `cleared: true` without documented permission in [`CREDITS.md`](CREDITS.md). To disable project-file playback for tracks without documented clearance, configure `SITE_AUDIO` in `js/app.js` and rebuild the preview.

### Adding your own music

This is optional, and nothing on the shelves asks for it.

- **Anywhere on the page:** drop the files or their folder. In a folder, anything that isn't music, and the site's own jazz, is passed over.
- **In the player:** a record that can't play offers *Play your own copy*. Choose one file for that record, or all twelve together. If play was already pressed, the record starts as soon as its song arrives.
- **In the Sound menu:** *My music* imports many files at once.

*My music* matches each file by its name, then by the title inside an MP3. Files it can't match come first in the list, each with a menu for choosing the record. Any match can be changed the same way. A record that already has a file can't be overwritten; its file has to be moved or removed first.

- Files, matches and choices are stored in that browser, and are there on the next visit. Tests check that nothing is uploaded.
- After an import, the page asks the browser not to clear the files. Firefox may show its own permission question.
- Closing the browser or updating the site doesn't remove them. A test checks this in three browser engines, using files stored the way the first version stored them.
- If the browser blocks storage, files work for that visit and the page says so.
- Clearing the browser's data removes them. Safari may also clear them after a week without a visit.
- *Remove* deletes the browser's copy. The original file isn't touched.

## Background jazz

- It fades in on entering. If the browser blocks that, it starts at the first press or key anywhere, and a small *Turn on the jazz* button sits in the bottom bar until then.
- It fades out when a record is played, and back in when the record ends, is stopped or is swapped. A paused record keeps the jazz away. The Sound menu can also leave it off afterwards, or keep it going.
- It doesn't start by itself if it was turned off, if everything was muted, or in Quiet mode. Turning Quiet mode on fades it out. It can still be started by hand there.
- Its volume is its own, on iPhones too, where it passes through Web Audio because the page can't set a player's volume.
- Each atmosphere opens with its own piece. Changing atmosphere crossfades to the new one over three and a half seconds. If a record is playing, the new piece waits until it is over.

| Atmosphere | Piece |
| --- | --- |
| Midnight Sessions | *Just As Soon* |
| Slow Mornings | *Cool Vibes* |
| Rainy Night | *Night on the Docks*, saxophone |
| Golden Hour | *Long Stroll* |

- When a piece is over, the others take turns.
- A track chosen in the Sound menu stays through every atmosphere, and on the next visit, until *Goes with the atmosphere* is chosen again.
- Both versions of *Night on the Docks* come in ten seconds from the start, past an opening too quiet to fade into.
- To give an atmosphere another piece, move its `home` in `js/catalogue.js`.

They are late-night pieces for small groups by Kevin MacLeod, in `assets/music/`: trumpet or saxophone, piano, vibraphone, bass and soft drums. Sources and licence are in [`CREDITS.md`](CREDITS.md).

## The twelve songs: three separate questions

| Question | Answer |
| --- | --- |
| Do the files exist? | Yes. The same twelve MP3s, about 44 MB, are on `main` and on the development branch, added in commit `11a3986` |
| Do they play? | Yes. All twelve decode without errors from start to finish, and start playing when the site runs on your own computer. The two `.mp4` files are 912 bytes each, hold no music and are not used |
| Are they cleared for public hosting? | No licence is recorded for any of them. Several files' tags name YouTube channels |

### Where the public can get them now

| Place | State |
| --- | --- |
| Live site | The player requests the existing files; they can also be downloaded by address |
| Public repository | Downloadable from both branches, and from history even after deletion |
| Preview | Uses the parent site's existing audio directory rather than including duplicate recordings |

What is still to be settled is in [`LAUNCH.md`](LAUNCH.md).

### Album artwork

No artwork is stored in the repository. The covers are linked from Apple's image server. Album artwork belongs to the labels and artists either way.

Amanda has chosen to keep the album covers. That needs permission. The choices are:

| Option | Effect |
| --- | --- |
| A. Sleeves drawn for this project | Same shelf, records, colours and titles, with no artwork. Add `?covers=own` to the address to see it |
| B. Keep Apple's artwork | Apple's terms allow it to promote the music, next to a link to its store. The page has no such link, and a listening room may not count as promotion |
| C. Ask the labels | Certain, but slow for twelve records |

The collection stays as it is in every option.
