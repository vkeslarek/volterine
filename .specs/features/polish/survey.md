# Polish: the survey

**What this is**: piece 10 of the roadmap, before anything is repaired. Somebody who did not write the program used it,
first with no manual, then as one who uses it daily, counted what it costs, and wrote down what a person meets. Nothing
here is repaired. The user: "É polimento de velocidade e usabilidade geral"; and of what they see themselves: with many
points it gets slow, the plots have become strange to use, the drawing and the placing are at the level of a first
version. Those two remarks are marked below where my own use confirms them (**as the user said**).

**On**: `main` at `faf59dd`, the browser shell driven by a headless Chrome at 1360 × 820, and once dark at 1024 × 640.
The build is the unoptimised one and the simulator was held to two processors beside other work, so **no time below
is a speed of the program**: speed is told by work counted (requests, rows read, frames) and by how a cost grows from
0.5 to 2 to 10 million rows.

**Walked by hand**: a new project; an RC filter drawn from nothing (parts dragged from the palette, wires dragged from
terminals, grounds from the bar), its transient and its AC; values written wrong, a zero resistance, a drawing with no
ground; a copy of the user's own buck, run to a million points, watched, cancelled, zoomed, opened again; a clock, a
counter, a ROM and a DAC placed and joined with unequal widths; the palette searched with eighteen words a person
would type; the menus; two projects at once; the page opened again; and results of 0.5, 2 and 10 million rows of six
signals (the program's own sample), each opened, fitted, zoomed, panned, pointed at, given cursors, a curve taken away
and put back, shown as a table, and measured.

**Not walked** (time): the op amp stage, the half bridge with a motor, the control loop of signal blocks, the tables
of a state machine, a board of many plots, the exports to files, the keyboard alone. What is said of them comes from
the verification files and is marked **known**; **known?** means no later text says it was repaired, so it has to be
tried again first.

**Left out, as asked**: shared and thermal wires; everything of `live-and-fast`.

Sizes: **S** up to about 150 lines changed, **M** up to about 500, **L** more. Worth: **high** stops a person or gives
a wrong number; **medium** costs moves, a wait or a guess each day; **low** is seen and lived with.

## 1. What already holds

The first circuit ran at the first try. A part is dragged from the palette and a wire from a terminal with no tool
chosen. A missing ground is told on the sheet, and after a run in plain words, each fault a button that leads to its
part. The search finds "op amp", "mosfet", "half bridge", "motor", "pid". Dark colours and a small window hold. A run
of a million points drew while it went with no frame over 33 ms, and Cancel answered in a tenth of a second with what
came kept. The drawing and the placing: I agree with the user, they are at the level of a first version; three things
there are plainly wrong (A8, A9, A10) and the rest is in section 5.

## 2. Slow with many points: where it is

**As the user said**, and it is in the core, not in the drawing. The page kept 16.7 ms a frame at every size, whatever
was done; the answers are small (a window is 37 to 68 kB, a table page 1.5 kB); the page's own work never passed
70 ms but once (0.8 s when the first cursor was put on a plot). What grows with the rows is four things the core does:

| What was done | 0.5 M rows | 2 M | 10 M | Grows | Whose |
| --- | ---: | ---: | ---: | --- | --- |
| The summary of the result (`results`) | 38 ms | 105 ms | 490 to 980 ms | with the rows | core |
| One window of the curves, whole run in view (`window`) | 55 ms | 120 ms | 495 ms | with the rows | core |
| First curves after opening | 0.43 s | 0.57 s | 1.5 s | with the rows | the two above |
| Where each curve spends its range (`spread`), asked at every opening | 3.1 s | 11.8 s | 29.9 s | with the rows | core |
| The same after one curve is added | 0.1 s | 0.1 s | 13 to 26 s | | core |
| Mean of one curve (`measurement`) | under 0.3 s | 1.0 s | 5.3 s, asked twice | with the rows | core, and the page asks again |
| Rise time of one curve | | 0.85 s, asked 5 times | 7.0 s, asked 3 times | with the rows | the same |
| Table, twenty pages scrolled | 8 ms a page | 5 ms | 5 ms | not | fine |
| Pointer over the plot (`values`, one request a move) | 5 ms | 4 ms | 5 ms | not | fine |
| Frames while zooming, panning, pointing | 16.7 ms | 16.7 ms | 16.7 ms | not | fine |
| New points on the screen while zooming (the program's own measure) | 25 a second | 21 | 16 | falls with the rows | `window` |

Four causes, each with the design at fault and what the repair brings:

| # | Cause | Where | Repair | Brings | Size |
| --- | --- | --- | --- | --- | --- |
| S1 | **The pyramid has one level.** A window over the whole run reads one extent for every 16 rows of every curve: 625 000 extents a curve at 10 million rows, for 858 pixels. | `results/pyramid.rs`, `ColumnWriter` (written while the run goes), `ResultStore::rows_of_pixels` | More levels, each 16 times coarser, written the same way; a window reads the level that gives about two extents a pixel. | A window costs the same at any length: the 495 ms becomes what 0.5 M costs or less; zooming a long result shows new points at the rate of a short one; the first curves of a reopened result come as fast. | M |
| S2 | **The spread reads every row four times, at every opening, and again when a curve is added.** It is what tells a short peak from the rest of a curve; it is kept in memory only. Until it answers the plot shows its curves with a range that then moves by itself, which is one of the things that make the plots feel strange. | `results/spread.rs` (`PASSES`), `ResultStore::measuring`, `useSpreads`, `useLimits` | The histogram is filled from the coarsest level of S1 that still tells a peak, refined only where the bound falls; the answer is written beside the result. | Seconds become a part of a second at 10 M; a reopened result does not read its rows at all; the range no longer moves late. | M |
| S3 | **The summary grows with the rows.** It is asked at every look of a run (ten times a second) and at every opening. | `ResultReader::list`, `ResultStore::grow` (it reads the whole index of the scale) | The summary reads the manifest and the lengths of the files; the index is read by the window that needs it, by parts. | Constant; a live run of a long result stops paying for its length at each look. | S |
| S4 | **A measurement reads the whole curve, and the page asks the same one several times.** No progress shows but "…". | `ResultReader::measurement`, `useComputed` (the request changes with the plot's state) | Asked once for each text, range and run, and kept in the core as a derived curve already is; minimum, maximum and peak to peak from the pyramid; a share while it counts. | A third to a fifth of the work at once, and no wait for the three most used. | S to M |

Not measured here: the native window (the system's web view draws slower than Chrome: AR-41 to AR-44 and TW-32 are
still open, D4), and six plots at once. **Known**, to be counted the same way before any is touched: `delay` between
two curves 2.3 s at ten million rows; "From table" with 10 000 points 28 s to run; sixty rings in a row 71 s to start;
every operating point about half as long again with Values off.

Elsewhere I found no wait worth a line: the palette, the search, placing, wiring and Properties answered at once with
the small drawings I made; the catalog is 2.9 MB read once at the start (0.3 s). **Known?**: dragging one of 200 open
gates costs about 58 ms a move.

## 3. The plots: what is strange, and why

**As the user said.** What I met, in the order of a plot's life:

1. **Half of the area is not plot.** Under the sheet the results get 320 px. Of these the curves get about 190: the
   rest is the head of the area, the line of the run, the head of the card, the legend, and the bar of the whole run,
   which is cut off at the bottom. Across, the signal list takes 180 px and a panel at the right 320 px, always, even
   when it holds only a sentence and a form.
2. **More than forty controls, three of them for the same thing.** One plot of two curves shows more than forty
   buttons, fields and lists. A measurement can be added from a small sign beside each name in the legend (no word says what it is), from
   a list "Measure…" with a list of curves beside it, and from a field with an `fx` list and "Add". A person does
   not know which is the way.
3. **Two undo arrows.** The top bar has undo and redo of the drawing; the head of the results has another pair, for
   the board. Nothing says which of the two Ctrl+Z undoes.
4. **The cursors are a sentence.** "A and B over the plot put a cursor, M a marker." There is nothing to press.
5. **A plain drag zooms to a box; moving needs Ctrl or the middle button.** On a laptop's pad there is no way to pan
   that a person finds. Every other program a person knows moves on a drag or has a hand.
6. **The range moves by itself** seconds after a long result opens (S2), and a result that comes back keeps the range
   and the cursor of the run before: the buck opened zoomed on 3.5 to 4.8 ms, cursor A at 2.2 ms reading dashes.
7. **The value under the pointer is a box that follows it** and covers the curve being read.
8. **The time axis has no unit**, its last number runs off the edge, and a net nobody named is called by a terminal
   ("C1.p").
9. **Every plot is a card of a board** with a grip, a title, a link, a copy, a bin and a corner to size it, and a
   second card (a histogram) lies below, out of sight, in an area of 320 px.
10. **A measurement is written as a formula** ("rise_time(out1)") with its value on the next line, and "A–B" beside it.

**Compared with what people know.** In LTspice a click on a wire gives its curve, the panes are stacked over one time
axis, a click on a curve's name gives a cursor, a right-click on an axis types its range: four rules. A bench scope
has a screen, a time knob, a volts knob for each channel and a row of measurements under the screen. A plotting
notebook has a row of five tools (move, zoom, box, fit, save) above the plot. All three give nearly the whole area to
the curves and keep one way for each thing.

**The arrangement is itself a cause.** The board of cards was made for six plots that come back with the project
(AR-05). That holds; but it was made the form of every result, so one curve under a sheet pays for the board: each
card brings its own head, tools, readout, measure form and corner into an area that is already small. The pieces are
each reasonable; together they leave half the area and no single way.

**Proposed: one results area, three places, one way for each thing.**

```
┌ Transient │ AC │ …      2 ms · 916 points          ▶ ⏸ ■   t = 1.24 ms   pace ▾          ⤢  ✕ ┐  one line: tabs, run, clock
├──────────┬────────────────────────────────────────────────────────────────┬───────────────────┤
│ Signals  │ ✥ move  ⬚ zoom  ⊢A  ⊢B  ⚑ mark │ ⤢ fit  ↕ fit height │ + pane  ▦ table  ⤓ │ Readings        ‹ │  tools: pictures, pressed
│ ☑ vout V │ ┌──────────────────────────────────────────────────────────┐   │ A 1.20 ms  B 1.40 │
│ ☑ i    A │ │ V                                             vout ▾     │ A │ vout 4.53 V  4.61 │  the plot: all the rest
│ ☐ C1.p   │ │                (curves)                       i ▾        │   │ Δ 200 µs  5 kHz   │
│ ☐ D1.k   │ ├──────────────────────────────────────────────────────────┤   │ ───────────────── │
│ search   │ │ U1.q   ▁▁▇▇▁▁▇▇▁▁▇▇   (tracks)                           │   │ mean vout  4.53 V │
│        ‹ │ └──────────────────────────────────────────────────────────┘   │ ripple     43 mV  │
│          │   0        0.5 ms       1 ms       1.5 ms       2 ms           │ + measure         │
│          │ [══════ the whole run ═══▓▓▓▓▓══════════════════════════]      │                   │
└──────────┴────────────────────────────────────────────────────────────────┴───────────────────┘
```

- **One line at the top**: the analyses, what the result holds, and the run. The line of the run and the notes join
  it. The clock of the simulated time and the pace of the bench view (`live-and-fast`) have their place here.
- **Signals at the left, with ticks**: a tick shows a curve, as a click on a wire does. It folds to a strip.
- **Tools as pictures, in one row**: move (the default drag), zoom to a box, cursor A, cursor B, marker, fit, fit
  height, add a pane, table, export. One is pressed at a time; the keys stay and are in the titles. The sentence goes.
- **The plot takes the rest**: panes stacked over one time axis, analog above and tracks below, as now. The name of
  each curve stands in the pane with a small menu (colour, axis, measure, remove). The unit is on the axis.
- **Readings at the right, only when there is one**: the cursors' values and the measurements, each "name value".
  One "+ measure" opens one list; typing a formula is its last entry. With nothing to read it is folded.
- **The bar of the whole run** is always whole, under the axis.
- **The board is a second arrangement**, chosen with one button ("Board"), for the person who wants six plots side by
  side. A result opens stacked; `plots.json` keeps which.
- **Room for the bench**: a scope is one more kind of pane (its own time per division and trigger, the same rows);
  the values of the moment are on the sheet; the clock and the pace are in the top line.
- **One undo**: Ctrl+Z undoes the last thing done, on the sheet or on the plots; the second pair of arrows goes.

This is one piece of work, **L**, in four parts that can each be released: the tools row with move, zoom, cursors and
marker as buttons (**M**, A6 below); readings and one way to measure (**M**); the top line and the heights (**S**,
A12); stacked by default with the board as a choice, and one undo (**M**).

## 4. The first release needs these

Ordered by worth, from what I saw. Fifteen items.

| # | What a person meets | How to see it | Repair | Size | Worth |
| --- | --- | --- | --- | --- | --- |
| A1 | **A long result makes everything wait** (section 2). | Open a result of 2 million rows or more; add a curve; ask for a mean. | S1 to S4. | M, M, S, S to M | high |
| A2 | **A value written as engineers write it is refused.** `1k5`, `1meg`, `1K`, `10 k`, `4.7kΩ`, `1kohm`, `2,2k` give "is not a value"; only `1.5k` and `1e3` pass. | Select a resistor, type each. | One reader of quantities takes a suffix in place of the point, `meg`, a capital `K`, a space, the unit's letters. The comma is D5. | S | high |
| A3 | **An AC run with no stimulus says "Done" and draws nothing useful.** A pulse or DC source has no small-signal size; the only word comes after, "No source has `acmag`". | RC filter with a pulse source; run AC. | The dialog says it before the run, names the sources and offers "use V1 as the stimulus, 1 V". The same for the input of noise. | S to M | high |
| A4 | **Numbers that are wrong without a word** (**known?**): pasted cells with an empty one shift left; a truth table of three inputs pasted into two; a header `time [ms]` dropped; a ROM file `0,0A` read as four words; Smooth in "From table" swinging from −297 to 149; the duty of a ringing 95 % wave read as 50 %; noise totals over a narrow resonance; a floating secondary answered. | Section 6. | Try each again; what stands is refused by name or repaired. | M (eight small ones) | high |
| A5 | **The plot's tools are words and keys** (section 3, points 4 and 5). | Any plot. | The tools row: move, zoom box, cursor A, cursor B, marker, fit. | M | high |
| A6 | **Three ways to measure, a panel always open, two undos** (points 1 to 3, 10). | Any plot. | Readings, one "+ measure", one undo. | M | high |
| A7 | **The problems are one line and a count that is not true.** With two open pins it says "5 problems", shows the first, and a click opens nothing; red from the first part placed. After a run the same faults are a list of buttons in Properties. | Place a resistor; wire it; put grounds beside. | The count is of what is marked; a click opens the list; quiet ink until something was run or checked. | S to M | high |
| A8 | **A ground put beside a terminal does not join it**: one step under an open end it stands with an open end of its own. | Ground from the bar, one step below a capacitor. | A ground or supply in hand catches the open terminal within a step and shows that it will. | S | medium |
| A9 | **A bus joined to a narrower input gets a splitter thrown into a knot**: on the wire, looped twice, over the next part's caption. | Counter of 4 bits, ROM of 3 address bits; drag Q to A. | The splitter goes where there is room with straight leads, or comes in hand as the converters do. | M | medium |
| A10 | **A fault names a pin by another name than the symbol shows**: "terminal `reset`" where the symbol says R. | Place a Counter. | The fault says what is drawn, the simulator's name after it. | S | medium |
| A11 | **A project opens small, and the program forgets what was open.** The buck opens at 85 % in a third of the sheet; opened again, the program shows the welcome and no list of the last projects. | Open the buck; reload. | Fit on opening; the last projects on the welcome; those open at the end come back (D3). | S and S | medium |
| A12 | **The plot gets half its area, and the bar of the whole run is cut off** (point 1). | Any transient at 1360 × 820. | The top line joins three; the plot gives its height to the bar first. | S | medium |
| A13 | **The sheet's own hints are sentences of keys, written over the drawing in a low window**, and the zoom is a number that cannot be pressed. | Any sheet; 1024 × 640. | − / + / fit beside the zoom; the sentence goes, the keys stay as titles of the buttons there are. | S | medium |
| A14 | **A long run says nothing of how long**: a bar with no number, no time left, and the line about compiling stays while it runs. | The user's buck, transient. | The share as a number, the time left from the share so far; that line only while compiling. | S | medium |
| A15 | **The range and the cursor of the run before stay on a new result** where they show nothing (point 6). | Run long, zoom, run shorter. | A range or a cursor outside the new result is let go, and the plot says once that it was. | S | medium |

## 5. Can come after the first release

**Plots, the rest of section 3 (M).** Stacked by default with the board as a choice; the pointer's value at the edge
and not over the curve; the unit on the time axis; the name offered for a net at its first plot. **Known**: `S22` and
`S12` in one colour; "many peaks" said of two; a dash where the table says `inf`; a small ripple on a large level
still flat; no marks for the instants a measurement used; `crossing` and `at` not in the list; an axis not reached by
keyboard; a plot added under the sheet not scrolled to; no scale of one's choice on polar, Smith and pole-zero plots.

**Drawing and placing (S each, low to medium).** The two side panels cannot be narrowed or hidden. The icons of the
converters and the blocks cannot be told apart at the palette's size. The help of a part is a wall of words (the ROM:
seven lines before its first field). **Known**: texts of close parts touch; a label at a left terminal over the
symbol; a bus dropped on several single inputs; a second part chosen while one is tied to a wire; the arrows of a
state machine over one another. Rare wrong edits, **known**: a probe moved with a ground can join two nets; a wire
slid away from its ground; about three turns in ten refused on a crowded drawing.

**Projects and files (S).** A new project starts in the home folder. A run saves the drawing without a word.
**Known**: a failed save's sentence stays after a good one.

**Running (S each).** The run dialog writes its fields small where Properties writes titles. **Known**: a false
`where`, a failed pole-zero or periodic run, a seed of 0, a signal output against a source, a state space at rest are
told in Piperine's words; nothing says which state a latch starts in.

**Parts a person looks for and does not find (D2).** `potentiometer`, `scope`, `vsource`, `555` find nothing; there
is one op amp, the ideal one; the comparator is not offered on the spot (**known**).

**Models (L; known).** No region or small-signal values for several families; a power MOSFET near breakdown shows
`0 S`; a saturated bipolar with an open collector reads "cut off".

## 6. Where the known ones are written

`analyses-and-results`: `verification.md` (172 to 176, 229 to 234, 307 to 310), `verification-plot-scale-3.md` (37 to
41), `verification-analyses-1.md` (103 to 110), `verification-op-2.md` (91, 101), `verification-operating-point-3.md`
(98 to 103), `tasks.md` (30, 79 to 96, 254 to 264), `spec.md` (116). `typed-wires-and-library`: `verification.md` (224
to 225, 270 to 302, 336 to 338, 427 to 428, 582, 622 to 644, 662 to 704, 761, 804, 875 to 877, 903, 950, 981),
`verification-palette-2.md` to `-4.md`, `verification-types-3.md` (93), `-4.md` (79 to 81), `-6.md` (69 to 71).
`schematic-editor`: `verification-probe-crossing.md` (11, 73 to 84). The findings of `usability-round-2.md` were not
checked one by one; later commits repaired most.

## 7. How each group is tested, with the fewest tests

| Group | Test |
| --- | --- |
| A1 (S1 to S4) | `core`: a window, a spread and a mean of a made result against the plain computation, with the **rows read** counted and held under a bound that does not grow from one size to four times it; a peak of one row still seen at every level. The speed program prints the table of section 2 again; no test holds a time. |
| A2 | One table in `model`: each spelling and the number it reads, and the ones still refused. |
| A3, A7, A8, A10, A11, A14 | One walk in `browser`, "a newcomer's first circuit": place, a ground beside a terminal, read the count and open the list, run AC and take the offered stimulus, read the share; open the page again and find the project. |
| A4 | One case each in `core`, held to its formula or to the refusal's words, on drawings that are already there. |
| A5, A6, A12, A13, A15 | `model`: which tools and readings a plot offers in each state, the heights a result gives its parts at three sizes of the area, what a new run keeps of the old view. One step of the walk presses cursor A and reads its value; one presses undo after a move of a curve and after a move of a part. |
| A9 | `model`: the place and leads of the splitter for three layouts: no lead crosses a body or a caption. |

## 8. The user's to decide

| # | Decision | Recommendation |
| --- | --- | --- |
| D1 | Is section 4 the cut for the first release? | Yes. A1 and A4 first (waits and wrong numbers), then the plots (A5, A6, A12, A15), then the rest. |
| D2 | The arrangement of section 3: one area with a row of tools, readings that fold, stacked panes, the board as a choice? | Yes, in its four parts; the first three before the release, "stacked by default" after if time is short. It is also where the bench view goes. |
| D3 | Should the program open with the projects of last time, and list the last ones? | Yes. |
| D4 | The native window was never measured nor judged (AR-41 to AR-44, TW-32). Will you run `cargo run --release -p volterine -- measure` once, before and after A1? | Yes: Chrome draws faster than the system's view, so what you feel may also have a part that only that run shows. |
| D5 | Is `2,2k` a value? | No: a comma parts the cells of a table. The refusal says "write 2.2k". |
| D6 | A potentiometer and an op amp that is not ideal, before the release? | The potentiometer yes (small, and the bench asks for it); a real op amp after. |
