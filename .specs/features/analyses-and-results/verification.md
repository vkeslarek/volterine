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

## Delivery 5, second time (d7442a6, joined with main)

Verdict: **FAIL**, by two findings. D5-2, D5-3 and D5-5 are repaired, D5-1 and D5-4 in part. The join is sound.

### Findings

**D5-6. `frequency` of a ring that dies, or of a sine on a slower swing, is wrong and says nothing** (rest of D5-1; AR-20, 5.7). The periods are now the
passes of the middle between the extremes. Where the curve does not swing about that middle, few periods pass it and those are stretched or
shortened. The note comes only when they differ by a tenth, so two or three that are wrong alike pass in silence. Before the repair a dying
sine gave a reason and no number.

| Curve | True | Seen, without a note |
| --- | --- | --- |
| Sine of 20 kHz dying in 0.1 ms, 1 ms | 20 kHz | 18.74 kHz |
| The same as `5 - ...cos`, a ring about 5 V | 20 kHz | 21.59 kHz |
| Run: 0 to 5 V at 10 µs into 30 Ω, 1 mH, 63.3 nF, between 10 and 160 µs, the voltage of the capacitor | 19.86 kHz | 20.54 kHz |
| Same run, the current of the coil | 19.86 kHz | 19.37 kHz |
| Sine of 1 V, 20 kHz, on one of 3 V, 1 kHz | 20 kHz | **23.08 kHz**, from one period in 1 ms, with a duty of 50 % |
| Sine of 1 V, 20 kHz, on a ramp of 5 V | 20 kHz | 20.83 kHz |

It should at least say how many periods the number rests on and that they cover a part of the range.

**D5-7. `total` still answers -0 V for a band outside a wide sweep** (rest of D5-4). The slack is 1e-9 of the greatest frequency, so with a sweep up to 10 GHz it is
10 Hz: on a sweep from 10 Hz to 10 GHz `total(onoise, 1, 10)` is **-0 V**, and `total(onoise, 1, 20)` answers for 10 to 20 Hz. The slack belongs to the
frequency compared. A band of no width, `total(onoise, 10, 10)`, is -0 V on any sweep.

### The five, on their own cases and one more

| Finding | Seen |
| --- | --- |
| D5-1 | Carrier with 15 % and 80 % of modulation: 20 kHz, 50 %. One low pulse in ten: 8.75 kHz, now with the note of uneven periods. A burst and a chirp: the mean, with the note. Noise of 5 % of the amplitude, also on a step at the middle: right. Pulses of 0.5 to 97 %: as before. Rest: D5-6 |
| D5-2 | `sqrt`, `^0.5`, `^(1/3)`, `^1.5` and `ln` of a negative curve are gaps, and any measurement over one says so. In AC `a^0.5`, `g^1.7`, `g^-0.5`, `ln` and `log10` agree with complex arithmetic to 2e-15 |
| D5-3 | Six kinds of parts of two terminals, the probe on the first or on the second: `i(R1)` is the same, and `i(R1.n)` its opposite. A MOSFET and a BJT ask for a terminal, in the order of the part, and each terminal is right |
| D5-4 | Bands on the edges, turned round, half given, in decibels, wholly or partly outside on a sweep to 100 MHz: right. Rest: D5-7 |
| D5-5 | Six pairs of quick reruns and four single ones with an expression and three measurements: the status line said only "No problems" and that it runs |

### After the join

- `i(part)` and the current that the operating point gives the sheet are the same, in sign and in size, for a source of voltage (alone and loaded), a source of current, resistors,
  a diode, a coil and a capacitor.
- Values on the sheet, the operating point in Properties, an expression and measurements stand together, through ten reruns of the transient.

### Smaller things

- Noise of 12 % of the amplitude makes 115 kHz of 20 kHz. The note is there, but the number is of no use.
- A step that rings, measured over the whole run, gives "less than one period", though it rings for several.

### Tests

Clippy of the core and the 14 tests of `measure` pass (10 s). The 354 model tests pass in 39 s, but in two runs of five one failed on this loaded machine; the one caught
was `turns`, "keeps every net at each of eight steps", at its limit of 5 s. It is not of this branch. The browser tests were not run again.

## Delivery 5, third time (6710f47)

Verdict: **FAIL**, by one finding, which one condition should close. D5-7 is repaired. D5-6 is repaired for the ring, the ramp and a swing up to four times larger.

### Finding

**D5-8. `frequency` still gives some wrong numbers without a note** (rest of D5-6; AR-20, 5.7). The note looks only at the times between rises. A large
swing beside small ones is spaced evenly, or there is one period and nothing to compare, and nothing is said. True: 20 kHz.

| Curve | Range | Seen, without a note |
| --- | --- | --- |
| 1 V at 20 kHz on 7 V at 1 kHz, **a run of the simulator** | 1 ms | **2.00 kHz**, duty 50 % |
| The same on 6 V | 1 ms; 0.3 to 1 ms | 2.00 kHz; 3.66 kHz |
| The same on 5 V | 0.3 to 1 ms | 7.75 kHz (the whole 1 ms has the note) |
| The same on 8 V | 1 ms; 0.3 to 1.3 ms | 2.00 kHz; 4.00 kHz |
| 1 V at 20 kHz and 0.6 V at 60 kHz in phase, **a run of the simulator**; 55 to 90 % alike | 1 ms | **59.9 kHz** |

2 and 4 kHz are the frequency of neither sine. The third harmonic was right with the rule before this one.

In each the rises that are counted differ much in height (about 0.7 V and 2.2 V in the last row). A note, or a reason, when the heights differ by more
than half would say it in all of them.

### What was tried and holds

| Curve, 20 kHz | Seen |
| --- | --- |
| Runs of the RLC ring at 19.86 kHz, voltage and current, five windows | 19.86 kHz in all; with 60 Ω, 19.42 kHz (true 19.43) or "less than one period" |
| Dying sine and ring about 5 V | right |
| PWM of 5, 50 and 95 %, ringing 10 to 60 % at 1 MHz, 400 kHz and 200 kHz, whole and in windows | frequency and duty right to 1e-3 |
| Saws, triangle, rectified sine (full and half), crossover distortion, three phases rectified, ripple of a converter with and without the jump of its ESR | right |
| AM of 15 and 80 % | right to 2e-3; at 95 %, 17.4 kHz with the note |
| Oscillator starting up | right to 2e-3 |
| Sine on a swing 3 and 4 times larger, on a ramp 5 times larger | right |
| Ripple while the converter charges | "less than one period": honest, though the ripple is there |
| `total` | outside, partly outside and without width: a reason, on a sweep to 10 GHz too; bands inside right to 1e-3 |

### Limits, told by the note

- **Noise.** 1 % of the amplitude is right on a sine; from 3 % on, the number is wrong with the note: 0.56 MHz at 3 %, 5.3 MHz at 5 %, 10 MHz at 10 % (white, at each of
  60 000 points; with 2 000 points 29 and 76 kHz at 5 and 10 %). On a square wave 1 % already gives 131 kHz. The duty stays within 1.2 % throughout. The rule before gave 20 kHz at 2.5 %.
- A dip in the middle of each level, from 10 % of the step, or a third harmonic of 25 to 50 %: 60 kHz, with the note.
- Second harmonic of 40 % or more: 40 kHz, with the note.
- Ringing past what was asked, 68 % at 400 kHz: at 5 and 50 % the note comes; at 95 % the duty reads 50 % **without** it, of D5-8's kind.

### Tests

The 15 browser tests of `curves` and `measure` pass in 103 s, the slowest 15 s on a loaded machine; the 14 of `measure` in the core pass in 8 s.

## Delivery 5, fourth time (3036f4e)

Only D5-8, against the two counts. **PASS with the repair 5fc00e1**, which the verifier wrote and another agent is to look at.

- D5-8 as reported is repaired: a sine with 45 to 90 % of third harmonic reads 20 kHz (also from a run at 60 %), 20 kHz on
  1 kHz three and four times larger is right and on five to nine times larger has a note or a reason, and the 95 % pulse
  with long ringing has its note.
- **D5-9, found and repaired in 5fc00e1.** Passes of the middle can be evenly spaced without the curve repeating by them:

  | Curve | 3036f4e, no note | 5fc00e1 |
  | --- | --- | --- |
  | 1 V 20 kHz on 2 V 5 kHz (run) | 10 kHz | 10 kHz with the note |
  | 1 V 20 kHz on 3 V 1 kHz, 5 ms (run) | 2 kHz | 20 kHz |
  | the same on 5 V (forged) | 2 kHz | 2 kHz with the note |
  | 20 kHz and 0.8 of 40 kHz (forged) | 40 kHz | 20 kHz |

  A count now also needs the curve, one of its periods later, to be within a quarter of its range of itself on the mean.
  `periods_of_uneven_curves_are_all_counted` holds the first and the last, and failed before the change. Every other case
  tried gives what it gave.
- Over thirty further curves for frequency, period or duty (discontinuous coil current and switch node, sine PWM,
  alternating duty, spikes, staircase, beat, FM, frequency step, class D, RC charge, rectified, gated clock): no other wrong
  frequency without a note.
- Left as it is: the duty of a curve that rests at a third level half way between the other two. A sine with an exactly flat
  dead zone of 0.15 reads 69.5 % with no note, the rest being taken as the high level. Its duty is 45, 50 or 55 % by how the
  rest is counted, so there is no one right number; the dead zone of two real diodes, run, reads 50 %.

Core `measure` tests: 14 passed in 16 s. Clippy and format clean. The browser tests were not run again: the change is in the
core alone.
