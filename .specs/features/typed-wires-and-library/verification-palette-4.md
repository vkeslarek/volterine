# Typed wires and library, delivery 2 (TW2): verification 4

Verdict: **PASS**. F3 and F4 of verification 3 are repaired, and the new rule holds: a wire is taken back only when nothing was edited
since its first piece, and then the drawing is the one of before; else it stays, and the notice says so.

Judged: `2937d39..a9f003b`, narrowly: F3, F4, the rule, its notices, the search names added and what the repair could break. By an agent
that wrote none of it, in headless Chrome with a real pointer and keys, and by a random walk over the model with the real catalog and
an oracle of its own.

## What was seen

| Judged | Result |
| --- | --- |
| F3, by its steps in the browser | The saved file is byte-equal to the one before the wire: the crossing has no dot and the nets are two |
| F4, by its steps in the browser | The turned Resistor keeps its net; "the wire stays in the drawing", rightly without "open at its end" |
| A param changed among the pieces | An edit: nothing changes, and the wire is said to stay, open at its end |
| Settings of a run changed among the pieces | No edit: in the walk the wire is taken back and the new settings stay |
| A part laid through a converter | Laid before the pieces: they are taken back and the part stays. Laid after a piece: nothing is removed, and it is said |
| Undo and redo | Each lets the wire go. A new wire drawn from the end of the one redone is taken back alone |
| Another project | The wire is let go, the notice names the project it stays in, and the other drawing is untouched |
| The history | Undo and Redo are again those of before the wire; no empty step; every chain of Undo is redone exactly |
| Names | `mos` NMOS, `clk` Clock, `ff` D flip-flop, `adc` Logic input, `dac` Logic output, `vs` DC voltage, `is` DC current, `tline` Lossless line |
| Params alone | "Only parameter names match: choose with the arrows." |

The walk: six runs, about 25 000 wires let go among older wires on the same steps of the grid. 658 were taken back, 238 of them with an
edit before the first piece or a change of run settings: each gave the drawing, the history and the nets of every terminal of before.
174 stayed after an edit: drawing, history and nets unchanged, and the notice right, also on whether an end is open. For 329 with nothing
laid no wire was spoken of. No loose piece was left in silence, and no part or other wire vanished.

Gate: build and lint pass; the model tests pass, 265 of 265 with `--testTimeout=60000`. `curves` and `usability` in the browser: 28 of 29
on a loaded machine; `the probe tool rings the terminals` ran out of its 30 s while its drawing was being opened, and passes when
repeated alone. The Rust gate and the full browser run were not repeated.

## Frictions

1. `Esc` in the dialog of a run closes the dialog and also drops the converter offered; `Esc` acts twice. Closed by its button the offer
   stays and carries the new settings, as intended. Friction 5 of verification 3 blamed the settings: it was this key. `Modal` is
   older than this delivery.
2. `n mos` still marks N power MOSFET with the catalog the application serves, where plain NMOS answers only by a param. The test that
   expects NMOS builds a catalog from the palette files and does not meet this.
3. `u` still marks Uniform RC line; `vsource` and `resistor 1k` find nothing.
4. "does not join a electrical wire": an electrical.
