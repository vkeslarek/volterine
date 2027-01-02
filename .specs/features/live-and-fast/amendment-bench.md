# Live and Fast, amended: the bench view

**Status**: ACCEPTED by the user, 2026-12-29, with the four recommendations at the end. Nothing is built and nothing was measured for it. It amends `spec.md`
(approved 2026-12-29) and stands on its phases 1 and 2. Its four questions, answered, are at the end.

**Asked**: by the user, 2026-12-29, on reading the design: "O Proteus exibe o valor momentâneo no ao vivo e tem um
marcador de tempo em algum lugar, como se fosse um circuito feito no bench rodando ao vivo. Vale isso e um tipo de
'osciloscópio' nos probes."

**Order, changed by the user, 2026-12-29** ("deixar ele rodando enquanto tu mexe no osciloscópio é necessário... Esse
é o live"): the run with no stop (VL-47, VL-48) and the scope (VL-41 to VL-46) come into this delivery, first: B8, then
B7 and B9 with the clock (VL-34), then B5 and B6 on a run that goes, then the pace (B4), then the values of the moment
and the wire colours (B1 to B3). Working the scope never stops, slows or restarts the run; a held scope stays on what it
shows while its rows are kept, and says so when they are dropped. Touching (step 4) stays out.

## Amended by the user, 2026-12-30: Live

The user tried the run until Stop behind a checkbox of the run dialog, with the scope as a kind of plot, and refused
both: the button belongs beside Run, and what is seen is an instrument that keeps no growing curve. These rules replace
VL-41, VL-42, VL-44 to VL-48 wherever they differ.

1. A **Live** button stands beside Run: one click, nothing to set; while it runs the button is **Stop**. Live takes the
   mode (precise or fast) and the options of the transient's setup, and runs the transient alone. Run stays the finite
   analysis. The setup offers no choice of running until Stop and no time to keep.
2. Live opens on the **scope**, which fills the results area under the drawing (F4 gives it the window). The probes of
   the drawing are its channels by themselves, at most eight analog ones, digital ones as lanes under the screen. With
   none, it says to click a wire, and the click adds the channel while it runs.
3. The screen is fixed: ten divisions at the time a division chosen, redrawn at each sweep. With a trigger the wave
   stands and a sweep replaces the one before; with none it rolls. Vertical scale and time change only by the person or
   by Auto-set; Auto-set is done by itself once, for a channel that has no scale, after the run went a stretch and two
   seconds, measuring the later half of what came and at most four stretches.
4. Only the scope's memory is kept: the last ten stretches of the stop time of the setup, at most 2 000 000 rows. The
   slowest time a division offered is half a stretch. Rows out of the memory are discarded in the core, on the disk and
   in the page. After Stop or Hold the screen stays and one goes back through the memory. A live run is none of the
   project's results and is removed when the project is closed; what the scope is set to is kept with the board.
5. Beside the screen: time a division, Auto-set, Hold, Single, the slope, the pace, and for each channel its units a
   division and position in its colour, its name giving it the trigger. The level is dragged on the screen; the wheel
   over the screen or an axis changes its scale. The clock of the simulated time stays in sight.

## What a person does, in one paragraph

While a transient runs the drawing is the bench: a clock of the simulated time stays in sight, each probe and meter
shows its value of the moment, digital wires take the colour of their level, and a **pace** says how much simulated
time passes in a second, as fast as the machine can or held so that numbers can be read. A probe opens a **scope**: a
small screen with time and volts per division, a trigger, auto-set and hold, drawn from the rows the run already
keeps. Later steps: a run that goes until Stop is pressed, and touching a value while it runs.

## What Piperine has, and what it has not

Read in its tree at the commit that holds the fast step option; nothing below is claimed beyond it.

| Wanted | Piperine today | So |
| --- | --- | --- |
| Hold a run and go on | `Session::run_until`; a cancelled token suspends a transient and a reset goes on | The pace is made of this, as Pause is (`design.md` §5) |
| Stop at a chosen simulated time | `run_until(&[], Some(stop))` and `Wait::Time` do it, but "a run that starts with a wait, a stop or the force of a carrier is not fused": the digital side runs slower | The pace does **not** use them: it suspends by the token when the progress passes the slice |
| Rows, records and progress as they come | `RunSink::row`, `record`, `progress` | Values of the moment need nothing new |
| Go on past the stop | `Session::continue_to(stop)`, once the transient reached its stop | A run with no stop is a stop moved on, slice after slice |
| A run with no limit | The step budget `max_steps` counts the attempts of the whole run (Volterine gives 100 million; the key holds about 4 billion) | "No stop" ends at the budget and says so; asked: B-A1 |
| Memory that does not grow with the time simulated | The table is written nowhere (Volterine's rows go to its own files). Whether the session itself grows (the past of delays, the records) is **not known** | Read and measured in task B8 before the run with no stop is offered; asked: B-A2 |
| Change a value while it runs | `Session::set(path, value, At::Now)` on a suspended transient: the next microstep, derived params follow. Refused: a structural param (`E0803`), a value its `where` refuses (`E0802`), any set in a run with gradients | Touching is a pause, a set and a go on; only what Piperine takes is offered |
| Force a digital level by hand | `Session::force` exists and turns fusion off for a run that starts with it | Not in this amendment |
| A trigger | Nothing, and nothing is needed: a trigger is a search in rows already written | Volterine's |

## Behaviours

They continue the numbers of `spec.md`.

### Step 1: the bench strip (worth releasing by itself)

34. WHILE a transient runs, is paused, or has ended, the top line of the results area SHALL show a clock of the
    simulated time, never hidden by a scroll, a fold or the whole-window view of the sheet; WHILE the results area is
    closed, the clock SHALL stand in the status line (VL-34)
35. WHILE a transient runs or is paused, each probe and each meter of the sheet SHALL show beside it the value of the
    moment with its unit; a net or a part's current SHALL show one WHEN the person asks for it there (the sign that
    plots it gains "show its value"), and only when it is recorded; a value SHALL never cover a symbol, a wire or a
    name (the rule of AR-23) (VL-35)
36. A value of the moment SHALL be said over the **frame**, the simulated time between two draws: WHERE the signal
    moves by less than a hundredth of its range within the frame, the last value; else its mean with its swing
    ("4.53 V ± 21 mV"). The person SHALL choose for a probe, in place of that: the moment, the mean, the RMS, or the
    peak to peak; the choice SHALL be written beside the number in one or two letters and be kept with the probe
    (VL-36)
37. WHILE a transient runs or is paused, each recorded digital wire SHALL be drawn in the colour of its level (high,
    low, and for a bus its value at its end), with a legend of the colours in the strip; analog wires are coloured by
    their voltage as design-live-sheet.md says (it replaces QB4). The colours SHALL go when the run's result is marked "before the last change" (VL-37)
38. The strip SHALL offer the **pace**: "as fast as it can", or a time simulated in a second chosen from a list (1 µs
    to 1 s a second, in steps of 1, 2, 5) or typed; it SHALL always say the pace reached ("2.1 ms/s"), and WHEN the
    machine cannot keep the pace asked THEN it SHALL say "as fast as it can: 0.4 ms/s of 1 ms/s asked" and never skip
    time (VL-38)
39. A held pace SHALL change no number of the result: the run is the same run, only held between slices (VL-39)
40. WHEN the run ends, stops or is paused THEN the values on the sheet SHALL stay, with the time they are of; WHEN a
    cursor A stands on a plot of that result THEN the sheet SHALL show the values at A instead, and say so: the bench
    is read back at any instant (VL-40)

### Step 2: the scope

41. A probe, by one click on a sign at it or from its menu, SHALL open a **scope**: a pane of the results area with
    that probe as its first channel; a signal dragged onto it SHALL be one more channel, up to eight (VL-41)
42. The scope SHALL have: time per division and, for each channel, units per division and a position, each set by a
    control with steps of 1, 2, 5 and by the wheel over its axis; a trigger (channel, rising or falling or either,
    level, shown as a mark on the screen that can be dragged); **Auto-set**; **Run / Hold**; single shot (VL-42)
43. WHILE the run goes and the scope is not held, the screen SHALL show ten divisions around the last instant at which
    the trigger fired, and with no trigger found in the last hundred divisions the last ten divisions, marked
    "no trigger"; it SHALL say the instant of its trigger (VL-43)
44. Auto-set SHALL choose the time per division from the period it finds in the last rows of the trigger's channel
    (two to four periods on the screen) and each channel's units from what it spans there, and the trigger's level at
    the middle; IF it finds no period THEN it SHALL show the last hundredth of the run and say so (VL-44)
45. The scope SHALL read the rows of the result and hold none of its own: after the run it SHALL still work, the
    trigger then searched from where the person puts the screen on the bar of the whole run (VL-45)
46. A scope SHALL be kept with the board in `plots.json`; of a fast result it SHALL carry the mark Fast, and WHERE a
    division is shorter than the smallest detail it SHALL say what VL-25 says (VL-46)

### Step 3: a run with no stop

47. The transient SHALL offer, beside the stop time, **Until I press Stop**; such a run SHALL go on slice after slice,
    each as long as the stop time written, and end by Stop, by the disk rule, or by the step budget, each said in
    plain words with the time reached (VL-47)
48. Such a run SHALL keep on the disk the last stretch only, as long as the person says ("keep the last 100 ms"; by
    itself ten slices); the bar of the whole run SHALL show what is kept and say from when. The memory of the
    simulating process SHALL not grow with the time simulated; IF task B8 finds that it does THEN the choice SHALL not
    be offered and this SHALL be told to the user (VL-48)

### Step 4: touching the circuit

49. WHILE a transient runs or is paused, a param of a part that Piperine can set in a run SHALL be changed from
    Properties, and for a part whose catalog entry says so by a control on the sheet (a switch pressed, a knob
    dragged); the run SHALL take it at the next step, and the time of the change SHALL be marked on the bar and the
    plots with what changed (VL-49)
50. A param Piperine refuses in a run SHALL be greyed with Piperine's reason; nothing SHALL be changed in silence, and
    a result with such changes SHALL say that it is no longer the run of the drawing as saved, list them, and offer
    to keep them in the drawing (VL-50)

## Design

**The frame and the values (VL-35, VL-36).** The recorder already sees every row. `MomentMeter` beside it keeps, for
each signal that shows a value, the last value, the extent and the sums of value and of its square weighted by the
step, since the last frame; ten times a second the worker answers one line, `{"event":"moment","time":…,"values":[…]}`.
No file is read for it and its cost does not grow with the rows. After the run and at a cursor the same numbers come
from the store (`values` at an instant; mean and RMS over a frame's stretch through the window that exists).

**Colours (VL-37).** A digital signal's level is in the same line. Which wires are recorded is the rule there is
(every net up to 32, then the probes): an unrecorded wire keeps its ink and the legend says "32 of 140 wires are
followed".

**The clock and the pace (VL-34, VL-38, VL-39).** The clock is the time of the last line. The pace is `RunControl`
(`design.md` §5) with one more wish: a slice. The worker lets the run go until the progress passes the end of the
slice, cancels the token, sleeps what is left of the wall time of the slice, resets and goes on: the same suspension
as Pause, so fusion is kept and the rows are those of the run never held. A slice is a tenth of a second of wall time.
"As fast as it can" is no slice.

**The scope (VL-41 to VL-46).** A kind of pane, in the place the survey of the polish proposes for it
(`.specs/features/polish/survey.md` on the branch `docs/polish`, section 3): its own horizontal scale, the vertical scales by channel, drawn by
the renderer of the curves. The trigger is one new question to the store, "the last crossing of this level, in this
direction, before this instant", answered from the pyramid backwards as the search of an edge already is
(`results/edge.rs`); while the run goes it is asked at each draw. Auto-set uses the frequency measurement that
exists, over the last rows only. It holds no rows: `Hold` keeps an instant.

**No stop (VL-47, VL-48).** The worker, on `StopTime`, calls `continue_to(stop + slice)` and goes on. The store learns
to drop its oldest rows: the column files become segments of a fixed number of rows with the manifest naming the
first one kept; a window, a table and a measurement read through `ResultStore` and see a result that starts later.
This is the one large piece, and it touches the writer, the store and the pyramid of the polish's S1: it is built
after that.

**Touching (VL-49, VL-50).** The line `{"command":"set","path":…,"value":…}` to the worker; `RunControl` holds the
run, calls `Session::set(path, value, At::Now)`, answers what Piperine said, goes on. What can be set is asked of
Piperine, not listed here: a refusal greys the field. A control on the sheet is data of the catalog (`touch`: the
param, and whether it is a press or a slide); the manual switch and the potentiometer are two parts of the library
that this step adds.

## Tasks

Sonnet writes, one task to a commit; Opus judges each step. The rules of `tasks.md` hold: no part named, fail loud,
few tests and none slow (they extend the three files `live` of the feature), the window never opened.

| Step | Task | Size | What | Behaviours | After |
| --- | --- | --- | --- | --- | --- |
| 1 | B1 | M | `MomentMeter`, the line `moment`, the frame's numbers; the same numbers from the store at an instant | VL-35, VL-36, VL-40 (core) | T8 |
| 1 | B2 | M | The clock; values at probes and meters and where asked, placed by the rule of AR-23; the choice of what a number is; values at cursor A | VL-34 to VL-36, VL-40 | B1, T10 |
| 1 | B3 | S | Digital wires in the colour of their level, the legend, what is followed | VL-37 | B1 |
| 1 | B4 | M | The pace: the slice in `RunControl`, the list and the field, the pace reached | VL-38, VL-39 | T8 |
| 2 | B5 | M | The last crossing before an instant, in the store; auto-set's numbers | VL-43 to VL-45 (core) | B1 |
| 2 | B6 | L | The scope pane: scales, channels, trigger mark, auto-set, hold, single; opened from a probe; kept with the board | VL-41 to VL-46 | B5, and the polish's tools row |
| 3 | B7 | L | The store in segments that drop the oldest; the bar says what is kept | VL-48 | the polish's S1 |
| 3 | B8 | S | Read and measure Piperine's memory over a long run of three small circuits (a delay line, a logic counter, a buck); written into the feature's folder; decides whether B9 is offered | VL-48 | T1 |
| 3 | B9 | M | **Until I press Stop**: slices by `continue_to`, the three ends in plain words | VL-47 | B7, B8 |
| 4 | B10 | M | The line `set`; Properties while a run goes; the mark of a change; the result that says what was changed | VL-49, VL-50 | T8 |
| 4 | B11 | M | `touch` in the catalog, the manual switch, and the potentiometer that the polish makes (its Q1) marked as touched; their controls on the sheet | VL-49 | B10 |
| | B12 | the Verifier | One check for each behaviour against its test; the gate once | | all |

Proofs, the fewest: `core` `live`: a run held at a pace has the column files of the run never held (B4); the frame's
mean and RMS of a sine and a square against their formulas (B1); the last crossing against the plain search on random
rows (B5); a store that dropped rows answers a window as the whole one does from there on (B7); a set of a resistor
at a pause moves the divider's output to its formula, and a structural param is refused by name (B10). `model`
`live`: where a value is written and what it says; the screen's ten divisions for a trigger; the pace's words.
`browser` `live`: one more walk: run held at a pace, read a value at a probe, open its scope, auto-set, hold.

## Out, and why

Parts that animate (a motor that turns, a lamp that lights): another feature.
Forcing a digital level by hand: `Session::force` turns fusion off. Real time held to the wall clock for hardware in
the loop: not asked. A scope that floats beside its probe on the sheet (QB2). Sound.

## Asked of Piperine

- **B-A1.** A step budget for each continuation, or none: a run with no stop otherwise ends at the budget.
- **B-A2.** A statement, and a test, that a session's memory does not grow with the time simulated when no table is
  kept; or what makes it grow.
- **A1** of `design.md` (change the fast step at a suspended instant) stands.

## Questions, answered by the user as recommended (2026-12-29)

| # | Question | Answer |
| --- | --- | --- |
| QB1 | What does a number show when the signal moves faster than the eye: the moment, or the mean with its swing? | **The mean with its swing** ("4.53 V ± 21 mV") when it moves, the plain value when it does not; the person changes it for a probe. A moment of a switching node is a number that jumps without sense. |
| QB2 | The scope: a pane of the results area, or a small screen floating beside its probe? | **A pane**, opened by one click at the probe. It gets room, a real trigger control and the same tools as a plot; a screen on the sheet covers the drawing. The floating one can come after, as a small copy of the pane. |
| QB3 | The steps, in order: 1 the strip (clock, values, colours, pace); 2 the scope; 3 no stop; 4 touching. Is step 1 released by itself, and do 3 and 4 belong to this delivery? | **Step 1 with the first release of live and fast; step 2 right after the polish of the plots** (it lives in their new arrangement); **3 and 4 in the delivery after**, since 3 needs the store rebuilt in segments and an answer of Piperine, and 4 needs two new parts. |
| QB4 | Colour analog wires by their voltage too? | First **no**; **replaced** (user, 2027-01-02): yes, in a live run, with a switch; see design-live-sheet.md. |
