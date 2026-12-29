# Scale of the plot (`fix/plot-scale`): verification 3

Verdict: **PASS**. The three faults of verification 2 are repaired, and none of what these repairs touch was found wrong.

Judged: 9169ca6, narrowly: Q1, Q2, Q3, the typed range, the linear frequency axis, the infinite value, and what the repairs
could break. In headless Chrome with real pointer events, on real runs unless said, by an agent that wrote none of it. The
gate was reported green on this commit and was not repeated.

## What was seen

| Point | Steps | Seen |
| --- | --- | --- |
| Q1 | supply start-up of 50 ms, cut | "0 V at about 30 µs". The hand-written dip: "-5 A at about 499 µs". Pulses down to -5 V: ten marks, all of -5 V |
| Q2 | 5 V, 200 ns every 50 µs, source, cut | 1 ms: 20 marks of one. 10 ms: 67. 40 ms: 80 along the whole width, "up to 5 V, from about 20 µs to about 470 µs". 100 ms: 80, the same way. No false count |
| Q2, the reverse | plateaus of 40 µs and 1.5 µs, hand-written | one mark each |
| Q3 | value changed, area of 320, 241, 240, 200, 150 px, and 180 px in a window 800 px wide | above, the line; at 240 px of query height and below, a sign and "Run again" in the head, in reach. Undo takes them away, redo brings them back, the button runs |
| Q3, stopped | a run cancelled, then a value changed, 180 px | signs for "before the last change" and "Stopped at 47.25 ms: what came is kept." |
| Typed range | 0 to 10 V and 0 to 5.5 V, run again | stay. 0.4 to 0.6 ms stays through runs of 2 ms and of 100 µs |
| Its way back | the run of 100 µs; also 0 to 4 V over data of 5 to 40 V | the pane says it is empty; "Show all" and Fit bring the data back |
| Not typed | a box, then a shorter run; typed, then the wheel, then other data | comes back inside the data |
| Typed, then cut | run again, "Show them" | the cut stays; the typed 0 to 10 V returns |
| Linear frequency | Bode 10 Hz to 1 GHz, linear, wheel out | -20 MHz to 1.02 GHz |
| Infinite value | hand-written: `inf`, `-inf`, none, 1e301, 1e-310 | the table and its copy tell `inf`, `-inf` and none apart; curve and bar are drawn; no `NaN` in a path |

P1, P2, P3, P6 and P7 were run again on the way and hold.

## The two things to weigh

- **A lone column with several peaks reads "5 V at about 501 µs"** (three pulses 0.3 µs apart, hand-written). True enough: the
  value and the place are right, "about" is as wide as the column, and it claims no count. Zoomed in, the three marks read
  500.1, 500.4 and 500.7 µs.
- **The re-pinned test** is right. It still holds a view drawn with the pointer to a shorter run, as it did, and adds that a typed
  one stays, that the empty pane says so, and that Fit and "Show all" bring the data back. `docs/keys.md` states the rule.

## Frictions, not faults

- "many peaks" is said of two: 100 pulses in 10 ms give 50 marks of two pulses each, all "many peaks". "Several" would be true.
- The pointer and the cursors A and B still show a dash at an infinite value where the table says `inf`. No real run was found
  to give one.
- At 240 px and below, "before the last change" is an icon; its words need the pointer to rest on it.
- Known from verification 2: two panes need the scroll bar at 180 px and below, and a ripple of 5 mV on 5 V is flat after the cut.

## Not judged

- "The analysis failed at …" as a sign was read in the code and in the test of the branch, not run here.
- The gate, the native window, and the parts of the feature outside the list above.
