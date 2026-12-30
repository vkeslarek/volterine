# Live and fast: verdict on phases 1 and 2

Judged by one who did not write it: commit 04c975e (with `feature/ramp-end` f44ffc6), against `spec.md` and the changes
of the user of 2026-12-29. Repairs are on `judge/live`.

| Phase | Verdict |
| --- | --- |
| 1, the fast mode (VL-01 to 08, 20 to 23, 26, 27) | **PASS** with the repairs below |
| 2, live runs (VL-09 to 19, 31, 32) | **FAIL**, on VL-19 alone |

VL-24, VL-25 and VL-28 on are of later phases, and were not judged.

## Why phase 2 fails: VL-19

A paused run is to stay paused until the person goes on, stops it, runs *that* project again or closes it. Seen in the
browser: a run paused at 357 ms in project one is stopped as soon as project two is run. The page holds one run for all
projects (`state.run`), and `Runner.start` stops it whatever its project. The core is right: `stop_runs` is by project.
Nothing is lost: the result says "Stopped at 357 ms: what came is kept". It takes a run for each project in the page's
state, which is not a small repair.

## Repaired

| Commit | What was wrong |
| --- | --- |
| f734b8d | No mark on copied rows, histogram and scatter, a plot of logic tracks alone (also its PNG and SVG), Δy and Δy/Δx of the cursors; `~` on a marker of a logic level; a stopped run's meters vanished from the sheet |
| cfb2606 | A meter did not say Fast when pointed at, and could go on reading "at <time>" after a stop |
| d43b140 | "In view" of an export took the old window of a plot that follows its run |
| 41b7aec | A run stopped inside its operating point wrote an empty result over the last one |
| 61e9982 | The panel and the setup said that averages hold; see the buck |

## The user's buck

20 kHz, 100 µH, 22 µF, 200 Ω, duty from 0.5 down to 0 in 150 ms, stop at 1 s. Its largest step of 30 s is now refused,
as the user asked, so it was emptied in a copy. The fast run of 1 s took 12 s and 35 104 rows. The precise one was ended
by hand at 14.8 ms with 2.47 million rows, after some six minutes (debug build, loaded machine). From 4 to 14.4 ms:

| | Precise | Fast, detail 1 ms (automatic for 1 s) | Difference | Fast, detail 2.5 µs | Difference |
| --- | --- | --- | --- | --- | --- |
| Mean of vout | 11.083 V | 11.030 V | -0.5 % | 11.119 V | +0.3 % |
| Highest inductor current | 224.5 mA | 237.3 mA | +5.7 % | 215.5 mA | -4.0 % |
| Lowest inductor current | -8.33 mA | -0.01 mA | +8.32 mA | -0.48 mA | +7.85 mA |
| Mean inductor current | 55.1 mA | 115.0 mA | **+109 %** | 55.4 mA | +0.5 % |
| Rows | 1 757 150 | 1 248 | | 4 531 | |

The start-up peak is 3.441 A against 3.446 A (+0.15 %). The mean current is over the rows, by trapezoids: at light load
the current reaches zero between two switchings and a fast run has no row there, so the line goes from the peak to the
next switching. The output voltage is right all the same. Open for the user: whether the automatic detail should be held
by the period of a PWM, as it is by that of a sine; 2.5 µs is a twentieth of this one. The words now say it.

## What ran

- `live` tests of the core (5), the two of the ramp in `signals`, the model tests of the page (366), its `live` test in a
  headless browser: all pass. Lint and type check of the page: clean.
- Probes, not kept: a stop 0, 1, 5, 30 and 300 ms into the stage "running" (each answered in 11 to 24 ms; no result, or a
  whole one of 7, 133 and 881 rows); a paused run whose drawing is edited (says "before the last change"); a second
  project run beside it; the buck.
- By reading only: the program closed on a paused run (the worker ends when its input closes); a run that fails halfway
  keeps its rows and its mark, and says that Piperine gave no report; Follow; the rhythm of the draws (a look each 100 ms);
  an old project opened again (the core test holds that a precise file has no fast key).
- Not run: clippy, the whole suites, the desktop program.

`a_paused_run_goes_on…` took over a minute on the loaded machine: worth shortening.
