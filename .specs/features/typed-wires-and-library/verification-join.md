# Typed wires and library: verification of the join

Verdict: **PASS**. The split palette carries every mark of `feature/wire-types`, one `Settled` module gives the results of 1a10e67 at
half the cost, and typed wires, converters and a latch work together from the drawing to the run.

Judged: c7316ad, only the join of 3951989 with 1a10e67 and main, and the repair 469886b. By an agent that wrote none of it. "Former" is
1a10e67 built beside it. Runs go through the commands of the browser shell.

## 1. The conflicts

- 58 parts in 3951989, in 1a10e67 and here, the same ones, none in two files. `delay_param`, `clock_port`, `rate_param`, `memory`,
  `level_param`, `level_signal` and `loop_param` are on the same parts with the same values. The search names are those of 3951989.
- The catalogs that the two programs serve, compared whole: names aside, they differ only in what the join adds (`folds`,
  `headings`, `settled`, `settled_port`, the module `Settled` and the port `free`).

## 2. One `Settled` for the sheet

| Tried | Result |
| --- | --- |
| Flip-flops of six gates: clear at the start, in a ring of 2, 4 and 8, eight in a row; latches pressed at the start; rings beside resting loops; a ring that clocks or is enabled by flip-flops | as the event simulator; the printed starts, first edges and held gates are those kept from 1a10e67, line by line |
| Loops through the circuit: Schmitt trigger at 0, 2.5 and 5 V, a latch through RC, in a transient, an operating point and AC | the same as former |
| A relaxation oscillator with the delay in the inverter or in the logic output | as the event simulator, 8.154 µs with 1 ns |
| A DC sweep that turns a latch, up and down, delay on either gate | sets at 3 V going up, resets at 0.5 V going down; the same as former |
| One sheet: a chain open, closed to a loop by a wire, opened, closed, saved each time | `Settled` is there only while the loop is; results the same as former, and the same each time round |
| A net, a part or a probe called `settled`, `settled_start`, `settled_`, `free`, `Settled`, `Started` | runs; the added names step aside; results the same as former |
| 28 random sheets with loops, 8 larger ones with loops, 4 without (6 320 changes in the 12) | all as the event simulator; no loop with a rest was started as a ring |

**Cost.** 200 inverters beside an RC, 20 000 steps, on a loaded machine. `piperine` alone, processor time, four runs each:

| Sheet | Here | Former |
| --- | --- | --- |
| 200 gates, no loop | 2.6 to 3.0 s | 5.2 to 6.0 s |
| 200 gates and a latch, its start given | 2.8 to 3.1 s | 5.7 to 6.3 s |
| the same, `Settled` taken out by hand | 2.9 to 3.1 s (one run 15.2 s) | |
| 1 gate | 1.1 s | 1.2 to 1.3 s |

In the app the running took 5.1 s against 15.3 to 16.0 s with no loop, and 9.4 to 10.3 s against 17.4 to 17.8 s with the latch, where the
search for a start is counted too. The module itself costs nothing that can be measured.

## 3. Together, in the browser

A latch of two ORs and two Inverters with its loop drawn by wires, delays typed; a Pulse voltage wired to a gate, the Logic input offered and
taken; a gate wired to a Resistor, the Logic output offered and taken; a current probe and one on a digital wire. "No problems". Saved,
closed, opened by its folder: the design and the source are byte-equal. The transient, the operating point (4.762 mA in 1 kΩ behind 50 Ω,
as by hand) and a DC sweep run, and the plot shows both probes. No error of the page.

## Frictions

None new. A sheet with a gate and no loop still has the line `signal settled: Bit = false;` in its source, which nothing explains there.

## Not judged

The gate, the browser suite, both halves by themselves, main's own changes, a native window. The forms of flip-flops and rings were
compared with the event simulator and with the output kept from 1a10e67, not run again in the former build.
