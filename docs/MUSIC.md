# Playing music independently

A proposal for Amanda to decide on. Nothing in `assets/audio/` has been changed, moved or deleted, and the live site is untouched. This is a practical summary, not legal advice.

After Hours needs no account, sign-in, subscription or streaming service. It plays its own licensed music, and visitors can add their own files.

## How it works on the development branch

| Part | What happens |
| --- | --- |
| **House records** | Five public domain jazz recordings, hosted in `assets/music/`. Any of the twelve records plays one of these |
| **Your own copy** | *Add your own copy* links an audio file on the visitor's device to the record on the turntable |
| **Outside link** | *Listen on Spotify* opens the song on Spotify in a new tab. There is no embedded player, and nothing on the page connects to Spotify |
| **Background jazz** | The same five recordings, with their own volume |
| **Room sound** | Generated in the browser, with its own volume |

### The sleeve and the music are never confused

- The player's heading names the music that is really playing. A house record says "House record", then its own title and band.
- Below it, the page says that the chosen song isn't on the site.
- The disc carries a plain After Hours label. The album's artwork appears on the disc only when the visitor's own copy is playing.

### Files stay on the device

- An added file is stored in that browser (IndexedDB) and played from there. The code that handles it makes no network request, and a test checks that none is sent.
- *Remove* deletes the browser's copy. The original file isn't touched.
- If the browser blocks storage, the file works for that visit and the page says so.
- Clearing the browser's data also clears added files.

## The house records

Live jazz orchestras of the United States Army and Air Force: trumpets, trombones, saxophones, piano, bass and drums, played by people. Every piece was written by a member of the band. Sources and evidence are in [`CREDITS.md`](CREDITS.md).

Three things to know before launch:

1. **Public domain in the United States.** Work made by government staff as part of their duties has no US copyright. The government may still claim copyright elsewhere. Free Music Archive labels the Army album Public Domain Mark 1.0 with no country limit, but ask the bands if you want certainty for other countries.
2. **They are big bands.** They have real warmth, but also applause and loud passages. A quieter trio or quartet would suit the late-night rooms better. Commissioning or licensing one is the best later upgrade.
3. **No endorsement.** The credit says the bands don't endorse the site. Their names and badges shouldn't be used to suggest otherwise.

Left out on purpose: *Stardust*, *Main Stem* and *Barbara* from the same album, because outside composers wrote them.

## Rights review

### Commercial recordings

Twelve MP3s, about 44 MB, each a full commercial recording. No licence is recorded for any of them, and their tags name YouTube channels (VEVO, "Topic", 7clouds, Polar Records). Two `.mp4` files of 912 bytes contain no music.

| Place | State |
| --- | --- |
| Development branch | The files are still in `assets/audio/`, but the page no longer uses them |
| Live site | Still plays all twelve, and anyone can download them |
| `main` | Still holds all twelve |
| Repository history | Added in commit `11a3986`. They stay downloadable from history even after deletion, because the repository is public |

The files: `Adele-Easy-On-Me`, `adele-someone-like-you`, `Billie-Eilish-birds-of-a-feather`, `bruno-mars-lady-gaga-Die-With-A-Smile`, `bruno-mars-when-i-was-your-man`, `GIVĒON- Heartbreak-Anniversary`, `Joji - SLOW DANCING IN THE DARK`, `keshi-limbo`, `keshi-Soft-Spot`, `no-guidance-is-it-a-crime`, `ocean-eyes` and `Test Of Time`.

**Recommended order**, each step needing Amanda's approval:

1. Delete the fourteen files on the development branch.
2. Merge, which removes them from the live site. If the review takes a while, remove them from `main` sooner.
3. Decide about history. Either make the repository private, which may stop GitHub Pages on a free plan, or rewrite history to remove the files. A rewrite changes every commit ID and can't be undone easily.

### Album artwork

No artwork is stored in the repository. The development branch links to Apple's image server. The live site links to nine websites, including shops and radio stations. Album artwork belongs to the labels and artists either way.

| Option | Effect |
| --- | --- |
| **A. Sleeves drawn for this project** (recommended) | Same shelf, records, colours and titles, with no artwork. Add `?covers=own` to the address to see it |
| B. Keep Apple's artwork | Apple's terms allow it to promote the music, next to a link to its store. The page has no such link, and a listening room may not count as promotion |
| C. Ask the labels | Certain, but slow for twelve records |

The collection stays as it is in every option.
