# Launch notes

The new listening room became the live site in December 2026, when Amanda approved merging it into `main`. Amanda also chose to keep the album covers and every file in `assets/audio/`. The rights questions below are still open. This is a practical summary, not legal advice.

## Still to be settled

| # | Requirement | Why | Ways to settle it |
| --- | --- | --- | --- |
| 1 | **The twelve MP3s can still be downloaded** | The page no longer plays or requests them, but GitHub Pages publishes every file on `main` | Get permission for each song, or remove the files and keep private copies |
| 2 | **Old copies in the repository's history** | Deleting files leaves them downloadable from commit `11a3986`, because the repository is public | Rewrite history, start a clean public repository, or make this one private. A free GitHub plan takes the site down when its repository goes private |
| 3 | **Permission for the album covers** | They belong to the labels and artists. Linking to Apple's server instead of hosting them isn't permission | Ask the twelve rights holders, or use the sleeves drawn for this project (`?covers=own`) |

### If a song is to play publicly

Each song needs two permissions: one for the recording, usually from the label, and one for the song itself, from its publisher. Ask for on-demand streaming on a named website, in every country, and for how long. Keep the written licences. A streaming subscription or a bought download doesn't include these rights.

Visitors adding their own files need no licence from the site, because the site never receives or shares the files. This is how the live site works.

## Should be checked

| Requirement | State |
| --- | --- |
| Background jazz outside the United States | Public domain in the US. Ask the two bands if you want certainty for other countries |
| Apple's servers | Covers load from Apple, so Apple sees each visitor's request. This ends if the covers are drawn or hosted with permission |
| Real devices | Not tested yet: iPhone and Android phones, Safari on a Mac, and a computer with an ordinary graphics card |
| Listening check | Music and room sound need judging by ear, at normal volume |

## Already in order

- Three.js, the fonts, the room reflections and the background jazz have licences on record in [`CREDITS.md`](CREDITS.md).
- Room sound, textures, the turntable and all objects were made for this project.
- There are no accounts, tracking or uploads.

## Public preview

`node tools/make-preview.mjs <new folder>` builds a copy of the site, file for file, without the twelve songs. The copy in `preview/` on `main`, at https://meeyaow2.github.io/after-hours/preview/, is for reviewing changes before they reach the live site. It changes only when that folder does.
