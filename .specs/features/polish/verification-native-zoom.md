# PASS: the zoom of the sheet and of the plot in the desktop window (`perf/native-zoom`)

Judged 2026-12-29 at d256391, with the repairs below. Read whole and worked in Chromium; the desktop window was not
opened, so its gain is not measured here.

- A notch is 1.25 on the sheet; lines, pages, Shift, a small turn and a pinch each zoom by their share, all of one
  frame at once with none lost, and none is left to the page.
- From the farthest zoom to the nearest a wire is between 1 and 6.5 pixels wide all the way; fit leaves it right. What
  the hand takes is found from the view itself, never from the late width. A wire laid after a zoom ends under the hand.
- What the recorder writes: the name of the web view, the window's size, the renderer, times and turns; nothing of a
  project or a person.

## Found and repaired

- An event zoomed one notch at most, and web views join the turns that wait: a late window lost turns.
- While the hand turned, lines and marks could be drawn several times too thick or too thin.
- The recorder wrote to a fixed path of Linux; it writes beside where the sample was, and prints the path.
- Its own wheel turned over the canvas, which does not hear it; the core tests did not compile.
- `typed.test.ts` read the marks before they took their size.

Model 349 of 349, clippy of all targets clean, browser `app`, `operating`, `scale`, `results`, `measure`, `typed` and
`curves` pass.
