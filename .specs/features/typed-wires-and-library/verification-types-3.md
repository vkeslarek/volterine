# Typed wires and library, delivery 1 (TW1): verification 3

Verdict: **FAIL**. F5 is repaired where a gate is on no loop, but the same false count comes back in two common sheets (F6, F7),
with no word to the person. A third fault (F8) is older than this repair and was found by the question about gates with no delay.

Judged: `feature/wire-types` at 041912d, by an agent that wrote none of it: the repair of F5, frictions 1, 2, 4 and 6 of
verification 2, and what they could break. Through the commands of the browser shell and in headless Chrome.

## The faults

**F6. A supply drawn as a wire makes a loop where there is none, and the false edge of F5 is back.**
1. A DC source of 5 V with its plus on a wire, *not* on a supply symbol. From that wire, a pull-up of 10 kΩ to a switch to ground,
   closed from 1 ms for 0.5 ms each 2 ms.
2. The switch's node into a Logic input, a Buffer of 10 ns, and the clock of a flip-flop that divides by two.
3. The Buffer also into a Logic output, and from there 1 kΩ to the same 5 V wire (a lamp).
4. Run a transient of 6 ms.
- Seen: the Buffer is written `looped: true`; it starts at 0, and `q` **rises at 0.01 µs** and is inverted for the whole run. The
  operating point says clock 1, `q` 0. No note.
- Expected: `q` first rises at 1.5015 ms, as with the delay at 0, or with the same wire named `VCC`: both were run and are right.
- The lamp driven by an NPN transistor from that wire does the same. A lamp to ground does not.
- Cause: `loops.rs` joins all nets that parts connect, the ground and the supply symbols aside. An ideal source from the ground holds
  its net as firmly as a supply symbol, so nothing passes through it.

**F7. On a real loop that has a resting state, the held start is counted.** The latch that removes the bounce of a button:
1. A two-contact button at rest; each contact into a Logic input.
2. Two NOR gates across each other (an OR of delay 0 and an Inverter of 10 ns each).
3. The latch's output clocks two flip-flops that count by four. Run 7.9 ms, read the count at 0.5, 2, 4, 6 and 7.8 ms.
- Seen: the latch starts 1, falls at 10 ns, rises at 20 ns; the count is **1, 2, 3, 0, 1**. No note.
- Expected: **0, 1, 2, 3, 0**. The operating point settles, with the latch at 1. ngspice, with two `d_nor` of 10 ns, starts the same
  latch at 1 and makes no edge.
- How likely: a latch before a counter is a textbook circuit, and any latch, held by one input at rest, does it when its delay is
  not 0. It is not told.

**A smaller rule that answers both:** a loop needs the held start only when it has no resting state. If the operating point settles,
no gate is told `looped`; if it does not (`E0501`, `E0506`), those on the loop are. Tried by hand on the project of F7 with
`looped: true` taken out: no edge at the start, first count at 1.6015 ms. The three-inverter ring and the relaxation oscillator
do not settle, so they keep their start. It costs one operating point before a transient of a sheet with a loop and a delay.
Not tried: the program doing this by itself.

**F8. A buffer or an enable in the clock makes a shift register skip a stage (older than this repair).**
1. Clock of 1 kHz into flip-flop F, and through a Buffer, or an AND or OR with a constant, into flip-flop G. F's `q` into G's `d`.
   All delays at 0, as the parts come.
2. One pulse of 1 ms into F's `d`. Run 5 ms.
- Seen: G's `q` rises **at the same edge** as F's (1 ms). Expected: one period later (2 ms), as with both on the clock itself.
- ngspice gives 2 ms for this circuit, with a `d_buffer` in the clock and its parts as they come.
- Same result with the library of verification 2, so 041912d did not bring it. It is no pulse from a signal and its inverse: nothing
  in this circuit has a hazard. The gate's output and F's new `q` come in the same step of no time, and G reads the new one.
- A delay of 1 ns on the flip-flops gives 2 ms. A flip-flop that starts with such a delay would be the smallest repair; that it is
  enough was seen for one gate of delay 0 in the clock. A gate with a longer delay in the clock skips the stage rightly.

## The four questions

**1. The delay keeps its meaning.** Each run beside the old library, output by output; the times agree within the clock's picosecond.

| Tried | Result |
| --- | --- |
| A pulse of 0.2 µs through 1 µs: Buffer, Inverter, AND, OR | passes whole, 1 µs later, as before |
| Several changes within one delay (1 MHz through 2.2 µs) | all there |
| Two inputs that cross at one instant, AND and OR of 1 µs | no pulse, none counted |
| A change at 0 and one 1 ps later | both kept, 1 µs later |
| Operating point; DC sweep up and down through 1 µs and 3 µs; AC | settled; 0.02439 as calculated |

**2. The loops.**

| Tried | Result |
| --- | --- |
| Ring with one gate of delay 0; two loops that share a gate | turn; all on the loop are told, none else |
| Gates fed by a ring but outside it, and gates beside it | not told, start settled |
| Relaxation oscillator through the circuit | told, starts; with no delay it is refused in plain words |
| Mod-3 counter with its reset through a gate, 0 and 10 ns | not a loop; 1, 2, 0, 1, 2, 0, 1 |
| 14 random sheets with no loop, 26 parts each (gates, flip-flops, converters through resistors) | none told; every net at its operating point from the first row to the last |
| A supply drawn as a wire | F6 |
| A latch with a resting state | F7 |

**3. The clocks meet.** Seven pairs (1 kHz with 500 Hz, 3 kHz and 7 kHz with 1 kHz, a whole period and half a period late, 1 MHz with
250 kHz, 30 % with 70 %) for up to 5 s and 30 000 edges: every edge that should meet does, within 3 fs, which is the rounding of
the number. Exactly complementary clocks for 2 s into an AND and an OR: no pulse, nothing counted.

**4. A signal and its inverse, all delays 0.** `k` AND NOT `k` clocks a divider: `q` changes at each rise of `k`, while the curve of
its clock is 0 all along. So a person can be misled, by a clock that shows nothing. The pulse itself is a true hazard of the circuit:
simulators of logic with steps of no time (Verilog, VHDL) are known to pass it too, which I did not run. **A friction**, the same
before this repair; showing pulses of no width in the plot would answer it.

## The frictions of verification 2

| | Result |
| --- | --- |
| 1, largest step | a note above a 50th of the run (10 s and 0.2 ms in 5 ms); none at 0.1 ms or when empty |
| 2, clocks a period apart | meet |
| 4, ground or supply on an output, or on a wire that is driven | "take the ground symbol away", "take the supply away"; on an input alone, the constant |
| 6, a loop of one part | "B keeps changing" |

A friction that is left: joined by the name of a supply and not by a wire, a driven input is still told to use a constant.

## The gate at 041912d, once

Format, clippy, lint and build clean. `cargo test --workspace`: 104 passed (96, 3, 3 and 2), none failed. Model tests: 108 of 110, the
two known ones of `wires.test.ts` past 5 s; that file with 120 s: 15 of 15. Browser tests: 76 of 76.

## Not judged

The native window, and what verifications 1 and 2 found to hold and this repair does not touch.
