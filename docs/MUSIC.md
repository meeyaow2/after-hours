# Music

Each record plays its own song. Background jazz is separate, with its own controls. No account, sign-in or streaming service is involved. This is a practical summary, not legal advice.

## Where a record's song comes from

| Where the site runs | What the record plays |
| --- | --- |
| On your own computer (`npm start`) | The original file in `assets/audio/` |
| Anywhere else, including the preview | The visitor's own copy, added on their device. Without one, the turntable stays still and the player says why |

- A visitor's own copy always comes first, on your computer too.
- No other music is ever put in a record's place.
- The disc's centre label always carries the album's own cover.
- `?songs=off` shows the public behaviour on your own computer.
- Nothing on the page links or connects to a streaming service.

### Adding your own music

- **From the shelves:** until any song has been added, *Add your songs* sits beside the sound and atmosphere buttons. Choose all twelve files, or drop them or their folder anywhere on the page. In a folder, anything that isn't music, and the site's own jazz, is passed over.
- **In the player:** a record with no song offers *Add songs*. Choose one file for that record, or all twelve together. If play was already pressed, the record starts as soon as its song arrives.
- **In the Sound menu:** *My music* imports many files at once.

*My music* matches each file by its name, then by the title inside an MP3. Files it can't match come first in the list, each with a menu for choosing the record. Any match can be changed the same way. A record that already has a file can't be overwritten; its file has to be moved or removed first.

- Files, matches and choices are stored in that browser, and are there on the next visit. Tests check that nothing is uploaded.
- After an import, the page asks the browser not to clear the files. Firefox may show its own permission question.
- Closing the browser or updating the site doesn't remove them. A test checks this in three browser engines, using files stored the way the first version stored them.
- If the browser blocks storage, files work for that visit and the page says so.
- Clearing the browser's data removes them. Safari may also clear them after a week without a visit.
- *Remove* deletes the browser's copy. The original file isn't touched.

## Background jazz

- It fades in on entering. If the browser blocks that, it starts at the first press or key.
- It fades out when a record is played, and back in when the record ends, is stopped or is swapped. A paused record keeps the jazz away. The Sound menu can also leave it off afterwards, or keep it going.
- It doesn't start by itself if it was turned off, if everything was muted, or in Quiet mode. Turning Quiet mode on fades it out. It can still be started by hand there.
- Its volume is its own, on iPhones too, where it passes through Web Audio because the page can't set a player's volume.
- *Bayou Farewell*, *Kelli's Number* and *Walk That Dog* take turns. The two livelier pieces play only when chosen. That split comes from measuring how bright and busy each recording is.

Five public domain recordings by the U.S. Army Blues and the U.S. Air Force's Airmen of Note, in `assets/music/`. Sources and evidence are in [`CREDITS.md`](CREDITS.md). They are public domain in the United States; other countries may treat them differently. The credit says the bands don't endorse the site.

## The twelve songs: three separate questions

| Question | Answer |
| --- | --- |
| Do the files exist? | Yes. The same twelve MP3s, about 44 MB, are on `main` and on the development branch, added in commit `11a3986` |
| Do they play? | Yes. All twelve decode without errors from start to finish, and start playing in the original page and the current one. The two `.mp4` files are 912 bytes each, hold no music and are not used |
| Are they cleared for public hosting? | No licence is recorded for any of them. Several files' tags name YouTube channels |

### Where the public can get them now

| Place | State |
| --- | --- |
| Live site | Plays all twelve, and anyone can download them |
| Public repository | Downloadable from both branches, and from history even after deletion |
| Private preview | Not included |

What has to happen before publishing is in [`LAUNCH.md`](LAUNCH.md).

### Album artwork

No artwork is stored in the repository. The development branch links to Apple's image server. The live site links to nine websites, including shops and radio stations. Album artwork belongs to the labels and artists either way.

Amanda has chosen to keep the album covers. That needs permission before publishing. The choices are:

| Option | Effect |
| --- | --- |
| A. Sleeves drawn for this project | Same shelf, records, colours and titles, with no artwork. Add `?covers=own` to the address to see it |
| B. Keep Apple's artwork | Apple's terms allow it to promote the music, next to a link to its store. The page has no such link, and a listening room may not count as promotion |
| C. Ask the labels | Certain, but slow for twelve records |

The collection stays as it is in every option.
