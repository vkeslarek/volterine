# Polish: tasks

**Status**: for the queue. The user accepted D1 to D6 of `survey.md` (2026-12-29). Items are those of `survey.md`
(A1 to A19), the arrangement is `design.md`. **Sonnet writes each task; Opus judges; an author never judges their
own.** One task is one commit. Sizes: **S** up to about 150 lines changed, **M** up to about 500.

Rules for every task: the fewest tests for the most behaviours, none slow (a test that needs a long result makes
one with `sample_result`, never a run); a repair is one general rule, never a case for one part or one name; what
cannot be done is refused in words, never a silent value; no machine path and no personal data in a file.

## 1. Order

Two lanes can run side by side; within a lane the order is the order of the table. A task lists the files it
shares with others: two tasks that share a file are never open at once.

1. **Waits and wrong numbers** (A1, A4, A17): W1 to W5 and N1 to N5.
2. **The plots** (A16, A12, A5, A6, A15): G1 to G6.
3. **The rest of the first-release list**: R1 to R10.
4. **The potentiometer**: Q1.
5. **What the second walk adds, by worth**: X1 to X5. The rest of section 5 of the survey stays after the release.
6. **The judge and the gate**: V1.

## 2. Waits (A1). Lane: core

Each task prints its gain as it lands: the table of section 2 of the survey, from the speed program, in the
commit's message (work counted: rows read, requests; no time is held by a test).

| # | Size | Task | Files (shared with) | Test |
| --- | --- | --- | --- | --- |
| W1 | S | The count of rows read: `ResultReader` counts the rows it reads from the column files for one answer, and the speed program prints it for a window, a spread, a summary and a mean at 0.5, 2 and 10 million rows. No behaviour changes. | `results/reader.rs`, `sample_result.rs`, `ui/tests/speed` (W2 to W5) | `core` `results`: the count of one window of a made result is the rows it must read today. Printed table in the commit. |
| W2 | M | S1: the pyramid gets levels (each 16 times coarser than the one below, up to one that fits a screen), written while the run goes, as the first is. `ResultStore::rows_of_pixels` reads the level whose extents are nearest under the pixels asked. A result written before has its levels made once at its first opening. | `results/pyramid.rs`, `column_writer.rs`, `manifest.rs`, `store.rs` (W3, W5; **live-and-fast T3, T13, bench B7**) | `core` `results`: the window of a made result at four widths equals the plain minimum and maximum of each pixel; the rows read stay under one bound from 0.5 to 2 million rows; a peak of one row is seen at every level. |
| W3 | M | S2: the spread of a curve is read from the pyramid's extents, not from the rows, and the page asks for it once for a set of curves and a result's length (not again when a curve is added: only the new curve). The range never moves by itself after the first drawing. | `results/spread.rs`, `store.rs`, `ui/src/hooks/usePlotData.ts`, `model/PlotLimits.ts` (W2; G1) | `core`: the spread from the extents equals the plain one within one extent; rows read bounded. `model` `plot-scale`: adding a curve asks for one spread. |
| W4 | S | S3: the summary of a result is answered from the manifest; no column is read to list or to grow. | `results/reader.rs`, `store.rs` (W1) | `core`: rows read by `results` is 0 at any size. |
| W5 | S to M | S4: a measurement is asked once for a formula and a state of its result (the page asked two to five times); the minimum, maximum and peak to peak of a whole column come from the extents; the others read the rows once, in pieces, and the page shows "…" in the reading's own line meanwhile. | `results/reader.rs`, `statistics.rs`, `ui/src/hooks/useComputed.ts`, `model/Computing.ts` (W1; N4, G4) | `core`: maximum of a made result with 0 rows read above the extents. `model` `results`: one request for one formula shown in two places. |

## 3. Wrong numbers (A4, A17, A18). Lane: either; N2 and N3 core

| # | Size | Task | Files (shared with) | Test |
| --- | --- | --- | --- | --- |
| N1 | S | A paste that is refused writes nothing into the grid nor into the design, and Forget leaves the table as it was before the paste. One rule for every grid. | `ui/src/model/ParamGrid.ts`, `Table.ts`, `TableEntry.ts`, `core/src/table_grid.rs` | `model` `grids`: a truth table of two inputs, eight rows of four pasted: the outputs are what they were, with the words; after Forget the same and no words. |
| N2 | S to M | The total of a noise curve is integrated with straight lines between points in the logarithms of both axes (a spectrum's own shape), and when two neighbours differ by more than ten times in power the totals say "a peak may lie between the points: raise the points per decade". | `core/src/results/statistics.rs` or where `total` is computed, `expression/function.rs` | `core`: 1 Ω, 1 mH, 1 µF: within 2 % of kT/C at 100 points a decade; the words at 10. |
| N3 | S | The duty of the report's wave (95 %, a ring of 68 % at 400 kHz, `analyses-and-results/verification.md` 172 to 176): the case first; if it reads 50 %, the levels of a wave are taken from where it rests longest, not from its extremes, or the note comes. | `core/src/results/edge.rs`, `level_changes.rs` | `core`: that wave reads 95 % within 1.2 %, or carries the note. |
| N4 | S | A17: the list of measurements writes a curve's name so that the reader takes it: quoted when it is not a plain word, and the reader takes quoted names everywhere a name stands. | `ui/src/model/Measures.ts`, `core/src/expression/syntax.rs`, `names.rs` (G5) | `core` `expression`: `total("Output noise")` reads; `model`: the list writes it for a name with a space, a dot, a bracket. |
| N5 | S | A18, the part before the release: a margin's reading says "of this curve taken as a loop gain"; the list of measures offers only those that fit the analysis of the curve. | `ui/src/model/Measures.ts`, `core/src/expression/function.rs` (N4, G5) | `model`: the kinds offered for a transient, an AC and a noise curve. |

## 4. The plots (A16, A12, A5, A6, A15). Lane: ui, after W3 and N4

Design: `design.md`. The run slot, the corner of the plot, the kinds of pane and the marks of a reading are left as
its section 5 says.

| # | Size | Task | Files (shared with) | Test |
| --- | --- | --- | --- | --- |
| G1 | S to M | A16: two axes of a pane with spans of one kind share limits and ticks; an axis with no unit is named `signal`; the legend marks the side of each name; the same in PNG and SVG. | `ui/src/plot/AxisScale.ts`, `model/PlotLimits.ts`, `PlotLayout.ts`, `Legend.ts`, `plot/Picture.ts` (W3; G2) | `model` `plot-scale`: a volt curve and a signal curve both 0 to 1: one set of ticks, equal values at one height; spans 0 to 1 and 0 to 300 keep two axes, each named. |
| G2 | S | Part 1: the top line (with `RunSlot`) and the heights. | `components/results/ResultsHead.tsx`, `RunBar.tsx`, `RunState.tsx`, `ResultNotes.tsx`, `ResultsArea.tsx`, `model/PlotLayout.ts` (G1; R9; **live-and-fast T10, T11, bench B2, B4**) | `model` `plot-view`: the heights of the parts at three sizes of the area: the bar whole, the curves at least 60 %. |
| G3 | M | Part 2: the tools row and `PlotTool`; move is the default drag. | `components/results/PaneTools.tsx`, `BoardTools.tsx`, `PlotSurface.tsx`, `model/PlotGestures.ts`, `PlotHover.ts`, `Keyboard.ts` (G4; **bench B6**) | `model` `plot-view`: what a drag, a click and each key do under each tool. `browser` `results`, one step: press cursor A, click, read its value in the Readings. |
| G4 | M | Part 3, first half: Readings, folded when empty, "name value". | `components/results/CursorReadout.tsx`, `MarkerRow.tsx`, `CardBody.tsx`, `components/measure`, `model/Readings.ts`, `Readouts.ts`, `ReadingsOrder.ts` (W5, G3, G5; **live-and-fast T6, T10**) | `model` `panel`: the lines for no reading, a cursor, two cursors, a measurement; folded and opened. |
| G5 | S to M | Part 3, second half: one "+ measure"; the sign of the legend and the form always in view go; "A formula…" last. | `components/results/PlotLegend.tsx`, `components/measure`, `model/Measures.ts` (N4, N5, G4) | `model` `panel`: the one list, by analysis. The `browser` step of G3 adds a mean by it. |
| G6 | S | A15: a range or a cursor outside a new result is let go, and the plot says once that it was. | `ui/src/model/PlotViews.ts`, `Results.ts` (**live-and-fast T11**) | `model` `plot-view`: a view of 3.5 to 4.8 ms and a cursor at 2.2 ms on a new result of 1 ms. |
| G7 | M | **After the release if time is short** (design section 3): stacked by default, the board as a choice, one undo. | `model/BoardDocument.ts`, `Board.ts`, `History.ts`, `Keyboard.ts`, `components/results/BoardGrid.tsx` (G3) | `model` `board`: a result opens stacked; the choice is kept. `model`: Ctrl+Z after a plot deleted brings the plot, after a part moved the part. |

## 5. The rest of the first-release list. Lane: ui, except R3, R7 and R10 (core first)

| # | Size | Task | Files (shared with) | Test |
| --- | --- | --- | --- | --- |
| R1 | S | A2: one reader of quantities takes `1k5`, `1meg`, `1K`, `10 k`, `4.7kΩ`, `1kohm`; `2,2k` is refused with "write 2.2k" (D5). The page and the core read alike. | `ui/src/model/Quantity.ts`, `core/src/quantity.rs` | One table in `model` and the same rows in `core`: each spelling and its number, and the refused ones. |
| R2 | S to M | A7: the count is of what is marked; a click on the footer shows the list in Properties (deselecting); quiet ink until something was run or checked. | `components/StatusBar.tsx`, `Problem.tsx`, `Properties.tsx`, `model/Flags.ts` (R8) | The walk "a newcomer's first circuit" (below), two steps. |
| R3 | S to M | A3: the dialog says before the run that no source has a small-signal size and offers to give 1 to the one source there is; the same place says what else is known before a run. | `core/src/analysis`, `components/RunDialog.tsx`, `RunSettingsForm.tsx` (**live-and-fast T4, T5**) | `core`: the form's answer for an RC with a pulse source. The walk takes the offer. |
| R4 | S | A8: a ground or a supply in hand catches an open terminal within one step and shows that it will. | `ui/src/model/Placement.ts`, `Joining.ts` | `model` `pointer`: one step under, beside, and two steps away. |
| R5 | M | A9: the splitter a narrower input asks for comes in hand as the converters do, or is put where there is room with straight leads. | `ui/src/model/Converting.ts`, `Offering.ts`, `Router.ts` | `model` `offering`: three layouts; no lead crosses a body or a caption. |
| R6 | S | A10: a fault names a terminal as the symbol draws it, the simulator's name after it. | `core/src/issue.rs`, `diagnosis.rs`, `param_title.rs` (X4) | `core`: the sentence for a counter's reset. |
| R7 | S + S | A11, D3: a project opens fitted; the welcome lists the last projects; those open at the end come back. | `ui/src/model/Projects.ts`, `Viewport.ts`, `components/Welcome.tsx`, `core/src/application.rs` | `model`: the list after three projects; the walk opens the page again and finds its project. |
| R8 | S | A13: − / + / fit beside the zoom; the sentence of keys goes, the keys stay as titles. | `components/HintLine.tsx`, `StatusBar.tsx` (R2) | The walk at 1024 × 640: nothing is written over the drawing. |
| R9 | S | A14: the share of a run as a number and the time left from the share so far; the line about compiling only while compiling. | `components/results/RunBar.tsx`, `model/RunWords.ts` (G2; **live-and-fast T10**) | `model` `results`: the words at 0, 10 and 90 %, and while compiling. |
| R10 | S | A19: a project's name that is a word of the language is taken (the package gets a name that is not) or refused for that reason. | `core/src/project_folder.rs` | `core`: `loop`, `module`, a plain name. |

The walk: **one** `browser` test, "a newcomer's first circuit", holds R2, R3, R4, R7, R8 and one step of R9: place,
a ground beside a terminal, read the count and open the list, run AC and take the offered stimulus, read the share,
open the page again and find the project. It is written with R2 and grows by one step with each of the others.

## 6. The potentiometer (D6)

| # | Size | Task | Files (shared with) | Test |
| --- | --- | --- | --- | --- |
| Q1 | S to M | A part of three terminals, a resistance and a `position` from 0 to 1 (ends kept off zero by a smallest resistance said in its help), with its symbol, titles and palette entry; found by `potentiometer`, `pot`, `trimmer`. `position` is a plain parameter today. | `catalog/library`, `catalog/palette/passive.json`, `catalog/symbols`, `catalog/titles` (**bench B11**) | `core`: the divider's voltage at three positions against its formula; the palette test finds it by the three words. |

## 7. From the second walk, by worth

| # | Size | Task | Files (shared with) | Test |
| --- | --- | --- | --- | --- |
| X1 | S | A measurement and an axis of a signal carry the unit its part declares (rad/s, N·m) and are not written as volts. | `core/src/expression/unit.rs`, `names.rs`, `ui/src/model/Measures.ts` (N4, G1) | `core`: the unit of the mean of a motor's speed. |
| X2 | S to M | A net nobody named is called by what drives it (the output terminal of its part), then by the first terminal as today. Results of before keep their names. | `core/src/kept_names.rs`, `netlist.rs`, `ui/src/model/Names.ts` | `core`: the op amp's output and a sensor's signal in the drawings of the suite. |
| X3 | S to M | The check before a run finds nets with no way to ground and says so with the net, as the run does after. | `core/src/wire_check.rs`, `diagnosis.rs` (R6) | `core`: a transformer's secondary with no ground. |
| X4 | S | The two CSV exports have two names (`…-view.csv`); numbers are written shortest that reads back the same, with no `e0`; "Show R1, T1". | `core/src/results/export.rs`, `ui/src/model/Exporting.ts`, `components/RunFault.tsx` | `core` `results`: the names and one line of each file. |
| X5 | S | Captions of parts keep off one another at four steps; a ground or supply put down keeps off a name. | `ui/src/model/Caption.ts`, `Intrusions.ts` | `model` `caption`: two parts four steps apart, a ground under a name. |

## 8. With live and fast, and the bench: what collides and the order

| Here | There | The same thing | Order that does it once |
| --- | --- | --- | --- |
| W2 (levels of the pyramid, the manifest) | T3 (`FastMark` in the manifest), T13 (the stretch's own folder), bench B7 (a store in segments for a run with no stop) | The format of a result on disk | **W2 first.** T3 only adds a field. T13 and B7 then write the levels with the writer W2 made; done the other way, segments would be written over a one-level pyramid and written again. |
| W5 (one request for a measurement) | T10 (measurements "so far" at their rhythm) | When a measurement is asked again | W5 first: T10 sets the rhythm in the one place W5 leaves. |
| G2 (the top line, `RunSlot`) | T10 (Pause, Continue, Stop), T11 (Follow), bench B2 and B4 (clock, pace) | The line of the run | **G2 first**, then T10, B2 and B4 fill the slot. R9 (the share as a number) goes before T10 too: T10 keeps its words. |
| G3 (tools row, `PlotTool`) | bench B6 (the scope pane) | What a drag means in a pane | G3 first; the scope is a kind of pane that answers the tool. |
| G4 (Readings) | T6 (`~` on numbers, the panel of a fast run), VL-12 | The lines of readings | G4 first; T6 fills `mark`. T6's own panel is a second thing folded in the same place, so it is built after G4 or it is built twice. |
| G6 (a range outside a new result) | T11 (the range of a running result) | `PlotViews` | G6 first. |
| R3 (said before the run) | T4 (warnings of narrow pulses), T5 (the choice and its detail in the dialog) | The dialog's place for what is known before a run | R3 first: T4 adds lines to it. |
| G1 (axes) | bench B6 (the scope's scales) | `AxisScale` | G1 first. |
| Q1 (potentiometer) | bench B11 (`touch`, the manual switch and the potentiometer) | The part and its `position` | Q1 now, as a plain parameter of that name; B11 then makes no part: it marks this one as touched and adds its control. |
| nothing | T1 (the pin of Piperine), T2, T7 to T9, T12, T15 | | Free of this feature; T1 can go at any time. |

So, if both are in the queue: **W1 to W5, then G1 to G6 and R3, R9, then live and fast T5 onward and the bench**;
live and fast T1 to T4 and T8, T9 (core, no window) can run beside the whole of this feature. The scope (bench step
2) after G3 and G4, as QB3 already says.

## 9. The judge and the gate

| # | Task |
| --- | --- |
| V1 | Opus, on the branch: each item of the survey against its test and against its "how to see it" done by hand in the browser shell; the table of section 2 of the survey printed again at 0.5, 2 and 10 million rows, before and after; then once: format, lint, `cargo test --workspace`, `npm test`, the browser tests, `proofs quick`. For the user: `cargo run --release -p volterine -- measure` in the native window before and after W2 to W5 (D4), and the reading of the new arrangement. |
