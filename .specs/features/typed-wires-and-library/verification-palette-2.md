# Typed wires and library, delivery 2 (TW2): verification 2

Verdict: **FAIL**, for one fault: a part just laid is deleted without a word, and the notice says something else (F2). F1 and S1 to S5
of verification 1 are repaired.

Judged: the repairs 9b2b70b and bb29b53 at bb29b53, narrowly: F1, S1 to S5, the frictions taken up, the search with a wire in hand,
the buttons of the offer. By an agent that wrote none of it, in headless Chrome with a real pointer and keys, and by a random walk
over the model with the real catalog. The start of logic in a transient was left aside.

## The fault

**F2. Taking a part that does not join deletes the part laid before it.**
1. Place a Clock. `W`, click its output. `/`, type `resis`, `Enter`, click the sheet: the Resistor lies, the converter is offered.
2. Close the offer by its × (or `Esc`): the Resistor stays, as it should, and the wire is in hand again.
3. `/`, type `logic constant`, `Enter`.
- Seen: the Resistor is gone from the sheet and from the saved file. The notice says "Logic constant does not join a digital wire:
  the wire was taken back." No wire had been laid. Laying the constant then ends the way back by redo.
- Expected: the Resistor stays; only pieces of the wire in hand are taken back.
- Where: `Pointing.withdraw` undoes a step when `laid` is true. `reached` sets `laid` for the part, so that one Undo takes part
  and converter; it does not mean that a piece of wire lies.

The same flag is wrong the other way, and once to no harm:

- **F2b. "Taken back", and it lies there.** Select the Clock, `W`, click its output, click a corner, change Frequency in Properties,
  then take Logic constant by the search. The same notice is shown, and the two pieces of wire are still in the drawing, loose.
  `Editing.settle` cleared `laid`.
- **F2c. "The wire stays", and there is none.** Steps 1 and 2 of F2, then `Esc`: "The wire stays in the drawing, open at its end."
  Only the Resistor is there.

## A loose piece still left in silence

Each after `W`, a click on the Clock's output and a click on a corner; two pieces stay and no notice is shown:

- **S6.** `Ctrl+V` with something copied. `Editing.paste` does not go through `hold`.
- **S7.** Another tab is opened and this one again. `Projects.activate` drops the tool and clears the notice.
- **S8.** A param is changed in Properties, then `Esc` (the flag of F2b).

`Esc`, the × of the filter, another tool by key, button or search do say it.

## What holds

| Judged | Result |
| --- | --- |
| F1: search with a wire in hand | What cannot join stands under "Not for this wire"; with a corner laid and no other edit, taking one gives the drawing of before and says so |
| S1, S2, S4, S5 | Marked hit in sight after 30 arrows; one part for `Enter` and a click, no notice; the offer goes with its drawing and `Enter` keeps the wire; the test names `NPN transistor` |
| S3 | By reading: `symbols/` and `titles/` files are required, with a test each |
| Part through a converter (random walk, two seeds) | 754 parts laid with their converter: each side on its own net, no other net, ground or label touched, one Undo gives the sheet of before and redo the same. The same for 248 offers closed and undone at once, 19 with no room (said) and 1 274 parts joined directly |
| Taken by a param's name | `and gate`, `vto`, `threshold`: hits by a param stand last; `Enter` takes one only when there is no hit by name |
| Names | `voltage source`, `current source`, `flip flop`, `op amp`, `n-channel`, `transmission line`, `ground`, `gnd`, `label`, `probe`, `vcc` give what a person means first |
| The offer's buttons, the × of the filter | Place and Close do what `Enter` and `Esc` do, and the keys work after them; Next, shown only with more than one converter, by reading |
| Two outputs on one wire | In the walk a click joins them, as the verdict says; the mark `!` in the colour of a fault by reading |
| Stars | Out of the order of `Tab`; `*` on a part stars it, by the author's browser test |

Gate: build and lint pass; the model tests pass, 151 of 151 with `--testTimeout=60000`; of the browser tests 102 of 104 pass in the
full run, on a machine with a load near 30. The other two ran out of their 30 s waiting for a run to end (`leaves the view to the
person while a run goes`, `draws a half-bridge on a transformer`) and pass when repeated alone. The Rust gate was not repeated: only
files of `ui/` and documents changed since it passed.

## Frictions

1. A part reached through a converter may stand before one that joins directly: with a digital wire, `in` and `Enter` take
   Inductor, not Inverter.
2. A word of one letter spoils a search of several: `n channel mosfet` finds nothing, for `n` alone is read as a letter of SPICE.
3. `a/d` puts a MESFET first, by a param; Logic input is called `a to d`.
4. A single space in the search hides every group under "No part answers this.", and the field looks empty.
5. `is` still gives Resistor first: with hits by a param last, a name of two letters is hard to reach.
6. With the ghost moved out of view by a pan, its buttons go with it; only its name in the hint line is left.
