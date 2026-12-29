# Typed wires and library, delivery 3 (the logic library): verification 1

Verdict: **FAIL**. The tables and sequences of the 30 parts are right wherever the inputs are ordinary, and buses, splitter and joiner
carry every bit in order. Two parts give a wrong value without a word (F1, F2), a bus has no value in an operating point (F3), and two
ways the sheet offers do nothing or cannot work (F4, F5).

Judged: `1aa55bd`, `593a85a`, `157db0c`, `d5d2392` at `d5d2392`, by an agent that wrote none of it, on sheets of its own run through
the application's commands and with a real pointer in headless Chrome. The expected values come from a model of each part written apart
from its source.

## Findings, by weight

| # | Smallest case | Expected | Found |
| --- | --- | --- | --- |
| F1 | Counter (or Counter with load), 4 bits, Counts to 20, up, on a clock | Refused, as Start value 16 is (`E0317`) | Runs with no word and counts 0 to 4: 20 is cut to 4 bits (`value as UInt<N>`; `start` has a `where`, `counts_to` has none) |
| F2 | Edge detector as placed but for Edge = both; `a` high from 1.5 ns to 3 ns | Pulses at 2.5 to 3.5 ns and 4 to 5 ns | One pulse from 2.5 to 5 ns. On a clock of 400 MHz the output rises once and never falls |
| F2 | Edge detector, rising, Delay 2.5 ms, Pulse width 0.2 ms; rising edges at 1 and 3 ms | 3.5 to 3.7 and 5.5 to 5.7 ms | 3.5 to 5.7 ms |
| F2 | Monostable, Pulse width 0.5 ms, Delay 2.5 ms; edges at 1 and 3 ms | High for 0.5 ms at a time, from 3.5 ms | High from 3.5 to 6 ms. In both parts `until` is one time: an edge before the last pulse has ended moves the end of that one |
| F3 | Bus constant `0x2A` of 8 bits with a probe on its wire; operating point | 42 | "—" for the probe and the net, and "No problems". One bit has its value, and so has a bus of 2 bits or more in a transient and a DC sweep. `RunOutput::reading` takes only a cell that is a number, while a bus comes as text, which `Piperine::value` reads |
| F4 | Bus splitter of 8 bits, one bit each, a wire on `y[3]`; press "Halves" | Refused, naming the terminal (TW-40) | Nothing happens and nothing is said: `GroupsField` drops the answer of `commit` for its buttons. Typing the same groups does say it |
| F5 | A Register alone; "Place Logic constant on U1.d" in the list of problems | A constant that fits (TW-08): the Bus constant with the bits of the net | The click is refused: "`U2.q` is 1 bit wide and `U1.d` is 8 bits wide". So for every bus input left open: the one way out offered never works |
| F6 | Multiplexer with `y` on `a[0]`; Adder with `sum` on `a`; Counter with `carry` on `enable` | Refused naming the parts, asking for a delay in the loop (design 4a, 7) | Refused on the part, but in the simulator's words: "`E0339` undelayed definitions of `Top.M.a`, `Top.M.y` depend on each other across instances [...] (§8.2.3)". These parts have no delay, so the person is not told that a buffer with one is what helps |
| F7 | Decoder, All parameters, `at` = 2; Bus splitter, `from` = 1 (also Demultiplexer) | A param that is offered acts, or is not offered | The value is kept and does nothing: the generator writes its own over it. (light) |
| F8 | Bus splitter with Groups `4294967295,9` | "the groups add up to..." | The sum overflows: `analyze` panics and gives no answer; by the code, a release build wraps to 8 and accepts it. (light) |

F1 to F5 are to be repaired before the merge; F6 is a sentence; F7 and F8 are light.

## Requirements

| Requirement | Verdict | Why |
| --- | --- | --- |
| TW-03 a bus thicker, its width once | PASS | Light and dark; gone and back with its wire, Undo, save and reopen |
| TW-08 no output, two outputs, open inputs | FAIL | All are refused by name, but the offer on a bus is F5 |
| TW-09 two widths refused, the part offered | PASS | 8 to 4 offers splitter `4,4`, Tab bit select 0 to 3; 1 to 8 the joiner; one Undo takes it back. A group of 3 fed by 2 bits, a bus on a logic output and on a resistor are refused |
| TW-14, TW-13 earlier sheets | PASS | The expected sources of `tests/designs` are unchanged by the delivery and pass; the old modules of `logic.msl` have no line changed |
| TW-15 faults in plain words | FAIL | F6 |
| TW-25 the parts, their terminals and params | PASS | But for F7 |
| TW-26 titles | PASS | The titles' tests |
| TW-27, TW-40 terminals not taken in silence | FAIL | Typed: right. By the buttons: F4 |
| TW-29 what each part does | FAIL | F1, F2, F3 |

## What was seen right

- **No memory** (one sheet, 300 random patterns): adder, subtractor and comparator, signed or not, at 2, 8 and 32 bits, equal inputs
  included; the six gates at 2 and 8 inputs; multiplexer of 8 by 32 bits and of 4 by 1; demultiplexer of 8 by 8 and 2 by 1; decoder of
  4 bits and of 1, low active; priority encoder of 2, 3, 5 and 8; bit select of 0, 31, 0 to 31, 5 to 20, 24 to 31; splitter and joiner by
  `1,31`, `8,16,7,1` and back, and `32`. No difference.
- **Memory** (one sheet, 32 ms of random levels, edges on the clock's at nine rising and ten falling ones): all four flip-flops at both
  edges and both resets, set with reset, enable, counters of 2, 4, 8 and 32 bits up and down with Counts to and Start value, load,
  register, shift registers both ways to 32 bits, both latches, every `q̄`, `carry` and `serial_out`. No difference. Cascade, ripple,
  accumulator, decade by reset and a Johnson counter over a splitter and a joiner count right.
- **Start**: a set or a latch held by constants shows its level at time 0 and in the operating point; levels held high from
  the start make no edge.
- **Time parts**: delay of every pulse and of long ones, a pulse of just the delay, a delay of 0; monostable with and without a new
  start; pseudo-random bits: every length from 3 to 31 goes through all its numbers (worked out over the table of taps).
- **Loops**: a latch of NAND gates with a delay through a multiplexer, a decoder or a bus starts at rest; a ring through a multiplexer
  turns and is told.
- **On the sheet**: groups by buttons, by typing, sums that fail, more bits after groups; copy, turn, Undo, redo, save and reopen (the
  file is equal).

One thing to write down, not a fault: a bit pattern or a pulse that changes at the very instant of a clock edge is taken with its **new**
level, always (some 600 such edges at 1 kHz to 12.5 MHz, also behind a buffer), while the output of a part with a memory is taken with
its old one. Design 4a speaks only of the second.

The bits of a counter already wired to a part of the same width cannot be changed until the wire is removed: refused, and said.

## Tests

- New: the two sheets of `logic_library` take 7 s and 10 s, the joins 7 s, the browser file 8 s with its two tests. None is over 20 s
  and none repeats another in the main; only the ladder of the second sheet says again what `logic` says of the logic output.
- `generator::every_part_with_each_model_passes_the_check` takes 67 s alone. It was slow before this delivery (108 s at `e355611`, on
  a busier machine), but it is over the bound: one check of a sheet with every model, the heaviest ones too. To shorten it, leave the
  models of `heavy_models` to that target. Where its time goes was not measured.
- The repairs need no new test: F1 and F8 are rows of the test of joins and shapes; F2 a second edge detector and monostable on the
  second sheet; F3 one operating point of a bus beside those of `logic`; F4 and F5 one click each in `buses`; F6 a case of
  `a_loop_with_no_delay_is_told_in_plain_words_with_its_parts`.

Run: `core` for `logic_library`, `generator`, `titles`, `types`, `catalog_files`, `logic`, `netlist` (52 pass), `guards` (3), the
model of the front end (347), `buses` in the browser (2), and the build of the front end.

## Not checked

- The whole gate, lint, clippy and the other browser files; the native window.
- The branch joined with `main`, which has since taken the operating point: the merge touches the generator, the readings and F3.
- The speed of large sheets of logic; every symbol turned and mirrored one by one (the splitter alone was turned).
- A bus dropped on several single inputs does not open onto them, as design section 2 asks: `tasks.md` leaves it out and says so.

# Delivery 3 (the logic library): verification 2

Verdict: **FAIL**, by the join alone. Of the eight findings, F1, F2, F4, F5, F7 and F8 are closed and no part gives a wrong level any
more. F3 is closed in the data but not on the screen: with the operating point of `main` on the sheet, a bus is written as a voltage,
rounded, under its own width mark (J1, J2). F6 is closed but for the parts written as several instances (J3, light).

Judged: `cfb35ea`, on the cases of verification 1 and one or more beside each.

## Findings

| # | Smallest case | Expected | Found |
| --- | --- | --- | --- |
| J1 | Bus constant `0xDEADBEEF` of 32 bits into a Bit select of bits 0 to 15; operating point, Values at V | The code, such as `0xDEADBEEF` and `0xBEEF`, or the whole number, with no unit (TW-20, TW-11) | On the sheet "3.74 GV" and "48.9 kV"; in the table "3.736 G" and "48.88 k", so the code cannot be read anywhere. One bit reads "0 V" and "1 V". `SheetValues.volts` gives every net the unit V, and `Quantity.written` rounds to 3 or 4 digits. The V on one bit is on `main` already; buses make it a wrong number |
| J2 | The same sheet | The value and the width side by side | "3.74 GV" and "32" are written one over the other and neither can be read: the placing of values does not know the width marks. So on each short bus |
| J3 | Demultiplexer with `y[0]` on `a`; Decoder of 1 bit the same | Names the part and says to put a buffer in | `E0339` in the simulator's words, and no part named: `D_0` is not known as `D`. With a second part in the loop only that one is named ("M feeds itself", "J feeds itself"), though the advice is right. (light) |
| J4 | Edge detector, Monostable, Bit pattern, Pulse: Properties and the palette | What was written on edges is seen there | It is only in the comments of `logic.msl`, which the application does not show. The `help` of the palette is made for it. (light) |
| J5 | Counter, Counts to 20 with 4 bits | The value and the limit | Refused on the part, but "`counts_to` is false for the value agg3". (light) |
| J6 | Counter with load, Counts to 9, loaded with 12, up | `carry` high, as the next edge goes around (so says its description) | The next edge gives 0, and `carry` stays low. (light) |

J1 and J2 are to be repaired before the merge. The digits of the transient's table are rounded in the same way; the hexadecimal of tracks
is delivery 4, but a value in the operating point has to be readable now.

## The eight, again

| # | Verdict | Seen |
| --- | --- | --- |
| F1 | PASS | Counts to 15 runs up and down; 16 and 20 are refused in both counters, up and down; at 32 bits 4294967295 runs and one more is refused. Loaded with 12 over 9: up goes to 0, down to 11 |
| F2 | PASS | The cases of before give each pulse its own time, the clock of 400 MHz too. Overlapping pulses are one from the first start to the last end; pulses that just touch stay high with no gap at four delays over 3 ms; two edges inside the delay give two pulses. Monostable: an edge within the width is ignored without retrigger and prolongs with it; an edge at just the width is taken. Held high from the start: no pulse |
| F3 | FAIL on the screen | The value kept is exact: `0xDEADBEEF`, its sum with `0xFFFFFFFF`, and split and joined again. What is written is J1 |
| F4 | PASS | "`U1.y[3]` is connected: remove what is on it first." under the groups, gone when another part is chosen or another button works |
| F5 | PASS | A bus constant with the right bits for each width from 2 to 32, no fault left on the bus; a logic constant for one bit |
| F6 | PASS but for J3 | Adder, counter, and multiplexer with adder: named, with the advice, and a buffer of 10 ns in the loop does mend it |
| F7 | PASS | `at` and `from` are no longer listed |
| F8 | PASS | `16,16`, `32`, `31,1` and 32 of one bit are taken and give the right bits; `16,17` and `32,1` are told as 33 of 32 |

The memory sheet of verification 1 gives no difference again. A bus dropped on several single inputs: a named loss, with its reason in
`tasks.md`, for a later delivery.

## Tests

The core tests touched (53) and the browser's `buses` and `operating` (10) pass. No new test is over 20 s by its own work:
`a_loop_with_no_delay_is_told_in_plain_words_with_its_parts` took 24 s on a busy machine, now with a second run in it; `start_check` in
place of `start_run` is enough for that one, since the fault comes from the check. J1 and J2 need one more look in the browser's
`operating` or `buses`, not a new sheet for each.

Not checked: the whole gate, the front end's model tests, the native window, large sheets.

# Typed wires and library, delivery 5 (the signal type and 49 blocks): verification 1

Verdict: **FAIL**. The continuous blocks, the sources, the maths and the refusals are right. Sampled blocks are not: one that reads
another at the same sample time takes the value from before the instant, so every such chain or loop is a sample late, in
silence (S1). Two more values are wrong in silence (S2, S3).

Judged: `feature/signal-blocks` at b1a762b, against main at e355611, by an agent that wrote none of it. How: sheets of my own,
run through the commands of the core with the default largest step, compared with closed forms or a recurrence worked out
apart (within 0.2 % of 1 plus the value). Of the tests, only those of what the branch touches were run.

## Findings, by weight

**S1. A sampled block that reads a sampled block is one sample late (TW-25, TW-29; grave).** At an instant that two blocks
share, the second reads its input before the first has moved. Sample time T = 100 µs throughout:

| Sheet | Expected | Found |
| --- | --- | --- |
| Ramp, two unit delays in a row | the ramp 2 samples late | 3 samples late |
| Ramp, two zero-order holds in a row | the same as one hold | one sample late |
| Counter: 1 + unit delay, fed back through a sum | 1, 2, 3, ... 7 at 0.75 ms | 1, 1, 2, ... 4 at 0.75 ms |
| Discrete integrator (forward) in a loop of gain 0.5 per sample, reference 1 | 0.5, 0.75, 0.875, no overshoot | 0.5, 1, 1.25: it rings |
| The same loop with a backward integrator | 0.333, 0.556, 0.704 | 0.5, 0.75, 0.875 |
| Plant, zero-order hold, discrete PID | as without the hold, 0.5988 at 1.05 ms | 0.6093 |

One sampled block alone, or one that reads a continuous signal, is right. The AC run of the same chains is also right (hold and
unit delay give z⁻¹), so the two analyses of one sheet contradict each other, and a loop that AC calls stable may ring or
diverge in time. The test of every block does not see it, since it feeds each sampled block from a continuous signal: a
unit delay behind a unit delay and the counter, added to that same sheet, are enough. By reading alone: Random number changes at
the same instants, so a block that samples it at that time reads the number before.

**S2. The operating point of a transfer function with a pole at 0 leaves out its direct part (rule of tasks.md).** The rule
holds the states at 0; the output is then the direct gain times the input, as the PID gives. The block gives 0.
Smallest case: numerator `1m 1`, denominator `1m 0`, input 2: expected 2, found 0; the transient begins at 0 and is at 2.002
after 1 µs with no event. In a loop (reference 1, `2m 1` over `1m 0`, a lag as plant) the plant rests at 0, where the equal PID gives
0.667, so the DC sweep, the point an AC run is taken at and the start of the transient are wrong too. With no direct part
(numerator shorter than the denominator) it is right.

**S3. Sign and friction at an input that comes to rest on 0.** Step from 1 to 0: Sign should go to 0 and stays 1;
Friction (offset 1, gain 1) should go to 0 and stays 1; from -1 to 0 both stay -1. An operating point with the same input
gives 0. A body at rest therefore keeps a friction force. An input that crosses 0 is right.

**S4. The author's rules are not written where a user reads them.** That an integrator, a PID and a discrete
integrator hold their initial value at an operating point and in a DC sweep, that a transfer function with a pole at 0 rests at
0, and that an AC run of sampled blocks leaves out the droop of the hold, stand only in `tasks.md` and in comments of the
library files. The field says "Value at the start". Neither Properties, a note of the result nor the README says it.

**S5. Power at an input of exactly 0.** Exponent 0 gives 0 there and 1 everywhere else (expected 1). Exponent 1 has a
small-signal gain of 0 there (expected 1). Rare, but silent.

**S6. The new parts push a model test over its limit.** `turns.test.ts`, "keeps every net at each of eight steps", goes over all
parts with two ends in a line: 0.9 to 1.5 s on main, 3.7 to 7.4 s here, against a limit of 5 s. On this machine, which other work was loading, it
timed out in 3 of 5 runs, so `npm test` fails when the machine is busy. One part for each shape of symbol would say as much.

## By requirement

| Requirement | Verdict | By |
| --- | --- | --- |
| TW-01 to TW-05: the type, its colour and shape | PASS | suites; browser journey; picture in the light theme |
| TW-07: converter offered | PASS | browser journey (logic to signal) |
| TW-08: no output, two outputs, output on ground | PASS | own sheets: each refused by name before the run |
| TW-11, TW-21: probes and curves of signals | PASS | own runs |
| TW-14: source and library files carried | PASS | suites `generator`, `parts` |
| TW-15: faults in plain words | PASS | own sheets |
| TW-23, TW-24: converters logic and signal | PASS | step, logic input, inverter, logic output, gain, lag |
| TW-25, TW-29: each part does what it says | **FAIL** | S1, S2, S3, S5 |
| TW-26: titles | PASS | suite `titles` |
| TW-27, TW-40: inputs and signs | PASS | vitest; browser journey |
| TW-45: the type is data | PASS | read: no part or type is named in the core |
| The rules the delivery fixes | **FAIL** | S2, S4 |
| Earlier sheets unchanged (TW-13) | PASS | the suites below; two logic outputs on one circuit node still run |

## What holds

- **Transfer functions:** second and third order with complex pairs, coefficients up to 1e18 as typed, biproper, k/s, k/s²,
  a pure gain; also alone on a sheet; zeros and poles, second order, lead-lag; time and AC.
- **PID:** all three anti-windup modes with proportional part and both limits, the filtered derivative; the discrete PID in the same modes
  against the recurrence; AC of both; gain 0 at a limit.
- **Sampled blocks alone:** forward and backward integrator, hold, unit delay, derivative; AC of the general transfer function and the trapezoid.
- **Corners:** relay, dead zone, quantiser over many steps in one jump, rate limits up and down, rounding in four modes up and
  down through 0, backlash, integrator limits left without delay.
- **Transport delay:** a jump, and a loop against the delay differential equation.
- **Sources:** triangle, sawtooth, pulse, ramp, sine, a step that starts at 0.
- **Circuit nodes:** read by sum, product, maximum, gain and absolute value without load; driven by a gain; reset integrator from a clock.
- **Refused by name:** root, logarithm, fractional power and arcsine out of range, also when reached in the middle of a run; divisor at 0;
  an initial value outside the limits; improper fraction; leading 0; a complex pole without its pair; a pole at 0 in zeros
  and poles; loops with no answer; a relay that negates itself; poles and periodic state of delays and sampled parts.

## Frictions

- A divisor that passes through 0 between two steps does not stop the run (1 / (0.5 + sine) ends as done). Only a step that lands on 0 does.
- A signal output against a voltage source on one net is refused by the solver, not while drawing, and the words suggest a
  missing ground.

## Tests

`signals::every_block...` 20.5 s and `signals::what_a_drawing...` 8.9 s in 2.5 processors; the browser journey 5.8 s. The first is just over
20 s, but does the work of 49 tests. None repeats another. Run: 95 tests of the core in the modules touched and both of `signals`, all pass; 348 of 349
of the model (S6); the browser journey of this delivery, passes.

## Not judged

The whole gate; the other browser journeys; the native window; the dark theme by eye; noise, sensitivity and S parameters with signal blocks; the
values of Random number and Chirp by my own sheets (the author's test holds them to a formula); speed of large sheets of blocks.

# Verification 2

Verdict: **PASS**. S1 to S6 are repaired, on the cases of verification 1 and on harder ones. One smaller finding is new (S7): what a
sampled block takes from an edge that falls on its own instant depends on its sample time, and the user is not told.

Judged: `feature/signal-blocks` at 61ffb82, by the author of verification 1, who wrote none of the program. Narrow: the six findings, what
the new rule of sampled blocks touches, and the sheets of verification 1 again.

## The six findings

| | Now | Seen |
| --- | --- | --- |
| S1 | repaired | every chain and loop of verification 1 follows its recurrence; the plant, hold and PID too |
| S2 | repaired | `1m 1` over `1m 0` with input 2 rests at 2; in the loop it rests at 0.667 and then runs as the PID does; the DC sweep follows the input |
| S3 | repaired | Sign and Friction go to 0 from either side when the input rests there |
| S4 | repaired | the rules stand as a hint in Properties and in the palette, on each part they concern |
| S5 | repaired | power 0 is 1 at 0; power 1 has gain 1 there; powers 0 to 3 right on both sides of 0; what has no answer still stops the run |
| S6 | repaired | 0.35 and 0.38 s under the same load; one part for each shape and room is what a turn depends on |

## S1, further

- **Through blocks with no memory:** hold, gain, square, hold, then derivative, and mean and unit delay: right at each sample.
- **Loops:** discrete PID (derivative, clamped at a limit) around a discrete transfer function; a transfer function with a direct part
  closed on itself, which has to be solved within the instant; the map 3.2 x (1 - x), within 4e-16 after 39 samples.
- **Two periods:** 0.1 with 0.3 ms and 0.25 with 0.1 ms, each way round, through holds, delays and integrators; two backward integrators of
  0.1 and 0.3 ms in one loop. All right: the order of closing does not show.
- **An offset of the sample time:** no block has one, so there is nothing to judge.
- **Late in a run:** 9001 s at 1 s a sample: counter, two holds and a PID loop stepped at 8990.5 s, all right to the last sample.
- **Fast:** 10 ns, and 22.675736961451 µs, which is no whole number of femtoseconds, over 170 samples: right.
- **Against AC:** a loop of PID, hold, transfer function and unit delay at 700 Hz: its settled samples give the AC run's phasor within 1e-6.

## S7. An edge that falls on a sample instant (smaller, silent)

A block takes its input a ten-millionth of its period after the instant, and the sources put an edge 1 ps after its time. So a
step at 5 sample times, read by a hold, gives at sample 5:

| Sample time | Step that jumps | Step as placed (rise 1 µs) |
| --- | --- | --- |
| 1 µs, 5 µs | 0, the value before | 0 |
| 20 µs, 1 ms | 1, the value after | 2e-6, 1e-4 |
| 1 s | not run | **0.1** |
| 10 s | not run | 0.999999 |

At 1 s the sample is neither the value before nor the one after, and a discrete integrator keeps the 0.1 (2.1 where 2 or 3 is
right). It is one sample at most, and any edge off the instants is right, so it does not fail the delivery.

- **The edges moved in the old sheet:** the step of 1 ms, on an instant of 0.5 ms, became one of 1.2 ms for the
  transfer function and the PID. No grave error hid there: at that sample time the block reads 5e-5 of the step. But that is over the
  test's 1e-6, and it is the same effect that is 10 % at 1 s.
- **A sheet of verification 1 changed by it:** a pulse that falls at 2 ms, on a sample of 0.1 ms, was read before the fall and
  is now read after it. Both are defensible; the recurrence with the edge taken fits at every sample.
- **Where it is written:** in the head of `discrete.msl` and in `tasks.md`. No hint of a part, no note and not the README says it.
  At least a sentence in the hint of the sampled blocks is due, such as: "An edge at a sample instant may be read before, after or
  on its way: move it off the instant."

## Earlier sheets

The sheets of verification 1 were run again. The continuous blocks, sources, corners, circuit nodes, converters and refusals give what they gave,
apart from the pulse above. The drawings the tests keep and their expected source are unchanged. Run: 41 tests of the core (types, logic, drawing,
netlist, titles, files) and the 3 of `signals`, all pass.

## Frictions

- A mass that friction brings to rest goes on trembling (0.0036 where 0 is right, after a speed of 0.45): a sign that jumps
  has no state in which it sticks. The part does what its formula says; the hint could say so.
- `signals::every_block...` takes 22 s, over the user's 20: its run went from 4 to 11 ms for one sample of 10 ms. Periods of
  0.5 and 2 ms would share an instant sooner. The test late in a run takes 6 s and repeats nothing.

## Not judged

The whole gate, the browser journeys and the hints by eye (read in the code that draws them); the operating point on the sheet that came with
main; what verification 1 left.

# Delivery 3 (the logic library): verification 3

Verdict: **PASS**. J1 to J6 are closed, and logic, signals, measurements and readings live together on one sheet. No wrong value, no
silent failure and no regression was found in what was judged.

Judged: `6148b98`, joined with the measurements, the signal blocks and the fast tests, on J1 to J6 and one mixed sheet.

| # | Verdict | Seen |
| --- | --- | --- |
| J1 | PASS | `0xDEADBEEF` on the sheet, "3735928559 (0xDEADBEEF)" in the operating point's table, in Properties and in a transient's table; 8 bits "42 (0x2A)", 4 bits "9", one bit "0" and "1" with no unit; a signal "3.91" with no unit; an electrical net "1.96 V" |
| J2 | PASS | On wires four steps long the value lies on the other side of the wire from its width, and no value or width covers another text |
| J3 | PASS | Demultiplexer and decoder onto themselves, splitter with joiner, demultiplexer with multiplexer: every part named, with the advice |
| J4 | PASS | The words on edges are in Properties of the edge detector and the monostable; those of the pulse and the bit pattern were read in the palette's data |
| J5 | PASS | "`counts_to` is 20: with 4 bits it goes up to 15", also for `0x10`, the start value, the bus constant (`0x100` at 8 bits, one past the top at 32) and the seed; the largest that fits is taken |
| J6 | PASS | Loaded with 12 over 9: `carry` is high until the edge that gives 0; low when not enabled; down it is high only at 0 |

**The mixed sheet:** a counter of 4 bits, a bus, a splitter, four logic outputs into a ladder of weighted resistors as the
digital-to-analog converter (a part of its own comes in a later delivery), a first-order lag of gain 2 and a saturation, with a bus of
32 bits beside them. Over 18 edges the count is exact, and the ladder, the lag and the saturation are within 0.2 mV of their formulas.
The operating point from code 9 gives 1.957 V, 3.913 and 3. Measured in the results: greatest count 15, least 0, ladder 3.261 V, lag
6.522, as worked out. Saved and opened again, the file is the same, with no problem listed, and the results are there.

## Light, none in the way

- The measurement `maximum` of a bus of 32 bits says "3.736 G", as the cursor does: to go with the logic tracks.
- On a wire too short for it, `0xDEADBEEF` is not written on the sheet; the table and Properties have it.
- A seed of 0 or a length of 40 is still told by the simulator's `E0317` only when run (seed 0 seen in verification 1).

Tests: the touched core tests (24, in 24 s together), `buses` in the browser (2), `operating` and `results` of the model (52) pass.
Not checked: the whole gate, the other browser files, the native window, large sheets.

# Delivery 7 (tables): verification 1

Verdict: **FAIL**. The parts give the right numbers; what fails is how numbers get into them. Several ways of typing, pasting or
reading a table change its numbers and say nothing.

Judged: `1c5d1cb`, on sheets, files and grids of the verifier's own.

## Findings

| # | Weight | Smallest case | Expected | Found |
| --- | --- | --- | --- | --- |
| T1 | grave, silent | Type `1,5` in a cell; or paste the single cell `2,5` | 1.5 and 2.5, or a fault at the cell | Typed: **15**. Pasted: 2 there and **5 over the next cell** |
| T2 | grave, silent | A file whose first row does not read: `0;n/a`, `O,1`, or `0,1` saved again as "CSV UTF-8" (a byte order mark before it) | A fault with line 1, or the row | The row is taken for a header and **dropped**. A run read 5 where 3 is due |
| T3 | medium, silent | Paste cells with an empty one: `1, (empty), 3` into a matrix; a row whose first cell is empty; a row whose last is | An empty cell, 0 or a fault, in its place | The others move left: `1 3 0`; the value becomes the time; the last keeps the number that was in the grid |
| T4 | medium, silent | Paste a truth table of three inputs (8 rows of 4) into a table of two | Refused, or three inputs | The inputs are taken for outputs: `0001`. The same with two inputs into three, and with two output columns |
| T5 | medium, silent | Paste `time [ms]` above the numbers | Milliseconds, as the same text in a file | The header is dropped and the times are seconds |
| T6 | medium, silent | From table, Smooth, `0 0, 1m 1, 1.001m -1, 3m 0`: the jump that the help advises | Near the points, or told | The output goes from **-297 to 149**, and the curve beside the grid is the same straight lines for Linear, Hold and Smooth |
| T7 | medium | A ROM of 1 data bit, or of 1 address bit (both offered) | Runs, or refused where it is set | "Terminals of kinds that do not fit are joined" |
| T8 | small, silent | A ROM file of address and word, `0,0A` and `1,1F` | Two words, or refused | Four words: 0, 10, 1, 31 |
| T9 | small | A file whose rows are not sorted, or has one row | The file and the line (criterion 38) | "`points`: row 2 is at 0, below row 1": neither file nor line |
| T10 | small | Four states, `0 1 0; 2 0 0; 3 3 1; 0 2 0` | A diagram that can be read | The arrows are right, but the levels of two arrows are written over one another in the middle; 20 states cover each other |

- **T1, decimal commas as a whole.** A block of a spreadsheet in Portuguese (`0`, `0,5`) gives rows of three numbers. No cell is marked; only the
  footer says that the text "is not a value". A file says "3 numbers, and a row has two", which does not name the comma, and a file of one
  column (`0,5`, `1,5`) is taken as 0, 5, 1, 5. With tabs or semicolons between the cells a comma can only be decimal.
- **T6.** The slope at a point is the plain mean of the lines on both sides, however unlike their lengths. On points evenly set
  the curve stays within 2 % of the range. A table of a diode has the same harm: its Smooth current is not the table's between
  two points, with 1 V and 1 kohm resting at 0.698 V where straight lines give 0.545.
- **Don't-cares** (`X`, `-`) in a pasted truth table are not read and not named: the rows they cover are marked "no output", and when
  the table has every row beside them, a contradiction goes unseen. The design does not promise them; a word is due.

## What holds

| What | Seen |
| --- | --- |
| Lookup, one input | 160 inputs from -3 to 7 over five points at uneven steps, the three ways between and Hold and Extend: exact, as is the slope in AC; 10 000 points within 2e-9 |
| Lookup, two inputs | 3 by 4 values, both inputs in turn, inside, at the points and beyond: exact, and the AC slope |
| Nonlinear resistor | The same table exact, and its slope; ten loads on a steep diode and on one that falls, to 1e-6 where the lines cross; none failed to converge |
| From table | Linear, Hold, Smooth against their formulas, held and repeated over three periods, a jump of 1 ns, a first time above 0; 10 000 points within 2e-9 |
| State space | Orders 1, 2, 2 with zeros, 3, 3 coupled and an unstable one: step and initial state within 9e-5 of the peak against the matrix exponential; operating point, DC sweep; AC against the transfer function within 1e-7 |
| ROM | 27 words of 32 bits at every address, 0 past the last; 65 536 words in 15 s |
| Truth table | Five inputs, all 32 rows; missing, contradicting, too many and too few refused by row |
| State machine | A random one of 20 states over 59 edges with resets, against a model; an input and a reset that change with the edge; a final state; bad next states and outputs refused |
| Stop | The input outside fails an operating point, a DC sweep and a transient, not before it is outside |
| Refusals | Equal and unsorted inputs, one point, `nan`, `inf`, three numbers, tables that do not match in size |
| Files | ms, mV, both signs for micro, a unit that does not fit; gone; changed (the old result is stale and the next run takes the new); UTF-16 and Latin-1 refused by name; moved with the project; no path leaves `tables/` |

## Light

- After the fault of a table a second line says "`points` is required", though it is there.
- A state space with an integrator, resting (the default): "Often a missing ground or a loop of voltage sources". The help says why; the
  fault should.
- "The input lies outside the table" does not say when.
- With 5000 rows each edit takes about 1 s and a click on the part 1.7 s. From table with 10 000 points takes 28 s to run, nearly all in 39 000
  steps; 1000 points take 3 s with the compiling.
- `t/ms` and `time ms` in a header are not read as units and nothing says so; the grid shows the numbers.
- `take_table_file` with an empty folder writes `tables/` where the program stands; no way there was found in the window.

## Tests

`tables` (3) in 6 s, `titles`, `catalog_files`, `grids` (6) and the browser journey (1 s) pass; none repeats another and none is slow. T1, T3,
T4 and T5 are lines of `grids.test.ts`; T2, T8 and T9 lines of the test of files; T7 a second ROM on the sheet that exists.

Not checked: the whole gate, the native window, a waveform's points from a file, noise.

# Delivery 7 (tables): verification 2

Verdict: **FAIL**. T2 to T7, T9 and T10 are closed; T1 in part (U1), T8 in part (U6). Two things stop it: the reader still takes a decimal comma for two numbers without
a word in three common cases (U1), and what is typed in a cell is no longer in the save that follows it (U2), which is also what
"hung" the browser test.

Judged: `a8424ec`, only T1 to T10 and what they touch, by pastes and files of the verifier's own.

## Findings

| # | Weight | Smallest case | Expected | Found |
| --- | --- | --- | --- | --- |
| U1a | grave, silent | Copy one column `0,5`, `1,5`, `2,5` and paste it over the times of a table of points; the same text as a file | 0.5, 1.5, 2.5, or refused, as the Value column and B of a state space do | The points `0 5, 1 5, 2 5`: the values are overwritten too. No mark, "No problems" |
| U1b | grave, silent | The same column of two into A of a state space; the same as a file | As above | The matrix `0 5; 1 5`, no cell marked |
| U1c | grave, silent | Type `1.234,56`, or `1,234.56`, in a time | 1234.56, or refused at the cell | The time is 1.234 and the **value beside it 56**; or 1 and 234.56. No mark, "No problems" |
| U2 | grave, regression | Type 42 in a cell and press Ctrl+S | 42 in the file, as for every other field | Left out **10 times of 10**. With Enter first, 9 of 20. The dot of the tab stays, nothing else is said |
| U3 | medium, silent | Paste from English Excel, by tabs, `0.5`, `1,234` / `1.5`, `2,345` | 1234 and 2345, or refused: the points beside them say that the comma is no decimal one | 1.234 and 2.345. The mirror, `0,5` beside `1.234`, gives 1.234 too |
| U4 | medium, silent | Paste, or take a file with, a row that begins with an error of the spreadsheet: `0 1`, `#N/A 2`, `2 3`; also `#DIV/0!`, `###` | The cell marked, as `#DIV/0!` in a second column is | The row is taken for a comment and dropped |
| U5 | small, silent | Type `1,5 2,5` in a cell and click on another part | The refusal is read somewhere | The text is gone and nothing is said: the message was under a grid no longer shown |
| U6 | small | A ROM file of lines with commas, `address,data`, `0,10`, `1,31` | Two words: the program's own advice is "name the columns `address,word`" | Refused, "`0,10` may be one number or two". Tabs, semicolons and blanks work |

- **U1, the question of the matrix.** Yes, it can. Commas alone set cells apart when the table has room for two, and nothing tells
  `0,5` the pair from `0,5` the number. The rule for blanks ("may be one number or two") is the one that is safe. Where every line has exactly one
  comma and no point, refusing costs a true file of whole-number pairs one word; a header, or a point in any line, settles it.
  For U1c, one typed text with both a comma and a point, and no blank, is never two cells.
- **U2, the save.** The key takes the focus from the field so that what was typed is saved too, as its comment says. The cell now asks the core to
  read the text first, so the save leaves with the old drawing and the edit lands after it. The save has to wait for the reads under way.
- **U2 is the hang of the test.** `Bench.saved` waits for the dot to go. When the edit lands after the save, it never does: seen 3 times in 25
  with Enter and then a save. Taking the repeated save out of the test hid this.
- **Saves pressed quickly do not hang.** Twelve rounds of an edit of 3000 rows and 16 presses, 300 presses in one instant, 60 at every 7 ms, 40 saves
  one after another: every request answered, no save left waiting, the longest 0.8 s, and the file held the last drawing each time.

## What holds

| What | Seen |
| --- | --- |
| Reader | Tabs or `;` with decimal commas, `1,5E-03`, `1e-3`, `1k`, `1m`, CRLF, trailing blank line, byte order mark, one row, blanks around, titles above, `[ms]` in the title: right. `1.234,56` and `1,234.56` by tabs, `2,5 ms` by tabs, `50%`, dates, `nan`, an empty cell: stay in their cell, to be marked. Quotes, `1 234,56`, `2,5 ms` typed, an empty column at the side: refused |
| Truth table | Three inputs into two, `X` as an input: refused by row |
| Smooth | Two tables of five points at uneven steps and one of two points: 160 inputs each against the monotone cubic, exact, and the slope in AC. Repeats and a jump of 2 in 1 us: stays from -1 to 1 |
| ROM | 1 bit of address, 1 of data, both, 32 bits, 16 bits of address; the bit drives a gate |
| Files | Faults name the file and the line, also of rows not sorted and of one row |
| Diagram | 4 states read well; 20 scroll with nothing over another; 150 drawn in about 1 s |
| Long tables | 5000 rows: an edit in 3 to 11 ms, the last row too, a click 0.13 s |
| Order of edits | Two cells typed one after the other, a click on another part or on the sheet, a part deleted while the core reads (0.4 s added): each lands on its own part. Undo and redo of a paste of 5000 rows are one step |

## Light

- With one bad cell in row 3001 of 5000 nothing under the grid says which row, and the footer shows the whole table before the fault.
- Typed `,5` in a time marks the time as empty and puts 5 in the value.
- Undo pressed before the core has read the cell undoes the edit before it, and the cell then lands.

## Tests

`tables`, `titles`, `catalog_files` and `generator` (21) in 23 s together, `grids` (6) in 1 s, the browser journey in 5 s: all pass, none repeats another.
U1, U3, U4 and U6 are lines of the reader's test; U2 is a Ctrl+S with a cell still open, in the browser journey.

Not checked: the whole gate, the native window, the clipboard of a real LibreOffice or Excel (the texts were written as they copy them).

# Delivery 7 (tables): verification 3

Judged at 2ce5d6a, only U1 to U6 and what they touch. **Verdict: FAIL.** U1 to U6 are closed as they were written; the
new way of holding an entry puts a number in the wrong row after an undo (V1), and what was asked to be told beside the
grid is not there (V2).

| # | Result | Seen |
|---|---|---|
| U1 | PASS | One column `0,5`, `1,5`, `2,5` is asked, over points and over A of a state space, pasted; the matrix from a file too. Typed `0,5`, `1.234,56`, `1,234.56`, `1,234,567.8`, `1,5E-03` are one number; `1,234` is asked |
| U2 | PASS | A cell still open is in the file after Ctrl+S, F5 and the Run button; closing the tab asks, and "Save and close" writes it |
| U3 | PASS | `0.5` by tabs with `1,234` gives 1234; `0,5` with `1.234` gives 1234 |
| U4 | PASS | `#N/A`, `#N/D`, `#VALOR!`, `###` at the head of a row are refused at their line and column |
| U5 | PASS | The text stays in its cell, marked, after a click elsewhere |
| U6 | PASS | `address,data` and `address,word` with commas both read as words |

## Findings

- **V1 (medium, silent, new). A choice made after an undo lands in another row.** Points `0 10, 1m 20, 2m 30`; drop row 1;
  type `1,234` over the 20, now in row 1; undo, which brings the first row back; choose 1234. Expected: 20 becomes 1234,
  or the question is withdrawn. Found: `0 1234, 1m 20, 2m 30`: the 10 is gone and saved so. Dropping or adding a row
  forgets what is held; an undo and a redo must too.
- **V2 (not met). A points file of rows `0,5`** is taken as a time and a value, as accepted, but nothing beside the grid
  says so: under the name of the file there are only the rows. Expected: "read as two columns, comma between".
- **V3 (medium). A refused text, saved and run.** The cell shows `1,5 2,5`, marked, over a 66. Save writes 66, the dot goes,
  the footer says "No problems", and a run goes with 66 and says nothing. Closing the tab then asks nothing and the text is
  lost. The same while a question is open. Expected: a line in the list of problems for as long as something is held.
- **V4 (small). What is held passes to another part.** Delete a B1 with a refused cell and place a new table, which is B1
  too: its row 1 shows the old text, marked.
- **V5 (small, silent; for the user to decide). A point of thousands alone is not asked.** Portuguese Excel copies 1234 with
  its mark as `1.234`; by tabs, `0`, `1.234` gives 1.234, the mirror of `1,234`, which is asked. The reader's own comment
  states it, but `tasks.md` says that every such reading is kept. Either amend that line, or ask when every number with a
  point has three digits after it.
- Light: an entry of three readings says "may be read in two ways"; a cell of `1,5` beside `2.5` says that `1,5` is no value,
  though it is the mix that is wrong; an undo under a refused cell changes the number that the text covers, unseen.

## What holds

- **As copied**, tabs and CRLF, Portuguese: `0,5` `1,5`; `1.234,50`; titles `Tempo [ms];Valor [V]`; an empty cell; one row;
  whole numbers mixed with decimals. English: `1,234.50`, `0.5` beside `1,234`. By blanks, `1,5 2,5` is two numbers over
  points and is asked over a matrix. A list by tabs or by lines, right, or asked where a comma may part it.
- **Refused by name**: `1 234,56`, with a plain or a hard blank, `R$ 1,50`, `50%`, `+1,5`, a typographic minus, `0,5,1`.
- **The choice in a file's param** (`:comma`): with the file changed to `1,234` / `2,345` it goes on as chosen (1.234) and
  says that the file changed; changed to `0;5`, `0.5`, `1,2,3` or `0,7,1`, "no longer reads as was chosen: choose it again".
- **Undo after a choice** gives back the table as it was, in a paste and in a file, in one step.

## Tests

`tables` (4) and two others, 16.3 s together; the browser journey 4.8 s: all pass, none over 20 s, none repeats another. V1 is
one step more in the browser journey; V2 one line in it.

Not checked: the whole gate, the clipboard of a real LibreOffice or Excel (written as they copy), the native window.

## Repairs of V1 to V5, by the verifier

Written by who found them, so nobody else has judged them yet.

- **V1, V4**: what a cell holds unread is part of its tab, under the identity of the part; an undo or a redo, a row dropped
  or added and the end of the part or of its row let it go. An undo waits for what is still being read.
- **V2**: the core says how it read a file and a paste, and the grid shows it: `Read as 2 columns, comma between.`
- **V3**: each entry not taken is in the list of problems by part, table and row; the drawing counts as unsaved, a run and a
  check end before they begin, "Save and close" keeps the tab, and the entry can be let go ("Forget").
- **V5**: a point is the decimal mark and is never asked; `tasks.md` and the help of the parts say so. Decimal commas beside
  it still make it one of thousands (`1.234,56`, and `1.234` beside `0,5`).
- `operating.test.ts` on 200 parts: on `main` and here, run side by side four times, 50 to 65 ms and 46 to 67 ms a layout, so
  not slower. It counts the looks now: twice the parts, under three times the work.
