# Live and Fast Tasks

**Spec**: `spec.md` (behaviours cited VL-nn). **Design**: `design.md`. **Status**: APPROVED (user, 2026-12-29), with the recommended
answers to Q1 to Q4. The tasks of the bench view are in `amendment-bench.md`. **Starts when** Piperine's `live-and-fast` has pushed its T4 and T8.

Executors: **Sonnet** writes every task, one task to a commit; an independent **Opus** judges each phase against the
behaviours it names (an author never verifies). Sizes: S is up to about 150 lines changed, M up to about 500, L more.

Rules every task follows:

- **`CLAUDE.md` binds**: no free function, full words, a doc comment on every item, no suppression, strict TypeScript,
  no logic in JSX, one place of style.
- **No case for one part.** Nothing names a part, a model or a param: the detail reads the order and the catalog's
  rules of time; the report reads Piperine's counts and the recorded levels.
- **Fail loud.** A fast run is never done precisely, nor with another detail, in silence; a refusal is shown with
  Piperine's words on the field at fault.
- **Tests are few and none is slow.** Three new files for the whole feature, each test in seconds: `core` `live.rs`
  (one small drawing of a pulse, a logic output, an RC and a diode, compiled once and used by every test of the file;
  no heavy model), `model` `live.test.ts`, `browser` `live.test.ts` (one walk through the controls). No test compares
  wall time; no test waits on a clock where a state can be waited on. A behaviour that an existing test already walks
  is asserted there, not in a new test.
- **Never weaken an assertion**; a result is held to its formula with the tolerance written beside it.
- **The window is never opened** by a task or a judge, and no hidden display is used; what only the native window
  shows is listed for the user at the end.

Gate of a task: `cargo fmt --all --check && cargo clippy --workspace --all-targets -- -D warnings`, the tests of the
crate touched, and for the front `cd ui && npm run lint && npm test`. The whole suite, the browser tests and
`proofs quick` run once, at T17.

## Execution plan

```
Phase 0 (base)      T1
Phase 1 (fast)      T2 -> T3 -> T4        core          T5 -> T6 -> T7      front, after T3
Phase 2 (live)      T8 -> T9              core          T10 -> T11 -> T12   front, after T8
Phase 3 (stretch)   T13 -> T14                          after phases 1 and 2
Phase 4 (measure)   T15                                 after T2; beside any phase
Phase 5 (close)     T16 -> T17
```

Phases 1 and 2 meet in `piperine.rs` and `Runner.ts`: two lanes at most, the core lane of phase 2 after T4.

## Phase 0: the base

| Task | Size | What | Behaviours | Proof |
| --- | --- | --- | --- | --- |
| T1 | M to L (design O3) | The pin of the four `piperine-*` crates moves to the commit that holds Piperine's T4 and T8 (the tag `v0.5.0` when there is one); its `Cargo.lock` copied; `piperine.rs` alone repaired. Design O1, O2 and O4 are read in the code and answered in a note of the commit. No behaviour changes. | none | the whole suite as it is, unchanged; `proofs quick` |

## Phase 1: fast

| Task | Size | What | Behaviours | Proof |
| --- | --- | --- | --- | --- |
| T2 | M | `run.transient.fast` and `fast_step` in the design file (read, written, absent is Precise); `FastDetail` (design §2) from the order, the largest step and `columns`; `RunOrder.fast_step` passed as `fast_step`; `same_settings` leaves it out; `start_run` and `analysis_forms` take `columns` and the form answers the detail, where it comes from and what holds it; refusals on the field | VL-03 to VL-08 | core `live`: the detail of a table of cases (no plot, narrow, wide, typed, held by a sine); a fast run of the drawing has fewer rows than the precise one and the same instants of its digital changes; a detail Piperine refuses starts nothing and names the field |
| T3 | M | `RunOutput.fast` from `RunOutcome.fast`; `FastMark` in the manifest from the first row; the first short pulse with its node; the shortest level of each recorded digital signal; `ResultSummary.fast`; the CSV's scale title | VL-20 (core), VL-22 (data), VL-23 | core `live`: the manifest of the fast run of T2 (step, counts, the node of the first pulse); a pulse narrower than the detail is named with its width and a wider one is not; the first line of the CSV; a precise run has none of it |
| T4 | S | The warnings of the drawing before a run: plateaus and gaps of the catalog's edge rules shorter than the detail, in the form's answer | VL-26 | core `live`: a pulse train of each kind of rule, one narrow and one not |
| T5 | M | The choice and **Smallest detail** in the dialog alone (user, 2026-12-29: no switch on the main bar, no key) with the answered detail, what holds it and the warnings; `FastColumns` | VL-01, VL-02, VL-04 (the columns), VL-06 | model `live`: the columns of boards (none, two plots, a table, another analysis, the whole window, the ratio of the screen); the choice kept with the setup; browser `live`: no control outside the dialog, choose, run |
| T6 | M | The mark in the head, in the plots' corner (the renderer, so PNG and SVG), above the table; `~` on meters, measurements and readouts; the panel with its sentences and **Show the first short pulse**; the note and the points as marks past the detail | VL-20, VL-21, VL-22, VL-24 (show), VL-25 | model `live`: every sentence of `FastWords` from one report and from none; where `~` stands and where not; the picture of a plot holds the mark; the note appears at the zoom where a pixel is shorter than the detail; browser `live`: the mark and its panel |
| T7 | S | **Run precisely**: once, the choice not changed; offered in the panel and on a fast run that failed | VL-27 | model `live`: the order sent; browser `live`: the mark is gone after it |

## Phase 2: live

| Task | Size | What | Behaviours | Proof |
| --- | --- | --- | --- | --- |
| T8 | M | Lines to a run (design §5): `RunControl`, the loop on `run_until`, the answers `paused` and `going`, `JobState::Paused`; Stop asked then forced, with the recorder's own ending; `pause_job`, `continue_job`, `stop_job`; closing and a new run stop | VL-15 to VL-17, VL-32 (core) | core `live`: paused, the rows stop and the state says where; continued to its end, every column file equals that of the run never paused, fast and precise; stopped, the manifest says `Stopped` with its rows and what the meters end at; a job that does not answer is ended |
| L1 | L | Decision of 2026-12-30 (`amendment-bench.md`): Live beside Run, its scope as a component of its own, the memory that is all that is kept | amended VL-41 to VL-48 | core `live`: a live run is no result, drops its oldest rows from the disk, is paced, is measured and triggered on what is kept; model `scope` and `results`; browser `live`: click a wire, the wave stands, hold, stop, go back, the next run set as before |
| T9 | S to M | The columns of `dc`, `ac` and `sp` from the order, their rows handed as made, the columns held against the finished table | VL-10, VL-17 (sweeps) | core `live`: a `dc` sweep stopped from its sink at its third row keeps three rows and says `Stopped`; the existing tests of the analyses hold the numbers |
| T10 | M | The run strip in its states (Pause, Continue, Stop) and their words; a paused run on its tab; the meters at the last row with its time; measurements "so far" at their rhythm; closing and a second run stop the first; the mark "before the last change" on a result that is running or paused | VL-09, VL-11, VL-12, VL-15, VL-19, VL-31, VL-32 | model `live`: the strip's words and buttons by state and stage; when a measurement is asked again; browser `live`: pause, a value on the sheet, continue, stop |
| T11 | S | The axis of the whole run while it goes; **Follow** on the bar of the whole run | VL-13, VL-14 | model `live`: the range of a running result with and without a chosen one; the window followed, and let go by a gesture |
| T12 | S | The speed program prints the frame time while a result of a million rows grows, and the memory of the worker | VL-18 | `cd ui && npm run speed`, printed in `verification.md`; no test |

## The bench, brought forward (user, 2026-12-29)

After phase 2 and before phase 3, the tasks of `amendment-bench.md` in this order: B8, B7, B9 (with the clock of B2),
B5, B6, B4, B1 to B3. B10 and B11 (touching) stay out.

## Phase 3: the precise stretch (moved, see below)

| Task | Size | What | Behaviours | Proof |
| --- | --- | --- | --- | --- |
| T13 | M | A job that runs a stretch precisely (`from`, the shorter stop, no fast step) into `transient/precise/`; the summary lists it; a new transient removes it; stale with its result | VL-28 (core), VL-30 | core `live`: the stretch's rows begin at its start and end at its end; its values at the instants of the digital changes are within the written tolerance of the precise run of the whole; a new run leaves no stretch |
| T14 | M | **Run this stretch precisely** from the panel, the note of a plot and the cursors, with the question that says the cost; the two curves one over the other; the legend's line and its removal; readouts and measurements inside it | VL-24 (stretch), VL-28, VL-29 | model `live`: the stretch from a view and from two cursors; which rows a readout reads; the legend's words; browser `live`: the walk ends with a stretch drawn |

## Phase 4: the measurement of `EdgeStep`

| Task | Size | What | Behaviours | Proof |
| --- | --- | --- | --- | --- |
| T15 | M | The target `edge_step` of `crates/core` (`test = false`, run by name, as `proofs` is), the drawings E1 to E6, `RunOrder.finest_edge_step` given by it alone; it writes `edge-step-measure.md` (design §9). The library is not touched. | VL-33 | the table, read by the judge against two runs made again by hand; the user decides Q4 from it |

## Phase 5: close

| Task | Size | What | Proof |
| --- | --- | --- | --- |
| T16 | S | `README.md` (Fast and Precise, pause, what a fast result says), `ROADMAP.md`, the decisions in `.specs/STATE.md` (the answers to Q1 to Q4, A1 asked of Piperine) | read by the judge |
| T17 | the Verifier | `verification.md`: one check for each behaviour against its test; then, once, format, lint, `cargo test --workspace`, `npm test`, the browser tests, `proofs quick`; the list of what only the native window shows, for the user | the gate |

## For the user to see in the native window

No task opens it. After T17: a long fast run watched, paused and gone on with; the mark on a PNG; the frame times of
`cargo run --release -p volterine -- measure` beside those of `npm run speed`.

## Moved to the release after 0.1.0 (2026-12-30)

Not built, and nothing of the program or its pages offers them.

| What | Tasks | Behaviours |
| --- | --- | --- |
| The values of the moment on the sheet, with the choice of what a number is and the values at cursor A | B1, B2 (the clock of VL-34 is built) | VL-35, VL-36, VL-40 |
| Digital wires in the colour of their level | B3 | VL-37 |
| The precise stretch of a fast run | T13, T14 | VL-24 (stretch), VL-28 to VL-30 |
| A scope opened by a sign at a probe (Live opens the scope with the drawing's probes as its channels) | part of B6 | VL-41 (the sign) |

## Later, not here

Going on past the stop of a finished run; a param changed at a pause; fast for the periodic steady state; a precise
stretch that starts from the fast state (A1); whatever the user decides for `EdgeStep`.
