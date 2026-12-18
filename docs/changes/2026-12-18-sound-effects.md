# Sound effects

The game now has sound. Every sound is generated in the browser with the Web
Audio API: there are no audio files to download and nothing to license.

## What you hear

| Sound      | When                                                        |
| ---------- | ----------------------------------------------------------- |
| `start`    | The match begins                                            |
| `play`     | Any card is played                                          |
| `hit`      | Another player takes damage                                 |
| `hurt`     | You take damage (deeper and louder than `hit`)              |
| `clang`    | A guard absorbs damage and survives                         |
| `shatter`  | A guard is destroyed                                        |
| `guardUp`  | A guard is raised or repaired                               |
| `heal`     | Someone heals                                               |
| `surge`    | A card grants extra plays                                   |
| `draw`     | A card effect draws, discards or takes back a card          |
| `shuffle`  | A discard pile is shuffled into a new deck                  |
| `yourTurn` | Your turn starts (two bell notes, audible from another tab) |
| `knockout` | A hero is knocked out                                       |
| `victory`  | You win                                                     |
| `defeat`   | You lose                                                    |

Open `/?sounds` to hear each one.

## How it works

- `apps/web/src/lib/sound-cues.ts` turns each batch of game events from the
  server into a short list of timed cues. It is pure and unit-tested.
  - Sounds in one play are spaced 110 ms apart, so they read as a sequence.
  - "Your turn", a knockout and the result come after a short pause.
  - At most 8 sounds per batch and the same sound at most twice (an attack on
    every opponent doesn't stack up), but announcements are never dropped.
  - A guard that breaks only shatters; it doesn't clang first.
  - Draws at setup and the start of each turn are silent; only card effects
    that draw make a sound.
- `apps/web/src/lib/sfx.ts` synthesises the sounds: a few oscillators or a burst
  of filtered noise, each with a short envelope, through one master gain and a
  limiter so overlapping sounds can't clip. Sounds are scheduled on the audio
  clock, so timing doesn't depend on the page being in the foreground.
- Browsers keep audio off until the page gets a click or key press, so the
  first one switches it on (`main.tsx`). Joining a room always involves a
  click, so sound is ready by the time a match starts.

## Mute

The speaker button in the lobby and the match header turns sound off. The
choice is saved in the browser (`crypt-brawl.muted`), so it stays off on that
device. While muted, the game doesn't even create an audio context.

Phones in silent mode play no sound (iPhone's silent switch applies to web
audio).

## Levels

Measured by rendering each sound offline in Chromium through the same output
chain. Peaks range from 0.16 (card flick) to 0.57 (knockout) of full scale;
nothing clips. Being hit yourself, a shatter and a knockout are the loudest;
card flicks the softest.

## Tests

- Unit: event-to-sound mapping, timing and limits; every sound builds and is
  scheduled; mute stops sound and is remembered.
- App: game events play the right sounds; the speaker button mutes.
- Browser (`e2e/tests/sounds.spec.ts`): two players play a full match; the one
  with sound on starts audio on a running audio context, and the one who muted
  in the lobby (and reloaded) makes no sound at all.
