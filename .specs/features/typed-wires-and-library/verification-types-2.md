# Typed wires and library, delivery 1 (TW1): verification 2

Verdict: **FAIL**, for one fault: what `design.md` 4a, point 4, leaves open is F3 of verification 1 again, behind a gate with a
delay. F1, F2, F4, F3 with no delay, and the turns that shorted a part are repaired.

Judged: `feature/wire-types` at 0e5c71f, by an agent that wrote none of it: the repairs and what they could have broken, through
the commands of the browser shell, in headless Chrome, and by a random walk over the model. No native window.

## The fault

**F5. A gate with a delay makes an edge that never was, and a flip-flop keeps it.** In a transient the gate starts at a fixed
level, whatever its inputs are, and goes to the right one when its delay has passed. By then time is above 0, so the flip-flop takes it.
1. A button at rest at 5 V (pulse from 5 V to 0 V, first at 1 ms, 0.5 ms wide, each 2 ms) into a Logic input.
2. Its output and a constant High into an AND; the AND clocks two D flip-flops that count by four; resets at a constant Low.
3. Run a transient of 7.8 ms and read the count at 0.5, 2, 4, 6 and 7.7 ms, with the AND's delay at 0 and at 10 ns.
- Seen: 0, 1, 2, 3, 0 with no delay; **1, 2, 3, 0, 1** with 10 ns. Nothing was pressed before 1 ms, and nothing is said.
- Expected: the same count. A delay of 10 ns moves the edges by 10 ns.

The same by other ways, each run:

| Circuit | With no delay | With 1 µs |
| --- | --- | --- |
| The button through a Buffer to a divider | `q` starts 0 | `q` rises at 1 µs, inverted for the whole run; the operating point says clock 1, `q` 0 |
| A clock at rest High, AND with an enable, a divider | first rise at 0.7 ms | rises at 1 µs, inverted for the whole run |
| Constant High, Inverter, a flip-flop of falling edge | `q` stays 0 | `q` is 1 from 1 µs on |
| Constant High, Inverter, Logic output into 1 kΩ | 0 V | 4.76 V for the first 1 µs: a switch driven so is on, and two of a bridge can be on together |

**How another simulator begins.** The same start in ngspice, a source at 5 V, `adc_bridge` and a `d_buffer` of 1 µs: its output is high at
time 0. The first point is the settled one, and delays act after it.

**The smallest right rule.** At time 0 a gate gives its settled output with no delay; the delay counts from then on. Tried on the
generated project, the Buffer written as `on a.changed() { y <- a after (if now() > 0.0 { delay } else { 0.0 }); }`: the false edge
is gone, `q` rises at 1.5025 ms, and later edges keep their delay. A ring of three inverters of 1 µs then fails at time 0 (`E0501`),
as the author says. So only a gate **in a closed loop** may hold its starting level. The module cannot know that, but the drawing
does: the netlist sees which directed parts are on a cycle, and the generator can tell the part by a param named in the palette's
data. A loop that goes through the analog circuit (the relaxation oscillator) has to count as one too.

## What holds

| Tried | Result |
| --- | --- |
| F1: AC with each of 7 mixes of voltage, current and digital probes, by three choices of what is recorded | runs and is right (0.623581 at 199.5 Hz); a digital probe is answered in one line; probes alone with none, and a sheet of logic alone, are refused in plain words |
| F2: default clock into an RC | from 0 V, 3.0696 V at 0.1 ms against 3.0699 with a pulse source; the first point is the operating point |
| F3 with no delay: behind a buffer, two inverters, a logic input, an AND, for both edges | no edge at rest |
| Real edges are kept: a pulse at 0, 1 ps, 2 ps and 1 ns; the clock's first edge; starts High with a falling edge; the first step of four DC sweeps, up and down | each taken once |
| F4: four gates in op, an inverter in a DC sweep | settled, as without a delay |
| The picosecond: 1 Hz for 1000 s, 12 clocks at once, a ripple counter to 256 at 10 MHz, a divided clock against a clock of half the rate | every edge there, no count wrong, no glitch |
| Turns, flips, moves, slides: 250 dense drawings, all 58 parts, 5000 steps, nets compared by a count of my own | no turn, flip or slide changed a net; no part shorted; each of 18 joins by a move had a terminal laid on something |
| The turns of verification 1 with the pointer | all right; the converter turns with no false refusal |
| A project with the preview's carried files | opens, runs, and is written anew at the save |
| The same with a line added by hand to `logic.msl` | refused with the file named; the line is kept |
| Messages: ground on a wire, an output, an input; a loop with no delay | name the ground symbol; name the parts and say what to do |
| Largest step: empty, 1 µs, 0, negative, a word | 200 of 200 edges of a 20 kHz sine at 1 µs; wrong values refused |
| README and ROADMAP | 58 parts, the fourth circuit (1.391 and 3.608 V here at 8 and 9 ms; the page reads 1.393 with a cursor on the nearest row) and what is said of logic, runs and the plan are so once this is merged. The figures of its other three circuits were not run again |

## The gate at 0e5c71f, once

| Part | Result |
| --- | --- |
| Format, clippy, front-end lint, front-end build | clean |
| `cargo test --workspace` | 92 passed (84, 3, 3 and 2), none failed |
| Model tests | 108 of 110 passed; the two random tests of `wires.test.ts` ran past their limit of 5 s on a loaded machine. That file again with a limit of 120 s: 15 of 15 |
| Browser tests | 76 of 76 |

## Frictions, which do not fail the delivery

1. **A largest step above the simulator's own is taken as it is.** 10 s in a run of 5 ms gives two rows, a straight line where a
   sine is, and no edge. The smaller of the two would be right, or a word.
2. **Two clocks set to coincide are 1 ps apart** when one has delay 0 and the other a whole period. A gate of the two gives pulses of
   1 ps, which a flip-flop counts. Edges at one instant were a hazard before as well.
3. The picosecond is read in the table (0.000500000001 s); in the plot and at the cursors it is not.
4. A ground on a digital **output** advises "to hold it at a level use Logic constant", which would be a second output on the net.
5. On crowded drawings three turns in ten are refused ("Not there: it would join or part nets"). In the clean lines tried with the
   pointer none was, but for a part whose terminals lie directly on its neighbours'.
6. "A keep changing", when the loop is of one part.

## Not judged

The native window, and what verification 1 found to hold and these repairs do not touch.
