# Verification: Live, one run per project, the tabs of results, one look

**Judged**: `feature/live-and-fast` at `0740df6`, from `d8c3f24` on, by one who wrote none of it. **Verdict: PASS with the
repairs of `judge/live-tabs`; without them FAIL**, for the first finding below.

## What had to stop 0.1.0, and is repaired

1. **Every result kept all its files open.** With 32 signals a result holds about 200 files, and a desktop starts its
   programs with a limit of 1024: with 40 results 35 said "This result is gone: too many open files", that is after five
   or six runs of a circuit of that size. Closing tabs freed neither the files nor the room on the disk. The list now
   opens a result once, to measure it, and holds none (4 open files with the same 40 results, 9 ms a list); what is
   looked at is held until it is closed; the program asks for the higher limit the system lets it have.
2. **A damaged result hid the good ones** of its analysis from export and plots, could not be closed though the page
   said it was, and was called "the same circuit and settings": the person who pressed Run was brought to a tab that says
   it is gone. It now stands in nobody's way, closes as any, and a run is made.
3. **The number of a result of the old layout was given again** after it was closed, and Undo then hid one of the two.

## Repaired, would not have stopped it

- The scope of Live read the setup's stop time for its scale of time and for when auto-set measures: with a stop of 1 s
  and stretches of 5 ms the screen was wider than what is kept. The run now says its stretch.
- A scope whose circuit was edited did not say so: "before the last change" now stands there too.
- The progress and Stop of Live stood on the tab of a result.
- A time a division chosen in the first second was overwritten by the first auto-set.
- Looking at another tab marked the project as not saved; the plots of closed results stayed in `plots.json` for ever.
- The front tab could be out of sight at the right of a full row (seen with 14).
- A run that failed after rows came lost them to the next run (repaired by reading; no test makes such a run).
- The files of a live run and of closed results stayed when the window was closed; they go when the project is opened.

## The three tests that failed once

| Test | Cause | Where |
| --- | --- | --- |
| live, "runs live on a scope" | The test took the time of the screen from a picture older than its click, while the first auto-set was still to come. Behind it a race of the program: that auto-set wrote over a time the person had just chosen | Both repaired |
| curves, "says no value where a shorter" | The test measured the plot, the readings opened beside it and narrowed it, and the hand went to a place no longer on the plot. The page keeps the place of a hand that is on the plot | Test: the hand goes again when the plot changed under it |
| results, "stops a run half way" | "More" opens by itself when the largest step is refused; the test looked, it opened, and the click closed it | Test: looks and clicks at one instant |

The causes were read from the logs and the code; none was made to happen on purpose. No wait was made longer. The three
files then passed once each, but for the new check of the row, which passed after its repair was built.

## By item

| Item | | How |
| --- | --- | --- |
| VL-19, one run per project | PASS | Live went on in one project while a run was made in another; one live run at a time, and it is said |
| Live and Stop, no end, fixed screen, no curve | PASS | A buck run live for 100 s: 6 700 to 13 600 rows held, 3 MB on disk, the worker at 84 MB and the program level from 10 s to 100 s |
| Live reads no stop time | PASS after repair | Core probe and model |
| Empty field | PASS | Nothing starts, the setup opens at the field with its words |
| Tenth of the period, run and Live | PASS | The author's tests, read |
| Dead signals | PASS | Read, and the model tests: only the new tab lets them go |
| Digits of the scope's axis | PASS | Model test, screen seen |
| A process left behind | PASS | None after Stop, closing a running tab, closing the project in Live, and killing the program in Live |
| RT-01 to RT-03, RT-06 to RT-09, RT-12 to RT-15 | PASS after repair | Walk in the browser: runs, same, run anyway, close while running, Undo, rename, close others, 14 tabs; RT-14 and RT-15 by reading and the model tests |
| RT-04 | Accepted, amended | A new probe may need a signal the old result does not hold |
| RT-05 | Accepted, amended | The fault is told and readable over any tab; seen with a value that is no number |
| RT-10 | Accepted, amended | A full disk is said by the run, the size stands in the row |
| RT-11 | Accepted, amended | The plots in front are those the person looks at |
| Plots of closed results | Defect, repaired | |
| One look | PASS | In the ten analyses every field is 27 px high in 12 px letters on one ground; numbers in the fixed face, choices in the other |
| Words that promise what is not there | PASS | None found on the page |

## May wait

- Run on an unchanged circuit while Live goes stops Live and then only brings the old result forward.
- A click that closes "More" over a refused largest step hides the fault until it is opened again.
- With many tabs the words of the result in front are cut short ("2 ms, ...").
- The README says there is no release and tells nothing of Live, Fast or the tabs: to be rewritten with the release.

## Not judged

The desktop window itself: only the page in a browser. The whole suites were not repeated on these repairs. Run on them:
`results`, `live` and `project` of the core, the guards, the model tests, and the browser files `live`, `curves` and
`results`.
