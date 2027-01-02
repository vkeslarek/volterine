# Verification of 0.1.1

**0.1.1 passes at `6b62b19`: see "The last two repairs", at the end.** This first part is of `3681aa1`.

Judged: the scope lane (`f84e70d`) and the join of both lanes (`3681aa1`), by somebody who wrote none of it, in the
browser shell, headless. Nothing was repaired. **Verdict: FAIL**, for the seven faults numbered below. The gate passes.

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
| `proofs -- heavy` | pass, 3, no disagreement in any model, 49 minutes |

# The repair

Judged: `97999eb`, the seven faults and what the repair touches, with new signals. **Verdict: FAIL**, for what is left of faults
3 and 7. The other five are repaired.

| Fault | Verdict |
| --- | --- |
| 1. The trigger goes to and fro | PASS |
| 2. Single misses events | PASS |
| 3. Auto-set hides in silence | **FAIL**: framing repaired, the sentence of peaks is not |
| 4. "Filling this screen..." replaces the peaks | PASS |
| 5. Digital nets without a value | PASS |
| 6. What is not followed is not said | PASS |
| Cost at 1000 parts | PASS |
| 7. The sentence of a failed run | **FAIL** in one case: a project whose only run was live |

**What is left of 3.** The reach of a channel is taken when auto-set acts, over at most four stretches (4 ms here), and is not
taken again. So the line of peaks is wrong both ways:

- *Silent.* Pulse of 5 V, 10 us each 3 ms, in series with a sine of 0.2 V at 50 kHz; 1 ohm, 1 pF. Live, wait 8 s, touch
  nothing: 100 mV and 5 us a division, "triggered", and the line of peaks is empty in all 21 looks. Pressed by hand, Auto-set says
  the peak. With the pulse each 20 ms it stayed empty after one press too.
- *Stale.* The same with one pulse at 40 ms and no other, Auto-set pressed again and again until it is said. At 87 ms,
  when the run keeps from 75.9 ms, it still says "peaks to 5.2 V above the screen". Auto-set pressed again clears it.

The changelog promises "for as long as it is off".

**What is left of 7.** A new project, a live run alone, ended by a fault, the project opened in a program just started: the area of
results stays closed and nothing says that the run failed. The core answers with the live run and its sentence, and the area
shows them when opened by hand (Shift+F4). The area opens by itself when the project has any other result (`Results.take`
opens it for a list that is not empty, and a live run is not in the list). Two circuits: a simulator ended from outside, and two
voltage sources in parallel.

**What was seen to hold.**

- *1.* The ringing of the first judgement: 0 changes at 1 and 2 us a division, 2 at 500 ns (its period is then exactly ten
  screens). Ringing of 0.6 to 4 screens, two pulse trains, a period that grows by 5 and 20 % a turn, a period off by 10 %, and a change of
  time base in a run: none, or a rare one. A period over ten screens still follows and holds once each period, as on
  `main`, and the changelog now says "up to some ten screens". A period of 7 screens off by 30 % follows 11 % of the time, and by
  50 %, 25 %. A signal that ends is let go after 1.5 of its periods.
- *2.* 25 of 25 armings caught at about 8 screens a look, 1 event missed; 26 of 26 at about 15, 15 missed (`main`: 17). One
  arming fired on an event from before it; the rule of `main` allows that too.
- *3, framing.* A pulse of 1 % is framed whole with a ripple of 1 to 20 % of it. Framed: three returns or more with gaps up to
  25 % off the usual, a burst in a quiet signal, dips down. Left out: one or two returns, gaps more than that off, a regular
  pulse with one missing. What is left out is in the reach.
- *5, 6.* 12 and 64 wires of one bit, one probe: all have a level, and a value once there is room on the page. 66 and 100: "1 of 66 digital wires
  are followed: record all nets to see the rest."
- *Cost*, 1000 parts, 8 s, traced, the machine busy: 21 to 29 tasks over 16 ms with the feature, 18 to 25 with it switched off.
  Late frames 6 to 10 against 4 to 7. Near the baseline. The author's lower counts were not reproduced, for either.
- *7.* Kept and answered by the core: a live run with rows and before the first; an analysis before its first row, three times in a
  row, leaving one result; an older result beside it stays. With the folder not writable, the reason comes first and the fault of writing beside
  it. Two windows: the second is refused a live run and leaves the first alone; both tell the failure of the first; the second can
  then run live.
- *0.1.0.* A project made by the self-test of the public Linux package of 0.1.0 opens with its operating point and transient, and
  runs again. A live run that failed in 0.1.0 opens as failed, with the instant and no sentence, for 0.1.0 kept none.

**Lesser.** Just after a change of time base one look said "Filling this screen: -24.23 ms of 10 ms so far". With the scale far finer than the
signal, the line said "peaks to -20.1 nV below the screen" and not the 5 V above it. A window that was refused a live run
shows the run of the other as stopped while it goes. In the results area a failure is written twice just after the run.
Of these only the line of peaks was changed by the repair: both sides were off the screen alike, and it names one.

**Sentences changed.** True: the wires of one bit, 64 and what is said above it; the trigger; the single shot; what cannot be
written. Not fully: "what stays off the screen is said ... for as long as it is off" (3), "says it again when the project is opened:
also a live run" (7). The README did not change; its "macOS 11" is still not proven.

**Run again on the merge:** front end build, lint and model (400), core (276 and 11), guards: pass. The browser suite was not run
again here.

# The last two repairs

Judged: `6b62b19`. **The line of peaks: PASS. A project whose only run was a failed live one: PASS. Negative time: PASS.
0.1.1 as a whole: PASS**, for the trial by hand below; nobody has yet opened it by hand on a Mac.

**The line of peaks.** The two cases of the last judgement and new ones:

- A 5 V pulse of 10 us on a ripple of 0.2 V, nothing touched: each 3 and 9 ms it is said without a break for 4 s, and still after Stop.
  Each 20 ms it comes and goes, for the run then keeps some 10 ms and is right both ways.
- One pulse at 40 ms: said at 40.06 ms, gone at 60.6 ms, when the run keeps from 50.6 ms.
- A start-up peak: said at 2.2 ms, gone by 23 ms. At 200 ms a division, 40 V at the start: gone at 11.6 s, when its rows were
  let go; it did not come back in 300 s. So it does not nag.
- Two channels, scales set by hand: each is named with its two sides. One made coarser leaves the line, also on a held
  screen. One taken off leaves it. A live run has no Pause on its scope, so Hold was tried in its place.

**The failed live run alone**, opened in a program just started, two circuits: the area opens with the sentence. Closed by the
person it stays closed, also after a save; the project opened again says it again. A later live run that did not fail, and
a later analysis, take its place. After an edit it is marked "before the last change".

**Time.** Six changes of time base, every sentence of "Filling" read for 5 s each: none negative.

**Changelog.** The two sentences judged false are now true. "macOS 11 or newer" rests on the build setting alone.

**Suites.** Model 401, browser 157, lint: pass here. The checks of GitHub on this commit (clippy, all the tests, browser): pass.
Package jobs: Linux, Windows and both Macs built and proven, all pass.

**Lesser, for later.**

- A channel just added with "Channel" and a click cannot be taken off while its wire is selected: the button does nothing, for the
  scope adds it again at once. A click on an empty place of the sheet first is the way round. 0.1.0 has the same lines.
- With two channels or more the line of peaks is longer than its two rows, and is scrolled.

# What to try by hand

In this order; the first of each list is the likeliest to fail.

**macOS** (never tried by hand; Intel and Apple silicon if there are both)

1. Unpack, run the `xattr` line of the README, open. The window shows the sheet and is not blank. Note the version of macOS.
2. Draw a source, a resistor and a capacitor; Run. The first takes some seconds. Without Apple's tools it must say so.
3. Live, Stop, close the window, open again: the project and its results are there.
4. Save and open with the dialogs of the system; Command in place of Ctrl.

**Windows**

1. Extract over nothing (a new folder), open, create a project: no red line about a menu entry.
2. Run, then Live, in a folder with a space and an accent in its name.
3. Open a project made with 0.1.0.

**Every system, Linux included**

1. Your buck, Live and Fast, for more than 2 s of circuit time: it goes on.
2. The scope on it: Auto-set, several times a division. The trigger does not go to and fro. Your step at 50 ms a division: it
   holds, lets go, and takes the next.
3. Make a scale finer: the line of peaks says what is off, and stops when it fits again.
4. Values at V in a live run with some logic: red and blue wires, numbers beside them, in the light and the dark theme. Move and zoom
   your largest drawing meanwhile.
5. Two voltage sources in parallel, Live: it fails and says why. Close, open the project: it says it again.
6. Single on something rare; Hold, and go back in time.
