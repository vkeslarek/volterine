# Verification of delivery 1: the path of a result and the results area

**Judged**: `feature/results-area` at `724b318`, 2026-12-28, by an agent that wrote none of it. No product code was changed.
**Verdict**: **FAIL**. The numbers read from the files are right; seven faults remain in what the plot calls them, in what it
says where there is no data, and in the buttons and tabs around it.

Seen in a headless Chrome with real pointer events; the native window was not opened.

## Behaviours

| | Verdict | Evidence |
| --- | --- | --- |
| AR-01 | PASS | Used: the dialog closes, state, clock, share and Cancel show; Ctrl+Enter runs again. See friction 1 |
| AR-02 | PASS | Used and `results.test.ts` "takes the whole window with F4": divider, F4, Shift+F4, Esc; parts selected while a run goes |
| AR-03 | **FAIL** | F1, F5 |
| AR-04 | **FAIL** | F2. Ctrl+click, Plot in Properties and the menu, and the signal list work, also at 20 % and 429 % zoom |
| AR-06 (results) | PASS | Reopened light and dark, not stale; a project without results opens as before |
| AR-07 | **FAIL** | F4. The mark comes with a change and goes with Undo; core test read, able to fail |
| AR-08 | **FAIL** | F3. An absent signal otherwise keeps its place and says "not in this result" |
| AR-09 | PASS | Redrawn every 0.15 s while running (one gap of 0.8 s); after Cancel "Stopped at 5.024 s", 436 288 rows kept |
| AR-10 (curves, Bode, table) | PASS | Used |
| AR-11 | PASS | Used: wheel, wheel over an axis, Ctrl and middle drag, axis drag, F, typed range; box and Shift by tests read |
| AR-12 (two panes of a Bode plot) | PASS | One scale and one set of cursors |
| AR-13 | PASS | 200 random windows of a run of 436 288 uneven rows against my own computation: 192 386 values, none different; core test of a peak in 10 million read, able to fail |
| AR-14 | PASS | Volts left, amperes right; logarithm of 0 refused with the reason |
| AR-15 | PASS | RC corner: -3.01 dB, -45.00° at 159.2 Hz; amplifier 13.17 dB, -179.88° at 1 kHz, as computed by hand |
| AR-17 | PASS | Scrolled to the last row; copy and sort by tests read |
| AR-18 | **FAIL** | F6. Inside the data the readouts are right to the last digit shown |
| AR-41 to AR-44, native window | OPEN | By decision of the coordinator; figures below are of headless Chrome only |
| AR-46 | PASS | Core test read; the sentence seen in the app over a result marked so |
| AR-47 | **FAIL** | F7. A missing or cut column and a missing or broken `result.json` are named and the project opens |

Headless Chrome, 10 million rows of 6 signals: first curves 241 ms after opening; first curve at most 124 ms after the last row
of a short run; 95th percentile of a frame 16.7 ms; 11.1 MB a signal in the app, 18 MB of script heap in the page; the
simulating process stayed at 55 MB from 0.18 to 1.98 million rows. They meet the targets there; that says nothing of the window.

## Faults

- **F1, wrong number (AR-03).** RC with a probe `vout` on the capacitor, transient run; drag the probe's disc to the wire of the
  source; Ctrl+Enter. The curve named `vout` still shows the capacitor (2.823 V at 83 µs) while `vout` reads the source (5 V); the
  signal list marks `C1.p` as shown and `vout` as not. Should: the curve of a probe follows the probe. (`Curves.find` falls back
  to a terminal of the old net before it looks for a probe of that name.)
- **F2, wrong names (AR-04).** With results open, place a probe and type its name, as the app invites; do it again on another net.
  Both curves are called `probe1` in legend, pointer values, cursors and table, also after a new run; the signal list says `mid`
  and `low`. A later rename is ignored the same way. Should: the name the probe has.
- **F3 (AR-08, AR-03).** A current probe `iR` on `R1`; rename `R1` to `Rs`; run. The legend says "iR not in this result" though
  the result has it and the signal list shows it. Should: the curve goes on. The same rule loses a current probe dragged to
  another terminal (read in the code, not tried).
- **F4 (AR-07).** Run AC, then a transient; look at AC; change R1. AC is marked "before the last change". Press its "Run again":
  the transient runs and comes into view, AC stays old. Should: the analysis of the marked result runs.
- **F5 (AR-03, AR-06).** While a transient of one project runs, go to another open project that has only an AC result: "No result
  yet: press Ctrl+Enter", its curves gone while the run goes. In the running project a press on another
  analysis is undone at the next look, 0.1 s later. (`Runner.follow` calls `results.show` at every look, on the project in view.)
  Should: the run chooses the view once, in its own project.
- **F6, invented numbers (AR-18).** Cursor B at 441.6 µs; run again with a stop of 0.3 ms. B still reads "441.6 µs, 4.751 V", the value at
  300 µs, and Δy and the slope are made of it. The values at the pointer do the same: 0 V at -58.5 µs, 4.751 V at 331 µs. Should:
  no value where there is no data (`ResultStore::value_at` clamps).
- **F7 (AR-47).** Cut `x.index.f64` to 16 bytes and open the project: a result of 286 points and 1 ms is shown as "32.33 ps, 32 points",
  without a word. Should: named damaged, as for the other files. (`ResultStore::grow` compares the rows before it takes the index
  into account.)

Beside the behaviours, for the coordinator to place: **no run of the app can have 10 million points.** Piperine ends a transient at
2 000 000 steps; the run then says "Failed ... Raise `max_steps`", which the person cannot do. `RunOptions::max_steps` of the
library is not set. It also makes the second half of `npm run speed` fail when the machine is quick: it presses Cancel on a run that
has ended.

## Frictions, not faults

1. After about one run in four, more often with cursors, the status line keeps "the result was replaced by another run" in red
   over "No problems" until it is pressed. Nothing is wrong; it should not be said.
2. A probe placed while the area is closed gives no curve after the next run; the plot keeps its old curves.
3. An exact zero in an AC run reads -400 dB.
4. The first cursor makes the plot narrower, so the place under the pointer moves.
5. A marker shows its place and no value. The slope of a Bode plot is written `mdB/Hz`.
6. A result file deleted while its plot is open is told in the status line only; the note names the whole path of the file.
7. By reading only: `Series::cached` is not dropped when a running result grows; a partial block kept there would be sliced
   beyond its end. Not seen to happen.

## Known points put to the verifier

- The sheet is 170 px high at 960 x 600 with results open: acceptable; it can be drawn, dragged larger and the area closed by a key.
- A current without a probe asks for a run: acceptable; AR-04 gives a current "when it was recorded", and the sentence says what to do.
- Ctrl+click near a wire's end asks for the terminal's current: acceptable; the reach is that of every tool, and the wire answers further along.
- Solver noise in cursor differences: acceptable; the numbers are the simulator's.

## Regressions, code, gate

- Editor: the browser suites of the usability rounds pass, and their changes only follow the move of the run's state out of the dialog.
- Clean code: no suppression, assertion, `any` or panic outside tests; components under 200 lines. `Piperine::run` has 66 lines, over
  the 40 at which the rules ask to think. No machine path or personal data in the tree.
- Gate on `724b318`, whole, once: fmt, clippy, `cargo test --workspace` (2 + 38 + 3 tests), lint, 91 model tests, build, 46 browser tests:
  all green. None of the faults above is held by a test.

## Not judged

The native window; the disk guard on a disk that is really full; Windows and macOS.
