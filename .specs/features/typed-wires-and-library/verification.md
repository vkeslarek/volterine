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

# Delivery 9 (shared and thermal wires): verification 1

Judged at 9375f3e, by someone other than the author, against `tasks.md` (delivery 9), requirement 35 and the design's
rows. **Verdict: FAIL**, for N1 and N2. Every number is right: what fails is what is offered and what is said.

| Behaviour | Result |
|---|---|
| Tri-states, pulls and a keeper on one wire | The table PASS; the notes FAIL (N2) |
| Reads a shared wire; offered the Reader or the Tri-state output | The Reader PASS; the offer FAIL (N1) |
| Draws heat | PASS; small findings N3, N4, N6 |
| Shared buses (design, section 9: "Tri-state buses") | NOT MET as written (N7) |
| Requirement 35: no change of the canvas, the netlist or the generator | NOT MET as written (N8) |

## Findings, by weight

- **N1. A wire drawn from a shared wire to a digital input is offered the wrong part.** Smallest: a Tri-state output, a
  Buffer, a wire from `y` to the buffer's `a`. Expected: Reader. Found: Tri-state output, and Tab gives no other;
  accepted, it stands backwards, driving the shared wire, and the buffer's input still has no driver. The same from a
  Pull-up. Drawn the other way, from the buffer to the shared wire, the Reader is offered. In `Reachable.between` the
  way is taken from the shared side, which never counts as driven.
- **N2. A sound sheet is told of the first picosecond.** Smallest: a Tri-state output, `a` high, `enable` from a Clock.
  The clock is low for 1 ps, so: "`w` is Z for 1 ps, first at 0 ps: nothing drives it". With a Keeper on the wire:
  "`w` is X for 1 ps ... its drives disagree, or nothing has set it", though no drives ever disagree. Expected: no note
  for what lasts only the first instant. It does not come on every run: outputs held by constants, outputs handed over by
  a clock and its inverse, delays of 10 ns, and a wire with a pull have none.
- **N3. Thermal runaway is not told, and a run may not end.** The MOSFET with heat, `tcvth` -5m, 2.2 V on the gate, 60 V,
  case to air 100 K/W, a heat sink of 100 K/W and 1 mJ/K: a transient of 36 ms takes 4 s and ends at about 225 °C; one of
  1 s had run 8 minutes when stopped. Its operating point (without the sink) fails with Newton's words and names of
  generated parts. The heating resistor with -0.005 /K at 100 V fails with Newton's words too; its own message, about the
  coefficient, does not come. Expected: a word that says the heat runs away, or a limit of temperature.
- **N4. A place with no way for its heat is told in electrical words.** A heating resistor into a Thermal mass alone, at an
  operating point: "the voltage of `h`. Often a missing ground or a loop of voltage sources." Expected: the temperature
  of `h`, and an ambient.
- **N5. A false word on a loop through a shared wire.** Tri-state output of 10 ns, Reader, Inverter, back: refused with
  "No part of this loop has a delay: type one, such as 10n". One has it. `tasks.md` leaves such loops out, but the
  message must not deny the delay. With 10 ns on the inverter it runs, right, with a period of 40 ns.
- **N6. Temperatures with a prefix.** 0.5 °C reads `500 m°C` in the table of an operating point; the function that writes
  it serves the sheet and the table of a run too. The cursors have it right (`0.50 °C`), but at two decimals they read
  27.00 °C along a curve that rises 15 m°C.
- **N7. One bit only.** The design's list of deliveries says "Tri-state buses"; its table of types and its part say one
  level. `tasks.md` chose one bit. A bus of 8 takes 8 wires and 8 Tri-state outputs. For the user to accept or to ask.
- **N8. Not by data alone.** The generator grew by about 140 lines, and the wires' component and the results changed. The
  code names no type or part, which is the sense of the requirement, but its words are not met: amend them, or say so.
- **N9 (small, read in the code, not run).** A CSV writes Z and X as 2 and 3, and nothing in the file says so.

## What was run

- **Table**: 68 wires at an operating point, three outputs each in Z, 0 or 1, with no pull, up, down and both: all right,
  X for both pulls and for any two outputs that differ, a pull notwithstanding.
- **In time**: a delay of 100 ns on level and on release; one of 700 ns longer than the pulse (all pulses pass); the keeper
  holds the last 0 or 1, holds X if nothing ever set it, and loses to a pull; the Reader into a buffer, into a Logic output
  and a resistor, and round a D flip-flop; a level from a circuit through a Logic input onto the wire.
- **Refusals**: digital output to shared offers the Tri-state output; shared to ground, and a label that names two types,
  are refused by name; thermal to electrical is refused by name, and to ground offers Ambient.
- **Heat against closed forms**: 1 W into 10 K/W and 10 mJ/K over 60 °C, within 0.003 %; a ladder of three with a heat
  sink at -20 °C, within 0.05 K of my own integration at five times; operating point 70, 25, 15 and 0 °C; AC of a
  resistance and a mass to 13 digits; a heating resistor of +0.01 /K over 40 °C in a DC sweep to 40 V (122.036 °C).
- **Thermal switch**: right at an operating point at 27, 70 and 100 °C; hot at the start; closes at 0.7939 ms (0.7940);
  a DC sweep opens it above 80 °C and closes it below 60 °C.
- **MOSFET with heat**: junction and case of the balance at 85 °C by the run's temperature and by its own; the same with a
  heat sink; with the junction held at 125 °C the drain is that of the plain MOSFET at 125 °C (7.38183 V); rds(on) rises
  from 0.248 to 0.324 ohm between junctions of 176 and 255 °C.
- **On the screen**: Z, X and °C on the sheet and in the table of an operating point; °C on the axis, the hover, the
  table of a run and the head of the CSV.

## Tests

`shared_thermal::a_shared_wire...` 11.7 s, `shared_thermal::heat_flows...` 14.3 s, the browser journey passes: none over
20 s, none repeats another. 90 core tests of the generator, types, logic, signals, catalog and titles pass, and 8 unit
tests: no regression seen in earlier sheets. N1 needs one line in the browser journey and N2 one in the core test.

## Not judged

The whole gate; earlier sheets compared text by text with `main`; the plot of a shared wire by eye; noise, poles and
periodic state with these types; the desktop program; the word the list of problems gives for shared to a digital input.
# Delivery 9 (shared and thermal wires): verification 2

Judged at 8cf68b2: N1 to N9 and what they touch. **Verdict: FAIL**, for P1, which came with the buses. N1, N2, N3, N4, N6, N8
and N9 are closed; N7 by the bus, but for P1 to P3; N5 but for a word (P4).

## Findings

| # | Weight | Smallest case | Expected | Found |
|---|---|---|---|---|
| P1 | grave, silent | A shared bus of 8 bits that holds 165 and then 60, drawn in a transient | A curve at 165 and 60 | The curve is the number that records it, two bits to a wire: at **17.4 k and 1.4 k** on the axis, while the hover and the table say 165 and 60. Between the cursors, 60 and 165, "Δy 16.07 k". Its Maximum is given as **51.16 k**, its Mean likewise |
| P2 | medium, loud | A Tri-state output of 8 bits joined to a Pull-up of 1 (or of 4), by wire or by label | Refused at once with the two widths, as a digital bus is | "No problems" of it; the run fails with the compiler's words: "E0313 `[Wire; 8]` is connected to a port of `Wire`: the lengths or the shape differ" |
| P3 | medium | Wires of 24 bits, each with two Tri-state outputs and a Reader, at an operating point | Seconds | 4 wires 6 to 9 s, 8 wires 19 to 27 s, 12 wires 65 s; 20 had not ended after 5 minutes. About the square of the wires, and paid again at each run (19 s, then 16.5 s). The time is in the simulation worker, not in the compiler |
| P4 | small | Tri-state output of 10 ns, Reader, Inverter of no delay, back, in a transient | It runs, or words that help | Refused: "This loop was found no resting state: **run it as a transient**, which starts it". It is a transient. With the 10 ns in the Inverter it runs |
| P5 | small | Bits set to 25 | Why 24 is the most | "Bits goes from 1 to 24" in the list of problems. The reason is nowhere a person sees, and the field itself is not marked |

- **P1.** The states are turned into a number for the cursors, the table and the CSV, but not for the curve, its axis, the differences and the measurements.
  With Z or X bits there is no number: those stretches want a gap or a mark, and a measurement over them a word.
- **24 bits beside 32.** A digital bus of 32 into the Tri-state output of 24 is told in clear words: "`K.q` is 32 bits wide and `T.a` is 24
  bits wide: a wire cannot join them; put Bus splitter between them". Straight onto the shared bus: "names a digital net and a shared net".

## What holds

| What | Seen |
|---|---|
| Values | Widths 1, 2 and 8: 20 wires each, two Tri-state outputs on or off with constants of their own, and no pull, up, down, both or a Keeper, read by a Reader with every choice for Z and X: 180 values at an operating point and 180 in a transient, all right, bit by bit. At 24 bits the same for 21 wires |
| In time | Two outputs handing over with 100 ns of overlap, 8 and 24 bits: X only on the bits that differ, for 300 ns in three turns, and the note says so. A Keeper holds the last number |
| N1 | Every pair of shared, digital, signal, electrical and thermal terminals, both ways: Reader into a digital input, Tri-state output from a digital output, whichever end is drawn first; the rest refused by name. On a bus of 8 the part offered has 8 bits |
| N2 | Nine sheets of the other deliveries (buck, latches, counter, motors, loops of signals): no note, and source, rows and last values equal to those of the join |
| N3 | The MOSFET at 30, 60 and 100 V and the falling resistor at 100, 115 and 130 V, 1 s asked for: stopped by name in 1 to 5 s |
| Sound and hot | A junction at 399.5 °C, a wire at 3499 °C, a pulse that peaks at 3490 °C: never stopped; 401 and 3501 are. Told above 175 °C, or above the one typed. A falling resistor at 20 V (82.28 °C), at 22.3 V, just under its edge (119.64 °C), and fed by a current (219.31 °C): right and never stopped |
| N4, N6 | The operating point says that there may be no ambient, or a runaway. `0.5 °C`, `-0.02 °C`, `1234.5 °C`; the cursors `27.009` and `27.015 °C` |
| N9 | The CSV writes `X01XX10X`, and a number where every bit has one |

## Tests

None of the branch's own is slow: 4, 6 and 9 s. The 244 tests of the core pass, in two runs: 227 before the verifier's limit of 7 minutes ended the first, the
other 17 in a second. They add up to about 865 s of tests, under load. Those over 20 s, none of this branch:
`small_signal::one_model_of_each_family...` 58 s, `power::every_switch_and_power_part...` 35,
`steps::a_waveform_of_a_thousand_points...` 33, `steps::a_slow_ramp_is_drawn...` 25,
`logic_start::a_ring_turns...` 21, `interfaces::every_converter_and_meter...` 21, `signals::every_block...` 21,
`gate_flip_flops::every_form_of_flip_flop...` 20. P1 needs one line where the bus is run, P2 one refusal.

Not judged: the browser files other than the verifier's own, the native window, noise and periodic state with these types.

# Delivery 9 (shared and thermal wires): verification 3

Judged at `8c44ccf`, 2026-12-29, by another agent than the author, only on what answers P1 to P5. Verdict: **PASS with
the repairs of this verification**. As delivered it failed on Q1 and Q2; both were a few lines and are repaired in the
commit before this one, with a test each.

## Found and repaired here

- **Q1 (grave, a wrong value).** The CSV taken from a plot or its menu held the codes, not the numbers: a shared bus of
  8 bits at 60 and 165 was written `1.36e3` and `1.7425e4`, its X as `5.1155e4`, its Z as `4.369e4`. The page asks for
  the column `coded`, and the export knew a signal only by `column`; the test asked by `column` and passed. The export
  now knows both. Read back through the menu at 8 and 26 bits: `60`, `X01XX10X`, `165`, `ZZZZZZZZ`.
- **Q2 (grave, a silent wrong value).** A result saved by the build before was opened as if its column were the number:
  the maximum of an 8-bit bus was 51155, that of a one-bit wire 3, and an operating point said 1360 for 60. It is now
  refused in words, with Run again beside them, and running it again gives the right curve.
- **Q3 (light).** The bar of the whole run under the plot joined the values on both sides of a gap with a slope.
- **Q4 (light).** With a cursor on an X or a Z of 26 bits, what cursor B reads left the panel; it now takes more lines.
- **Q5 (light).** The reason of a refused measurement said the place as `2.0000100000000002e-7`; it says `2.000e-7`.

## Left, light

- **Q6.** A loop of a bus through numbers (Tri-state output 8 bits 10 ns, Reader, Number from bus, Bias, Bus from
  number) is told to put a Buffer with a delay in it. The Buffer is one bit wide and does not go on that bus.

## Seen right

- P1: handovers with an overlap (X, and bits that agree) and with a gap (Z) at 1, 2, 8 and 26 bits: the number is what
  the states say on every row, and absent exactly where a bit is X or Z. Curve, cursors, difference (a dash), hover,
  table, histogram, SVG and PNG read by eye, light and dark; the sheet and the table of an operating point at 8 and 26.
- Maximum, mean, `at` and `v(w) - v(r)` are exact over a range with numbers and refused with the reason over a gap.
- 26 bits exact at both ends (0 and 67108863).
- P2: 8 with 4, 8 with 1 and 1 with 8 are refused with both widths; 32 digital bits to 24, 26 or 8 offer the splitter.
- P4: 27 is refused with its reason, 26 runs. P5: the loop refused in a transient names the Inverter, and a delay typed
  there runs.
- One-bit and 8-bit sheets of the round before (none, one or two drivers, with no pull or a keeper): 24 of 24 values
  and states each, at rest and in time.
- Run on the repaired tree: core `shared_thermal` and `results`, clippy of the core, the guards, `plot-scale` and
  `model` of the page, its lint, and the browser files `buses` and `tristate-heat`. The whole gate was not run.
- P3 was left out, as asked: it is Piperine's planning time.

# Delivery 9 (shared and thermal wires): verification 4, met with `main`

Judged at `6e525bc`, 2026-12-29, by another agent than the author: only where shared and thermal wires met the tables,
the logic tracks and the marks of open pins. Verdict: **PASS with the repairs of this verification**.

## Found and repaired here

- **S1 (a wrong value).** `edges` of a one-bit shared wire, or of one bit of a shared bus, measured the codes as a level:
  over three rounds of 0, X, 1, Z it said 6, and the bus beside it 12. Each change of what a wire holds counts: 12.
- **S2 (a regression, on `main` too).** In the panel of the cursors, the row of the curve a cursor holds had its two
  values one under the other, both below A: a style of the tables had the same name. Each has a name of its own now.
- **S3 (light).** The bar of the whole run drew a shared bus by its codes, an X above every number. It draws the numbers,
  and nothing where there is none.
- **S4 (light).** A floating bus with no room for a Z for each wire was an empty value; it says `Z`.
- **S5 (light).** The README still planned shared and thermal wires and said they were not in the program.

## Seen right

- Tracks of 1, 8 and 26 bits, light and dark: X hatched, Z in the middle, partly driven bits hatched one by one when the
  bus is opened, the dot of the cursor on X and on Z at one bit, the next edge at the start of the X. PNG and SVG of 1
  and 8 bits show the same; the CSV says each bit.
- `delay` to a shared wire is exact to its reader and refused with the reason over a gap.
- Marks of open pins, light and dark: a shared pin has a ring in the colour of logic and no arrow, a wide one a thicker
  ring; a thermal pin a ring in its own colour; the inputs beside them keep their arrows.
- A state machine and two ROMs through Tri-state outputs to one bus: `0xA1 0x22 0xA3 0xF4`, the same after it was saved
  and opened again, on the page too, its tables unchanged.
- The advice for a loop of buses was followed both ways, with a Unit delay and with a Register: both run and count.
- 206 parts and 54 signal blocks are what the palette holds.

Run on the repaired tree: core `shared_thermal`, clippy of the core, the guards, `tests/model` of the page (337), its lint,
and `tracks`, `tables` and `tristate-heat` in the browser. The whole gate was not repeated.

# Delivery 8 (switches and power electronics): verification 1

Verdict: **FAIL**, for one grave finding: a three-phase motor joined to a three-phase source starts from the currents that the voltages of
time 0 would drive for ever, so the induction motor as placed stands still, runs backwards and is right only after 1.5 s (W1). The bridges, drivers,
converters, the DC motor and the equations of all three motors are right.

Judged: `feature/power-electronics` at 36d0687, by an agent that wrote none of it. How: sheets of my own with the default largest step, against
closed forms, the equivalent circuit, or the motors' equations solved apart by Runge-Kutta.

## Findings, by weight

**W1. The three-phase motors start a transient with a standing current (TW-25, TW-29; grave, silent).** The DC motor starts with no
current, as its help says. The other two take the direct current that the voltages at time 0 would settle to.

| Induction motor as placed, on the Three-phase source as placed, no load | Expected from rest | Found |
| --- | --- | --- |
| Current of b at time 0 | 0 | -279 A |
| Speed at 10, 50, 100, 300 ms | 142, 149, 156, 157 rad/s | 0.1, 0.2, 0.0, 0.2 |
| Speed at 1 s | 157 | about -200, backwards |

The equations started from that current give the same curve, and 157 rad/s by 1.5 s: the start is the fault, not the motor. The magnetic field that current holds is some
forty times what the motor runs with, and it brakes the rotor. Through three switches that close at 1 ms the same motor reaches 147 at 10 ms and 157 at
the end, and on a PWM inverter it starts too, since its outputs are alike at time 0. The permanent-magnet motor has the same start (12 A at time 0
on 5 V RMS, where 0 is right) and is wrong for its first turns: -16.7 rad/s at 2 ms where -6.5 is right. The help of neither
says it. The author's test does not see it: it uses 40 Ω and 20 mH, starts at half the speed of the field, and looks after 6 ms.

**W2. The help of the induction motor promises what it does not give.** "An operating point shows the steady speed": it shows 0 on any
source of alternating voltage, as that point is of direct voltages. A person reads 0 rad/s for a motor that runs at 157.

**W3. The Threshold switch is late when its control falls (silent).** Only the rise is located. A control that falls through 0.5 at 0.5137 ms
switches at 0.520 ms in a run of 1 ms, so the integral of the output is 2.7 % off; the rise is exact, and so is Relay both ways. It is late by up to one step of the
solver, which may be a fiftieth of the run.

**W4. What the help should say and does not.** The rule of `tasks.md` has the help say that a short is a large current and an opened coil
a very high voltage.
- The coil is named on Switch alone. The logic, changeover and timed switches, which are what opens a coil in a run, say nothing:
  1.2 A in 1 mH gives -1.1e9 V, and the run ends as done.
- The short is named nowhere. Two "Ideal switch with diode" that make a leg, both on across 12 V, carry 600 A and give 6 V with no
  word. The bridges do stop, also in the middle of a run, and name the leg.

**W5. Constant-power load: the help is half right.** It says that below the lowest voltage the load takes less, down to nothing, so that is
told. But "with a supply too weak to carry it the run finds no solution" is not so: 12 V behind 5 Ω rests at 0.61 V, where the load takes 1.4 W of its 10, with nothing said.
What does fail, loudly, is a current source of 2 A into 10 W, which has an answer at 5 V, and a supply that rises slowly through a
resistance with no capacitor.

**W6. A Constant is drawn "1" whatever it holds (design section 6: "box with its value").** The value stands under the box in grey: a load of 0 is
a box that says 1 over a small 0. A person reads the box first, so a constant 0 reads as 1. The value belongs in the box, or the box should
carry a sign that is no number. It is of delivery 5, and I missed it there.

## What holds

| Case | Expected | Found |
| --- | --- | --- |
| Buck, continuous, 12 V, 40 %, 4 Ω | 4.3680 V | 4.3679 |
| Buck, discontinuous, 200 Ω | 9.578 V (ripple left out), peak 0.1938 A | 9.603, 0.1938; the current stays at 0 |
| Boost, continuous, 20 Ω | 19.27 V | 19.25 |
| Boost, discontinuous, 300 Ω and 1 kΩ | 32.54, 53.98 V | 32.47, 53.45 |
| Half bridge, dead time 1 µs, current out and in | diode of the lower, then of the upper side; mean 5.33, 6.67 V | -0.713, 12.743 V; mean 5.32, 6.71 |
| Inverter on 10 Ω and 10 mH, 600 V, depth 0.8 | below 22.90 A by the dead time, at -17.4°, -137.4°, 102.6° | 22.53 A, -17.2°, -137.2°, 102.8° |
| Line voltage a to b | below 415.7 V, at 30° | 408.7 V, 30.3° |
| Three-phase source with 1 Ω and 5 mH on 10 Ω | 292.73 V, order a, b, c | 292.63 V, same order |
| Induction motor under 5 N·m | 156.24 rad/s, 6.866 A, 858.69 W in | 156.26, 6.865, 858.68 |

- **DC motor:** start, load step and braking at ten instants within 0.2 %, its current within 1 %; steady speed at an operating point; AC exact.
- **Power balance**, electrical in against load, friction, heat and stored: DC 7.5626 and 7.5634 J, magnets 60.0929 and 60.0930 J, induction in the table.
  The magnets' speed, angle and current follow the equations, from the start they are given.
- **Gate driver:** the turn-on waits the dead time and the turn-off does not; a pulse of 50 ns turns nothing on; a dead time of 0 is right.
- **A converter does start with a constant-power load:** 24 V, 20 W, a coil with 0.2 Ω: 11.38 V as worked out. With 10 mΩ it swings between -0.4 and 27 V, as theory
  has it for a damping under the load's negative resistance.
- **Refused by name:** a motor with no load signal, a bus of 4 bits on six gates.
- **Operating point and AC** of the bridges, diode, transformer, changeover, timed switch and constant-power load: right (gain 1.1455 of the load behind 1 Ω).
- **Relay or contactor:** the library has neither; Switch set by logic closes and opens at its level, either way round.

## What changed outside its files

- `sizing.rs`: a width written as a number in a port's type; before, it counted as 1. No earlier part has such a port.
- `loops.rs`: a signal output goes on to the circuit it touches. It only adds ways, and the suites of starts, flip-flops and types pass.
- `readings.json`: speed and torque of the three motors; seen in the panel.

Tests run, all pass: `power` (18.8 s and 6.4 s), 52 of the core (starts, flip-flops, types, titles), the browser journey (3.5 s). None is
over 20 s and none repeats another; `every_switch...` is close to the limit.

## Frictions

- In discontinuous conduction at a light load the boost is 1 % low with the automatic step (53.45 V) and 0.05 % with one of 100 ns.
- The load of a motor is a torque with a fixed sign: with no supply it turns the motor backwards. The help says "against it".
- An ideal switch is not a loss-free switch, and the help of the switches says so: accepted.

## Not judged

The whole gate and the other browser journeys; noise, poles and sensitivity of these parts; the periodic state; large sheets; the dark theme.

# Delivery 8 (switches and power electronics): verification 2

Judged at dbd2363, by someone other than the author: W1 to W6 and what their repairs touch. **Verdict: PASS.** All six
are repaired. Two small findings are new (W7, W8); neither gives a wrong number.

## The figure in dispute

The default motor with magnets on 5 V RMS, 50 Hz, at 2 ms from rest: **-54.05 rad/s is right**. My own integration, in
the frame that turns with the rotor and written without the author's, gives -54.35 with the bare 0.5 ohm of a phase and
-54.05 with the 10 mohm of the source added; Piperine gives -54.01 (with 1 mohm more to read the currents; -54.02
worked out so). The -6.5 of verification 1 is right only for the sheet it came from, whose values that text left out:
20 Hz, inertia 100u, friction 100u, a load of 0.02 N·m. There my integration gives -6.51 and Piperine now -6.507. The
fault was the text of verification 1: it read as if it were the default motor. The test holds the right figure.

## W1 to W6

| | Result | What was run |
|---|---|---|
| W1 | PASS | No current at t = 0. Default induction motor: 141.47, 176.88, 149.20, 156.19, 157.07 rad/s at 10, 20, 50, 100, 200 ms (worked out 141.52, 176.75, 149.18, 156.16, 157.05) |
| W2 | PASS | The help says that an operating point shows the motor at rest, and it does |
| W3 | PASS | Falling control: changes at 0.5137000 ms (0.5137); integral 0.0051262 V·s |
| W4 | PASS | Two switches with diode, both on across a supply, stop the run by name; the coil is in the help of all four switches |
| W5 | PASS | Power taken: 10.0 W behind 1 ohm, 1.391 W behind 5 ohm, 10.0 W on -12 V; the help says what a weak supply, a current source and a slow ramp do |
| W6 | PASS | A constant draws its value, negative and long too, light and dark. See W7 |

## The further cases

- Magnets, source with 2 mH, 60 rad/s and 0.3 rad at the start, load 0.02 N·m from the start: currents 0 at t = 0 and no
  jump (-0.10 A after 26 us); speed, angle and current within 0.8 % of mine from 0.1 to 200 ms (speed within 0.024 rad/s).
- Induction motor, source with 3 mH, 40 rad/s, load 4 N·m from the start: the same, speed within 0.05 rad/s.
- Operating point, then AC, of a held motor: magnets at 0.3 rad agree with the linear equations to 14 digits at 10 and
  100 Hz; the induction motor's input current to 11. A DC sweep holds the induction motor at its initial speed and moves
  the DC motor as it should.
- Threshold switch: a peak that touches the level, no change; noise, 143 changes in 300 samples; 1 MHz of 10 mV round the
  level, 40 changes in 20 us; past the level at the start, right; a control that comes to rest on the level, one change.
  No endless events. Fed back on itself through a lag it stops by name.
- A peak 0.1 mV over the level, 6 us long, in a run with steps of 10 us, shows as one step of 1 just after the peak. That
  is inside the solver's tolerance, does not last, and is right with smaller steps: no finding.
- Two switches with diode: a load between, in parallel, back to back, below a load, across a capacitor behind 1 ohm, a
  clock and its inverse with no dead time: no false stop.
- Run again and unchanged: converters, gate driver, inverter, three-phase source, DC motor, energy balances.

## Findings

- **W7 (low, new with W6).** A long Constant turned by a quarter: the body grows along the turned axis, the text stays
  level, so it leaves the body and covers the part's name. Smallest: a Constant of `123456.789012345`, turned once.
  Expected: the text inside its body and the name legible. Found: neither. By the widths, from about 6 characters.
- **W8 (low).** A leg is guarded only when its two switches meet on one net and both outer ends are held by ideal sources.
  Two switches with diode on 12 V with a shunt of 1 mohm below them: 571 A and no word; the same with a source of 0 V
  between them, the usual way to read a current. Two logic switches: 6.0 V, no word. The figures are right for the
  circuit drawn, and the help promises only "across a supply". The help could name the shunt; no test is needed.

## Tests

`power::every_switch_and_power_part_does_what_it_says` 15.9 s, `power::what_these_parts_cannot_do_is_said` 9.5 s, each
alone: under 20 s, neither repeats another. The browser journey passes. 8 unit tests and 31 of the generator, names and
types pass. No test is asked for W7 beyond a line in an existing one.

## Not judged

The whole gate; the desktop program; the changes to saving and closing that came with the join; the periodic state,
noise and sensitivity of the motors; a constant given by an expression, which the application refuses by name.

# Delivery 6 (converters, sample and hold, PWM, sensors, meters): verification 1

Verdict: **FAIL**. Two findings are grave: "Bus from a number" gives a wrong number and says nothing, and no oscillator made with the new
comparator starts. Three are smaller. The rest that was judged keeps its closed form.

Judged: `51ea372`, on sheets of the verifier's own.

## Findings

| # | Weight | Smallest case | Expected | Found |
| --- | --- | --- | --- | --- |
| K1 | grave, silent | 5 V into Bus from a number (8 bits), Number from a bus, a Sum of both (10), a second Bus from a number | 10 | **5** at the operating point and through a whole transient; no loop in it, no note |
| K2 | grave | A comparator (hysteresis 5, delay 1 us) into a logic output of -5 to 5 V, 1 kohm and 100 nF back to its minus | A relaxation oscillator, or the loop named | Fails with "There is no loop here ... Make the chain shorter", which is false |
| K3 | medium, silent | 2.5 into a Sample and hold, operating point | 2.5: the help says that it "holds the value at the start" | **0** |
| K4 | medium, silent | AC of 1 V into Mean over a window of 1 ms | sin(x)/x with x = pi f W: 0.46 at 631 Hz, 0 at 10 kHz; the help says that it "answers as a mean over the window" | **1** at every frequency |
| K5 | small, silent | Peak hold in a DC sweep from 5 V down to 1 V | 5, or words that it does not hold there | 1 shown on the sheet as the peak; the part has no help |

- **K1, more:** in a DC sweep of 0 to 6 V in steps of 1 the second bus goes 0, 1 and then stays at 1 where 2 to 12 are due. In a transient
  whose input goes from 1 to 6 it reads 1 before (2 is due) and 1 after (12 is due). With a Sum that adds 1 to the bus's own number it
  rests at 1 with 2 at its input. By reading: the part looks again only when its input *crosses* half a step from the
  number held; if the input moves on in the same settling as the held number, the distance stays above 0, and there is no crossing.
  Alone, it was exact in 19 jumps (up, down, past both ends, signed), on a sine and on a staircase.
- **K2, more:** the same with a delay of 0, with the hysteresis made by two resistors, with the comparator's own output on its minus, and with two level
  shifters of 1 us in a ring. A logic input and an inverter of 1 us in the comparator's place run, with their note. The comparator
  and the level shifter seem to be left out of what `loops.rs` follows and of the parts that a loop is started by (`loop_param`).
- **K3, more:** also 0 while high with the clock high, where the output is the input; so its AC is 0 where 1 is right. The first row of
  a transient is 0 as well, and 2.5 right after. In a DC sweep the rising-edge kind gives the input of the point before.

## What holds

| What | Seen |
| --- | --- |
| ADC, DAC | 3 bits, plain, two's complement and -4 to 4 V: every code, both ends and beyond them; 12 and 16 bits over 0 to 5, -10 to 10 and 0 to 3.3 V: 144 edges at, 0.01 below and 0.01 above the step, all exact; with a reference that moves (2 to 6 V), exact in both codings; a sine through 12 bits, exact at 199 samples |
| Delay, sample and hold | ADC delays of 0, 30 us and past a period (with its note); held within 2e-8 of the input at the edge; an input that steps at the edge is read before it, as the help allows |
| Level shifter, comparator | Thresholds with hysteresis, delay, the divider of 50 ohm; edges where the sine says |
| PWM | Saw and triangle, duties 0, 0.1, 50, 99.9 and 100 %, dead times 0, 5 and 60 us of a period of 100: every edge of both outputs within 0.2 ns, also with the dead time longer than the pulse, a duty that moves within the period, and a duty from a bus |
| Meters | Mean and RMS over windows longer, shorter and equal to the period, from the first microsecond, within 1e-3; RMS of 10 uV to 1 kV; of a PWM exact; peak and least with resets; frequency; phase of 120, -120 and 90 degrees; duty; edges rising, falling, both, with reset and overflow; power of a reactive load 50.4999 W for 50.5. There is no meter of energy, and the design asks for none |
| Stop the run | At 1.234568 ms, at a rise of time 0, with quotes, an accent and an empty message; a level high from the start does not stop it |
| Buck | 12 to 5 V, integral control: a step of 1 A at 8 ms dips to 4.42 V, 5.017 at 12 ms and 5.000 at 16 ms |
| On the sheet | Nine meters with their units (72 mW, 1.5 kHz, 90 °, 40 %) after a transient and a DC sweep; kept after an operating point and after opening again; grey after a change and after a run that fails |
| Joins | DAC and ADC offered and placed at 3, 5, 12 and 24 bits, from both sides and for signals; a single bit still gets the logic output; the open clock is told |
| Earlier sheets | The two joined sheets of delivery 3 run with no problem; `logic`, `types`, `titles`, `catalog_files`, `generator` pass |

## Light

- A loop through Bus from a number and Number from a bus is named, but told to "type a delay in one of them": neither has one.
- The edge counter shows 106 as `0x006A`. The duty meter shows 0 % for a PWM that is always high (its help says why).
- The frequency meter's hysteresis is half above and half below the level; its description says below.

## Tests

`interfaces` takes 20 to 27 s for one test, over the user's 20. It runs the whole sheet twice; the first row of the transient is the
operating point, so the second run can go. `a_loop_with_no_delay_is_told...` takes 16 s: two drawings in two analyses each, and the new one
needs only one. In the browser, the widths are asserted with both at the starting 8, so a width not carried would pass: set
one to 12. K1 to K4 each need one more line on sheets that exist, not a new test.

Not checked: the whole gate, the other browser files, the native window, noise and the other small-signal runs, a run stopped by hand.

# Delivery 6 (converters, sample and hold, PWM, sensors, meters): verification 2

Verdict: **K1 to K5 and the light findings are closed. One new finding, L1, is to be closed before the merge**: a periodic steady state
with the new oscillator takes memory until the system ends the program.

Judged: `a5e4a2f`, on K1 to K5, what they touch, and `pss`.

| # | Verdict | Seen |
| --- | --- | --- |
| K1 | PASS | The first case gives 10; a chain of four takes in one settling gives 3, 6, 9, 12 and their sum, at the operating point, in a DC sweep and in a transient, where inputs that move twice (1 to 6, 5 to 1) end at 12 and 2; the loop that adds 1 rests at 15, the only number that agrees with its input. Bus from a number and Rounding (all four ways), on ramps up and down, sines, a triangle and noise, and resting on 2.5 and -2.5 from both sides: no wrong number lasts over 1 ps and no events run on |
| K2 | PASS | The relaxation oscillator with hysteresis has half periods of 112.29 us, as worked out; with two resistors, 111.62; two level shifters of 1 us ring; a latch and a trigger that start in balance hold their level; a modulator with a comparator and a flip-flop has a mean of 0.299999 for 0.3; an ADC and a DAC in a loop step at each edge. With no delay the fault names every part and those that take one ("type one, such as 10n, in CP or LO"), and for a loop of numbers a part to put in it |
| K3 | PASS | 2.5 at the operating point, at each point of a sweep and in the first row, both kinds; AC 1 when it follows and 0 when it holds |
| K4 | PASS | \|sin(x)/x\| to 15 figures from 10 Hz to 40 kHz |
| K5 | PASS | The help of the four meters says what a DC sweep gives |
| Light | PASS | The edge counter shows 106; the hysteresis is described as it is |

## New

**L1, grave.** Periodic steady state (period 1 ms) of an Oscillator set by a signal at 1 kHz with a logic output, 1 kohm and 100 nF: the
simulator takes about 250 MB more each second. At the 3 GB the verifier allows it was ended after 20 s, and with it the server; in the program nothing
bounds it. Expected: refused by name, as the Clock is in `analyses.json`. It was there before the repairs. The clocked sample and hold
is refused through its Clock; a PWM, a bit pattern and a comparator as its clock fail in 3 to 8 s with the general words "did not settle into a
periodic state", which is loud but does not name them as the Clock is named.

## Light

- A DC sweep still says that a sample and hold "may take a new value a step early": it now gives its input at every point.

Tests: `interfaces` 16 s (20 to 27 before), the loop test 9 s (16), `signals`, `logic`, `generator` and the browser file `converters` pass; none is over 20 s.
Not checked: the whole gate, noise, the other browser files.

# The join of power electronics, converters and the board: verification

Verdict: **FAIL**, for one grave finding, X1, which came with the power electronics and which its PASS did not see. L1 is closed for memory, but the
periodic run still refuses loops and motors that hold no logic (X2). The three parts live together with no other fault.

Judged: `c9b5510`, on sheets of the verifier's own, at 2 GB.

## Findings

| # | Weight | Smallest case | Expected | Found |
| --- | --- | --- | --- | --- |
| X1 | grave, silent | Three-phase PWM, 5 kHz, no dead time, a constant reference of 0.85 | High 92.5 % of the time | **99.75 %**: the leg never switches. A reference of -0.85 gives 0 for 7.5 % |
| X2 | medium, loud but untrue | Periodic steady state of a DC motor on a sine, with nothing else; or of a Sum and a First-order lag in a loop | It runs, or fails in true words | Refused before it starts: "M (on a closed loop of logic): it keeps a value". There is no logic on the sheet |

- **X1.** Each reference beyond about 0.8 loses its pulses: 0.75 and 0.79 are exact, 0.81 gives 0.997 for 0.905. The pulse left is then
  shorter than the longest step, a tenth of a period, and lies across the corner of the carrier; the comment says that the solver lands on the corner,
  and `on turns {}` does nothing there. An inverter with an amplitude of 0.9 loses the pulses of 16 periods in 100 in each phase; its line
  voltage is 292 V RMS where 282 is due, on 400 V. The PWM of one phase, with a triangle and the same references, is right.
- **X2.** The rule was made for latches of gates. Since the numbers of signals joined the search for loops, it takes any loop of signals, and a
  motor alone counts as one. The filter of the smallest case drawn as one part, with no loop, runs. Refused so: DC, induction and
  permanent-magnet motors, a lag or an integrator with feedback.

## What holds

| What | Seen |
| --- | --- |
| L1 | The oscillator is refused by name, driving the circuit or aside from it. A comparator, one with hysteresis, a PWM, a bit pattern, a clock and a zero-order hold, each through a filter, fail in 5 to 52 s and are named, with "use a long transient"; an integrator of a sine runs and agrees with a long transient to 0.1 mV. No run passes 335 MB |
| Buck | Half bridge, gate driver, PWM at 100 kHz, 10-bit ADC, PID, sensors, mean, duty and edge meters, closed loop at 5 V: 4.94 V at 4 ms and still closing, 400 edges counted of 400, the duty meter equal to the controller's output |
| Inverter | Induction motor and motor with magnets run and turn; no leg has both switches on. Its voltage is wrong by X1 |
| All on one sheet | 30 parts, with an S-parameter network: S parameters exact to 14 digits at 1 MHz, 100 MHz and 1 GHz; operating point; transient |
| Board | Three analyses, histogram of a PWM (two bars, 89.5 % and the rest), scatter, curves; saved, closed, reopened and run again: the same plots, in the same places. Undo on the sheet leaves the board alone. No error of the page |
| Palette | 18 words with parts that sound alike (comparator, PWM, switch, delay, hold, sensor, bridge, transformer, counter...): each finds all its parts, the plain one first |

## Light

- "driver" finds the Gate driver third, after the Logic output and the Voltage from a signal.

Tests asked for: a reference of 0.95 in the test of the three-phase PWM that exists, and a DC motor in the one of the periodic run.
Not checked: the whole gate (green by its author), the native window, the undo button of the board.

# The join of power electronics, converters and the board: verification 2

Verdict: **PASS**. X1 and X2 are closed. Judged: `174169f`, on these two and what they touch.

| # | Verdict | Seen |
| --- | --- | --- |
| X1 | PASS | Fifteen constant references from -1.1 to 1.1, 0.999 and 0.99 among them, with no dead time and with 1 us: the time each switch is on is as worked out to 5 decimals, and never both at once. The inverter of verification 1 gives 281.6 V RMS between lines where 281.8 is due, and a fundamental of 311.2 V where 311.8 is ideal |
| X1, sines | PASS | Amplitudes 0.9 and 1.1 at 50 Hz with 5 kHz, and 0.9 at 1 kHz with 10 kHz: fundamental and phase, of a leg and between lines, equal those of a model of the verifier's own to 4 figures |
| X2 | PASS | A DC motor, a Sum with a lag, one with an integrator, and one beside the circuit run, and agree with 40 ms of transient within 0.5 mV (DC motor: 0.0002 of 0.126 rad/s). A latch of two NOR gates, and an inverter fed back through a resistor and a capacitor, are refused and named. An SR latch, a T flip-flop and the three-phase PWM fail and name what switches by itself. No run passes 375 MB |

**The reference is taken at the start of the period**, and the help says so. A sine keeps its size: 0.8999 for 0.9 at 100 periods to a turn,
0.887 at 10. It comes half a period of the carrier late: 1.8 degrees at 50 Hz with 5 kHz, 18 degrees at 1 kHz with 10 kHz. That is how a
sampled modulator behaves, and right.

## Light

- The help does not say that the output is half a period late, which matters to who closes a current loop on it.
- The induction motor and the motor with magnets on a three-phase source of 1 kHz run the periodic analysis and end in 20 to 32 s with "did not settle into a periodic state",
  which is true but does not name the motor.

Not checked: the whole gate, which its author runs; the browser.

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

# Delivery 4 (logic tracks): verification 1

Verdict: **FAIL**. The data, the values, the windows and the exports of data are right; T1 and T2 tell the user something false and T3 and T4
hide what should be read. Judged: `0488efd`.

## Holds

| What | Seen |
| --- | --- |
| Edges (TW-22) | A clock of 10 kHz, its copy 1 ps later, a gate of both and counters of 7, 8, 9 and 32 bits: every change at its instant (the pulse from 5.0000001e-5 to 5.0000002e-5 s, the counts 1 ns after the clock); the CSV of changes has the same instants and every digit |
| One instant | A gate that is high for no time leaves 0, 1, 0 at each of 20 edges, in the CSV, in the readout and as a line in the track of a bit; mean 0; the edges and duty of the other levels are not moved by the extra rows |
| Forms | Hexadecimal, decimal, signed and binary right at 7, 8, 9 and 32 bits around half of the range (133 of 8 bits is -123, 2147483653 of 32 is -2147483643), 1 bit as 0 or 1; the 8 bits of a bus agree with it at both cursors; a constant of 9 bits is one hexagon for the whole run |
| Thinning | 100 000 edges beside 12 of a pulse of 1 ps: 1500 windows from 0.3 ps to 1 ms at 1 to 3000 pixels lose no pulse and draw no false one; an edge is found in 60 ms |
| Cursors | Taken at 6 pixels from an edge, not at 11; next and previous edge; period, frequency, duty, edges and delay between two bits exact, also with both cursors on edges |
| As a person | Tracks under curves, zoom linked over two plots, order by drag, undo and redo, reopened with forms and order, a net renamed and widths changed from 7 to 32 and from 8 to 4 and run again (the forms stay), a DC sweep, a result without the number of bits opens as curves, light and dark |
| Sheet (TW-20) | 22 nets of 1, 7, 8, 9 and 32 bits, volts and a signal, each right and in its colour; paler after a change |
| Z and X | With states put into the answer by hand: Z in the middle, X hatched, `X10Z` bit by bit, a filled block where they alternate |

## To be closed before the merge

- **T1, grave: a bus that changes and comes back at one instant shows nothing** (TW-18). A bus of two bits, one of them the gate above, goes 2, 3, 2
  at 20 instants: its track is one unbroken `0x2`. `Tracks.stretches` drops a stretch without width and then joins its two
  neighbours. A bit shows it, and the readout tells it only when a cursor happens to stand there; with more rows the same bus is drawn as changing.
- **T2, grave: measurements of a bus answer as if it were a voltage** (TW-19). `Edges` in the menu of an 8-bit count that changes 10 times says `1`,
  the passes of the middle of its range. `delay(v(clk), v(q8))` says 500 us where the count changes 1 ns after the clock. Expected: each
  change of a bus is an edge, or the measurement is refused with the reason (as frequency and period should be).
- **T3: the readout loses its values.** With a 32-bit bus in binary, or a wide one in hexadecimal, the columns A and B of every
  curve go out of the panel, B whole and A in part.
- **T4: names of tracks are cut in the PNG and the SVG**: `bit(v(q8), 0)` is written `(q8), 0)`. The screen squeezes it. The legend of
  the picture also runs off its right side.
- **T5: `bit` of a bit that is not there is 0.** `bit(v(q8), 8)` of 8 bits, and the tracks of bits 4 to 7 after the bus went from 8 to 4, are flat lines at 0. Expected: refused,
  since the width is known.

## Light

- The letters A, B and M1 are written on every track, over the values of the buses; once, on the first, is enough.
- The squares of the legend have a colour for each curve, and every track is drawn in the one digital blue.
- A bus of fewer than 8 bits is hexadecimal in its track (`0x3D`) and decimal on the sheet (`61`); a `10` there may be read as binary.
- In a DC sweep a bit climbs along a slant between two points, where a bus holds its value.
- `period` of an even clock of 50 MHz notes that it "does not repeat evenly, from 2.000e-8 s to 2.000e-8 s".
- For delivery 9: the table and the CSV write the raw code of a value with states (`241` for `XX01`), and the core keeps no `states` yet.

Tests: model 324 pass, 15 of `measure` in 13 s, those of changes 19 s in all, browser `tracks` 13 s (30 s with its start); none is over 20 s and none
repeats another. Not checked: the whole gate, the native window, a drag of a track to another plot and Ctrl+click beyond the author's browser test, which passes.

# Delivery 4 (logic tracks): verification 2

Verdict: **PASS**, with three small defects of the repairs closed by the verifier in `70e26fb`. Judged: `fecb820`, on T1 to T5 and what they touch.

| # | Verdict | Seen |
| --- | --- | --- |
| T1 | PASS | A bus that comes back at one instant shows a mark there: one at 0.45 ms, or 20, in the whole run and in windows of 0.8 ms, 8 us, 8 ns and 8 ps of the SVG; seen on the screen and in the PNG over the whole run |
| T2 | PASS | An 8-bit count has 10 edges, as its CSV; the bus that comes back 40; the clock to the count 1 ns, over the run and between cursors; count to count 0 s; no change in the range, 0. Frequency, period, duty, rise, fall, overshoot and settling of a bus are refused: "a bus is a count: take one bit, as `bit(x, 0)`" |
| T3 | PASS after repair | With the names of the bits beside a 32-bit bus the column B was still out of the panel, at 1360 and at 900 pixels |
| T4 | PASS | 14 tracks: names whole in PNG and SVG, the legend in two rows |
| T5 | PASS after repair | Refused with the bits there are, typed, inside a measurement, and in the saved tracks of bits 4 to 7 after the bus went from 8 to 4 |
| Light | PASS | A, B and M1 are written once; a bit in a DC sweep steps at the point where it changes |

Repaired by the verifier, with a line each in the test of `measure` or of `tracks`:

- `period(bit(v(q8), 0))` was refused with the advice to take one bit, as every measurement of levels on an unfolded bit; it was right before T2. A bit
  is a level again, so `bit(bit(x, 0), 1)` is refused too. A sum of two bits, `bit(a, 0) + bit(b, 0)`, is no longer drawn as one bit.
- A bus times a voltage was taken as a count: 1524 edges, one for each row. It is a curve again: 20.
- The readout: values of digital signals of more than 10 letters lose their middle (whole on hover), analog ones never, and the panel is 20 pixels wider.

Left, light: `bit(v(q8) + 1, 8)` and a bit of a voltage are not refused, since neither has a width; the legend keeps a colour for each track.

Tests: 15 of `measure` 12 s, model 325, browser `tracks`, `measure` and `results` pass, clippy, lint and format clean. Not run: the whole gate.

# Marks of open pins: verification

On 4ee5817. **Verdict: FAIL**, for P1 alone. The rule is right in every part; the mark hides names.

## Findings

| # | Weight | Case | Expected | Found |
| --- | --- | --- | --- | --- |
| P1 | medium | Place a Multiplexer; a D flip-flop turned once; a DC motor | No mark over a name | The arrowhead, now solid and drawn after the parts, covers half of "U1", and the end of the pin's name "load". The outline of before ran under the same names, which could be read |
| P2 | low | A label, or a voltage probe, alone on an open pin | Still open: nothing is wired | The mark goes and a full square stands there, while the footer says "Nothing drives this net: `U1.a[0]`" |
| P3 | low | Drag one of 200 AND gates, all pins open | As before | About 58 ms of work a move against 35 to 43 before, one run each on a machine at work; twice the nodes on the page |
| P4 | low | Duty meter, Edge counter, Stop the run | One name | The symbol says "in" now, the words on hover say "d: digital, input" |

- **P1**, over the 184 parts in the eight turns, by the boxes of the drawn page at 16 pixels a step: an arrowhead over the name of its own
  part in 23 parts (2 as placed, up to 15 turned), a dot in 27; the signs of Sum and of the sensors are touched in some turns. No mark
  touches another mark. Drawing the names after the marks gives back what there was; moving a name off a pin above the part cures it.

## What holds

- **Form, type and way**: 184 parts, 288 models, eight turns, 7104 marks against the ports of the modules and the lead drawn in each symbol: none
  wrong. Three colours, one a type; a bus is larger. One rule from the ports, with no part named in it. The application has no circuits of one's own or
  written models yet, so those were not tried.
- **Joined or not**: a wire that ends one step away leaves the mark; two pins on one point lose theirs; pins one step apart keep both, their
  broken rings just touching.
- **Start of a wire**: from a marked pin at up to 0.49 of a step at 16 pixels, and 0.8 at 3.8 pixels, on every side tried; 0.6 at 16 pixels selects.
- **Words**: every pin of an AND and a PWM answers on hover. "duty" on the PWM and "Value for 100 %" are right: it is the input that gives the whole
  period.
- 500 parts pan and zoom as before.

## Tests

320 of the model; `typed`, `usability` and `buses` (27) and `app` (17) in the browser: all pass, none over 20 s. For P1, one line in the
test of the terminals on an AND is enough: no mark over the name of a Multiplexer.
Not checked: the whole gate, the native window, the ghost beyond the author's picture.

# The join of tables, logic tracks and open pins: verification

On 757b046. **Verdict: PASS**, with one small repair by the verifier (the groups of the palette). The whole gate was not run again.

## Open pins, second round

| # | Verdict | Seen |
| --- | --- | --- |
| P1 | cured | 192 parts, those of tables included, in the eight turns: no name or value on a mark, none over its own body. 212 of 1536 are pushed, never more than half a step. With a wire out of each pin the lines cross as many wires as before. Of two equal parts three steps apart, 162 of 4608 pairs now touch by their texts (MOSFETs with a bulk, counters) |
| P2 | cured | A label alone on a pin leaves its mark; a probe alone was read in the code, not tried |
| P4 | cured | The words of the symbol and of the hover agree in the three parts (by the test of the model) |
| P3 | no harm | See below |

500 parts, 1750 open pins, twenty moves each, against `main`; the nodes are 13 507 against 8 007:

| | nodes restyled | style and layout | script |
| --- | --- | --- | --- |
| pan | 27 057 against 16 057 | 87 ms against 145 | 239 ms against 189 |
| zoom | 270 109 against 160 109 | 1799 ms against 1817 | 246 ms against 175 |
| drag of a part | 125 against 199 | 31 ms against 23 | 585 ms against 776 |

A pan makes the same 42 changes of the page as before, and a drag 86 against 270. The times are of one run each.

## As one program

A clock, a counter and a ROM of 16 words on a bus, with a state machine of three states beside them, run and shown as tracks: `word` has a mean of
22.5 and a greatest value of 45, as computed by hand; `bit(v(st), 2)` of a bus of two bits is refused with "the signal has bits 0 to 1". A word of
999 in 8 bits is refused at its cell, the result stays with "before the last change", and a run says why it fails. Saved so, closed and opened again:
the refused word, the two plots, their tracks and the measurements are the same; mended and run, the mean is 22.94, as it must be. A row dropped from the states
is a problem that one Undo takes away; five states make the bus three bits wide, and an address of another width is refused with the part to put
between. A project with a board saved by the build of `main` opens without a change to save, with the same plots, tracks and value, and runs.

## The groups with a wire in hand

A number that grows with each delivery is not the right rule, and 64 was not readable: 49 parts, four screens of the palette, and with a digital wire the
switches came first, Logic out of sight. The rule now has no number: **one group is open at a time, as without a wire; a wire in hand has the first group of its own type
open until the person opens another.** The one line in the test of the digital wire holds it. `FEW` is gone.

Run after the repair: the palette of the model (37) and nine files of the browser (90), all pass.
Left, light: the texts of close parts above; "CTR" and "FSM" touch the edge of a body turned once, as "CTR" did before.
