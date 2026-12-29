# Polish: the arrangement of the plots

**Status**: accepted by the user with D2 of `survey.md` (2026-12-29). Short on purpose: the reasons and the picture
are in `survey.md`, section 3; this says what is built, in which part, and what is left free for `live-and-fast`
and its bench view. Nothing of the numbers changes: the same requests, the same renderer, the same `plots.json` with
fields added.

## 1. What a result looks like after the three parts

```
┌ Transient │ AC │ …   2 ms · 916 points · Done in 3 s      [ run slot ]                    ⤢  ✕ ┐  the top line
├──────────┬───────────────────────────────────────────────────────────────┬────────────────────┤
│ Signals  │ ✥ move  ⬚ zoom  ⊢A  ⊢B  ⚑ mark │ ⤢ fit  ↕ fit height │ + plot ▦ ⤓ │ Readings         ‹ │  the tools row
│          │ ┌─────────────────────────────────────────────────────────┐   │ A 1.20 ms  B 1.40  │
│          │ │                      curves                             │   │ vout 4.53 V  4.61  │  the plot
│          │ └─────────────────────────────────────────────────────────┘   │ mean vout  4.53 V  │
│          │ [═════ the whole run ════▓▓▓▓═══════════════════════════]     │ + measure          │
└──────────┴───────────────────────────────────────────────────────────────┴────────────────────┘
```

## 2. The three parts before the release

| Part | Item | What changes | What goes away |
| --- | --- | --- | --- |
| 1. The top line and the heights | A12 | One line holds the analyses, what the result holds, the state of the run and its notes (`ResultsHead`, `RunBar`, `RunState`, `ResultNotes` drawn in one row; a note that does not fit folds to a sign with the words as its title). `PlotLayout` gives the heights in this order: the bar of the whole run whole, the axis, then the curves with all the rest. Under the sheet at 1360 × 820 the curves get at least 60 % of the area's height. | The second line of the head; the bar cut at the bottom. |
| 2. The tools row | A5 | One row of picture buttons over the plot: move, zoom to a box, cursor A, cursor B, marker; then fit, fit height; then add a plot, table, export. One of the first five is pressed at a time and says what a drag or a click on the plot does; **move is the one pressed at the start**. A model `PlotTool` holds which, per result; `PlotGestures` asks it. The keys stay (A, B, M, and the ones of today) and are in the titles. Ctrl with a drag and the middle button keep moving, a wheel keeps zooming, in every tool. | The sentence "A and B over the plot put a cursor, M a marker."; a plain drag as zoom. |
| 3. Readings, and one way to measure | A6 | The panel at the right becomes **Readings**: the cursors' values and each measurement as one line, "name value", the formula as the line's title. It is folded when it has nothing and opens at the first cursor or measurement; a strip of 24 px brings it back. One button "+ measure" opens one list (the kinds that fit the result's analysis only); its last entry is "A formula…", which opens the field. | The sign beside each name in the legend; the two lists and the `fx` field always in view; the measures of another analysis that only refuse (Mean on an AC curve). |

The board of cards stays the container in these three parts: a result still opens as one card, cards can still be
added, moved and sized. Each card loses its own sentence and measure form (they are the Readings' now, one per
result, for the card that was touched last) and keeps its head.

## 3. The fourth part, after the release if time is short

Panes stacked over one time axis as the form a result opens in, the board as a second arrangement behind one button,
`plots.json` keeping which; and one undo: Ctrl+Z undoes the last thing done, on the sheet or on the plots, and the
second pair of arrows goes. It is **M** and touches `BoardDocument`, `Board`, `History` and `Keyboard`.

## 4. With it, because it is a wrong reading: the axes (A16)

Two axes of one pane that hold spans of the same kind (both plain numbers with no prefix apart, the larger span at
most twice the smaller) take the same limits and the same ticks, so equal values are drawn at one height. An axis
whose curves have no unit is named `signal`. Each name in the legend carries a small mark of its side when the pane
has two axes. The same holds in the PNG and the SVG, which use the same layout.

## 5. Left free, and for whom

| Place | Left for | Rule here |
| --- | --- | --- |
| **The run slot** of the top line, between the words of the result and the window buttons | `live-and-fast` T10 (Pause, Continue, Stop), T11 (Follow), and the bench strip B1 to B4 (the clock of the simulated time, the pace) | Part 1 makes the slot a component of its own (`RunSlot`) that today holds Run again and Cancel. Nothing else is put there. |
| **The corner of the plot** inside the frame, top right | T6 (the mark "Fast · 2 µs") | The tools row is outside the frame; no button is drawn in that corner. |
| **A kind of pane** | The scope, bench step 2 (B5 to B7) | The kinds of plot stay a list in one place (`Plot.ts`); a new kind brings its own body and uses the same tools row and Readings. Part 2 does not assume that a pane has the run's time as its axis: the tool asks the pane what a drag means. |
| **A line of the Readings** | T6 (`~` before a number of a fast run), VL-12 ("so far") | A reading is a record `{ name, value, unit, mark }`; `mark` is empty today. The words before a value are written in one place (`Readings.ts`). |
| **The sheet** | The values of the moment and the colours of the levels (B2, B3) | Nothing of this feature draws values on the sheet. |

## 6. What is not decided here

The look of each picture button (taken from the icon set already in use); the exact heights, held by the test of
part 1 as shares and not as pixels; the fourth part's details, written when it is planned.
