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
