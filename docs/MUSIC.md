# Playing the records with permission

A proposal for Amanda to decide on. Nothing in `assets/audio/` has been changed, moved or deleted. This is a practical summary, not legal advice.

## What is hosted now

Twelve MP3s, about 44 MB, each a full commercial recording. Anyone can download them from the public site, and from the repository if it is public.

| Record | What the file's own tags say |
| --- | --- |
| Easy On Me | AdeleVEVO, "Official Lyric Video" |
| Heartbreak Anniversary | GiveonVEVO, "Official Audio" |
| SLOW DANCING IN THE DARK | 7clouds, "(Lyrics)" |
| Soft Spot | Polar Records, "(Lyrics)" |
| When I Was Your Man | "Music - Topic" |
| Test Of Time, Die With A Smile, LIMBO, Is It A Crime?, ocean eyes | "Topic" channels |
| BIRDS OF A FEATHER, Someone Like You | No tags |

Names such as "VEVO" and "Topic" are YouTube channel names. No licence is recorded for any of the twelve. Two `.mp4` files of 912 bytes contain no music and are not used.

## Recommendation: play the twelve through Spotify

The page now drives Spotify's official player through its [iFrame API](https://developer.spotify.com/documentation/embeds/tutorials/using-the-iframe-api).

- Spotify hosts and licenses the music. The site hosts none of it.
- The player reports what is really playing. The platter turns and the arm moves only after that report, never because Play was pressed.
- Play, pause, stop and the position slider in the room control Spotify's player.
- If Spotify's API can't be reached, its ordinary embed appears, the page says so and the turntable stays still.

What changes for visitors:

- Spotify marks the player "Preview" for people who aren't signed in, so expect them to hear a short excerpt.
- Spotify's player has no volume control a page can use, so the record's volume slider is hidden.
- Jazz and room sound pause while Spotify plays, so records can't be layered with rain.

**Try it:** add `?source=spotify` to the address. It ignores the MP3s for that visit.

**To switch for good:** remove the twelve `audio` lines from `js/catalogue.js`, then delete the files. Deleting them leaves copies in the repository's history, so removing those as well is a separate decision.

## Check before launch

Using an embed means accepting the [Spotify Developer Terms](https://developer.spotify.com/terms). Read them and the [Developer Policy](https://developer.spotify.com/policy) with these questions in mind:

1. **Visuals moving with the music.** Spotify's terms are reported to restrict synchronising recordings with visual media such as film or adverts. I could not confirm the current wording. A platter that starts and stops with playback seems modest, but ask Spotify if in doubt.
2. **Other sound at the same time.** The policy bars mixing or overlapping Spotify's music with other audio. For that reason, jazz and room sound step aside while Spotify plays, whatever the settings say.
3. **Commercial use.** The policy limits it. A portfolio piece without adverts or payment is a different case from a product.

## Alternatives

| Option | Good for | Catch |
| --- | --- | --- |
| License these recordings | Keeping these songs with full control | Needs both the label and the publisher for each song. Usually costly for a personal project |
| Licensed or Creative Commons records | Full songs for everyone, volume control, full turntable behaviour | A different collection |
| A mix: the twelve through Spotify, plus a few licensed records | Showing the whole experience to every visitor | Would need new sleeves, so not without Amanda's approval |

Background jazz is already licensed (Kevin MacLeod, CC BY 4.0). Room sound is generated in the browser, so there is nothing to license.
