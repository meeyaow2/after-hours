# Plan

Work happens on `develop/listening-room`. `main` is the live site and changes only when Amanda approves.

## What the audit found (version at `11a3986`)

| Finding | Effect |
| --- | --- |
| HTML, styles, data and playback in one 887-line file; the scene in another | Small changes risked breaking unrelated parts |
| Record motion was a chain of timers | Leaving halfway could snap or strand a record |
| Leaving the turntable stopped the song | No way to browse while listening |
| Jazz started on the first click anywhere | Sound nobody asked for |
| The welcome card covered records, and the player covered the turntable's controls | Parts of the room could not be reached |
| No WebGL raised an uncaught error, and the fallback drew the tonearm across the title | Broken page on some devices |
| The scene redrew constantly, even when still | Wasted battery |
| Artwork came from nine websites, including shops | Covers could vanish at any time |
| Tests were manual-only and out of date | Regressions went unnoticed |

## Phases

| Phase | Scope | State |
| --- | --- | --- |
| 1. Foundation | Modules, reversible motion, persistent playback, separate volumes, fallback, tests | Built |
| 2. Visual realism | Turntable remodelled. Shelves, camera and layout unchanged | Turntable approved |
| 3. Atmospheres and objects | Selector, slow cross-fades, rain and daylight in the room, ambience, working lamp and speakers | Visual direction approved. Small refinements waiting for review |
| 3b. Independent music and speed | No Spotify player, each record's own song on your computer or from the visitor's own copy, separate background jazz, faster opening | Built, waiting for Amanda's review |
| 4. Listening | Moods, favourites, recently played, surprise, notes, light queue | Not started |
| 5. Final checks | Real phones, Safari, a real graphics card, final performance pass | Not started |

## Decisions for Amanda

1. Before publishing: clear the twelve songs, or keep them on your own computer only?
2. If they stay private, take them off `main` and the live site?
3. What should happen to the copies in the repository's history?
4. Sleeves drawn for this project, or album artwork? [`MUSIC.md`](MUSIC.md) compares them.
5. Later: Amanda's picks and moods. The record crate and clock are on hold.
