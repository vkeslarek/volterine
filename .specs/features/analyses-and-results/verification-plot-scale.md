# Scale of the plot (`fix/plot-scale`): verification

Verdict: **FAIL**. The controls do what the user asked for: his circuit's square wave is one press away and the horizontal
zoom no longer runs off to a million seconds. But "Show without them" shows the wrong range on an ordinary signal (P1, P2) and
outlives the run it was made for (P3), and a curve can be in view with an empty plot and no mark (P4).

Judged: e1e93de, by an agent that wrote none of it, in headless Chrome with real pointer events, on runs of real circuits
and on results written by hand into a project. AR-11 is read as amended on 28 December. The machine was heavily loaded.

## Faults

### P1. Peaks over a zero line: the axis shows nanovolts, and the zero line is what is cut

1. Pulse voltage of 0 to 5 V, `td` 1u, `tr` and `tf` 1n, `pw` 200n, `per` 50u, into 1 kΩ and 1 nF. Transient, 1 ms.
2. Plot only the voltage of the source. The line says "Peaks from 0 V to 5 V hide the rest."
3. Press "Show without them".

- Seen: the axis goes from 2.095 nV to 2.561 nV. The signal is exactly 0 V for 99.6 % of the time, and that is off the
  axis: the plot holds only the vertical edges. The line says that peaks "from 0 V" are cut. A decay to zero does the
  same: 1 kΩ and 1 nF after one pulse of 1 µs, 100 ms, gives an axis of 1.323 nV to 1.617 nV.
- Expected: an axis that holds the 0 V where the signal rests, and "Peaks up to 5 V"; or no offer.
- Where: `SpreadSearch::bounds` answers the middle of the last bin, not the value in it. The error is a billionth of the
  peak, which is everything when the rest is flat at zero. The three tests of a spread allow 1e-8 and so pass.

### P2. A decay that reaches the smallest numbers: the peak is called the rest

1. As P1, one pulse (`pw` 1u, `per` 1) into 1 Ω and 1 pF. Transient, 10 ms. Plot the voltage of the capacitor.
2. The line says "Peaks down to -3.416 nV hide the rest." Press the button.

- Seen: the axis goes from 4.5 V to 5.5 V and the plot is empty but for its left edge. The capacitor is at 5 V for 1 µs of
  the 10 ms.
- Expected: the rest is 0 V and the peak is 5 V.
- Where: two rows that differ by less than about 1e-315 make `length / (high - low)` infinite in `Histogram::take`; zero
  times that is `NaN`, no total reaches its target and `reaching` answers the top of the range. The run holds two such
  values in 187 rows. The 1 ms run of the same circuit holds one and is not hit.

### P3. The cut stays when the circuit changes, and hides the new run without a word

1. The circuit of P1 with `v1` at 1 V. Plot the voltage of the source, run, press "Show without them": 0.9 V to 1.1 V.
2. Set `v1` to 1.5 V and run again with Ctrl+Enter.

- Seen: the axis stays at 0.9 V to 1.1 V, the plot is empty, and the line about peaks is gone with its "Show them". One
  arrow is left, at the corner; the pointer reads 1.5 V.
- Expected: the cut follows the rest of the new run, or lapses and shows all.
- Where: a cut is only a typed range equal to the rest (`Peaks.hiding`). With another rest it is no longer known as a cut.

### P4. Between two rows the curve vanishes, and nothing says where it is

1. A DC sweep of 0 to 9 V in ten points, a voltage of 3 V to 3.9 V.
2. Turn the wheel six times over the middle, to 3.27 V .. 3.88 V.

- Seen: an axis of -1 V to 1 V, an empty plot and no edge mark, while the pointer reads 3.353 V. The same with the values
  set to 0..1 and the scale to 3.2..3.8: the line passes above, unmarked. Any curve does it when zoomed between two rows.
- Expected: the line between the rows is in view, so the axis holds it, or a mark tells of it.
- Where: `Traces.reach` and `Peaks.beyond` look only at rows inside the view. The first is on `main` too; the marks are
  new, and they are what promises that nothing leaves the frame unsaid.

### P5. Many peaks get one mark

1. 200 spikes of 2 A over a square wave of 36 mA, in a plot 808 pixels wide (one every 4 pixels). "Show without them".

- Seen: one arrow, at the left end. The other 199 cut peaks have none. Real trains do the same: the circuit of P1 run for
  10 ms, 200 pulses, has one mark upwards.
- Expected: marks along the whole stretch where peaks are cut (AR-11: "mark those cut at its edges").
- Where: `Peaks.runs` measures the distance to the last peak it joined, not to the mark, so a chain never ends.

### P6. While a run grows, the vertical zoom has no end

1. Start a transient of 10 s. While it runs, turn the wheel out with Shift, 30 times.

- Seen: an axis of -2.12 MV to 2.11 MV on a signal of 5 V. It stays so when the run ends, and the wheel then goes no
  farther out but does not come back to the data either. This is the user's complaint, on the other axis. A signal
  without a finite value has no end at any time.
- Expected: the stop that AR-11 asks for ("SHALL stop at the data").
- Where: the vertical limits come from the spreads, which are not asked for while a run grows.

### P7. After a shorter run the plot is empty and four of its controls are dead

1. Run 1 ms, set the scale to 0.4 ms .. 0.6 ms, run 100 µs.

- Seen: an empty plot at 0.4 ms .. 0.6 ms. The wheel outwards and `-` do nothing. The bar shows its window at the end of
  the run, where the view is not; dragging the window's end to 0.3 and pressing the bar at 0.1 of its length leave the plot
  empty. Only "Fit", `F`, the fit button of the axis and a double click on the bar lead back.
- Expected: data in sight after a new run, or zooming out that reaches it.
- Where: `PlotLimits.sized` never widens a view that is already wider than the data, wherever it is.

## Frictions

- "Peaks up to 2.05 A" when there is one of -2.05 A too: a side is told only from half the height of the rest. The mark at
  the lower edge is there.
- The time in a mark is that of a column of pixels, written with four digits: a peak at 0 s is "at 651 ns", one at 100 µs
  "at 99.61 µs". The value is exact.
- With one row the scale has no limits: a pan went to -8 ks. The lone point is not visible (nor on `main`).
- After a typed range that holds the whole run and far more, such as -1.49M to 0.99M, the bar's window and its left end do
  not move.
- An end of the bar's window dragged past the other leaves a view of a millionth of the last one, which P4 then empties.
- The right button also drags the bar: a press moves the view.
- In an area 180 pixels high, a drag of 500 pixels up an axis jumps back to where it began; 400 magnifies.
- With the line "before the last change", a frame has 30 pixels at 180 and none at 150; Bode panes have almost none at 180.
- By keyboard an axis can be zoomed and fitted, but not panned or typed, and the bar is not reached.
- An offer is made for a pulse train, whose pulses are the signal. It is only an offer, and "Show them" undoes it.

## What holds

- **Reach.** Sixty turns of the wheel out end at the data with 2 % beside it, on linear and logarithmic scales, in both Bode
  panes, on a DC sweep run downwards, on two units, from 1e-12 s to 1e12 s and from 1e-18 A to 1e30 V. "Fit" came back
  from every state tried.
- **Peaks.** The user's kind of signal (36 mA under 2.3 A) is told, cut and restored exactly; so are a start-up transient and
  a downward sweep. A slow exponential gets no offer. A cursor on a cut peak reads 2.3 A at 100 µs. The line goes when its
  signal leaves the plot.
- **Thinning and clipping.** 4,000 random curves (spikes of one row, noise, gaps, vertical edges, points 1e7 pixels away),
  the height drawn in each column against the whole line: none missing, none added, differences under 1e-9 pixels.
- **Looks.** Nothing covers a curve, a number or a reading, light and dark, at 180 pixels and in the whole window. At 150 see
  the frictions.
- **Speed.** Side by side with `main`, twice each, 10 million rows and six curves: 95th percentile of a frame 50 and 33 ms
  on both; new points 12 and 25 times a second against 17 and 25. The measure of a column holds the lock for 3.4 s with two
  curves of 10 million rows, once after a run is opened or ends. The window does not freeze (no frame over 200 ms), but new
  points and the values at the pointer wait those 3.4 s; six curves wait longer.

## Gate

Once, on the merge with `origin/main` (3adfa35, documents only, no conflict), undone afterwards: fmt, clippy, build and lint
clean; 67 Rust tests, 71 browser tests. Of 120 model tests the two random ones of `wires.test.ts` ran out of 5 s and pass
with a limit of 60 s.

## Not judged

The native window, AR-41 to AR-43 as figures (loaded machine, headless Chrome), exports and measures (not in this branch),
touch.
