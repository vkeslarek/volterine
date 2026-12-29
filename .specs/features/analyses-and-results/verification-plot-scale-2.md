# Scale of the plot (`fix/plot-scale`): verification 2

Verdict: **FAIL**. Six of the seven faults of verification 1 are repaired, and the range without peaks is right on every run
tried. Three values or signs are wrong: a mark under the plot tells a wrong value (Q1), many close peaks are told as one (Q2,
the rest of P5), and in a low area an old result no longer says that it is old (Q3).

Judged: bffae2a, narrowly: P1 to P7, the frictions taken up and what the repair could break. In headless Chrome with real
pointer events, on real runs unless said, by an agent that wrote none of it.

## Faults

### Q1. A mark at the lower edge tells a value that is not the farthest

1. Pulse voltage of 0 to 5 V, `tr` and `tf` 100n, `pw` 5u, `per` 10u, into 1 kΩ and 100 nF. Transient, 50 ms.
2. Plot the voltage of the capacitor. The line says "Peaks down to 0 V hide the rest". Press "Show without them".

- Seen: the mark at the lower left says "1.188 V at about 30 µs". The curve starts at 0 V, as the line beside it says.
  On a hand-written dip to -5 A the mark says "-1.925 A".
- Expected: 0 V, and -5 A.
- Where: `Peaks.beyond` takes the greatest of a column when that is beyond the edge. Under the lower edge the farthest is the
  least. New in this repair: before it the least was taken there. Upper marks are right, and so are curves of few rows.

### Q2. Pulses closer than a pixel are told as one peak (the rest of P5)

1. The circuit of P1 (5 V, 200 ns every 50 µs), only the voltage of the source, cut. Run 40 ms, then 100 ms.

- Seen: at 40 ms, 800 pulses in 808 pixels, nine marks, each of one peak ("5 V at about 4.93 ms"). At 100 ms, 2,000 pulses,
  one mark at the left end: "5 V at about 100 µs". At 10 ms, 200 pulses, it is right: 67 marks that count three each.
- Expected: marks along the stretch, and no count, or "one", where the pixels cannot tell.
- Where: columns beyond the edge that follow one another are `joined` into one peak, though the curve came back within each.
  The least of the column is known and says so.

### Q3. In an area of 240 pixels or less an old result looks new

1. Run, change a value of the drawing, drag the divider until the area is 240 pixels high or less.

- Seen: "before the last change" and its "Run again" are gone. The head still says "Done in 1.2 s" in green over the curves
  of the drawing as it was. "Stopped at …: what came is kept" and "The analysis failed at …" are hidden by the same rule.
- Expected: AR-07: the result stays "marked "before the last change", with a button that runs again".
- Where: `@container results (max-height: 240px)` in `theme.css`. A word in the head would keep the room and the mark.

## P1 to P7

| | Now |
|---|---|
| P1 | Repaired: -5 mV to 5 mV about the 0 V line, "Peaks up to 5 V" |
| P2 | Repaired: the same on the RC of 1 Ω and 1 pF |
| P3 | Repaired: `v1` from 1 V to 1.5 V moves the cut to 1.35 V .. 1.65 V. It also follows a signal added and taken away, and stays with its plot through the tabs of the analyses and an undo of the drawing |
| P4 | Repaired: on the sweep of ten points (hand-written) the line between two rows fills the plot at every zoom, and a line that passes over the frame has its mark |
| P5 | In part: Q2 |
| P6 | Repaired: thirty turns out during a run end at -0.4 V .. 5.4 V, and the scale at the rows there are |
| P7 | Repaired: 0.4 ms .. 0.6 ms becomes the whole of a run of 100 µs |

## What was asked

- **Small ripple on a large level.** 100 mV on 5 V after a start from 0 V fills 18 of 146 pixels once cut (3 before); 5 mV
  is a line of 2 (1 before). Better than no offer, but "hide the rest" then promises what the button does not show: the
  axis is never narrower than a tenth of the level at each side. `+` goes on from there. A friction.
- **"Show all"** in the upper pane of a Bode plot brings both panes back.
- **A low area.** At 200 pixels and less the names and the line with "Show them" are hidden. All 20 marks stay in sight down
  to 150, and "Fit" in the head lifts the cut. Nobody is left without a sign.
- **An infinite value** is "—" in the table and at the pointer, not "NaN", and a gap in the curve. "—" is also what a place
  without data shows, so nothing tells that it was infinite. Hand-written; no run gave one. A friction.
- **The measure without the lock.** Two curves of 10 million rows take 3.1 s with four passes. New points came after 89 to
  212 ms and the value at the pointer after 76 to 85 ms all the while; no frame took over 200 ms.
- **`curves.test.ts`, "leaves the view to the person while a run goes".** It passed in the
  suite and four times alone on this loaded machine, and every assertion holds of what the program does. A weak test: it
  waits a fixed 600 ms twice, and the last text only the default second. I did not see the failure, so which line failed is
  the author's to say; if it was the tab in view, that would be a fault.

## Frictions

- A typed range does not outlive a run: 0 to 10 V becomes -0.4 to 5.4 V at the next run of the same circuit, and 0 to 5.5 V
  is moved to -0.1 to 5.4 V. A person who holds an axis to compare runs loses it each time, without a word.
- Bode panes at 180 pixels: the phase and the frequencies are below the edge, and only the thin scroll bar goes there: the
  wheel over the plot zooms.
- A frequency axis made linear zooms out to 1.45 GHz for data to 1 GHz: the margin is still that of the logarithm.
- A result written by an earlier version whose blocks hold an infinite value loses its curve on the bar, with an error in the
  console (hand-written).

## Gate

On the merge with `origin/main` (fe6ffe3, no conflict), undone afterwards: build and lint clean, 143 model tests (limit of
60 s), 77 browser tests. The Rust tests were not repeated: the coordinator reports them green on this Rust code, but the merge brings
changes to `netlist.rs`, which were only built here.

## Not judged

The native window, speed figures (loaded machine), touch.
