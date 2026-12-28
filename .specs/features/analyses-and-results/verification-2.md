# Analyses and results, delivery 1: verification 2

Verdict: **FAIL**, by one fault (G1). F1 to F7 of verification 1 are repaired.

Judged: `feature/results-area` at 3a58bec, by an agent that wrote none of it, with a real pointer in headless Chrome over
`volterine-browser`. AR-41 to AR-44 in the native window stay **open**, not judged: no window was opened.

## The fault

**G1. A repeated `id` in `design.json` shows a wrong number, and nothing says so.** The generator names a part or a probe
whose *name* is taken twice; an *identity* taken twice passes in silence. AR-08 has a curve hold the probe or the terminal
the person chose; here it holds another. The way there is an edit by hand: a block of the file copied, its name changed
and its `id` left.

- *Parts.* 5 V through R1 of 1 kΩ to C1, R2 of 1 kΩ and R3 of 2 kΩ in parallel, current probes `i2` on R2 and `i3` on R3:
  2 mA and 1 mA. Run the transient, save, give R3 the `id` of R2 in the file, open the project. The plot and the pointer
  read `i3: 2 mA`, with "No problems" in the status line and no mark on the result. A new run reads 1 mA again.
- *Probes.* A divider with `i1` and `i2` (currents) and `mid` and `vin` (voltages); give the four probes one `id`, open
  and run. The table of the operating point says `mid 2.5 mA` and `vin 2.5 mA`; they are 2.5 V and 5 V. The transient
  lists the voltage probes in amperes. A **new run does not repair it**, and a save writes the repeated identity again.

Expected: an identity taken twice is given anew at the reading of the file, or is named as an issue as a name taken twice
is.

## F1 to F7 again, each with a case that was not named before

| Fault | As before | The other case | Now |
|---|---|---|---|
| F1 moved probe | 2.764 V to 5 V at 80.47 µs, before and after a run | the move undone, before and after a run | holds |
| F2 names | two named probes, results open | the names of the two exchanged | holds |
| F3 renamed part | R1 to Rs, before and after a run | names of R1 and C1 exchanged; the current probe dragged to the other part | holds |
| F4 Run again | on a stale AC | on a stale operating point; on a damaged result | holds |
| F5 view during a run | the chosen tab stays | another project without results shows no area; the status line names the run | holds |
| F6 invented values | a cursor at 18.88 s over a run of 0.3 ms | pointer, B and marker left and right of the data, zoomed out | holds: a dash |
| F7 damaged files | `x.index.f64` of 16 bytes | eleven others: one number less or more in a file, wrong `rows`, column or version, and a file cut or deleted under an open plot and table | holds: each is named |

## What the repairs changed

- **Older files.** A project and a result without `id` and `probe` open with the right curves, through a rename of a part
  and of a probe and a new run. Files with a missing or an empty `id` take the name.
- **Copy, paste, undo.** A pasted part and its probe have new identities. A deleted part and its probe come back at Undo
  with theirs, and with the curve; also after Redo and Undo.
- **Same project twice.** A second Open in one window goes to the tab that is there. In two windows a run of one is taken
  up by the other, with its own curves kept.
- **Steps and cancel.** A run went to 3,466,255 rows and was cancelled at 39.93 s. Every file has that length; the scale
  rises, and all 216,641 index values and all 216,640 whole blocks of the pyramid are those I compute from the samples.
- **Readout at 960x600.** The plot keeps 480 px. Ordinary names fit the 300 px, also in a Bode plot.
- **Numbers.** 22.36 mA at 2.764 V through 100 Ω; -8.52 dB and -67.97° at 393.6 Hz are my own values.

## The first opening of 3 200 ms

Not seen in 18 openings of 10 million rows, each in a new process:

| Openings | Time to the six curves |
|---|---|
| 7 with the files asked out of the memory of the system | 296 to 329 ms |
| 7 with the files in it | 265 to 296 ms |
| 4 by `measure`, just after the files were written | 224 to 279 ms |

The cause stays unproven. The stuck request below is a candidate: it makes any one request wait.

## Found beside: the browser shell leaves requests unanswered

Not of these commits (the loop that serves is the same on `main`), and not in the native window, so no part of the
verdict. It should still be repaired soon, because **it makes the browser suite fail by chance**.

- Steps: start `volterine-browser`, make one request, then twelve over six kept connections. In 10 of 40 starts one or two
  requests had no answer in 6 s. Three times the application stayed at "Reading the parts from Piperine…", twice for the
  whole 120 s of the wait.
- Cause, by reading `tiny_http` 0.12 (`util/task_pool.rs`): a waiting thread is still counted as free after it was woken.
  Of two connections that come together, the second queues for a thread that is taken, until some connection closes, and
  a browser keeps its connections open.

## Frictions, which do not fail the delivery

1. The signal list puts `z10` before `z2`; the table of the operating point puts `z2` first.
2. A name of 22 letters pushes the column of cursor B out of the 300 px readout; it has to be scrolled to.
3. A pasted current probe gets no curve in the open plot, as a placed one does.
4. A damaged result says "0, 0 points" in its header beside the notice.

## Suites, once, on 3a58bec

- Rust: all green (43 of the core, 3, 2). Model: 100 of 100.
- Browser: 58 of 59. "says no value where a shorter or a cancelled run has no data" waited 120 s for the first page, the
  stuck request above; alone it passes.
- `fmt`, `clippy` and `lint` were not run again: the author reports them green.
- The changed assertions were read. `toEqual` became `toMatchObject` in two tests because an identity is random; nothing
  else was loosened.
