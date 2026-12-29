# PASS: the arrangement of the plots (G1 to G6 and seven finish points)

Judged 2026-12-29 at 8afb77d against `main` ad48b19, with the repairs below. Method: the same five projects (a ringing
RLC pulse, two scales, ten long names, a Bode plot, logic tracks) worked by a real browser on both builds.

| Job | `main` | here |
|---|---|---|
| read a curve at a place | 1 key | 1 key, or tool and click |
| a cursor pair (period, 1/Δx) | 2 keys | 2 keys |
| cursor, cursor, marker with the hand at rest near the right edge | 3 keys | was: 2nd and 3rd lost; now 3 keys |
| measure an overshoot or a period | 3 | 2 to 3 |
| a formula | in sight in the panel | was: list, click the field, type; now list, type |
| zoom to a box and back | drag, `F` | was: tool, drag, tool, `F`; now `Shift` and drag, `F` |
| a curve out and back | 2 clicks | 2 clicks |
| two linked plots: zoom, pan, cursor, fit | in both | in both |
| a shorter stop | not observed | the view and cursor let go, and said |
| export | 2 clicks | 2 clicks, for the plot in view |

The plot is 224 pixels high under the sheet (201 before); at 1024 x 640, 1440 x 900 and 2560 x 1300 no control is
covered at the start of the area, where on `main` those of the measurements were out of sight. No control of `main` is lost.

## Found and repaired

- The small curves of the whole-run bar spilled below its frame, and the bar sat on the line under it.
- The first cursor opens the readings; with the hand at rest the next key did nothing or marked another time.
- A box took a tool and a way back: `Shift` with a drag takes one with any tool. `Esc` puts a tool down. A marker or a
  second cursor goes down beside a cursor's line.
- The button that dismisses the note of what was let go lay under the card's buttons.
- A formula had to be clicked before it was typed, and `Esc` did not close it.
- At 200 % text (720 x 450) Export stood outside the window.
- The test of the tracks held 8 s for a run that compiles, and dragged a name while others changed width.

## Tests

Model 347 of 347 in 36 s, lint clean. Browser `results`, `curves`, `measure`, `scale`, `board`, `usability`: 41 of 41;
`tracks` failed there, and passes three times of three after its repair. Three of `curves` took 23 to 30 s on a loaded
machine, all of them on `main` already.

Not checked: the desktop program, a real touchpad (its events were sent), the Rust suites (no Rust changed here).
