# Typed wires and library, delivery 1 (TW1): verification 6

Verdict: **PASS**. F13 is repaired, the frictions of verification 5 that were taken up are gone, and I found nothing that the new start
breaks. One friction is worth a repair soon: gates now cost about twice the time they did, in every run.

Judged: `feature/wire-types` at a1e81ba, by the author of verification 5, who wrote none of the program. Narrow: the start from a resting
state (design 4a.4), F13 and the five frictions. The Rust gate, which passed on 6be8553, was not repeated.

How: runs through the commands of the browser shell. The first row of each run is checked to be at rest, but for the gates the note
names, and every change after it is compared with an event simulator written for verification 5.

## F13 and the other forms

| Tried | Result |
| --- | --- |
| The steps of F13, delay on the AND, the Inverter, both | at rest until 1.5 ms; the counter's first change comes from a release of the button |
| The 24 forms of verification 5 | nothing moves before the first clock edge, each divides by two, no note |
| Two flip-flops of NANDs in a row, a clear active at the start on both, or on the second alone | the cleared one starts at 0, the count goes on from there |
| Flip-flops of gates that feed each other in a ring, 2, 4 and 8 of them (97 parts) | rest, then all their 4, 8 and 16 states in order |
| Eight flip-flops of NORs in a row | 0 to 17, one a clock, after 11 tries |
| A latch pressed at the start: set, clear, both | the level that the pressed side calls for, always |
| Three rings, a latch at rest and two flip-flops of gates on one sheet | one gate held in each ring only; 6, 4.2 and 0.12 µs; the rest still |
| A ring that clocks two flip-flops of gates in a row | 6, 12, 24 µs |
| A flip-flop of gates that enables a ring; a latch that a ring clears | as the event simulator |

**Loops through the circuit.** A latch of two inverters through logic outputs, RC and logic inputs rests, in a transient, an operating point
and AC. A Schmitt trigger with its feedback through a divider starts at the level its source calls for, at 0, 2.5 and 5 V, and
changes when it should. The relaxation oscillator gives 8.1536 µs (by hand 8.154) with 1 ns in the inverter or in the logic output
alone, and 8.482 µs with 100 ns in the output (by hand 8.481 and its edges).

**Random sheets.** 24 with no loop but through flip-flops, 11 523 changes: all the same as the event simulator, none with a gate held.
80 with loops, 40 of crossed gates and 40 of any gates: all the same. 22 of these had a gate held, and in none of the 22 did a
search from 400 random states find a rest. The most tries was 18.

**A level declared and contradicted.** A gate held at rest gives what its inputs call for, whatever level it is declared with: no sheet
above had a gate that did not.

**The logic output's delay**, which is now an event: 0.25 µs is 0.25 µs, a pulse shorter than it passes, and it starts high when it should.

## The frictions of verification 5

1. A latch at rest has its operating point, its DC sweep up and down and its AC. Repaired.
2. README and design now say that `piperine` alone may end with `E0501` on a latch or a flip-flop of gates. True: tried.
3. An oscillator whose only delay is the logic output's runs. With none, it is told to type one. Repaired.
4. `if`, `let`, `out`, `after`, `bool` and `_` are refused as they are typed, for a part, and `out` and `if` for a probe. Repaired.
5. The stage says "looking for a start, try 15". A stop then took under 0.5 s and left no process. Repaired.

## Frictions

1. **Every gate now costs an event at every step, in every run.** 200 inverters at rest beside an RC, 20 000 steps, `piperine` alone, processor
   time, mean of four:

   | Library | Time |
   | --- | --- |
   | as it is | 5.6 s |
   | as it is, `on settle() && looped` taken out of the gates | 2.8 s |
   | of 2cd9801 | 3.0 s |

   In the app, 6.6 to 8.4 s of running against 1.0 s with one gate. That is more than the 8.3 against 6.1 s the author gives, and it is
   paid by sheets with no loop at all. It is all of that event: `free` is read by `acts` only where the run is not a transient, and only
   a DC sweep needs it after its first point. **In my opinion it can be had without this cost**, in one of two ways, neither tried: one
   module such as `Started` for the whole sheet and not one event in each gate; or the event only in the gates the drawing has on
   a loop, which the generator knows and which does not change from run to run, so that nothing more is compiled. Likely to be felt on
   mixed sheets with many gates.
2. **A loop that can rest is sometimes started as a ring**, as the author says. In a model of the search written for this, over 40 000 random
   circuits, that is 0.4 % of the crossed gates that can rest, and 17 % of the gates joined with no sense at all. The five smallest were run in
   the program: each has a part that rests and a part that is a true ring for the state the first is in, so what is shown is
   right for the gates drawn, and the note is there. Unlikely, and not wrong.
3. Rings in a row that each let the next one turn take longer than before: 60 of them 71 s (23 s in verification 5). With 130 the 50
   tries end the search and it runs, in 138 s, with 106 gates held where fewer would do. Contrived.
4. Which of its two states a latch or a flip-flop of gates starts in is chosen by the kind of its gates and by their names, and nothing
   says so. Legal, as at a real power-on; one who expects 0 gives it a clear.

## Not judged

The native window, the browser suite, the pictures, and all that verification 5 found to hold and this change does not touch.
