# Live and Fast Design

**Spec**: `spec.md` (behaviours cited VL-nn). **Tasks**: `tasks.md`. Nothing here is built and nothing was measured for
it: every figure of a solver is Piperine's, from its `live-and-fast` specification, and is cited as such.

## 1. What is there, and what is missing

| Piece | Today | Missing |
| --- | --- | --- |
| A run | A child process for each job (`Simulation`, `SimulationWorker`); its input stays open and its closing ends it | A way to speak to it while it runs |
| A transient's rows | `Watch::row` hands each to `ResultRecorder`, which writes the columns, the index and the pyramid as it goes and flushes every 150 ms; the page looks every 100 ms | Nothing: this is already live |
| A sweep's rows (`dc`, `ac`, `sp`, `pss`) | Taken from the finished table and handed over at the end (`Piperine::sent`) | Handing each as Piperine makes it (its LF-L1) |
| Ending a run | `cancel_job` kills the process group; the result is found unfinished and shown as "Stopped at" | An end that the recorder finishes; a pause |
| The step | `RunOrder.max_step`, typed or from `TimeStep` (the fastest thing the drawing speaks of); `finest_edge_step` a millionth of the run | `fast_step` |
| What a result says of its run | `Manifest`: state, order, notes | That it was fast, and Piperine's report |
| One result for each analysis | `target/results/<analysis>/` | A precise stretch beside a fast transient |

Piperine gives, at the commit this feature pins (its T4 and T8): the run keys `fast` and `fast_step`
(`RequestOverrides`), refused with `P0010` on any run but a transient and when not finite, under `dt_min` or above the
largest step; `RunOutcome.fast: Option<FastReport>`; `RunSink::row` for every analysis; a sweep whose token is cancelled
ends at its next point with its rows; `Session::run_until`, whose `StopReason::Cancelled` suspends a transient that goes
on once the token is reset. It gives no saved state and no start but time 0; the key `from` is the first time a
transient's result keeps.

## 2. The smallest detail: one rule, in one place

```
columns  = device pixels across the widest curve plot of the transient laid out on the board,
           held between 500 and 4000; 1000 where there is none
pixel    = stop / columns, written up to two digits            (1.953 µs becomes 2.0 µs)
asked    = the typed smallest detail, else pixel
largest  = the run's largest step: typed, else TimeStep's, else stop / 100
detail   = the smaller of asked and largest                    -> RunOrder.fast_step
```

- **Who measures, who decides.** Only the page knows pixels: a method of the model (`FastColumns.of(tab)`, from the
  frames `PlotLayout` already makes and the ratio of the screen) gives `columns`, sent with `start_run` and with
  `analysis_forms`. The arithmetic is the core's (`FastDetail` in `crates/core`), so the dialog's "2 µs: one pixel of
  the widest plot" and the run cannot differ.
- **Why the whole run** (spec Q2). The run must cover the whole time, and a person zooms after it. A step from the
  zoomed range would multiply the steps by the zoom. What the zoom then shows is said by VL-25.
- **Why two digits, and limits.** A resize of a few pixels gives the same run; the number is read at a glance. 500
  keeps a narrow window from a detail coarser than a five-hundredth of the run (Piperine's own default is a
  thousandth); 4000 keeps a wide screen from quadrupling the steps.
- **Why never above the largest step.** `TimeStep` exists because a sine of 1 MHz in a run of 10 ms must be sampled
  fifty times a period: a source stepped at 10 µs would not be damped (it is no state of the circuit) but aliased
  into a false slow wave. That is a lie, where damping is only a loss. So such a drawing runs fast at its largest step
  and the dialog says "held at 20 ns by V1 (1 MHz)". A clock, a PWM or a pulse holds nothing: the catalog lists their
  times as `followed`, the simulator lands on their edges. Piperine also refuses a fast step above the largest step.
- **The stale mark.** `RunOrder::same_settings` leaves `fast_step` out, as it leaves the signals out.
- **`finest_edge_step`** stays as it is: in a fast run Piperine lifts every `bound_step` under the fast step (its
  LF-F3), and Volterine sets nothing more.

## 3. The controls and their words

The choice lives in the run dialog alone (user's decision, 2026-12-29): the main bar has no control of it and no key
moves it. It is `ValuesSwitch`'s kind of control, and each position says when pointed at what it keeps and loses:
"Precise: every edge and every ringing is followed. Fast: switching instants, duties and averages hold; what is shorter
than the smallest detail is not drawn."

Run dialog, the transient:

```
Stop time         [ 2m        ] s
Largest step      [           ] s    1 µs, from V1
Detail            (•) Precise   ( ) Fast
Smallest detail   [           ] s    2 µs: one pixel of the widest plot
   Ringing faster than 40 µs a period is damped; edges are one step wide.
   ⚠ V2: its pulse of 100 ns is shorter than 2 µs. A fast run gives it the wrong energy:
     type a smallest detail under 50 ns, or run precisely.
```

The run strip, in its three states, and the head of a fast result:

```
running… 3.2 s   [=======>        ] 41 %     [⏸ Pause] [■ Stop]
paused at 820 µs                             [▶ Continue] [■ Stop]
compiling… 12.0 s                            [■ Stop]

[Transient] [AC]    2 ms, 916 points, 0.4 s    [Fast · 2 µs ▾]
```

The panel under the mark (the numbers are Piperine's example, not a measurement):

```
Fast run · smallest detail 2 µs
What this run did not check
 · 874 of its 916 steps, 93 % of its time, were taken without checking their error.
 · 40 pulses shorter than the fast step, first at 125 µs on sw.
 · 160 instants came closer together than 2 µs, the closest 1 ns apart: each such pair is drawn as one step.
 · PWM1.out stayed high for as little as 100 ns: a pulse shorter than the detail delivers the wrong energy.
What holds     every switching instant, duty and delay; averages; slow envelopes.
What does not  ringing faster than 40 µs a period is damped; edges are one step wide.
[Show the first short pulse]   [Run this stretch precisely]   [Run precisely]
```

In a plot magnified past the detail, and the question before a precise stretch:

```
Fast run: nothing shorter than 2 µs is drawn here.   [Run this stretch precisely]

Run 1.2 ms to 1.4 ms precisely?
Piperine starts every run at time 0: this runs precisely from 0 to 1.4 ms and keeps 1.2 ms to 1.4 ms.
The fast result stays under it.                                             [Run]  [Not now]
```

Other words: "~4.53 V" with the title "from a fast run, smallest detail 2 µs"; "so far" after a measurement of a
running result; "precise from 1.2 ms to 1.4 ms ×" in the legend; a CSV's first title `time [s] (fast run, smallest
detail 2e-6 s)`; on a failed fast run "It failed in a fast run. A precise run may get past this point."

All sentences are methods of `RunWords` and a new `FastWords`; "40 µs" is twenty details (Piperine's rule of thumb:
an oscillation needs twenty fast steps a period to keep its size).

## 4. The mark and the report

`Piperine::once` reads `RunOutcome.fast` and gives it in `RunOutput.fast`; `ResultRecorder::finish` writes it:

```rust
/// What a result of a fast run says of itself.
pub struct FastMark {
    /// The smallest detail, seconds: the fast step the run was given.
    pub step: f64,
    /// Piperine's report, absent for a run that gave none.
    pub report: Option<FastCounts>,     // untested steps, all steps, share of the time, short pulses with the
                                        // first one's node and time, bounds raised, close points and the closest
    /// The recorded digital signals that kept a level for less than the step, with the shortest time of each.
    pub short_levels: Vec<(String, f64)>,
}
```

- `Manifest.fast: Option<FastMark>`, absent for a precise run and in every file written before; the version of the
  format stays 1, as for the other fields added since. The recorder writes `step` when the first row comes, so a
  running, a stopped and an unfinished result all say Fast; the rest comes at `finish`.
- **The node of the first pulse.** Piperine names it by its path (`Top.sw`); the top is left out and the rest is shown
  as written, which for a net of the drawing is its name.
- **`short_levels`** (VL-23) reads what is already kept: `LevelChanges` holds the instants of every recorded digital
  signal, exact in a fast run. The shortest time between two changes of one signal, when under the step, is a pulse or
  a gap a fast run gets wrong. This is the one thing Volterine can tell that Piperine's counts cannot: its
  `close_points` do not tell a 1 ns edge from a 100 ns pulse. It reads no part by name, and says nothing of a pulse
  that no recorded signal carries.
- **Before the run** (VL-26): `EdgeRule` already reads the delay, rise, width, fall and period of a pulse train and
  the points of a piecewise line. A plateau or a gap between two edges shorter than the detail is named by
  `FastDetail::warnings`. A PWM whose duty is a signal cannot be known from the drawing; `short_levels` tells it after.
- **Where it shows.** `ResultSummary.fast` reaches the page. The mark in a plot's corner is drawn by the renderer
  (`Picture`), so PNG and SVG carry it with no second rule; the CSV's scale title is made in `Exporting.curves`; `~` is
  one method (`FastWords.about`) used by the meters, the measurements and the cursor readout, which skips it for the
  instant of a digital change and inside a precise stretch.
- **What is not claimed.** Piperine judged the largest truncation error and found that it does not tell a lying run
  from an honest one, so its report does not carry it. The count of short pulses is one-sided: none does not say that
  the run is right.

## 5. Speaking to a run: pause, continue, stop

The worker's input, which today only says "the application is gone" when it closes, carries lines:

```
application ──► worker    {"command":"pause"}   {"command":"continue"}   {"command":"stop"}     (closing: as today)
worker ──► application    @volterine {"event":"paused","at":8.2e-4}      @volterine {"event":"going"}
```

- `RunControl` (in `piperine.rs`, the one file that names `CancelToken`): what is wanted (go, hold, end), a condition
  to wait on, and the token of the attempt under way; a new attempt (a periodic state tried again, a start looked for)
  takes a fresh token from it. The thread that watched the input for its end reads the lines and tells `RunControl`.
- `Piperine::once` calls `Session::run_until(&[], None, &mut watch)` in a loop in place of `Session::run`:

| It returns | Wanted | Then |
| --- | --- | --- |
| `StopTime`, `Finished` | | the run is over, as today |
| `Cancelled` | hold | the recorder flushes, the worker answers `paused` with `Session::state`'s time, waits; on `continue` the token is reset and the loop goes on |
| `Cancelled` | end, or the sink broke (the disk) | the run is over with what came: `recorder.finish` writes `Stopped` or `Disk`, the notes and what the meters end at |
| a failure | | as today |

- A sweep (`dc`, `ac`, `sp`, `noise`) has no hold: its `run` returns with the rows made when the token is cancelled
  (Piperine's LF-L3), which is Stop. The strip offers Pause for a transient in the stage "running" alone.
- **Stop is asked, then forced** (VL-17): `Simulation::stop` writes the line and waits up to 2 s for the answer `Done`;
  otherwise, and at once in any stage but "running", it does what `cancel` does. Either way the page shows "Stopped
  at", and the recorder's own ending adds what a killed run never wrote.
- `JobState::Paused` joins the four states; `States.busy` holds for it. `Simulation::drop`, the closing of a project
  and a new run of the same project call `stop`.
- Number for number (VL-16) is Piperine's LF-L4; Volterine's part is that the recorder writes each row once, which a
  test holds on the files.

## 6. Rows of the sweeps as they come

`Watch::row` already hands every row to the sink; what holds the sweeps back is that their columns are read from the
finished table. For `dc`, `ac` and `sp` the columns are known from the order: the scale, then each printed signal (for
`ac` its magnitude and phase; for `sp` the parameters by the numbers of the ports). `Piperine::columns(order)` makes
them before the run, as `transient_columns` does today; at the end they are compared with those of the finished table,
and a difference is a fault of the stage `host`, never a silent mismatch. `Piperine::sent` stays for `pss` and `noise`.

Not done, with the reason: `noise` (its curves and its table are made from the share of each part once the sweep
ended) and `pss` (a try that fails is made again with a finer step, and its rows would be thrown away). They show when
they end.

## 7. How often it draws, and what a draw costs

Nothing new is needed for the cost, and the spec only pins it:

- The recorder writes the pyramid (the extent of each block of 16 rows) and the index with the rows, so a window of a
  running result is read exactly as of an ended one: per pixel, not per row. A million rows cost what AR-42 measured.
- Rhythm: the columns reach the disk every 150 ms and the page looks every 100 ms: six or seven draws a second. A look
  is skipped while the last one is unanswered (`Results.refresh` already joins them), which is what holds the rate
  under a heavy board.
- Measurements read whole curves (AR-45: up to 2 s for ten million rows), so they follow more slowly (VL-12) and are
  never queued. A meter on the sheet reads one row (`values` at the reach).
- The axis (VL-13): `PlotViews` gives a running result the range of the order (0 to the stop, the ends of a sweep) in
  place of the reach so far. **Follow** (VL-14) is a method of `RangeBar`: the window's width kept, its right end at
  the reach; any gesture of `PlotGestures` clears the flag. It lives in the view of the plot, not in `plots.json`.
- The speed program (`npm run speed`) gains one figure, the frame time while a result of a million rows grows. It is
  a measurement printed, not a test.

## 8. The precise stretch

Piperine cannot start at `t1`. What it can do: a precise transient with `stop = t2` and `from = t1` runs from 0 to
`t2` and keeps the rows from `t1`. So:

- The stretch is a result of its own in `target/results/transient/precise/`, with its `Manifest` (its order has `from`
  and the shorter stop, no fast step). `ResultRecorder` takes the folder from the job; nothing else of it changes. The
  summary of the transient lists it: `detail: { run, from, to, state, rows }`.
- It is a job like any other: live, paused, stopped. The question before it (§3) says its cost in time simulated; no
  seconds are promised, since nothing here knows them.
- The plot draws, inside `[t1, t2]`, the curves of the stretch over those of the fast result (`Trace` twice; the under
  one in a paler ink). Cursors, readouts and measurements read the stretch where it covers them.
- It goes when a transient runs again (the recorder clears the folder of the analysis) and is stale with its result.
- **When Piperine can change the fast step at a suspended instant** (A1), the same button runs fast to `t1` and
  precisely from there: one field of the order and the cost line change. That run starts from the fast state at `t1`,
  which the legend will then have to say.

## 9. `EdgeStep`: the plan of the measurement

**What it is.** A source's edge, a logic output's edge and a signal source's ramp ask for two hundred steps while
they last (`EdgeStep`, `LogicOutput`, `Step`, `TriangleWave`, the interfaces), never finer than a millionth of the run
(`finest_edge_step`). The reason written in the library: "a ramp into a part that bends and stores nothing is drawn by
the points on it, and nothing else would ask for one there". In Piperine's measurement this bound ended 57 % of the
steps of a buck, and with it lifted the mean and the ripple were the same (its spec, Q4).

**What is asked.** How few steps an edge keep what a person reads, on the parts the bound is for.

**The knob.** A bound is the larger of `edge / 200` and `finest_edge_step`. In a circuit whose edges have one length,
`finest_edge_step = edge / N` is exactly "N steps an edge", with no change of the library; `RunOrder` gains an optional
`finest_edge_step` that only the measurement gives (as `max_steps` is given by a test). "One pixel" is
`finest_edge_step = stop / 1000`; "lifted" is `finest_edge_step = stop`.

**The circuits**, each a few parts, drawn as `design.json` so that the generator writes what a person would get:

| # | Circuit | Why it is here |
| --- | --- | --- |
| E1 | Pulse source, resistor, diode clipper without capacitance; edges of 1 ns, 1 µs and 1 ms in a run of 2 ms | The case the bound was written for: a bend with no state |
| E2 | E1 with the diode's capacitance | The solver's own error control sees a state: the bound may buy nothing |
| E3 | Logic output into a MOS half bridge with an inductive load | The gate driver of a buck: switching loss depends on the edge |
| E4 | Logic output into a comparator and into a logic input | The delay of what reads the edge |
| E5 | `Step` and `TriangleWave` into a saturation and a lookup table (signal wires) | The same bend on the signal side |
| E6 | The two bucks of Piperine's measurement (5 Ω and 100 Ω) | The circuits that asked the question |

**The runs**: precise at 200 (today), 50, 20, 10, one pixel, lifted; and fast at the pixel. **The reference** is the
precise run with the largest step held at a two-thousandth of the shortest edge inside each edge's window (small
circuits only; E6 takes 200 as its reference).

**What is printed for each run**: rows (a transient's rows are its accepted steps); processor time; the mean, the
ripple and the peak of each output over the last quarter; inside the windows of the edges, the largest distance from
the reference as a share of the swing; the instants at which each recorded digital signal changes, against the
reference; for E3 and E6 the energy lost in the switch over one edge (the integral of voltage times current).

**How it is run**: a target of `crates/core` with `test = false`, by name, as `proofs` is; no heavy model, each
circuit seconds, the whole under five minutes; it writes `edge-step-measure.md` here. It is no gate and holds no
assertion but that every run ends.

**What the user decides from it** (spec Q4): keep 200; a lower number; the pixel in place of the millionth; or nothing
at all. The sines' hundred steps a period and the delays' fifty are other bounds with another purpose (a wave must be
drawn) and are listed in the table for information only.

## 10. What changes where

| Where | What |
| --- | --- |
| `crates/core/Cargo.toml`, `Cargo.lock`, `piperine.rs` | The pin; `fast_step` in `RunOrder` and `overrides`; `RunOutput.fast`; `RunControl`; the loop on `run_until`; `columns(order)` |
| `crates/core/src/fast_detail.rs` (new) | §2, and the warnings of VL-26 |
| `simulation.rs`, `simulation_worker.rs`, `application.rs` | Lines to a run; `Paused`; `pause_job`, `continue_job`, `stop_job`; `columns` with `start_run` and `analysis_forms`; the job of a stretch |
| `results/manifest.rs`, `recording.rs`, `reader.rs`, `export.rs`, `level_changes.rs` | `FastMark`; the shortest level; the folder of a stretch; the summary |
| `ui/src/model` | `FastColumns`, `FastWords`, `Runner` (pause, continue, stop, precisely), `RunWords`, `PlotViews`, `RangeBar`, `Design` (the two settings), `ResultAnswers` |
| `ui/src/components` | The dialog's choice and fields, the run strip, the mark and its panel, the note of a plot, the legend of a stretch |
| `ui/src/plot` | The mark in the corner, the points as marks, the pale curve |
| `catalog/` | Nothing |

No part, model or param is named anywhere: the detail reads the order and the catalog's rules of time, the report reads
Piperine's and the recorded levels.

## 11. Asked of Piperine, and open points

- **A1 (asked, after v0.5.0).** Change the fast step of a suspended transient, at least to "none": fast to `t1`,
  precise after. It makes the precise stretch cost its own length.
- **O1.** Whether `RunOutcome.fast` exists for a run stopped before its end. VL-22 holds either way.
- **O2.** Piperine's texts differ on `pss` (rows as made, or when it ends). Volterine depends on neither.
- **O3.** The pin moves from `8b5e8bcb` (its branch `sc-join-final`) across much of Piperine's history: the size of T1
  is not known until it is tried. It is first for that reason, and `proofs quick` is run after it, as `CLAUDE.md` asks.
- **O4.** That the key `from` reaches a transient through `RequestOverrides` as it does in the run table: read at T1.

## The automatic smallest detail and a set period (accepted by the user, 2026-12-30)

A detail nobody typed is held to a tenth of the shortest set period of the drawing: of a part that repeats (`set_period`
in the catalog: PWM, clock, pulse and triangle signals) and of a pulse train waveform. Sines keep their rule (the largest
step); a period that a signal or a file gives is not guessed; a typed detail is obeyed. A live run also takes the pixel
of the scope's screen when that is finer. The setup says what was chosen and from where.

Measured on a buck at 20 kHz, light load, 10 ms, mean of the inductor's current from 4 ms (precise: 104.1 mA):

| fast steps in a period | mean | rows |
|---|---|---|
| 5 | 128.5 mA | 1603 |
| 8 | 110.8 mA | 2182 |
| 10 | 106.9 mA | 2582 |
| 20 | 105.1 mA | 3986 |
