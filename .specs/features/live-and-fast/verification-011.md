# Verification of 0.1.1

Judged: the scope lane (`f84e70d`) and the join of both lanes (`3681aa1`), by somebody who wrote none of it, in the
browser shell, headless. Nothing was repaired. **Verdict: FAIL**, for the seven faults numbered below. The gate passes as far as it has run.

Unless said, a circuit is a pulse source of 0 to 5 V, `R1`, `C1` to ground, and the channel is the net of `C1`. A look is
a change of the screen or of what the trigger says, read at each animation frame.

## Scope lane

| Claim | Verdict |
| --- | --- |
| 1. An old trigger is let go, said, and taken again | **FAIL**: faults 1 and 2 |
| 2. Auto-set by where the signal spends its time; what is left off is said | **FAIL**: faults 3 and 4 |
| 3. Values and levels on the sheet | **FAIL**: faults 5 and 6; the cost at 1000 parts |
| 4. Guards and rules | PASS |
| 4. The sentences of the changelog and README | **FAIL**: see "Sentences" |

**1. The trigger goes to and fro on a steady signal (new in this lane).** Pulse of 20 us each 50 us, 20 ohm, 100 uH in
series, 1 nF. Live, wait 9 s, 1 us a division. In 5 s the screen went between "triggered" and "no trigger" 18 times in one
run and 8 in another; with the rule of `main` put back, 0. The ringing crosses the level more than half a division apart, and
`Scope.fired` takes that gap for the period. Periods of 9.6 to 10 screens also let go for a moment once a period, in the
model.

**2. Single misses events it caught before (new in this lane).** Pulse of 50 us each 100 ms, 1 ohm, 1 pF, 200 us a division,
20 s of arming again and again.

| Screens between two looks | This lane | The rule of `main` |
| --- | --- | --- |
| about 8 | 7 of 10 armings caught, 15 events missed | 38 of 38, none missed |
| about 15 | 2 of 7, 39 missed | 36 of 36, 17 missed |

An event older than two screens at the next look is let go even when Single is armed.

**3. Auto-set hides a narrow pulse in silence.** Pulse of 10 us each 1 ms in series with a sine of 0.2 V at 50 kHz. The scope
chooses 100 mV and 5 us a division and shows a clean sine; 39 looks of 42 say only "triggered". On a pulse of 1 %, a ripple of
about 5 % of the whole is enough.

**4. "Filling this screen..." takes the place of the notice of peaks.** Pulse of 20 us each 5 ms, the scale made five steps
finer: at 1 ms a division peaks to 5 V are said; at 200 ms a division none of 7 looks says them.

**5. Most digital nets have no value in a live run.** The place kept is as wide as `-888 mV`, which a short digital wire has
no room for. 200 parts, every net recorded: 40 of 120 nets have a value; after an operating point all 120 have.

**6. Over 32 nets only probed nets have a value or a level, and nothing says so.** 40 digital wires, one probe: one wire is
coloured.

**Cost**, main-thread tasks over 16 ms in 8 s, Chrome headless, the machine shared:

| Parts | With the feature, values on | With the feature, values off | Feature switched off |
| --- | --- | --- | --- |
| 200 | 0, 0 | 0, 0 | not measured |
| 1000 | 28, 23 (longest 52 ms) | 12, 20 | 6, 2 and 0, 1 |

At 1000 parts that is a stutter over 16 ms owed to it; at 200 none.

**What holds.** A step is held, let go after two screens, and taken again at the next crossing. Periods of 0.9 to 9.5 screens
never flicker. Hold keeps the screen; a change of time base in a run is followed. Duties of 0.1 % to 99.9 % on a clean signal,
a spike at the start, uneven steps, a flat line and a signal with a value that is no number are framed as they should be.
Levels are those of the right nets. The sheet shows the newest instant, also while the scope is held, and does not say so.
After Stop the values stay; after an edit they are grey and the levels go; they come back when it is undone; a new run
starts with none. Red and blue are far apart for the three kinds of colour-blindness computed. The blue of a low level is
close to the ink of a digital wire of unknown level, most of all in the dark theme.

**Lesser.** On a flat line auto-set takes the solver's rounding for a signal (1 fV a division), as `main` does, and now says
"peaks to 0 V above the screen". `V + I` shows no current in a live run and does not say so on the sheet.

## System lane

| Claim | Verdict |
| --- | --- |
| 1. Piperine 0.5.1: fast live runs past 2 s | PASS: a buck of the user, not copied here, in fast live at the step of the failure, ran to 5.3 s with 40 pauses after 1.9 s, and no fault. A circuit made by hand went only to 0.25 s in 150 s and proves nothing |
| 1. Paused and continued many times | PASS: 200 times in a live run, never backward |
| 2. A failed run keeps its sentence | **FAIL**: fault 7 |
| 3. The macOS and Windows jobs | PASS, with the gaps below |
| 4. README and changelog | **FAIL**: see "Sentences" |

**7. The sentence of a failed run is not always kept or told.** The simulator was ended from outside each time.

- A transient with rows: kept, and told when the project is opened again. This holds.
- A **live run**, which is where the fault of 0.1.0 was met: after the program starts again no live run is offered. In the same
  program, the project opened again shows the scope with no "Failed" and no sentence.
- A run that fails **before its first row**: nothing is kept, and nothing says that it failed. An older result is shown as
  done.
- When the sentence **cannot be written**, the person gets that fault in its place: with the folder of the result made read-only,
  `poll_job` answers "you are not allowed to open it" and the reason of the failure is lost. A full disk should do the same; not
  tried.
- A cancelled or stopped run is kept as stopped, with no sentence. This is right. A project of 0.1.0 opens with its results.

**The jobs**, read, and seen to pass for the join. Each proof of a package fails when the circuit cannot be built or its
numbers are wrong: the self-test prints its lines only when it passed. Gaps:

- No job proves macOS 11, which the README and the property list promise; the jobs ran on `macos-latest` and `macos-15-intel`.
  Linux has such a proof, by the C library it asks for.
- `other-systems.yml` has `continue-on-error: true` "until 0.1.1": it cannot fail a run.
- "its window starts and stays" passes with an empty window or a fault on it: it looks at the process alone.
- The line `linker:` of a package is a constant. What proves the linker is the machine with no other, not that line.
- The tests of the core are chosen by name; a name that fits none would pass with no test run. Today 54 run.

## Sentences

- "two screens or, for a slow signal, after one and a half of its periods": not for a period over ten screens, nor for
  ringing (fault 1).
- "the scope says when peaks are off the screen": not in faults 3 and 4.
- "A live run shows on the sheet the voltages of the moment ... and draws each digital wire of one bit": only recorded nets
  (fault 6), and most digital values are missing (fault 5).
- "A run that failed keeps the sentence of why, and says it again when the project is opened": not in fault 7.
- "macOS 11 or newer": not proven.
- The other sentences agree with what was seen or read.

## Gate on the join

| Part | Result |
| --- | --- |
| Front end: build, lint, model | pass, 397 tests |
| `cargo fmt`, `clippy -D warnings` | pass |
| `cargo test --workspace` (core, guards, package) | pass |
| Browser | pass, 157 tests |
| `proofs -- quick` | pass, 7 |
| `proofs -- heavy` | running: no disagreement so far |
