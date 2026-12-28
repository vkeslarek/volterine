# Analyses and results, delivery 4 (the other analyses, the largest step): verification 1

Verdict: **FAIL**. Seven faults; five of them give a wrong value or name with nothing said (F1, F2, F4, F5, F7).

Judged: `feature/new-analyses` at 025cf9a, by an agent that wrote none of it, with circuits of its own, through the commands of
the browser shell and in headless Chrome, light and dark, against closed forms and ngspice 47. No native window was opened.

## Faults

### F1. S parameters are measured at another bias than the drawing has (AR-30)

A port opens for the run of S parameters, in the operating point too: its `dc` is lost, and so is its load on a net that carries DC.

1. Port P1 (50 ohm, `dc` 1.5 V) on the gate of an NMOS (W 200u, L 1u, `vto` 0.7, `kp` 110u), source on ground.
2. 5 V through 200 ohm to the drain; port P2 (50 ohm) on the drain.
3. Run the operating point: the drain is at 0.721 V, the transistor conducts. Run S parameters, 1 kHz to 10 kHz.

Seen: `S21` = 0 and `S22` = 0.6, as with the transistor off. No warning, no note.
Expected: `S21` = 1.187 at 180 degrees: ngspice gives −1.18683, and so does an AC run of the same drawing in Volterine.
A diode behind a port with `dc` 0.8 V gives `S11` = 1.000 as well. Biasing through a port is usual; either the bias holds, or the
dialog refuses it by name.

### F2. A periodic steady state with a lossless line is wrong (AR-34)

1. Sine 1 V, 1 MHz, 50 ohm, lossless line (50 ohm, 100 ns), 50 ohm to ground, probe on the load.
2. Run the periodic steady state with the form as it is filled.

Seen: "Done", and a curve up to 0.289 V from the right one, whose amplitude is 0.5 V. With 20 ohm and 100 ohm the error is 0.42 V of 0.90 V.
Expected: the closed form, which the transient meets to 3e-14 V in its last period. A settling time of 20 us gives the right
curve too, so the start of the line's history is what is missing. Nothing is said before or after the run.

### F3. No circuit with a pulse source has a periodic steady state, and nothing says so before the run (AR-34)

1. Pulse voltage as it comes from the palette, over 1 kohm to ground (or an RC). Run the periodic steady state.

Seen: "did not settle into a periodic state ... digital state is not periodic at T". Twelve runs were tried (1 ms, 20 us and
10 us; edges of 1 ns to 0.5 us; with a delay), some with what the message advises, a longer settling time and a finer step, alone and together:
all failed. The form shows no problem and no warning; with no source it even says that the analysis "needs a sine or a pulse".
Expected: one period, or the pulse named before the run, as the clock is. README's list of limits does not have it either.

### F4. The automatic largest step does not see every time the drawing tells (4.17)

Each ends with "Done" and a wrong curve, the field empty:

| Drawing | Step taken | Seen | Expected |
| --- | --- | --- | --- |
| Lossless line of 5 ns, 10 ohm source, 1 kohm load, pulse of 1 us, edges 0.1 ns, 0.9 us | 9 ns, "a hundredth of the run" | 0.82 V at 25.8 ns, 1.01 V at 43.8 ns: the ringing is gone by 60 ns | 1.21 V and 0.86 V (sum of the reflections) |
| Frequency modulated, `fc` 10k, `fm` 1k, `mdi` 200, 1 ms | 2 us, a fiftieth of `fc` | 9 rises through zero | 126: the frequency reaches 210 kHz |
| Amplitude modulated, `fc` 1k, `fm` 100k, 2 ms | 20 us | one point to two periods of `fm` | `fm` is a time as well |
| Sine of 100 Hz, phase 90, `theta` 1M, 20 ms | 200 us | area 1.0e-5 V s | 1.0e-6 V s: `theta` is not looked at |

The line's `td` is a param of a part of the palette, as the clock's frequency is; `mdi` is among the first params of its waveform.

### F5. The input noise of a current source has the unit of a voltage (AR-14, AR-29)

1. DC current with `acmag` 1 into 1 kohm to ground, probe on it. Run noise.

Seen: `Input noise` 4.07e-12 in "V/√Hz"; "Total referred to the input" 40.71 n under "V rms".
Expected: A/√Hz and A rms. The numbers are right as amperes: sqrt(4kT/R) = 4.071e-12.

### F6. In the noise table a part makes more noise than the whole circuit (AR-29, 4.7)

1. AC source, 1 kohm, 1 nF; noise from 1 Hz to 1 GHz. Seen: R1 2.045 uV, 100 %; total 2.033 uV. (kT/C: 2.036 uV.)
2. AC source, 10 ohm, 1 mH, 1 nF; the form as it is filled. Seen: R1 6.02 uV, 100 %; total 3.18 uV. (kT/C: 2.036 uV.)

Expected: parts whose squares add up to the square of the total. The part and the total are integrated by different rules.

### F7. `S22` is not the port numbered 2 (AR-30)

1. Two ports numbered 2 and 3 (50 and 75 ohm; the trial typed the numbers, deleting port 1 of three leaves the same).
2. Run S parameters.

Seen: the sheet says `#2` and `#3`, the form "2: P1, 50 Ω · 3: P2, 75 Ω", the result `S11`, `S12`, `S21`, `S22`; `S22` is port 3, and
nothing says so. With 2 and 7 it is the same.
Expected: `S22` is of port 2, or the result says which port each index is, or the form asks for numbers from 1 without a gap.

## What holds

- **Noise:** RC, two sources, a divider, 127 degrees, a port of 50 ohm (noise figure 4.0, at 127 degrees too), a biased diode and a
  bipolar stage of ten parts: densities equal to the formula or to ngspice in every digit it prints. The input density does not depend
  on `acmag` nor on a second AC source. Percentages add up to 100.
- **S parameters:** three ports of 50, 75 and 10 ohm over R, L and C; an amplifier that is not reciprocal, 50 and 100 ohm; a
  mismatched line with one port: all entries within 2e-14 of the matrix worked out apart, 61 frequencies each. Smith readouts right.
- **Poles and zeros:** a double pole, a triple one (within 5e-6), a zero at +4e10 rad/s, an unstable pole called so, a zero at 0, a
  notch, an LC and a ladder of three sections without losses, none of them called unstable by rounding.
- **Transfer function:** both resistances for voltage, current, port and sine sources, and the note at gain 0.
- **Sensitivity:** seven values of a bipolar stage against central differences, within 6e-4.
- **Periodic steady state:** RC with a time constant of 10 periods, a rectifier, MOS, `Mos9`, JFET, `Mesfet`, `Hfet2`, an RC line, a transformer
  and a port agree with the end of a long transient within 10 mV. A wrong period, and a modulated sine that does not repeat in it, are refused.
  `Bjt`, `Vbic`, `Jfet2`, `Hfet1` and the lossy line are named before the run, with the part.
- **Largest step:** triangles of 2 us in 1 ms, pulses of 100 ns with a delay in 10 ms, five sines from 0.3 Hz to 7 MHz, 0.1 Hz beside
  1 MHz, clocks of odd duty, two dividers, a loop of one inverter (100 ns and 1 ns), points of a line and suffixes. Too many points are refused
  on the field, with the part, its time and the way out.
- **Dialog and results:** forms filled from the circuit; several ticks; a run cancelled keeps what came; results stay with their
  project; a change of a field marks its analysis alone, a change of a part marks all, Undo clears them; a file of version 1 opens, saves as
  version 2 with every setting, and opens again with its results.

## Frictions, which do not fail the delivery

1. Cancelling one of several ticked analyses drops those after it, and only "Cancelled" is said.
2. A pulse of 100 ns in a run of 8 ms gets 4 million points and minutes (400 000 points in 12 s); at 1 us it takes 10 222 points and
   0.6 s, for the simulator stops at each edge anyway.
3. Totals of noise over a narrow resonance are far off at 10 points a decade (F6, second case); ngspice does the same. A word would help.
4. `Z = 125 − j353.4 m Ω` reads as milliohms for both parts.
5. A faulty number of a catalog form is told under the form; the field is not marked, as the largest step is.
6. The power MOSFET at 100 kHz and 1 MHz fails in the periodic steady state (it passes at 1 kHz) and is not among the warnings.
7. Poles and zeros with a line, and failures of the periodic state, end in Piperine's own words (`pencil G + sC`, `BranchIdentifier`).
8. A sensitivity to the voltage of a source, or to a transistor's `vaf`, is not offered, and nothing says why.
9. A period of 10 us is filled in as `9.999999999999999e-6`.
10. On the S page a colour stands for two things: `S22` on the chart and `S12` in the plot; `S12` lies unseen under `S21`.
11. The gain of a transfer function from a current source has no unit (it is in ohms).

**The gate**, once, on 025cf9a: green. Format, clippy, 146 tests of the core, the browser shell and the guards, lint, 138 tests of the
model (`wires.test.ts` among them, with no longer limit), build, 90 in the browser. It took 27 minutes on a loaded machine. The speed
program, which is not of the gate, was not run.

## Not judged

The native window; the speed figures; a file of version 2 in an older program; the values of transistors on the sheet and the rules of digital wires, which
have verifiers of their own; the models that take minutes to compile. The periodic state of `Mesa` was not reached: its process went
over the 4 GB it was allowed.
