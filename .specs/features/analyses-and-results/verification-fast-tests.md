# Analyses and results: the fast tests

Verdict: **FAIL**. The browser suite fails with three files at once, and four behaviours that were delivered and tested have no everyday test
left. The rest of the reduction holds.

Judged: `chore/fast-tests` at 720949e, by an agent that wrote none of it: the difference to `main` was read, the whole gate was run, and the
program was broken in eight places. The machine was shared: its load was 7 to 24 through all of it, and the gate had four processors.

## Faults

### T1. The browser suite fails with three files at once

1. Run `npm run test:browser`, as the branch has it.
2. Expected: 126 pass. Seen: 2, 3 and 10 failures in three runs of the unchanged program (load 15 to 21).

The failures are in `palette.test.ts` and `usability.test.ts`, never the same set. One worker over those two files: 55 of 55 (load 11). Two more
runs, over a broken program (T2), had no failure of this kind, so it comes and goes: three runs of five.

The likely cause is a save under way, a race that was there before and that three files at once uncover. `Bench.saved` presses Ctrl+S and waits for the
"not saved" dot to go. With nothing to save there is no dot, so it goes on while the save is still travelling:

- `Hand.load` of `usability.test.ts` then writes its drawing into `design.json`, the save lands over it, and the project opens empty. The picture
  of the failure shows that: an empty sheet called `marks`.
- In `palette.test.ts` the next save can be answered before the first, and the dot stays. This one is read from the code, not seen.

To repair: `saved` waits for the answer of `save_project`, as `scale.test.ts` does already.

**The program has the same race**, on `main` too. `Projects.save` sends a second save while the first is under way. In a model test
with the answers held back, the second save landed first and the older drawing was left on disk, with the tab marked as not saved. A
person needs two saves within one answer, so it is rare, but it can lose work: the saves of one project should go one after another.

### T2. Behaviours with no everyday test left

Each was broken in the program, and the everyday run stayed green. The first three were held by journeys removed from `curves.test.ts`; the model
tests named in their place ask `Subjects` and `Legend` directly, and never undo or press a part.

| Behaviour | What was broken | The cheapest row |
|---|---|---|
| Undo gives back a deleted probe | `Editing.restore` keeps the probes of the present | `pointer.test.ts`, "a step to undo": remove a probe, undo, the design has it |
| A copied part shows no current of the first | `Results.plotTerminals` takes any current | `results.test.ts`, "a curve": copy R1, `plotElement` of the copy, the plot has no new curve |
| "No current of R2 was recorded: ..." is said | The sentence is left out | The same row: the notice is that sentence |
| A transient goes past the 2 million steps of the simulator | `max_steps` is sent only when given | `a_transient_stops_at_the_steps_...`: a method of `RunOrder` answers the limit that is sent; without one given it is 100 million |

## The program broken

| Place | Kind | Noticed by |
|---|---|---|
| Output conductance of `Vbic`, `go - gmu` | sign | `the_output_conductance_of_a_vbic_transistor_is_positive` |
| 1/dx of the cursors in s, not Hz | unit | `results.test.ts`, "the cursors" and "a value that is not there" |
| An axis typed as linear becomes logarithmic | reading | `scale.test.ts`, the first journey |
| Undo without the probes | undo | nothing |
| The current of a copied part | reading | nothing |
| "No current of R2 was recorded" | refusal | nothing |
| The limit of steps not sent | limit | nothing |
| "Imaginary" of a pole headed in Hz | unit | nothing; `main` has no test of it either |

Each was undone. The core ones ran in one build and the browser ones two at a time.

## The losses the author names

| Loss | Judged |
|---|---|
| Checkbox of the linear axis | Accepted: what it sets is held by the journey; only the press is not |
| A plot drawn in dark | Not lost: `results.test.ts` draws a Bode plot in light and dark |
| 180 and 240 px of height | Accepted: 150 px, the hardest, stays, with the 60 px frame |
| Pole of the amplifier | Accepted: the same table and the same reading as the low-pass |
| Ramp of 20 ms | Accepted: 5 ms and 100 ms are on both sides |
| Models other than the first of a family; random sheets of logic | Accepted **if** `quick` is run by rule. The author's log has it at 160 s. No rule says when: `CLAUDE.md` should ask for it, and for `npm run proofs`, at the end of a feature and when the pin of Piperine or `catalog/readings.json` changes |

One more, small: no test reads a table headed in amperes, `(A)`. A column in amperes in "a table" of `results.test.ts` brings it back.

## Shared sheets

No fault hidden was found. Each transistor has sources of its own and shares only the ground; each is held to its own currents and region; the cases that
could be taken for one another differ in sign, bias or multiplier; and the temperatures are kept on separate sheets. What is lost is the
diagnosis: a sheet that does not converge fails every case on it, and does not say which. The latch circuit with one pole at 4/3 of 1e6 rad/s
asks the same as the two circuits before it.

## `RunOrder.max_steps`

Harmless to a person. No setting, command or file of a project reaches it: `RunPlan` builds the order and leaves it empty, and 100 million is then sent. A
result written before has no such field and is still read as of the same settings. The one weakness is the last row of T2.

## The gate

| Step | Seconds | Load at the end |
|---|---|---|
| `cargo fmt`, `clippy`, build of the tests (already built) | 26 | 8 |
| `cargo test --workspace`, empty cache of Piperine | 370, core suite 353 | 12 |
| `npm run lint` | 22 | 10 |
| `npm test`, 300 tests | 6 | 10 |
| `npm run test:browser` | 209, failed; 284 and 286 when repeated, failed | 15 to 21 |

**10.5 minutes** with the first browser run. The core suite with a filled cache took 279 s at a load of 24. The author's 112 s and 148 s were not met on this
loaded machine; they are not disproved.

## Frictions

- `npm test` had two failures and then one in runs beside a build of the core, which did not come back when it ran alone. Which tests was not
  recorded; a limit of time under load is the likely cause.
- `npm run proofs` is in no document.

## Not judged

The proofs were not run, neither `quick`, `heavy` nor `npm run proofs`. No quiet machine was at hand, so neither the author's times nor the
suite's steadiness on one were measured. No native window was opened.

# The second time: the repairs, on the joined branch

Verdict: **FAIL**, for one fault of the joined program (J1). T1 and T2 are closed, and the saves are right.

Judged: `chore/join-deliveries` at d947b10, narrowly: the saves, the two browser files, the mutations that went unseen, and the joined
program used in the browser. Not the whole gate.

## J1. No operating point when a sum or a product takes one voltage and one signal

1. New project. Place a Sum, a DC voltage of 5 V with its ground, and a Constant.
2. Wire the voltage to the first input of the Sum and the Constant to the second; the output of the Sum to a resistor to ground. The window says "No problems".
3. Run an operating point.
4. Expected: the voltages. Seen: "Failed", with four faults that no person can act on:

```text
B1: E0900 unexpected `[`, expected `:`
B1: E0900 unexpected identifier `_metered`, expected `,`, `;`, `]` or an operator
B1: E0900 unexpected identifier `_metered`, expected `)`, `,` or an operator
B1: E0900 unexpected `[`, expected `{`, an operator, `::`, `:` or `@`
```

The same with the inputs exchanged, with a Product, and with a logic output into one input of a Sum fed by a Sine wave. With both inputs on
one voltage it runs, and a Gain runs. AC runs on the same sheets, and so did the transient of the sheet with the logic output.

The cause: `Generator::meters` names the meter of a terminal by its port, and `B1_u[0]_metered` is no name. It needs the meters of the operating point and a
block with a list of inputs on an electrical net: a reference voltage beside a signal is what a control loop starts with. The same line is
in `feature/signal-blocks` and `feature/logic-library`, whose verdicts did not meet it.

The cheapest row: in an operating point of the core tests that has a Sum, feed one input from a voltage and the other from a block, and
hold the output. The name must also stay free of the names of the drawing, as `free` does now.

## The saves (T1)

Read, and tried with the answers held back:

| Case | Seen |
|---|---|
| Two projects saved at once, answered crosswise | Each on disk as drawn; neither marked as the other |
| An edit while a save travels | The older is on disk, the tab stays marked as not saved |
| A failure in the middle | Told, and the newest still goes |
| The last one fails | Told, still marked, and a later save writes it |
| Closing while it travels | Closes after the answer; asks when there is an edit or the save failed, once for two presses |
| "Save and close" with an older save on its way | Closes after the newest is on disk |
| Closing without saving, then opening at once | The opening waits for the save |
| A run while two saves wait | Starts once, with the newest on disk |
| A run whose save fails | Not started, and told |
| The tab closed while a run waits for its save | The save lands, and the job is cancelled |

In the browser: three saves with an undo and a redo between them, then closed at once and opened: the newest value is on disk.

Every wait ends with the answer of a save, or with its refusal. A core that never answers would hold the closing of that tab and every opening; a
server that ends refuses, so no such case was found.

`palette.test.ts` and `usability.test.ts` with three workers: 55 of 55, three times (39 to 48 s, load 11 to 19).

## The mutations (T2)

All five that went unseen are seen now: undo without the probes; the current of a copied part; its sentence; the limit of steps sent only
when given; the imaginary part of a pole in Hz. `CLAUDE.md` says when the proofs are run.

## The joined program

One sheet: a clock into a 4-bit counter with its constants, a sine wave less the clock through a logic output, a first-order lag, then 1 kΩ and
1 µF. The converter was offered and taken.

- A transient of 20 ms: at five times the lag is within 0.001 V, and the capacitor within 0.0004 V, of an integration by hand. The counter goes 1 to 15 and back to 0.
- A maximum, an expression of the counter, a name that is not there told with a suggestion, and the numbers taken out as CSV: right.
- Six steps undone and redone give the same drawing. AC says that it holds the counter. Reopened, the result is there with its age.
- A second project drawn while the first runs: both saved, and the run ends in its own.
- The operating point: J1.

## Frictions

1. After a save that failed, the sentence stays in the status line once a later one has gone well. As on `main`.
2. The export menu of the results, in a window of 1500 pixels, shows the box of "Light colours" without its words, which run off the right edge.
