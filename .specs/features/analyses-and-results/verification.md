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

## Delivery 6, the board (84ff4bb)

**FAIL**, on seven findings. The numbers are right, the page leaks nothing, and saving, reopening and running again hold.

### Findings

| # | What | How it was seen |
| --- | --- | --- |
| D6-1 | **Looking asks to save.** The wheel, F and a cursor count as changes of the person: the tab gets its dot, and closing asks "It has changes that are not saved". Hovering, going to another analysis and running again do not | Open a project, one turn of the wheel, close |
| D6-2 | **A board of a newer version is written over after one turn of the wheel and a save** (AR-48 leaves the file until the person saves a board). Same cause as D6-1: a view counts as a board of one's own | `plots.json` with `version` 9, open, wheel, Ctrl+S |
| D6-3 | **`Fewer bins` breaks the histogram.** 500 bins halve to 250, 125, 62.5, 31.25: the core refuses the fraction, the bars stay those of 125 under "62.5 bins", and the status line shows `invalid type: floating point`. It is saved, so it comes back at the next open. `bins` read from the file is not checked either | `More bins` four times, `Fewer bins` three |
| D6-4 | **A refused count is asked again for ever**: 84 refusals in 5 s with nobody touching the page, each asking for all the results again. The refusal refreshes the results, whose new summary runs the effect of `useStatistics` once more | The state of D6-3, left alone |
| D6-5 | **A histogram or a scatter of 10 million rows takes 0.9 to 1 GB in the app for each request, and requests pile up.** Every column is read whole and then copied twice, as rows and as pieces, even for a hundredth of the run. Dragging a cursor asks at each move without waiting: 2.8 GB. AR-43 allows 15 MB a signal | Six plots and a histogram of 10 million rows: 391 MB before, 1306 one histogram, 1382 one scatter, 2177 three at once, 2803 in a drag of B |
| D6-6 | **Undo and redo of the board lose curves.** (a) Carry `vb` to a plot, press `va` in the signal list, undo, redo: `va` is gone. (b) Add a plot, take a curve out, undo, redo: the plot is again as first made, and by the code its measurements and cursors go the same way. The step keeps whole lists and the plot as it was when added | Model `Board.undone` |
| D6-7 | **A plot dropped on the one below goes back where it was.** The top one has to be dragged 14 rows, past the whole of the next, before anything changes; 4, 7 and 8 rows do nothing. Nothing shows during the drag where it will stand | Two plots of the whole width, drag the first onto the second |

### Frictions

- Under the sheet a plot added goes below what is in view and the board does not scroll to it: nothing seems to happen.
- A curve let go on a plot of another analysis does nothing and says nothing.
- A histogram and a scatter of an AC run offer `wrap phase`.
- In a half-width plot the corner that sizes it covers the button that removes the last measurement.
- A probe renamed `vc` to `vout` and then deleted is said as "`vc` removed from the drawing".
- A scatter takes one row in N, so a peak of one sample is not in it (5 V in 100 000 rows: 0 V shown). It says how many of the
  points it shows. With A and B between two rows it says that the curve has no value there.
- Places are not checked when `plots.json` is read: a negative width and row 1 000 000 are taken and saved again.

### Memory

No leak was found in the page. Ten times open, a board of six, zoom, run, save, close (headless Chrome, after collecting):

| | Before | Closed once | Closed 10 times |
| --- | --- | --- | --- |
| Script heap | 6.5 MB | 9.7 MB | 11.0 MB |
| Elements | 442 | 446 | 446 |
| Listeners | 222 | 235 | 235 |
| Canvases | 0 | 0 | 0 |
| Renderer | 115 MB | 126 MB | 154 MB |

The renderer stood at 147 MB after the third time and 154 after the ninth; the heap grows by about 0.15 MB each time.

Six plots of three curves over 10 million rows: script heap 6.5 to 10.7 MB, renderer 96 to 153 MB from the empty page, 20 MB of
it for the last five plots, and 163 after twenty zooms. The app grew by 30 MB. AR-43 holds for curves; D6-5 is what breaks it.

The browser suite in one run, one worker, under the same 3 GB: **133 passed in 443 s, with at most 850 MB**. The kill at 3 GB
did not come back, so its cause is not known; nothing seen here points at the board. Chrome was not always counted in that scope.

### What holds

- Histogram against closed forms: a sine on uneven steps within 4e-7 of the arcsine law in 40 bins; a square at 30 % gives 0.700
  and 0.300; a DC level is all in one bin; a ramp on uneven steps gives ten equal bins; a gap of a quarter is said as 0.25; a
  logarithmic scale is weighed by decades.
- Scatter: `2x + 1` gives 2, 1 and r = 1; a circle r under 1e-8; `t²` against `t` the slope, height and r = 0.96825 of the
  integral; a vertical cloud and a single point have no line; a flat one has no r.
- Smith: 0.9388 at -156.6 degrees with 75 ohm reads 2.47 - j15.5 ohm, worked by hand; polar gives the same point. Both kept.
- Add, title, size, duplicate, delete, a curve carried, linked and unlinked range and cursors; the drawing's undo leaves the board.
- The board in dark and light, under the sheet and over the window, reopened the same; two projects each with their own.
- A probe renamed, deleted and brought back by Undo; another analysis added; measurements, an expression, CSV, SVG and PNG
  from the fourth plot.
- `plots.json` broken, of another kind or newer is named and left by a save with no change; gone, the project opens with the plots
  of its results. A save that fails is said, keeps the dot, and the next one clears both.

### Tests

The two of browser `board` take 8.8 and 3.5 s, and none of delivery 6 repeats another. Over 20 s, both already on `main`: browser
`scale`, "keeps in sight, in a low area, what has to be said of a result" (61 s) and "is worked by the wheel, the axes, the bar and
the keys, and shows the wave the peaks hide" (23 s). Not run: the native window, and the rest of the gate.

## Delivery 6, second time (9b00897)

**FAIL**, on two findings. D6-1 to D6-6 are repaired, D6-7 for the pointer only.

### Findings

| # | What | How it was seen |
| --- | --- | --- |
| D6-8 | **Undo after a run puts two plots in one place, one over the other.** The plot a run makes is added to every remembered board where it is free on the board of now, not on those. Undo of a delete brings the old plot back under it; redo of an add does the same | Page: delete the AC plot, run AC, undo: both at column 1, row 8, 12 by 7. Model: `started` after `removed` and `undone` |
| D6-9 | **ArrowDown never moves a plot past the one below** (what is left of D6-7). The handle still calls `Board.placed`, a row at a time, and the plot rises back. Each press adds an undo step that shows nothing and marks the project unsaved. ArrowUp works, by taking the place | Page: nine ArrowDown on the top plot, nothing. Model: nine presses, same places, nine undo steps |

### The seven

| # | Now |
| --- | --- |
| D6-1 | Zoom and cursors leave no dot, closing a tab does not ask, and both come back at reopen, after closing the tab and after closing the window. A write refused by the folder does not hold the closing and is said in the status line |
| D6-2 | A newer file is left by a look with Ctrl+S and by closing. After a change the dialog asks: `Keep the file` leaves it, `Replace it` writes, Escape leaves the file and the dot, `Save and close` asks before the tab goes. A broken file is left by a look too |
| D6-3 | Bins are whole numbers from 5 to 500, also from the file |
| D6-4 | A refused request is made once: with the core made to refuse 80 bins, one request in 3 s; 40 bins draws again |
| D6-5 | 10 million rows: the app stays at its 304 MB for a histogram, a scatter and three at once; in the page, dragging B for 60 moves with both shown stays at 395 MB with one request out at a time, and the last position is the one counted. The numbers are those of the first verdict |
| D6-6 | 400 random boards of 40 changes (add, copy, delete, move, size, carry, curves, zoom) and 8000 undos: each gives the board that was, and nothing overlaps |
| D6-7 | A plot gives way past half its height, over several plots, with a preview; let go outside the window it lands at the end or the top; Escape and a run that ends during the drag leave a whole board |

Fields still open at Ctrl+S enter the save: the title of a plot, a param, the name of a part, of a probe and of a net. A
measurement typed and not yet added stays in its field.

### Frictions

- While a new count is made the old numbers stand under the new label: "between A and B" over those of the whole run, for
  about ten seconds at 10 million rows in this unoptimised build. A refused count likewise leaves 40 bars under "80 bins".
- What was refused once is refused until the next run, even when the cause has passed.
- Going to another project and back moves the board to its selected plot instead of where it was scrolled.

### The board's journey

20.4 s here with the machine at a load of 16:

| Part | Time |
| --- | --- |
| The first page, which waits for the catalog | 9.5 s |
| Drawing the circuit and its first run | 3.9 s |
| Everything done to the board | 3.3 s |
| Save, open again | 2.1 s |
| Run again | 1.6 s |

The first page can go to `beforeAll`, as `scale` now does: that is half of it and no behaviour. Without losing one, the third
plot made and deleted can go too, the one added under the sheet being deleted the same way: about 0.3 s. The rest is each held
nowhere else in a browser. In "a histogram and a scatter" the AC run
serves only the absence of `wrap phase`.

`scale` now takes 9.7 and 9.0 s and passes; the model tests of the board and of the results pass. The native window and the rest
of the gate were not run.

## Delivery 6, third time (075bcd4)

**FAIL**, on two cases left; D6-8 and D6-9 as reported are repaired. Checked in the model alone: 600 random boards, 30 000 changes,
1266 runs in between, 10 536 undos each redone.

- **D6-10: a run of S parameters can still put a plot over another.** `Board.started` looks for a free place for the first plot,
  7 wide, and puts the Smith chart in the 5 columns beside it without looking. With a transient plot at column 9, row 1, 4 by 7,
  the chart lands on it. It is the
  only cause: without S parameters 800 more boards, 1727 runs and 20 507 undos gave no overlap; with them all 36 began at such a run. The place to look for is one of the two together, 12
  wide.
- **D6-11: ArrowDown does nothing where there is a gap under the plot** (174 of 1717 presses with a neighbour below; ArrowUp 19 of
  2084). A plot 14 high at the left, one 7 high at its right, one of the whole width below: ArrowDown on the right one gives the
  same board. `nudged` goes down by the height of the next plot, from where the plot stands and not from where the next one is.

What holds: redo brings back every content; the arrows pass neighbours stacked without gaps, of six sizes, one a press, both ways
to the end; the 3180 presses with nowhere to go, a side step at the edge and a size at its limit give the same board, with no
undo step and nothing to save.

## Delivery 6, fourth time (4de31ec)

**PASS.** D6-10 and D6-11 are repaired in 4de31ec, written by the verifier. The two plots of S parameters take one place of the whole
width, and every change that adds or places plots, every run and every undo ends in the settling that lets none cover another. An
arrow takes a plot to the far side of its neighbour, measured from the neighbour. The model row "no plot ever covers another, and
an arrow passes the neighbour or does nothing" (60 random boards, 0.3 s) replaces the fixed one; it failed for each cause alone,
and holds over 4000 boards. All model tests, lint and the two browser tests of the board pass.
