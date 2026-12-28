# Typed wires and library, delivery 1 (TW1): verification 1

Verdict: **FAIL**, for four faults of simulation. Drawing with types, old projects, a third type and the look hold.

Judged: `feature/wire-types` at 7c43580, by an agent that wrote none of it: about 90 runs through the commands of the browser
shell, about 60 edits with a real pointer in headless Chrome, and a build of `main` (8c2dff7) beside it. No native window.

## Faults

**F1. An AC analysis fails on every sheet that has logic.**
1. Sine source with AC magnitude 1, 1 kΩ and 1 µF to ground, a Logic input on the capacitor, a Logic output into 50 Ω.
2. Run, AC, with the settings as they come.
- Seen: "`Top.d` is a discrete net or a param: an `ac` run prints nodes and flows, which have a phasor". A run records every
  net up to 32, digital ones too. One digital probe is enough to fail it when only probes are recorded.
- Expected: the AC of the circuit, digital nets left out or held (design, section 5). With probes on electrical nets alone the
  same sheet runs and is right: 0.6236 at 199.5 Hz, as the formula.

**F2. With the clock as it comes from the palette, a transient starts after the clock's first edge, and nothing says so.**
1. Clock (1 kHz, delay 0, starts Low), Logic output, 1 kΩ, 0.1 µF to ground. Run a transient of 3 ms.
- Seen: the capacitor is at 5.000 V at t = 0 and stays there for 0.5 ms. The operating point of the same sheet says clock 0 and
  capacitor 0 V.
- Expected: it charges from 0 V, as with a pulse source of delay 0 on the same RC (3.07 V at 0.1 ms).
- The same cause makes a clock set to start High, delay 0, begin low: the level "before the first edge" is never seen.

**F3. A flip-flop takes its data at t = 0 with no edge on its clock.** Settling the starting values counts as an edge.
1. Clock (starts High, delay 0.2 ms) to `clk` of a D flip-flop, `q̄` to `d`, reset at a constant Low: `q` starts 0 and rises at
   0.7 ms.
2. Put a Buffer with no delay between clock and `clk`.
- Seen: the clock's curve is the same, yet `q` starts 1 and is inverted for the whole run.
- Expected: the same `q`. "The output is the input", and `q` changes "at each edge of `clk`".
- Also: a button at rest at 5 V through a Logic input clocks the divider once before it is pressed; a constant Low through two
  inverters clocks a flip-flop of falling edge.

**F4. A gate with a delay does not answer in an operating point or a DC sweep.** Its output stays at its starting value.
1. Constant High into a Buffer, an Inverter, an AND and an OR with delay 1 µs. Operating point.
- Seen: 0, 1, 0, 0. Expected: 1, 0, 1, 1, as with delay 0 and as at the end of a transient.
2. DC sweep of a source from 0 to 5 V, Logic input, Inverter of 1 µs, Logic output into 50 Ω.
- Seen: the input's level goes high, the output stays at 2.5 V throughout. Expected: it falls to 0 V. The delay of the
  Logic output, by contrast, is passed over in a DC sweep, as it should be.

## Older than this delivery, and serious: a turn joins nets

It is the same on `main`, so it does not decide the verdict, but it changes a circuit without a word.
1. Resistor at (0, 0), capacitor, diode, LED or DC voltage source at (12, 0), resistor at (24, 0), joined by two straight wires.
2. Select the middle part and press R three times.
- Seen: the third turn lays a wire that joins both ends of the part. It is shorted; turning on does not part it; Undo does.
- With the parts of this delivery: a Buffer is shorted, and then said as "drive one net"; a Logic input or output has its third
  turn **refused** with "a wire cannot join them", though the person joined nothing.

## What holds

| Tried | Result |
| --- | --- |
| AND and OR of 2, 3, 4 and AND of 8 against 16 patterns, with and without delay | 1614 checks, none wrong |
| Clock: 1 kHz and 333 Hz, duty 10 to 90 %, delays | every edge where worked out |
| Delay longer than the pulse (1 µs through 3 and 25 µs) | every pulse kept |
| Flip-flop: data changing with the edge, both edges, reset at once and at the clock, delay | as a hardware language: data that changes at the same instant is taken new, whatever the order of the parts |
| Ripple by 2, by 4 and by 256 at 10 MHz; shift register on one clock | right; 400 counts, none wrong |
| Ring of three inverters of 1 µs; the same with no delay; one on itself; a latch of two | oscillates; the others are told in 0.5 to 2 s, no hang |
| Logic input: slow, 1 ns and 1 ps ramps, a 10 ns pulse, levels inside the hysteresis, noise | switches at 2.550 and 2.450 V; 13 changes of a noisy ramp to within 0.02 µs, where the solver steps finely (friction 2) |
| Logic output: levels, 50 and 100 Ω, edge and delay, 1 Ω, 1 µF, two against each other | exact; into 1 µF within 0.8 mV |
| Relaxation oscillator through an inverter of 1 µs | period 1.6971 ms against 1.6946 plus the two delays |
| Rows at each change, analog values beside | 42 changes, within the straight line between the solver's rows |
| Joins: wire from both ends, onto a wire, by a loose wire, place, move one and two, slide, paste, duplicate, flip, ground, supply, renaming a label to a supply | every wrong one refused with its reason, nothing changed; one name on two types flagged on both labels |
| Delete a converter, change a number of inputs, undo to nothing and redo | no wrong join; a wired or covered input refused by name |
| No output, two outputs, current probe on a digital terminal | said, and the run refused |
| **Old projects** | 723 drawings (one for each model, 400 at random, the saved ones of earlier work): source, faults and `design.json` byte for byte those of `main`. 14 compared as pictures in both themes: the same pixels, but for one with wires on no terminal, now dashed (TW-05) |
| **A third type** | a 4-bit type with one driver and a thermal type, with four parts, added by data and a library file alone: drawn, refused, probed, run. Nothing in the code names a type or a part |
| **The look**, both themes, 100, 60 and 40 %, in grey | the types are told apart in every picture, by weight and square even in grey |

A slide that is stopped without a word is as the spec asks: TW-12 wants no drag to change a net, and TW-07 speaks of a wire ended.

**The gate**, once, on 7c43580: green. Format, clippy, 78 tests of the core, the shells and the guards,
lint, 107 tests of the model, build, 76 in the browser.

## Frictions, which do not fail the delivery

1. **The relaxation oscillator with no delay does not start**: "the operating point did not settle in 20 rounds; nets still
   changing: `Top.Y.ramp.x`...". It has no resting point, so it is told and not wrong, but it is a circuit people draw first, and
   nothing says that a delay in the loop mends it. A loop of gates with no delay is told in the same kind of words ("the instant at
   tick 0 did not go quiet").
2. **A Logic input misses what the solver steps over.** A sine of 20 kHz in a run of 5 ms has some 100 rows; one change is
   seen where 13 are. The sine alone is as coarse on `main`, but now a count of edges hangs on it, and the dialog has no largest step.
3. **A project saved by this morning's preview opens with "No problems" and fails every run and check** until
   `src/logic.msl` and `src/converters.msl` are moved, with "is not as Volterine wrote it", which is not so. The drawing is safe.
   Known from the verification of the carried library; the person has tried that preview.
4. **A ground laid on a digital wire is refused in the name of another part** ("`U1.q` ... and `R1.n` is electrical"), when some
   part is on ground elsewhere; the hint about Logic constant is then not given either.
5. **For delivery 3:** a change of a net that is no single bit is dropped without a word (`piperine.rs`, `changed`): the counter
   of the made-up type reads 1 to the last row and there 6.
6. A one-bit wire is drawn at 1.8 times the plain width, where design section 3 says 1 px. It is what makes the grey pictures
   work; the design should say so. So should AD-037, whose "one file to a module" `logic.msl` and `converters.msl` no longer are.
7. The Net panel does not write the type in words (design, section 3). The name of an AND of 4 inputs lies on its output's lead.

## Not judged

The native window; time and memory of long logic runs; heavy models beside logic; what design section 9 gives to later deliveries.
