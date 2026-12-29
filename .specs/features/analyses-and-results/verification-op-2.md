# Analyses and results, delivery 2: verification 2

Verdict: **FAIL**, on three points, P1 to P3. O1 to O6 are repaired by their own steps, the meters change nothing that is
solved, and the values always belong to the drawing on the screen. What is left is small: one line in the run dialog that
is no longer true, and two values of a transistor in cases the proof does not try.

Judged: `feature/operating-point` at b7be561, by an agent that wrote none of it, in headless Chrome and through the program's own
calls. No window was opened. Each transistor hung from sources of its own; every slope was compared with a finite difference of
the terminal current (0.1 mV each way), and every region with the usual definition worked out apart.

## The faults

**P1. The run dialog says that the circuit is at rest after the source was changed.** The words are worked out from the last
result, not from the drawing, and in the dialog nothing marks them as old.

1. A sine source of offset 0 V and amplitude 5 V over 3 kΩ and 2 kΩ. Run the operating point: "Every source is 0 at t = 0, so the
   whole circuit is at rest; give V1 an offset or a DC value, or run a Transient." Right.
2. Do what it says: press V1 and give it an offset of 5 V.
3. Press F5.

Seen: in the dialog, above Run, "Sources are taken at t = 0: V1 0 V" and again "Every source is 0 at t = 0, so the whole circuit is
at rest; give V1 an offset ...". Expected: nothing that is untrue of the circuit about to run (it gives 5 V, as the run then
says): no values and no such sentence while the result is from before the change. The results area shows the same two lines, there
under "before the last change".

**P2. The output conductance leaves out the body diode when the current runs from source to drain.** The rule decided is that a
model's value is shown only where it agrees with a finite difference. The proof tries a reversed channel at -0.3 V only, where
the diode carries nothing.

1. `nmos-power` as it is laid, drain at -0.9 V, gate and source 0 V (the case of O4). Run and select it.

Seen: ID -12.94 A, "off, conducting", Output conductance 0 S. Expected: 500 S, what the current gives, or no value.

| Part | Point | Shown | Difference |
|---|---|---|---|
| `nmos-power` | drain -0.9 V, gate 0 V | 0 S | 500 S |
| `nmos-power`, a synchronous rectifier | drain -0.8 V, gate 5 V | 3 S | 13.5 S |
| `nmos`, `Mos1` | drain -0.7 V, gate 0 V | 0 S | 219 mS |
| `nmos`, `Mos1`, `gamma` 0.5 | drain -0.3 V, gate 2 V | 3.06 mS | 3.25 mS |

The P twins of the first and third are the same. The cause is the bulk tied to the source, so it is to be looked for in every model
of `nmos` and `pmos` (tried here: `Mos1`). `nmos4` and `pmos4` with a bulk of their own agree at all points.

**P3. The region compares the voltage outside the series resistances with a saturation voltage inside them.** With a drain
resistance a transistor in its linear region is told to be in saturation.

1. `nmos4`, `Mos1`, W 50 µm, L 1 µm, `kp` 110u, `rd` 300, drain 1.5 V, gate 2 V, source and bulk 0 V.

Seen: "saturation", beside Saturation voltage 1.3 V and Output conductance 4.08 mS, larger than its `gm` of 3.07 mS. "All
values" gives `vds` 0.559 V inside. Expected: "linear".

2. `nmos-power`, `vto` 3.5, `kp` 20, `rd` 0.05, `rs` 0.01, gate 8 V, drain 5 V: 66.7 A with 1 V across the channel and an overdrive of
   3.8 V.

Seen: "saturation", with 56.7 S of output conductance. Expected: "linear". Without series resistances both agree with the
definition at every point tried. The bipolar families tell the region by currents and do not have this fault.

## O1 to O6

| | Now |
|---|---|
| O1 | Repaired. `Bsim3`, `Bsim4`, `Hisim2`, N and P, reversed: the current is the source's at each terminal |
| O2 | Repaired. `Vbic` output conductance is positive and agrees, active and saturated, N and P |
| O3 | Repaired: the currents are measured, with the multiplier in them |
| O4 | Repaired for the current (-12.94 A) and the region ("off, conducting"); its output conductance is P2 |
| O5 | Repaired: 1.44 mA and 140 mA hot are "active", 125 mA at 0.1 V "saturation"; `njfet` at -3 V and -2 V "saturation, reversed"; `nmos4` off with a negative drain "cut off" |
| O6 | Repaired, or recorded in `tasks.md` |

## What holds

- **The meters.** The same drawing was run with its meters and, from the project's own source, without: every net agrees to
  1e-6 in a symmetric and two uneven NMOS latches, a CMOS latch, a ring of three inverters, a bipolar flip-flop, a
  self-biased mirror with two operating points, an SCR of two transistors, an op-amp with positive feedback, parts with all
  terminals on one net or on ground, a bulk held by a capacitor alone, the transformer, the tapped one, two ports, a line and
  the controlled sources. The currents into each part add up to zero. Names that a drawing shares with a meter are avoided.
- **Slopes and regions on a grid**, N and P, off to on, both directions: `Mos1` (4 terminals), `Jfet`, `Jfet2`, `Mesfet`, `Mesa`,
  `Hfet1`, `Hfet2`, `Bjt`, `Hicum2` (region alone), `Bsim3`, `Bsim4`, `Hisim2`: no slope off by more than 1 %. `Vbic` differs only at amperes, where
  its series resistances count, as the design says.
- **Values and drawing.** A part selected before the run ends gets the currents and voltages with the run, the rest later, on the
  same lines: the panel stays 317 pixels high. A new run during the reading ends with its own values; so do a change of project,
  closing and opening it. An edit greys them, Undo brings the same ones back, another model or a part deleted and brought back
  too.
- **Failures of the second run.** Currents and voltages stay, the others are "—", and a line says "The model's values were not
  read:" and why. A missing result reads "the file is not there".
- **A run is as long as without meters:** 12.4 against 11.4 s with 2 BSIM4, 15.3 against 14.3 s with 50, repeated 12.2 against 11.5
  and 15.7 against 15.2 s (limit of two processors, load 17).
- F holds the values at the edge. The rules of the repository, by reading and by the guards.

## The wait

With 2 BSIM4 the first reading took 55 s, and 13 s once its library was built, also after a change of a resistor; with 50, 17 to
18 s; `Mos1` and `Bjt` 1 to 2 s. The machine never was quiet (load 13 to 19). It blocks nothing: the part can be left, the drawing
edited and another run started. On the screen it is told by "…" alone.

## Frictions, which do not fail the delivery

1. The wait has no word and no way to stop it. A reading goes on after its project is closed.
2. A new run stops the reading of the old one, but the panel asks again at once and the old circuit is read anew beside the
   run: two simulators. Measured: 13.6, 13.1 and 12.9 s for 12.3, 11.4 and 12.6 s.
3. A fault at a metered terminal is said twice: "the voltage of `g`; the voltage of `g`; ... the current of M1; the current of M1".
4. The collector of a common-emitter stage still has no written voltage (8.01 V, by hover only), in a drawing of 12 parts with
   the coupling capacitor beside the transistor.
5. The caption of a sine with an offset, `5 V + 5 V 1 kHz`, runs over a wire 10 steps to its right.
6. `gm` and the output conductance are those inside the series resistances and their lines do not say so: 40 S shown where
   the terminals give 12.5 S (`nmos-power`, `rd` 0.05, `rs` 0.01, 100 A).
7. A bipolar under 1 µA is "cut off" though it amplifies (172 nA, 6.6 µS), and a field-effect one with its diode at 119 µA too:
   as the design says, with two different limits.
8. A failed reading is asked again only by another run.

## The gate, once

| Step | Result |
|---|---|
| `cargo fmt --check`, `cargo clippy -D warnings`, `npm run lint` | pass |
| `cargo test --workspace` | pass, the guards and the light models' slopes among them |
| `npm test` | 115 of 117; the two random tests of `wires.test.ts` passed their limit of 5 s; with a longer one all 15 of the file pass |
| `npm run test:browser` | 62 of 75; `curves.test.ts` lost its 13 to the limit of 600 s while the program was built; run again, 13 of 13 |

Both are the loaded machine, and no assertion failed. It is not one green run.

## Not judged

The native window. The slopes of the SOI models, `HisimHv1`, `HisimHv2`, `Bsim1`, `Bsim2` and the older BSIM3 and BSIM4, which the
author's `heavy_models` covers and this did not run again. The memory of a second run on a large sheet. The wait on a quiet machine.
