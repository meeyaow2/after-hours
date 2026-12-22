# Before public launch

What is left between `develop/listening-room` and the live site. Nothing here happens without Amanda's approval. This is a practical summary, not legal advice.

## Must be settled first

| # | Requirement | Why | Ways to settle it |
| --- | --- | --- | --- |
| 1 | **The twelve MP3s must not be on the public site** | GitHub Pages publishes every file on `main`. Merging this branch as it is would stop the page playing them, but anyone could still download them | Delete them from the branch before merging, keeping private copies, or get permission for each song |
| 2 | **The live site needs the same fix** | It plays and serves all twelve today, with no licence on record | Merge after step 1, or remove the files from `main` sooner |
| 3 | **Old copies in the repository's history** | Deleting files leaves them downloadable from commit `11a3986`, because the repository is public | Rewrite history, start a clean public repository, or make this one private. A free GitHub plan takes the site down when its repository goes private |
| 4 | **Permission for the album covers** | They belong to the labels and artists. Linking to Apple's server instead of hosting them isn't permission | Ask the twelve rights holders, or use the sleeves drawn for this project (`?covers=own`) |

### If a song is to play publicly

Each song needs two permissions: one for the recording, usually from the label, and one for the song itself, from its publisher. Ask for on-demand streaming on a named website, in every country, and for how long. Keep the written licences. A streaming subscription or a bought download doesn't include these rights.

Visitors adding their own files need no licence from the site, because the site never receives or shares the files. This is the quickest route to launch.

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

`node tools/make-preview.mjs <new folder>` builds a copy of this branch, file for file, without the twelve songs. It shows the album covers as this branch does, through links to Apple's server, at Amanda's request. They still need permission (item 4). It is online at https://meeyaow2.github.io/after-hours/preview/, from the `preview/` folder on `main`, beside the unchanged live site. It doesn't follow this branch by itself: GitHub Pages publishes `main` only, so each update is a commit to `main` and needs Amanda's approval.

## Launch steps

1. Amanda finishes the interactive review.
2. Settle items 1 to 4.
3. Test on real devices.
4. Merge into `main`, then check the live site: no request for `assets/audio/`, and those addresses return "not found".
