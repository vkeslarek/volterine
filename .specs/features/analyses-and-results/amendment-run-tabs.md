# Analyses and results, amended: every run opens a tab

**Status**: DECIDED by the user, 2026-12-30: "Eu acho que cada run deveria abrir uma aba ali... E se quiser guardar o
resultado, deixa lá ou fecha a tab", after an S-parameter result that could never be closed. This says how. It amends
`spec.md` (AR-06, AR-07, AR-25, AR-26, AR-46) and nothing of the numbers. Written on `feature/live-and-fast`, to be
built after its scope. **Live has no tab**: its scope is not a result (the user, the same day).

**Today**: a project keeps one result for each analysis, in `target/results/<analysis>/`; the head of the results
area has one segment for each, none can be closed, and a new run writes over the old one. A plot of the board belongs
to an analysis.

## Requirements

**A tab is one result: one analysis of one run.**

1. WHEN a run starts THEN each ticked analysis SHALL open a tab of its own, in the order of the dialog, and the old results SHALL stay; a run of three analyses opens three tabs (RT-01). One kind of thing, one level of tabs, each closed by itself.
2. A tab SHALL be called by its analysis and a number that counts the runs of that analysis in the project and is never used twice ("Transient 3"); its title on hover SHALL give when it was run, its length and its size on disk; a double click SHALL rename it, and the name SHALL be kept with the result (RT-02)
3. WHEN a run starts THEN the tab of the analysis the dialog stood on SHALL come to the front, also when the person was reading another, which stays where it was in the row; Ctrl+Enter SHALL do the same (RT-03)
4. IF the circuit and the settings of an analysis are those of a tab that ended whole and is not marked THEN no run SHALL be made: that tab SHALL come to the front with "Same circuit and settings as this result" and **Run anyway**. A probe laid or moved since, whose signal that result does not hold, and a result whose files are gone or damaged, make a run (RT-04)
5. A run that fails before its first row SHALL open no tab: the line of the run SHALL say "Failed" and the fault SHALL stand under it, with its links to the parts, over whichever tab is in front, until the next run. One that fails after rows came SHALL keep its tab, and the next run SHALL not take it. A run that is stopped is a result ("stopped at"), and its tab stays (RT-05)

**Closing.**

6. A tab SHALL be closed by its ×, by the middle button, and from its menu, which also has **Close the others** and **Close all**; the tab at its right, else at its left, SHALL come to the front; with none left the area SHALL show what it shows before a first run (RT-06)
7. WHEN tabs are closed THEN one line SHALL say "Closed Transient 3" (or "Closed 4 results") with **Undo** for ten seconds; their files SHALL be set aside in the project until then, and removed after it, or when the project is closed, or by the next closing (RT-07)
8. WHEN the tab of a run that is going is closed THEN the run SHALL be stopped as Stop does, and the closing SHALL be of what came; Undo brings back that stopped result, not the run (RT-08)

**What is kept, and how much.**

9. WHEN a project is opened THEN every tab whose files are there SHALL come back in its order, with the one that was in front; `target/results/` of a version before this SHALL be read as one tab for each analysis, numbered 1, where it lies (RT-09)
10. The end of the row of tabs SHALL say what they hold on disk ("7 results · 1.3 GB"). WHEN that passes 2 GB THEN the row SHALL offer **Close all but the newest of each analysis**; a run stopped by AR-46 says that the disk is full, and the size of the row beside it says what may be closed; nothing SHALL ever be removed that the person did not close (RT-10)

**Plots.**

11. Each tab SHALL have its own arrangement of plots. WHEN a tab opens THEN it SHALL take a copy of the arrangement of the tab of its analysis that is in front, or was last when it is closed by now, so a plot is never set up twice; from then on a change in one tab SHALL change no other (RT-11). Own and not shared, because a result that is kept is kept as it was read, and because a shared arrangement would move under an old tab while the new one is worked on.
12. A curve whose signal the new result does not have SHALL be said so in its place (AR-08, unchanged). A plot shows one result; two results in one plot are not part of this (RT-12)
13. `plots.json` SHALL hold the arrangement of each tab and the last one of each analysis, and none of a tab that was closed once Undo is over; a file of the version before SHALL be read, its plots going to the one tab of their analysis (RT-13)

**The sheet and the marks.**

14. The values on the sheet and in Properties (AR-22 to AR-25), and the meters of a run, SHALL be those of the tab in front when it holds them, else of the tab of that kind that was last in front; the switch SHALL name it ("V · Operating point 2") (RT-14)
15. Each tab SHALL carry by itself the mark "before the last change" (AR-07), judged against its own circuit and settings, shown in the tab as a small sign as well as in the line of the result; what changed SHALL be said only as far as the program already knows it (RT-15)

## What it touches

| Where | What changes |
| --- | --- |
| `crates/core/src/results/mod.rs` (`ResultFolder`), `manifest.rs` | A result's folder is `target/results/<analysis>-<number>/`; the manifest gains the number, the name and the time; the old folder `<analysis>/` is read as number 1; `closed/` holds what Undo can bring back |
| `results/reader.rs` (`ResultSummary`, `list`, `is_stale`), `recording.rs`, `simulation.rs`, `application.rs` | A list of results, not one for each analysis; every command that names an analysis names a result; `close_results`, `restore_results`, `rename_result`, the sizes; RT-04's comparison; the stretch run precisely and the files of a run that drops its oldest rows stay inside their result's folder |
| `crates/core/src/plots_file.rs` | Version 2: arrangements by result and the last by analysis; version 1 read |
| `ui/src/model/Results.ts`, `Board.ts`, `BoardDocument.ts`, `Runner.ts`, `SheetValues.ts`, `Operating.ts` | A plot belongs to a result; the copy of RT-11; which tab the sheet reads |
| `ui/src/components/results/ResultsHead.tsx` (the row of tabs), `ResultNotes.tsx`, `components/ValuesSwitch.tsx` | Tabs with ×, menu, rename, sign, sizes; the lines of RT-04, RT-07, RT-10 |

## Tasks

One Sonnet, one commit each, in this order; Opus judges at the end. The fewest tests, none slow: results are made
with `sample_result`, never by a run.

| # | Size | Task | Requirements | Test |
| --- | --- | --- | --- | --- |
| R1 | M | The folders and the manifest; the list of results; the old layout read in place; every command takes a result. The page still shows the newest of each analysis: nothing is seen to change. | RT-09 (core), RT-13 (none yet) | `core` `results`: three made results of one analysis are listed in order; an old folder is number 1 |
| R2 | S | Closing in the core: set aside, restored, removed; sizes; a rename; RT-04's comparison and RT-05's reuse of a failed result's number. | RT-02, RT-04, RT-05, RT-07, RT-10 (core) | `core` `results`: closed, restored, gone after the next closing; the same order twice is told as the same |
| R3 | M | `plots.json` version 2 and the model: a plot belongs to a result; the copy for a new tab; the last arrangement of an analysis kept. | RT-11, RT-12, RT-13 | `model` `board`: a second result starts with the first's plots, a change in one leaves the other, a file of version 1 opens |
| R4 | M | The row of tabs: open at a run, front, ×, middle button, the menu, rename, the sign, Undo's line, the sizes and the offer; closing the running one. | RT-01 to RT-03, RT-06 to RT-08, RT-10 | `model` `results`: the row after each of these moves. `browser` `results`, one walk: run twice, close the first, Undo, close the others |
| R5 | S | The sheet's values and the meters by RT-14; the mark of each tab. | RT-14, RT-15 | `model` `operating`: two operating points, the values follow the front tab and stay when a transient is in front |
| R6 | the Verifier | One check for each requirement; the walk by hand in the browser shell; a project of the version before opened; the gate once. | all | |
