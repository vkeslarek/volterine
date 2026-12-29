# Typed wires and library, delivery 1 (TW1): verification 4

Verdict: **FAIL**. F6, F7 and F8 of verification 3 are repaired, and so is the hint for a supply joined by name. But what the held
start gives is wrong in the two commonest loops it is for (F9, F10), and both limits the author states give a wrong value without a
word (F11, F12). F9 and F10 share one small repair; F11 is a change of one word in what is written, and F12 a note.

Judged: `feature/wire-types` at a5f4ff5, by an agent that wrote none of it, through the commands of the browser shell.

## The faults

**F9. A ring of inverters turns at a multiple of its frequency.** Older than this repair: verification 1 wrote "oscillates" and
did not measure the period, which was this verifier's miss.
1. Three Inverters of 1 µs in a ring. Run a transient of 60 µs, read the period of one output.
- Seen: **2 µs**. All three outputs are equal at every moment. Five inverters: 2 µs. Delays of 1, 1.1 and 1.2 µs: 2.2 µs.
- Expected: twice the sum of the delays: **6 µs**, 10 µs and 6.6 µs. It is the first thing one reads off a ring oscillator.
- A ring started by an enable gate, which holds nothing, gives 6 µs. So the drawing's own two ways disagree.
- Cause: every gate of the loop is held at its starting level, so an edge starts at each, and all go round together.
- The test `rings_of_delayed_inverters_still_turn` asks only for enough edges, so it passes.

**F10. A latch with nothing pressed oscillates, and what it clocks counts.**
1. Two push buttons at rest at 0 V, each into a Logic input; two NOR gates across each other (OR of delay 0, Inverter of 10 ns).
2. The latch's output clocks a flip-flop that divides by two. Run 1.5 ms, the first button pressed at 1 ms.
- Seen: both outputs of the latch start at 1 and change every 10 ns, **33 000 changes in the first 0.33 ms**, as far as was read; the flip-flop counts them. The
  note says the gates hold their starting level, not that they oscillate.
- Expected: it rests in one of its two states, and counts nothing. ngspice, two `d_nor` of 10 ns, inputs at 0: 5 V and 0 V,
  at rest for the whole run.

**One repair for both: hold one gate of a loop, not all of them**, and one more only if it still does not settle. Tried by hand on
the generated projects, with `looped: true` left on one gate: the ring gives 6 µs; the latch rests from time 0, with either of its
inverters held, and changes only when a button is pressed. Not tried: the program choosing the gate, and loops that share gates.

**F11. The saved project run by `piperine` alone counts a false start** (the first limit).
1. The project of F7 (button, latch, counter), saved, then `piperine run main --analysis transient --stop 7.9m`.
- Seen: the first flip-flop rises at 0.021 µs and is inverted for the whole run. The app gives it right. Nothing is said.
- **A fault of this delivery**: the README says that the folder is an ordinary project one can go on with from the command line, and the
  two give different counts.
- Smallest repair, tried: write `looped: false`, and let the app set true what it holds. Then the latch is right with `piperine`
  alone, and a ring fails there with `E0501`, which is loud. `--param R0.looped=true` on such a source starts the ring, at 6 µs.

**F12. In a DC sweep a gate in the clock makes a shift register skip a stage** (the second limit).
1. A source into a Logic input, whose output clocks flip-flop F directly and G through a Buffer. F's `q` into G's `d`; F divides by two.
2. Sweep the source from 0 to 5 V by 1 V.
- Seen: at the one edge both rise (`q1` 000111). With no Buffer `q1` stays 0, which is right.
- **A fault by the rule** (a wrong value, not told), of small weight: few people clock a register with a DC sweep.
- Smallest repair: a note with the result of a DC sweep on a sheet that has a part with a memory. A delay of 1 ps in the sweep is no
  way out: tried, the outputs then never change, for no time passes there.

## What holds

| Tried | Result |
| --- | --- |
| F6: lamp and pull-up on a 5 V wire | not told of a loop; first rise at 1.5015 ms |
| The same with a diode between the source and the wire | on a loop, which settles; right, nothing held |
| F7: button, latch, counter; also beside a ring | 0, 1, 2, 3, 0; only the ring is held |
| A ring that feeds a latch | the ring is held first, the latch not |
| Four rings of 1, 2, 3 and 5 µs; two rings into an AND | all start, the AND is not held; the periods are those of F9 |
| A loop through the circuit that rests; one that does not; both and a ring | nothing held; held; only those that do not rest held |
| A ring beside: two sources in parallel; a node with no way for DC; a ring with no delay | the true reason is given, on its parts; no endless retry, 4 to 6 s |
| Operating point, AC, DC and transient one after another, with a ring | the transient starts each time; the others are refused in plain words |
| A stop at six moments from checking to running, eight rings | stopped, no process left; not known whether one fell between two starts |
| F8: one, four gates of no delay in the clock; a typed 0 with three | no stage skipped |
| Projects with a delay of 0 saved, and with the library file of the preview | open, run, no stage skipped |
| Supply joined by name to a driven input; to an input alone | "take the supply away"; the constant |

**Gates in the clock that pass the flip-flop's delay.** 0.9 ns against 1 ns: right. From 1 ns on (0.5 and 0.5, 1.1, 10 ns; or 1 ps with a
typed 0) G takes the new value: one sees both change at the same edge, G some nanoseconds later. That is right for the delays
drawn, and ngspice does it too (10 ns in the clock, its flip-flops as they come: both within the same edge).

**Fast clocks.** Two dividers count right at 400 MHz, 900 MHz and 1 GHz. At 1.1 GHz and above edges are lost, for the output comes after the
next edge.

**README.** The words hold: 1.391 V and 3.608 V at 8 and 9 ms, the same with 0 and 1 ns, and 1.393 V is met half a microsecond after 8 ms.
The picture of the plot says 540 points; the same circuit gives 572 now, so that picture is not of the program as it is.

`cargo test -p volterine-core`: 114 passed (109 and 5), none failed.

## Frictions

1. A chain of 24 logic outputs and inputs, with no loop in it, is refused with "Y20 keeps changing without time passing. A loop needs a
   delay". There is no loop: the simulator gives up after 20 rounds. Older than this repair.
2. Above 1 GHz a flip-flop as placed loses edges, with no word. A smaller typed delay avoids it.
3. A part named `PI` is refused at the run with a message on the placement of modules; other names taken by the language are told
   while drawing.
4. The picture of 540 points.

## A correction to verification 2

The 1 Hz clock "for 1000 s, every edge there" was read to 940 s: the reader used here stops at 100 000 rows.

## Not judged

The window and the browser tests, the front end, and what the earlier verifications found to hold. The rest of the gate was
the author's and was not repeated.
