# Analyses and results: the join with main

Verdict: **PASS**, with one sentence of the README to correct before main.

Judged: `feature/new-analyses` at 5a8cd5e, narrowly: the repair of the cost (7a44dfe), what the two joined halves do together, and what the
README says of an operating point. By an agent that wrote none of it, through the browser shell, in headless Chrome and against
ngspice 47. No gate and no test of the repository was run.

## The cost of points (7a44dfe)

"Drawn" is the largest distance between the drawn line and ngspice; the largest step is empty. The two runs of 1000 points last 4 ms.

| Circuit | Rows | Drawn | Seconds |
|---|---|---|---|
| Triangle 0 to 5 V into the NMOS, 20 ms | 8 040 | 0.016 V of 5 V, as before | 3.8 |
| Points `0 -5, 1m 5, 2m -5` into the clipper, 200 ms | 515 | 1.6 mV, as before | 5.2 |
| 1000 points of a smooth wave into the clipper | 3 440 | 0.4 mV | 10.6 the first time, 1.4 again |
| 1000 points that jump about over the whole swing, same circuit | 104 275 | 0.2 mV | 65 the first time, 62 again |

The second set of points is of the kind that took 363 s in verification 3. A measured waveform is like the first. Two points at one time now say what to change.

## The crossings

- **A latch beside the circuit.** An NMOS stage alone, and beside two inverters in a loop that drive a logic output: DC sweep, AC,
  transient, noise, transfer function, poles and zeros and sensitivity give the same numbers for the stage to the last digit read. S
  parameters of a 50 ohm resistor between two ports beside the latch: S21 0.6667, as by hand. The operating point holds the latch at 1 and 0.
- **The values of the transistor** after an operating point with the latch: 49.5 µA, 4.505 V, 330 µS, threshold 0.7 V, saturation voltage 0.3 V,
  region saturation. By hand the same. The sheet writes its voltages and currents too.
- **A periodic run** refuses a flip-flop (`F (a DFlipFlop)`) and each gate of a loop (`A (on a closed loop of logic)`) by name, once,
  and runs with an inverter that is on no loop, with the same result as without it.
- **The marks of the split palette.** `meter` is on the voltage source of `sources.json` and `edge_step` on `EdgeStep`, in the same file. A
  current probe reads the current of a resistor to 1e-19 A beside a pulse voltage, a pulse current and a port, and each of the three gets
  its two edges.
- **A logic output with a slow edge,** driven by a flip-flop beside a latch, into a diode: within 0.4 mV of its own run at 2 us with an edge of
  2 ms, and the same with one of 200 us.

## The README

The values on the sheet **are** in this build: `Values` in the top bar, and the operating point among the properties.

| Sentence | True |
|---|---|
| "`Values` in the top bar writes the voltages and currents beside the parts, and the properties of a selected part list what its model reports" | Yes |
| "4.505 V on the drain and 49.5 µA through the transistor, which is in saturation with a transconductance of 330 µS" | The numbers, yes |
| "**Answered,** on the drawing" | **No.** The drawing writes 4.5 V and 49.5 µA. 4.505 V is in the results and the properties; the region and the transconductance are in the properties only |
| AC, noise, S parameters, poles and zeros, the transfer function and sensitivity "hold logic at its operating point" | Yes |
| What a periodic steady state cannot run, with "logic that keeps a value" | Yes, for the flip-flop and the loop of gates |

To correct: say the drawing shows 4.5 V and 49.5 µA, and the properties of the transistor the rest.

## Frictions

1. **A small ramp beside a tall one of the same source is coarse.** The step follows the whole swing, so with points `0 0, 1m 100, 2m 0, 5m 0,
   6m 1, 7m 0` into the clipper in 400 ms, the ramp of 1 V has few points and the line is 0.064 V off, in silence. The points themselves are right.
2. A source of many points that jump over the whole swing still takes a minute for each 100 000 rows.
