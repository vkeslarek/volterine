# Typed wires and library, delivery 2 (TW2): verification 1

Verdict: **FAIL**, for one fault: a search made with a wire in hand is not filtered to it (F1, TW-35).

Judged: `git diff 041912d...HEAD` at ab1f1df, by an agent that wrote none of it, in headless Chrome with a real pointer and keys
(light and dark, 1500 × 900 to 900 × 600), and by a random walk over the model with the real catalog. No native window.

## The fault

**F1. The search forgets the wire in hand, and a part taken from it drops the wire (TW-35).**
1. Place a Clock. `W`, click its output, click one corner on empty sheet.
2. The palette says "Parts for this digital wire" and shows only parts that join it.
3. `/`, type `resistor`; press `Enter` or click Resistor; click the sheet.
- Seen: the note stays, but under it stand the electrical parts too: 34 for `resis`, Resistor first. Taking it lays a lone
  resistor. The wire is no longer in hand, its first piece stays on the sheet as a loose wire, and nothing is said.
- Expected: the search shows only parts with a terminal the wire joins, as the groups and the shelf do, or a part that does not
  join is told apart and does not drop the wire. No departure is recorded. With `inverter` the same steps work, one undo takes all.
- Where: `Palette.tsx` gives `SearchHits` every hit; `PaletteView.taken` falls back to a part without a tie.

## Smaller faults (none is the cause of the verdict)

- **S1. The marked hit goes out of sight.** Search `voltage`, press the down arrow 25 times: the marked part is at 1277 px in a
  list that ends at 832 px, and the list does not scroll. `Enter` then takes a part the person cannot see.
- **S2. A part taken by the keys is laid, then refused.** Focus Capacitor in the palette, `Enter`, click the sheet: it is laid,
  the tool is dropped, and the notice says "There is a Capacitor lying there already." The key sets `dragging`, which only a
  release of the pointer over the palette clears, so the click places on the press and again on the release.
- **S3. A missing file of symbols or titles is not named** (T15 says "missing"). By reading: only a file of `palette/` is
  required; without `symbols/logic.json` the catalog loads and its parts have no terminals. A test catches it, by the part.
- **S4. An offer outlives the drawing it was made for.** Select the Clock, draw to a resistor, and with the ghost in view press
  `Del`: the ghost goes, the hint still says "Enter: place Logic output", and `Enter` drops the wire without placing.
- **S5. A test that cannot fail:** `palette.test.ts` line 156 counts the entries named `NPN`; the part is `NPN transistor`.

## What holds

| Judged | How | Result |
| --- | --- | --- |
| Only the two ends are joined, nothing shorted (TW-07) | Random sheets of 16 kinds of part with grounds, supplies, labels, loose wires, corners; ends on terminals, wires and free points; nets by a separate reading, about 4 400 offers in the last four walks | No other net, ground, label or loose wire touched; right converter each time; one undo gives the sheet of before, redo the same |
| Never offered where the join is refused | The same walks; ground and VCC in the browser | None on a sheet without an earlier clash; ground and supply give the reason |
| Free place (TW-43) | 1 440 pairs of two parts, 0 to 16 steps apart, turned four ways | Always found, never over a part. On very dense random sheets about 8 % say "no room" |
| A part on the wire's end (TW-35) | About 3 700 in the same walks | Nets kept. Dropped right on a supply mark, it joins the mark |
| Enter, Tab, Esc, right button, click elsewhere, drag, toolbar, undo and redo | Browser | As the spec says; a click anywhere places |
| Flip-flop, converter, 1 kΩ, LED | Drawn and run, 6 ms | Halves 1 kHz; LED 1.852 V, 2.998 mA = (5 − 1.852) / 1050 |
| Op-amp comparator (sine 1 V against 0.5 V), converter, AND, converter, 1 kΩ | Drawn and run, 2 ms | High from 83.34 to 416.66 µs (formula 83.33 and 416.67); 4.762 V = 5 · 1000 / 1050 |
| The split catalog | Old and new files compared entry by entry | 58 parts, all symbols, waveforms and supplies equal but for the new `names`; four titles of `toxe` went, for models without that param |
| Old projects (TW-13) | The five of `tests/designs` opened, touched, undone, saved | The same source; the same drawing (one in another order of its lists) |
| Speed, 406 parts, loaded machine | Browser | Reload to palette 0.9 s; key to picture 24 to 115 ms, 211 ms for the first |

Gate: front-end build, lint, fmt, clippy and `cargo test --workspace` pass; the browser suite passes, 90 of 90; `npm test` 128 of
130, the two random tests of `wires.test.ts` out of time, and they pass with `--testTimeout=60000`.

## Frictions

1. **Usual names find nothing:** `voltage source`, `current source`, `flip flop`, `op amp`, `n-channel`, `transmission line`,
   `logic gate`. The words are matched as one piece; matching each word alone mends most.
2. **`Enter` takes an odd part:** `and gate` gives N JFET, `is` gives Resistor (the letters are in its title), `voltage` puts a
   controlled source before DC voltage. A name of the simulator in full ranks under a piece of a title.
3. `ground`, `gnd`, `label` and `probe` answer "No part answers this." though they are on the screen, elsewhere. So do a
   misspelt word, a Portuguese one and a single space, with no near match shown.
4. **Dimmed, yet it joins.** From a digital output, another digital output is dim ("cannot join"); a click joins them and the
   sheet then shows a problem.
5. A search clicked with the mouse stays in the field after the part is laid, so the groups stay hidden. The text and its × do say why.
6. The ghost may be partly out of view (17 px seen) when the wire ends at the sheet's edge; on a small window its label lies
   over the next part.
7. Keyboard: a star after each part doubles the stops of `Tab`.

**Text where something could be shown** (the user's rule):
- The offer is taken and left by words alone, said twice ("Logic output · Enter" and the hint line): no button to place, close
  or go to the next converter on the ghost.
- The way out of the filtered palette is only "Esc drop" in the hint line: the note "Parts for this digital wire" has no ×.
- "Click to end or turn · Space other leg · a part from the palette · Esc drop" has grown to four things to read.
- "Search parts ( / )" writes the key into the field.

## Seen, not of this delivery

**A voltage probe on a crossing of two wires joins them in the core.** Wires that only cross are two nets; with a probe set on the
crossing, `netlist.rs` makes them one, while the front end keeps them apart. With two electrical wires nothing is said and the
circuit that runs is another one. Repair it on the branch that owns it.

## Not judged

The native window; several converters for one pair in the browser (the catalog has one for each, Tab is held by the made
types of `offering.test.ts`); S3 was read, not run.
