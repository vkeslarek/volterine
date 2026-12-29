# Analyses and results, delivery 4 (the other analyses, the largest step): verification 2

Verdict: **FAIL**, by one fault: the new rule of the largest step (4.25) draws a wrong curve in silence where a ramp meets a part
that is not linear. F1, F2, F3, F5, F6 and F7 of verification 1 are repaired, and so are the three cases of F4 that were faults.

Judged: `feature/new-analyses` at 9e7db81, by an agent that wrote none of it: the repairs, the six frictions taken up, and what they
could have broken, against closed forms and ngspice 47, through the commands of the browser shell and in headless Chrome, light and dark.

## The fault

### F8. Between the corners of a pulse or of points, a curve that bends is drawn as a few straight lines (4.25)

`tr`, `tf`, `pw` and `per` bound no step now, because the simulator lands on the corners. It does so, but on a ramp the voltage moves
between two corners, and where nothing stores charge nothing else asks for a point.

1. Pulse voltage from 0 to 5 V, `tr` and `tf` 0.5m, `pw` 0, `per` 1m: a triangle.
2. It drives the gate of an NMOS (W 10u, L 1u, `vto` 0.7, `kp` 110u), source on ground, drain by 10 kohm to 5 V, probe on the drain.
3. Transient of 5 ms, 20 ms or 100 ms, the largest step empty. Compare with ngspice at a step of 2 us.

| Run | Step shown | Largest distance of the drawn curve | Falls through 2.5 V, after the start of the period |
| --- | --- | --- | --- |
| 5 ms | 50 us, "a hundredth of the run" | 0.72 V | 132.7 us (ngspice 137.4) |
| 20 ms | 200 us, the same | 1.98 V | 125.6 us |
| 100 ms | 1 ms, the same | 3.22 V of 5 V | 215.1 us |

Seen: in the run of 100 ms four points make the whole ramp: 0, 24.7, 395 and 500 us. "Done", no hint. Each point is right to
0.5 mV; the curve, and all that a cursor reads between, is not.
Expected: a curve that follows the transistor. **This was right before the repair**: 49abae0 took 20 us from the period, which draws
this within 0.2 V on its steepest part and 5 mV at each point.

The same with a resistor and a diode as a clipper (0.36 V of 0.69 V in 20 ms; 0.018 V at the step of before), and with
points `0 -5, 1m 5, 2m -5` in a run of 200 ms (0.49 V). A Logic output with a long `edge_time` is of the same kind; that one was read, not run.
What tells this from the narrow pulse, which must cost nothing: the ramp itself, `tr`, `tf` or the spacing of points of different value, is
long; steps are needed only while it lasts.

## A fault of verification 1 that was none

The frequency-modulated row of F4 was my error: I expected the formula without a limit. ngspice 47 limits the index to `fc / fm`:
with `fc` 10k, `fm` 1k and `mdi` 200 it gives 9 rises and is within 5e-10 V of the formula at an index of 10, and 2 V from the one at 200.
The author is right, and Volterine agrees with ngspice within 4e-6 V at each point.

## What was repaired

- **F1:** the NMOS biased through its port gives `S21` 1.18683 at 180 degrees, as ngspice; a diode behind 75 ohm gives 0.26961, 0.26961 by
  hand from the operating point.
- **F2, F3:** the lossless and lossy lines are the only modules said to keep a past. A line behind a transformer, a line on its
  own, a pulse of voltage or current, of one edge, or in a port, and points are refused on the part, with the way out. A sine through an RC
  line, a rectifier and a port with a sine still run, and agree with a long transient within 3 mV.
- **F4:** the reflections of the line are right to 1e-13 V at each point, and those of 200 pulses in a row to 3e-9 V; both frequencies of an
  amplitude modulation count; the sine that dies in 1 us has its area.
- **F5:** A/√Hz in the list, on an axis of its own and in the legend; "A rms" in the table; volts for a voltage source and a port.
- **F6:** the squares of the parts add up to that of the total, to 1e-15, for the narrow resonance too.
- **F7:** ports 2 and 3, 1 and 10, 10 and 1, 7 and 2, 3 and 12, 1 and 11, 111 and 1, with different impedances and an amplifier between
  them: each name holds the value of its ports, and the readout the reference of its port. Equal numbers are refused; a missing number is 1.
- **The step in long runs,** 1000 to 10 000 times the pulse, against ngspice value by value: RC 0.4 mV, RLC 2 mV of 8.6 V, diode with a
  capacitor 2 mV, MOSFET with 100 pF 17 mV on an edge of 5 V, a fast corner of points 0.7 mV, an exponential edge 10 mV, a resonance of
  Q 50 0.06 V of 9.8 V, a 50 Hz sine under a pulse of 100 kHz 12 mV; a clock into an RC 0.2 mV. A logic input on the triangle above misses no edge.
- **Frictions 1, 2, 4, 5, 9, 11:** "Cancelled; not run: Noise, Transfer function" with *Run them*, which does those two, keeps what the cancelled
  one gave, shows only in its own project and goes after; the field with a red edge and its reason under it; `Z = 125 Ω − j353.4 mΩ`; `10u`; a gain
  in ohms. All looked at, light and dark.

**The gate** was not repeated, as asked. On 9e7db81: clippy is clean and the ten tests of `steps` pass.

## Frictions, which do not fail the delivery

1. In the noise table of a current source the narrow columns break `40.71 µ` and `V rms` over two lines each.
2. A line as it comes from the palette (1 ns) is refused in a run of more than 0.5 ms, for too many points.
3. The reason of a faulty number is told twice, under the field and under the form. One in a closed `More` is told under the form alone.
4. Points in a periodic run are refused twice on the same source, for having no period and for keeping a corner.

## Not judged

What verification 1 found to hold and these repairs do not touch; the native window; the frictions left (3, 6, 7, 8, 10).
