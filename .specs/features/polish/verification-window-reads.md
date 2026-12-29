# PASS: the reads of a window (`perf/window-reads`)

Judged 2026-12-29 at c083161, with the repair below.

- Same numbers: up to 2 400 windows (those of few rows left out) with their ends at and beside places of 16 to 65 536 rows, of 3, 97 and 858 pixels, linear
  and logarithmic, over a result that grew in 60 steps, each equal to the plain computation.
- A run that replaces another while a window is read: the run is named at each look, and another is refused. Kept as a
  test, 1 s.
- A file cut short is told as damaged at the look that finds it, as before.

## Found and repaired

- The call that tells the system of the reads is not on macOS or Windows, and the crate would not have built: it is
  made on Linux alone. The path without it compiles; it was not run on those systems.

For Windows, in 0.1.1: `results/store.rs`, `results/gathering.rs`, `simulation.rs` and `simulation_worker.rs` use other
calls of Unix, most of them from before.

Tests `results::` of the core 27 of 27 in 24 s, clippy of all targets clean.
