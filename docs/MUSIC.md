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
- *Listen on Spotify* is an ordinary link that opens a new tab. Nothing on the page connects to Spotify.

### Adding your own copies

*Add your own copy* takes one file for the record on the turntable, or several at once, matched to records by file name. All twelve files in `assets/audio/` match.

- An added file is stored in that browser and played from there. Tests check that nothing is uploaded.
- *Remove* deletes the browser's copy. The original file isn't touched.
- If the browser blocks storage, files work for that visit and the page says so.
- Clearing the browser's data also clears added files.

## Background jazz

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

### Before publishing

Nothing below happens without Amanda's approval.

1. **Clear the songs, or keep them private.** Playing a full song on request on a public site normally needs permission for the recording (the label) and for the song itself (the publisher).
2. **If they stay private,** keep the files on your own computer, outside the repository, and take them off `main` and the live site.
3. **Then decide about history.** Either make the repository private, which takes the site down on a free GitHub plan, or rewrite history, which changes every commit ID and can't be undone easily.

If a song is cleared later, it can be allowed to play publicly on its own.

### Album artwork

No artwork is stored in the repository. The development branch links to Apple's image server. The live site links to nine websites, including shops and radio stations. Album artwork belongs to the labels and artists either way.

Amanda has chosen to keep the album covers for now. Before publishing, one of these needs settling:

| Option | Effect |
| --- | --- |
| A. Sleeves drawn for this project | Same shelf, records, colours and titles, with no artwork. Add `?covers=own` to the address to see it |
| B. Keep Apple's artwork | Apple's terms allow it to promote the music, next to a link to its store. The page has no such link, and a listening room may not count as promotion |
| C. Ask the labels | Certain, but slow for twelve records |

The collection stays as it is in every option.
