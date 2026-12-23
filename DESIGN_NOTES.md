# After Hours: design notes

## The concept

After Hours is an interactive, first-person listening room. Instead of choosing music from a conventional playlist, visitors look over a wall of record sleeves, reach for one and move to a physical turntable.

## Principles

- **Physical first.** A sleeve comes off the shelf, the disc leaves the sleeve, and the disc lands on the spindle. The label always matches the cover.
- **One record at a time.** Changing records goes in order: the music fades and the platter slows to a stop, the tonearm returns to its rest, the disc lifts off and slides into its sleeve, and the sleeve goes back to its compartment. Only then does the next record leave the shelf. A swap takes about nine seconds, or about six and a half when nothing is playing. Choosing again meanwhile only changes which record comes next, and the player names the chosen record throughout.
- **The needle starts the music.** Play sets the platter turning and brings the arm over. It lowers once the platter is up to speed, and the song begins as it touches, about two seconds after the press. Moving through a song lifts the needle and lowers it in the new place. Dragging the slider moves it once, on release. If the tab is hidden, the music doesn't wait.
- **A side ends quietly.** The record turns for a moment after the last note, the arm goes home, and then the platter slows to a stop.
- **Small sounds, well under the music.** A key click, the needle landing with a brief crackle, and the arm lifting. They are made in the browser, follow the record's volume, and have their own switch in the Sound menu.
- **Nothing happens out of sight.** The room moves over as the player opens, so the shelves and turntable stay in view beside it, or above it on a phone.
- **Nothing snaps.** A record's whole journey depends on one number, so turning back halfway runs the same path in reverse.
- **The machine tells the truth.** The platter turns and the needle drops only while a song is really playing. The arm moves inwards with the song. If the music can't load, the page says so and the turntable stays still.
- **Every record is its own song.** The sleeve, the centre label and the music always belong together. Without the song, the turntable stays still and the player says what it needs. Nothing else is played in its place.
- **Leave without stopping.** Going back to the shelves keeps the music on. Only Stop, or another record, ends it.
- **No surprises.** Nothing plays until someone presses play. Room sound is off until asked for.

## The room

The shelves, sleeves, camera and composition are approved. Their positions are checked by a test, and no shelf or piece of furniture is added without Amanda's approval.

Behind them, the wall is plain earthen plaster. It replaced a painted wood pattern that hid the change of light. The window on the left was a paper screen. It moved in by about one scene unit so that a slice of it shows at laptop width.

## Atmospheres

Each one changes where the light comes from, not only its colour. No filter is laid over the picture.

| Atmosphere | Main light | Lamp starts | Room sound |
| --- | --- | --- | --- |
| Golden Hour | Low sun through a lattice window behind the viewer, casting long shadows across the shelves | Off | Evening insects and a breeze |
| Rainy Night | Cool grey light from the window, with rain on the glass | On | Rain on the window |
| Midnight Sessions | Hanging lamp and shelf lights only. The corners stay dark | On | A quiet bar, late |
| Slow Mornings | High, soft daylight that fills the room | Off | Birds and a light breeze |

- The selector sits beside Sound in the bottom corner. At laptop size its menu clears the shelves and the turntable.
- Changing atmosphere takes about two and a half seconds. Lights, reflections, view and room sound blend together. The record, its position and the jazz carry on.
- The choice is remembered on the device. So is the lamp, separately for each atmosphere.
- Slow Mornings uses dark text, because cream would vanish on a pale wall.

## Things that respond

- **Lamp.** Turning it off also takes its share of light away from the walls and the turntable.
- **Speakers.** They open the sound controls: record, background jazz, room sound and Mute all. *My music* sits closed at the bottom, so importing files adds nothing to the room itself.
- **Cup.** Its steam fades over 80 seconds. Pressing it brings a fresh one. The cup is optional: `?cup=off` shows the room without it.
- The speaker cones don't move. Movement would suggest sound that may not be playing.

## The turntable

- Proportions follow a real 12-inch deck: 217 mm to one scene unit, a 230 mm S-shaped arm, 33⅓ rpm.
- Walnut plinth with mitred corners, brushed aluminium plate, strobe dots on the platter rim, and a cartridge, counterweight and gimbal modelled as separate parts.
- Metal and vinyl use anisotropic highlights, which is what gives brushed metal and grooves their long, moving streaks. Reflections come from a photographed room.
- There is no bloom, glow or painted-on shading.
- START and STOP on the deck work, as do the buttons in the player.

## Opening quickly

- The page opens on a still of the 3D room, and its records work at once. The covers are laid over blank sleeves in the still, so the picture matches the finished room. The 3D room takes over when it is ready, with the same record and music.
- A record taken before then plays on the simpler, face-on turntable that visitors without WebGL get.
- Covers, room and shaders load side by side. Materials share shader programs, because building each one was the slowest part of opening.
- Rain, steam and a turning record redraw only their own part of the picture.
- Each light redraws its shadows only when something it lights has moved, one light at a time.
- A slow device draws a moving room with fewer pixels, then sharpens it at rest. The turntable is never softened; it turns at half the frame rate instead.

## Accessibility

- Every sleeve is a real button laid over its 3D counterpart, so a keyboard or screen reader uses the same room. Arrow keys move along the shelves, Enter takes a record, Escape returns and Space plays or pauses.
- Focus moves to the player and back to the record it came from. Changes are announced.
- Reduced motion replaces journeys and fades with a direct change, and keeps rain and steam still.
- Phones get a cover grid with titles. Tiny 3D sleeves are hard to tap.
- Without WebGL, or if the graphics fail partway through a song, a flat room takes over and the music carries on.

## Limits

- See [`docs/MUSIC.md`](docs/MUSIC.md) for what is and isn't settled about music and artwork.
- Rain and steam stop on a device that can't draw them smoothly.
- iPhones ignore volume set by a web page, so the page points to the phone's own buttons.

## Portfolio presentation
Show the journey from an ordinary streaming interface to an immersive first-person interaction:
1. Initial interaction problem: music selection felt like choosing cards.
2. Design decision: records should be objects in a room and respond to hover and selection.
3. Playback limitation: an embedded commercial player offers only some controls, and no volume.
4. Solution: progressive source disclosure and direct-play modes where legal and technically supported.
5. Iterations: sleeve geometry, center alignment, human-hand artwork, camera transitions, and responsive controls.

## Safe-space direction — October 2026
After Hours is framed as **a little space to escape the noise**: no feed, no likes, no recommendations or urgency. The welcome is optional and dismissible within the browser session; it never gates the record collection.

- Homepage language: “Some days, you just need a little room to yourself. Pick a record. Stay a while. The world can wait.”
- The collection and brand use calmer, non-judgmental wording.
- **Quiet Mode** hides extra UI hints, hover text and pickup prompts while leaving albums and the full player functional. It is reversible and announced with `aria-pressed`.
- This is an atmospheric design concept, not a claim to provide therapeutic or mental-health services.
