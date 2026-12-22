# After Hours: design notes

## The concept

After Hours is an interactive, first-person listening room. Instead of choosing music from a conventional playlist, visitors look over a wall of record sleeves, reach for one and move to a physical turntable.

## Principles

- **Physical first.** A sleeve comes off the shelf, the disc leaves the sleeve, and the disc lands on the spindle. The label always matches the cover.
- **Nothing snaps.** A record's whole journey depends on one number, so turning back halfway runs the same path in reverse.
- **The machine tells the truth.** The platter turns and the needle drops only while a song is really playing. The arm moves inwards with the song. When a song can only play through Spotify, the page says so and the turntable stays still.
- **Leave without stopping.** Going back to the shelves keeps the music on. Only Stop, or another record, ends it.
- **No surprises.** Nothing plays until someone presses play.

## The room

The shelves, sleeves, camera and composition are approved. Their positions are checked by a test, and no shelf or piece of furniture is added without Amanda's approval.

## The turntable

- Proportions follow a real 12-inch deck: 217 mm to one scene unit, a 230 mm S-shaped arm, 33⅓ rpm.
- Walnut plinth with mitred corners, brushed aluminium plate, strobe dots on the platter rim, and a cartridge, counterweight and gimbal modelled as separate parts.
- Metal and vinyl use anisotropic highlights, which is what gives brushed metal and grooves their long, moving streaks. Reflections come from a photographed room.
- There is no bloom, glow or painted-on shading.
- START and STOP on the deck work, as do the buttons in the player.

## Accessibility

- Every sleeve is a real button laid over its 3D counterpart, so a keyboard or screen reader uses the same room. Arrow keys move along the shelves, Enter takes a record, Escape returns and Space plays or pauses.
- Focus moves to the player and back to the record it came from. Changes are announced.
- Reduced motion replaces journeys with a direct change.
- Phones get a cover grid with titles. Tiny 3D sleeves are hard to tap.
- Without WebGL, or if the graphics fail partway through a song, a flat room takes over and the music carries on.

## Limits

- Spotify's player can't be started, stopped or turned down from this page.
- iPhones ignore volume set by a web page, so the page points to the phone's own buttons.

## Portfolio presentation
Show the journey from an ordinary streaming interface to an immersive first-person interaction:
1. Initial interaction problem: music selection felt like choosing cards.
2. Design decision: records should be objects in a room and respond to hover and selection.
3. Playback limitation: an embedded commercial player cannot be controlled by custom hardware controls.
4. Solution: progressive source disclosure and direct-play modes where legal and technically supported.
5. Iterations: sleeve geometry, center alignment, human-hand artwork, camera transitions, and responsive controls.

## Safe-space direction — October 2026
After Hours is framed as **a little space to escape the noise**: no feed, no likes, no recommendations or urgency. The welcome is optional and dismissible within the browser session; it never gates the record collection.

- Homepage language: “Some days, you just need a little room to yourself. Pick a record. Stay a while. The world can wait.”
- The collection and brand use calmer, non-judgmental wording.
- **Quiet Mode** hides extra UI hints, hover text and pickup prompts while leaving albums and the full player functional. It is reversible and announced with `aria-pressed`.
- This is an atmospheric design concept, not a claim to provide therapeutic or mental-health services.
