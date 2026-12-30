# PASS: the sheet as one moved layer, and a plot's zoom on held data (`perf/sheet-layer`)

Judged 2026-12-29 at 74f750f, with the repair below, in Chromium; the desktop window was not opened.

- During and right after a move: a click takes the part under it, a drag moves it to the right place, the point under
  the hand stays, a wire laid ends where it was clicked. Deletion and undo show at once. A part or wire in the hand and
  a selection box are painted sharp at each step.
- The whole sheet stays covered and answers the pointer when zoomed out; a drag of 600 pixels paints twice on the way.
  Fit, another tab, a resized window and the dark theme are right, sharp at rest: beside the sheet without a layer only
  the smoothing of edges differs.
- The layer is 2.25 times the sheet and is always held: about 60 MB on a window of 3840 x 2160 pixels, by arithmetic.
- Cursors and readings on held data are exact, from the core; the curve alone is coarser, less than twice, until 200 ms
  of rest. Nothing says so, and nothing need: it lasts less than the words would.
- Values that change while the sheet moves are painted into the moved picture, by reading; not tried with a live run.

Repaired: with something in the hand every line was styled anew at each step of a zoom, which `main` does not do.

`SHEET_LAYERED = false` gives the way of `main` back, and the browser tests pass so too.

Model 352 of 352; ten browser files, 115 of 115.
