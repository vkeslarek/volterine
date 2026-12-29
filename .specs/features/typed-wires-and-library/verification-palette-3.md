# Typed wires and library, delivery 2 (TW2): verification 3

Verdict: **FAIL**, for two faults of the new way of taking a wire back: it can leave two nets joined that were apart (F3), and it can
part a terminal from its net (F4). F2 with its variants, S6 to S8 and the six frictions of verification 2 are repaired.

Judged: `bf1d92d..85f4ae8`, narrowly: those points and what the repair could break. By an agent that wrote none of it, in headless
Chrome with a real pointer and keys, and by a random walk over the model with the real catalog and an oracle of its own.

## The faults

**F3. "The wire was taken back", and the junction it made stays.** Before the repair one step of Undo did this right.
1. Place a Clock at (0, 0) and a Buffer at (11, 16), and wire them: (3, 0), (8, 0), (8, 16). The wire goes down x = 7.
2. Place a Clock at (0, 8) and a Buffer at (18, 8), and wire them: (3, 8), (15, 8). The wires cross at (7, 8), without a dot: two
   nets, "No problems".
3. `W`, click the crossing, click (10, 12). The piece joins the two nets; a dot shows it.
4. `/`, type `logic constant`, `Enter`.
- Seen: "Logic constant does not join a digital wire: the wire was taken back." The dot stays at (7, 8), the four wires end there,
  and the two clocks drive one net: "`U1.q` and `U2.q` drive one net". It is saved so. One more Undo parts them again.
- Expected: the drawing of step 2, as the notice says and as one Undo at step 3 gives.
- Where: `Laid.without` takes the pieces out of the wires, but the wires of before were cut in two where the piece met them, and
  ends that meet are a junction. `Laid` keeps the steps of the grid covered and nothing of the cuts.
- It needs no start on a crossing: a route that no clean path allows runs over other wires, and a corner of it on a crossing does the
  same. The walk met it that way in 3 of 168 wires taken back with nothing else done between.
- With two electrical nets nothing is said at all: two nets may join.

**F4. A part turned with a wire in hand loses its net when the wire is taken back.**
1. Place a Resistor at (6, 4). Wire (9, 4) to (9, 10) and put a Ground at (9, 10). Click the Resistor to select it.
2. `W`, click (9, 10), click (6, 7).
3. `R`: the Resistor turns, and its terminal comes to lie on the end of the piece just laid. The old wire from (9, 4) to (9, 10) goes,
   as the piece now carries the net. That much is right.
4. `/`, type `logic constant`, `Enter`.
- Seen: every wire is gone. The Resistor hangs free of the ground it was wired to in step 1, and the notice tells only of "the wire".
- Expected: the terminal stays on its net, by leaving the piece that now carries it or by keeping the turn's own wire.
- Where: `Editing.change` lets the wire go when a piece of it was taken or moved, not when another edit came to lean on one.

## What was asked

| Judged | Result |
| --- | --- |
| F2, F2b, F2c | Repaired: the Resistor stays; the pieces go after a param edit between; no word of a wire that is not there |
| S6, S7, S8 | Repaired, each said; the notice names the project when another is brought to view |
| Random walk | About 11 700 wires let go over three seeds, among older wires on the same steps of the grid, with edits, undo and redo, a second project, ties, converters accepted and closed. No piece left open in silence, no "stays" said wrongly, no part or other wire vanished but by F4, the other project untouched |
| A step dropped without a Redo | Only the wire's own last step, and only when it came to nothing. After a param edit, a rename or a move the taking back is a step of its own. No edit was lost, and no history held an empty step or failed to redo |
| A second part while one is tied | The wire is let go and said to stay when it is open; the second part is in hand untied |
| Search | All 58 parts are found first by their own title, and by name by each of their other names. `r`, `c`, `op`, `nm`, `or` take what a person means; `vto` and `Enter` take nothing until an arrow marks a part; a blank is no search |
| The offer's buttons near each edge | In view, inside the sheet, clickable and clear of the hint line with the ghost at and far beyond each of the four edges, at 1440 x 860 and 1000 x 620; Place works from there |
| Merge with `feature/wire-types` at 93abb14 | **Not clean**: `catalog/palette.json` (deleted here, changed there), `crates/core/src/catalog.rs`, `crates/core/src/lib.rs` |

Gate: the front end builds, lint passes, the model tests pass, 252 of 252 with `--testTimeout=60000`. `curves.test.ts` alone: 12 of 13;
`follows a probe dragged to another net` ran out of its 30 s waiting for a run on a loaded machine, and passes when repeated by itself.

## Frictions

1. `mos` and `n mos` mark N power MOSFET, not NMOS.
2. `u` marks Uniform RC line, before the logic parts.
3. `vs`, `is`, `clk`, `ff`, `adc`, `dac`, `vsource`, `tline` find nothing by name, nor does a name with a value, `resistor 1k`.
4. With hits by a param alone, `Enter` does nothing and nothing shows why; no part is marked until an arrow is pressed.
5. Settings changed in the dialog of a run, closed without a run, drop the converter offered without a word; the wire stays in hand.
6. A second part chosen while one is tied is not tied to the wire in its place: the wire has to be taken up again.

## Not judged

The Rust gate and the full browser run, which were not repeated; the rest of the delivery; `feature/wire-types` itself; the dark
theme and a zoom other than the first for the offer's buttons; Portuguese in the search; a native window.
