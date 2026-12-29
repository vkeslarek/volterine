# Analyses and results: verification

The verdicts of deliveries 1 to 4 are in the files `verification-*.md` beside this one.

## Delivery 5: expressions, measurements and export (b7793fd)

Verdict: **FAIL**, by five findings. The averages, the edges, the frequency measurements, the units, the CSV and the pictures are right.

Judged by an agent that wrote none of it. Results were forged on disk from closed forms, on up to 30 000 uneven points, and asked through the
commands of the browser shell; then real runs, and headless Chrome in both themes.

### Findings

**D5-1. `frequency`, `period` and `duty` skip periods and still give a number** (AR-20, 5.5, 5.7). Only an edge that goes from 10 % to 90 % of the
levels counts, and the levels are those of the whole range. A period whose swing is a little smaller has none, and the time is divided by those that are left.

1. Pulse or sine source with the amplitude-modulated waveform: `fc` 20k, `fm` 3k, `vmo` 1, `vma` 0.15. Transient of 1 ms, probe `vo`.
2. `frequency(vo)`. Expected 20 kHz. Seen **15 kHz**, with nothing said. With 80 % of modulation, 5.71 kHz.
3. A square wave of 10 kHz with one pulse of ten lower than the others: 8.75 kHz and a duty of 43.7 %, not 50 %.

A curve whose periods differ this much should be measured by its middle crossings, or say why there is no number.

**D5-2. A root or a broken power of a negative curve is a wrong number** (AR-19, AR-20). The real part of the complex root is kept.
`sqrt(n)` where `n` is -0.5 or less draws 4e-17, and `mean(sqrt(n))` over a sine answers 0.399; `ln(n)` of the same curve rightly has no
value there. The same with `n^0.5`. A typed `sqrt(0-4)` says that there is no real value.

**D5-3. `i(R1)` takes its sign from the probe found first** (AR-19, 5.1). Elsewhere in the app the current of a part is that into its first terminal.

1. A resistor `R1` from `a` to ground, with a current probe `aa` on `R1.p` and one `zz` on `R1.n`. `mean(v(a)*i(R1))` is 0.506 mW.
2. Exchange the two names. The same text is **-0.506 mW**.

With one probe, on the second terminal, it is negative too, and nothing says so.

**D5-4. `total` answers for a band that the sweep does not hold** (AR-20, 5.7). A noise sweep from 10 Hz to 100 MHz: `total(onoise, 1, 10)` is
**-0 V**, and `total(onoise, 1, 1G)` is the noise from 10 Hz to 100 MHz under the name of the wider band. `total(db20(onoise))` is a number too.

**D5-5. A new run leaves a false fault on the status line** (a regression). `curves` holds that nothing is said of a result replaced by the run
that the person started; it is no longer so with a measurement or an expression on the plot.

1. A transient of a small circuit, one measurement (`maximum(vo)`). `Ctrl`+`Enter`, three times.
2. The status line says in red "the result was replaced by another run", then "the result is gone". The plot is right and nothing is wrong.
   In three runs with nothing on the plot it says "No problems"; with a measurement two of three failed, with an expression one of three.

### What holds

| Subject | Seen |
| --- | --- |
| `mean`, `rms`, `peak_to_peak`, `at`, `crossing` of a sine with an offset, whole and between instants in either order | within 1e-5 |
| `frequency`, `duty`, `rise_time`, `fall_time` of pulses with a duty of 0.5, 2, 10, 50 and 97 % | within 2e-3 |
| The same for a ringing square wave and one with noise of 2 % | frequency 1e-4, duty 2e-4 |
| `overshoot`, `settling_time` (2 and 5 %), `rise_time` of a second-order step, up and down, late or not | within 1e-3, the rise 1e-2 |
| `delay` between a sine and a current, both ways | within 1e-3 |
| `gain`, `bandwidth` (low-pass and band-pass), `unity_gain_frequency`, `phase_margin`, `gain_margin` for two and three poles | within 1e-2, by the 20 points of a decade |
| `total` of a white and 1/f density, whole, typed band, between cursors | within 1e-3 |
| Units | W, Ω, S, V/s, C, V², V·s, J, Hz, H, F as they should be; volts and amperes are not added |
| Complex curves | arithmetic to 1e-15; a function that needs a real one says so |
| Digital nets | frequency, duty and delay of a clock and an inverter exact; the level is held between changes; mixed with a voltage it follows |
| No value, with the reason | no crossing, less than a period, not settled, flat, NaN or infinite in the range, cursors outside, no -3 dB point, never 0 dB, one row, no row |
| CSV | every bit read back, names with a comma, quotes and a line end, a computed curve, the range in view; AC as magnitude and phase |
| SVG, PNG | what is in view, light and dark, curves, axes, names and measurements; Bode too |
| The drawing and the results before | no file of a result changes: computed curves are files of their own; circuit and signals as they were |

"Two curves with different points" cannot come up: all curves of a result share its rows, and expressions over two analyses are out of scope.

### Kept when the project is closed?

Not asked in this delivery. AR-06 asks that the board, with its measurements, comes back from `plots.json`; design section 9 gives that to
delivery 6, and did so before this branch. The README says it. It stays owed by delivery 6.

### Smaller things

- `overshoot` of a curve that only creeps up is not 0: an RC in 3.3 time constants gives 0.7 %, because the final value is the mean of the last tenth.
- `v(ip)` of a current probe gives amperes and `i(vm)` of a voltage probe volts; the unit shown is right.
- A measurement between the cursors is written in a picture without saying so.

### Tests

Run: clippy of the core; the 13 tests of `measure` in 16 s; 74 model tests in 2 s; the 15 browser tests of `measure` and `curves` in 133 s, all green. The
slowest is `measure on a curve`, 14 s on a loaded machine. None is over 20 s and none repeats another. Not run: the rest of the gate, and the
figures for 10 million points, which are the author's.
