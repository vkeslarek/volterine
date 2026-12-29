# Analyses and Results Tasks

**Spec**: `spec.md` (numbered behaviours, cited AR-nn). **Design**: `design.md`, section 10 for the order of delivery.

## Delivery 1: the path of a result and the results area

Tests: `core` is `crates/core/tests/core`, `model` is `ui/tests/model` (vitest), `browser` is `ui/tests/browser`.

| Task | What | Behaviours | Proof |
| --- | --- | --- | --- |
| T1 | `ColumnWriter`, `ResultStore`, `Pyramid`: files of a result, windows, values at a point, rows of a table | AR-13, AR-17, AR-41, AR-43, AR-47 | core: a window against the plain computation on random uneven data; one peak in 10 million at every zoom; a damaged file is named |
| T2 | The worker streams rows to the result files; results kept in `target/results/`; recording rule; disk guard | AR-06 (results), AR-09, AR-44, AR-46, record assumption | core: each analysis against its formula, read back from the files; over 32 nets records probes; a cancel keeps what came |
| T3 | Commands `results` and `bytes`, both shells; the mark of a result made before the last change | AR-07, AR-08, AR-47 | core: stale after a change and clear after its undo; browser: reopen |
| T4 | `ui/src/plot`: frames, ticks, `Raster`, `Stroke`, painter; `ui/src/model`: ranges, zoom, pan, cursors, curve matching | AR-10 (curves, Bode), AR-11, AR-13, AR-14, AR-15, AR-18 | model: ticks, zoom and pan, peak filled in the raster, readout values, curve matching across a rename |
| T5 | The results area under the sheet: tabs, signal list, plot, cursors, table, run head, full window, keys; the run dialog keeps settings; uPlot goes | AR-01, AR-02, AR-03, AR-10 (table), AR-12, AR-16 not here, AR-17, AR-18 | browser: run, area, full window and back, table, cursors, keys and focus, small window, light and dark |
| T6 | From the drawing to a curve: probe, Ctrl+click, "Plot" in Properties and menu, signal list | AR-04, AR-08 | browser: probe shows its curve; Ctrl+click adds and removes; a current probe with its unit |
| T7 | Speed program: 10 million points made by a generator, AR-41 to AR-44 printed | AR-41 to AR-44 | in Chrome: `cd ui && npm run speed`; in the native window: see "The native measure" |

AR-12 in delivery 1 is the two frames of a Bode plot over one x range; sharing between several plots comes with the board.

Departures of delivery 1 from the design:

- The curves a plot starts with, without probes, are those of the labelled nets; with no label, of the nets (at most six).
- `design.json` stays at version 1 with an optional `run.record`; version 2 comes with the ticked analyses.
- The commands are `results` and `values` (JSON) and `window` and `table` (numbers); the pyramid has one level of 16 rows.
- When the results open under the sheet and would hide the lower part of a drawing, the drawing moves up.

## The native measure

**Not measured. AR-41 to AR-44 are open, not passed, in the native window**: no hidden display was to be used and no window
was to be opened on the person's desktop when delivery 1 was made. The person runs, in the repository, on the desktop:

```sh
(cd ui && npm ci && npm run build) && cargo run --release -p volterine -- measure
```

It writes a result of 10 million rows of 6 signals under `/var/tmp`, opens a window, zooms and pans for 20 seconds, prints
the figures against the targets, removes the sample and ends. `-- measure ROWS` makes a smaller one.

AR-42's second case, six plots of one curve, needs the board (delivery 6).

In a headless Chrome (`npm run speed`, 1360 x 820, 10 million rows of 6 signals, the machine busy with other work), which
is not the native window: opening the project to the first curves 321 ms; first curve after a run's last row at most
81 ms; frame time 16.7 ms at the 95th percentile (worst 33.4 ms); memory of the app 11.1 MB a signal; the simulating
process stayed at 54 MB from 0.27 to 1.5 million rows.

## Delivery 2: the operating point on the sheet and in Properties

| Task | What | Behaviours | Proof |
| --- | --- | --- | --- |
| T8 | An operating point records the current of each part of two terminals, the terminals on ground and every value each model reports; a later failed operating point marks it | AR-22, AR-24, AR-25 | core `operating` |
| T9 | `catalog/readings.json`: the main values of each model by title and unit, and the rule of its region | AR-24 | core `operating`: every name is in Piperine's list; a 10-part stage against hand-worked numbers |
| T10 | `ui/src/model`: which value belongs to which net and part of the drawing now, and where each is written | AR-22, AR-23, AR-25 | model `operating` |
| T11 | The `Values` switch, the values on the sheet, on hover, and the note that says why they are grey or absent | AR-22, AR-23, AR-25 | browser `operating` |
| T12 | "At the operating point" in Properties: main values, region, "All values" with a search | AR-24 | browser `operating` |
| T13 | A plot follows a probe whose repeated identity was given anew | AR-08 | model `results`, browser `identities` |

Behaviours of delivery 2, each held by a test:

| # | Behaviour |
| --- | --- |
| 2.1 | The top bar has `Values`: off, voltages, voltages and currents. It starts off, is kept for the next session, and only the person changes it (AR-22) |
| 2.2 | With voltages on, each net that is not ground shows one voltage, three significant digits (AR-22) |
| 2.3 | With currents on, each part of two terminals also shows its current with an arrow the way it flows (AR-22) |
| 2.4 | No value covers a symbol, a wire, a name, a caption, a probe or another value (AR-23) |
| 2.5 | A value without a free place, and every one under a zoom of 0.6, shows when the pointer is on its net or part (AR-23) |
| 2.6 | A selected part shows in Properties its current and voltage (two terminals), the main values of its model, its region, and all values, closed, with a search (AR-24) |
| 2.7 | After the circuit or the settings change the values are grey and a note says so; undoing takes both away (AR-25) |
| 2.8 | A net is recognised by the identities of its terminals: after a rename or a move it keeps its value; a net that was joined with another or cut in two, and a part that was not there, show none (AR-25) |
| 2.9 | Without an operating point, after one that failed, and when its files are damaged or missing, no value is shown and the note says which (AR-47) |
| 2.10 | Two open projects each show their own values |
| 2.11 | Values that are drawn do not make a drag of 200 parts wait |

Departures of delivery 2 from the design:

- Properties' currents and voltages of a transistor are those of the circuit, measured at each terminal; the model's own are
  under "All values". The operating point's circuit has a 0 V source in series with each such terminal.
- The values of the models are read when a part is first looked at, by a second run, into `values.json`.
- Small-signal values left out because they do not agree with the terminal current: `Hicum2` (`gm`, output conductance),
  `HisimHv2` (`gm`, output and body conductance), `Bsim3SoiPd` and `Bsim4Soi` (output conductance), `Bsim3SoiDd` (`gm`, output
  conductance). `Bsim1` and `Bsim2` report only `gm`; the SOI models no body transconductance.
- No region is told for `Bsim1`, `Bsim2`, `Bsim4Soi`, `Jfet2`, `Mesfet` and `Mesa`: they report no threshold, or (`Bsim4Soi`)
  one that the current does not follow.
- The values of a large model take much memory to gather: 24 `HisimHv1` on one sheet need more than 6 GB.
- `Mesa`'s values are shown for the N type only.
- The output (and body) conductance has the body diode in it. `Vdmos` and `Bsim3V1` report no diode conductance: the value
  is held back, saying so, while the diode conducts.
- No region for HiSIM 2 and HiSIM HV set to keep their resistances inside their equations (the analytic `corsrd`).
- `HisimHv1`'s `gm`, output and body conductance are those inside the resistance it keeps in its equations (`corsrd`, 997 ohm
  at the drain by default), as the hint says; with `corsrd` at 0 they are the slopes of its current.
- A bipolar is cut off with collector and emitter both under 1 nA, so a saturated one with an open collector is not.
- The proof of every model (`cargo test --release -p volterine-core --test proofs`) is outside the gate, which keeps one model
  of each family that compiles in seconds; no test of the gate proves a BSIM, HiSIM or SOI one.
- A rename changes the circuit that is written, so the values stay on their nets and parts but are greyed, as the results
  area marks its result.
- A value without a free place is told on hover only; it is not moved onto a leader line.

## Later deliveries

3. Transformer and port (AR-35, AR-36, AR-38 to AR-40): below. The logic parts were withdrawn by the user on 2026-12-28 and
   are deliveries 1 and 3 of `.specs/features/typed-wires-and-library/` (approved).
4. Noise, S parameters, poles and zeros, transfer, sensitivity, periodic; Smith and polar; ticked analyses (AR-16, AR-26 to AR-34).
5. Expressions, measurements, export to CSV, PNG and SVG (AR-19 to AR-21, AR-45).
6. The board of many plots, `plots.json`; histogram, scatter, families (AR-05, AR-06 board, AR-48, AR-10 others, AR-12 sharing).

## Delivery 3: carried modules, transformers and the numbered port

The logic parts of design.md section 7 (AR-37) **moved to a new feature**, `typed-wires-and-library` (user, 2026-12-28): wires
get types, logic parts get digital terminals and converters join the two sides. What had been written with electrical
terminals is on the branch `feature/logic-parts-electrical`, unfinished.

`parts` is `crates/core/tests/core/parts.rs`. Each number is one behaviour and its test.

| Task | What | Behaviour | Test |
| --- | --- | --- | --- |
| T8 | Carried MSL: `catalog/library/`, `Library`, reflection, written into the project | D3-1 A design that places a carried part writes its file to `src/` with a `mod` line, and Piperine checks and runs the folder (AR-38) | parts: `a_used_module_is_written_beside_the_source` |
| | | D3-2 Only the files used are written; one no longer used is removed, a file a person wrote under that name is left | parts: `only_used_modules_are_written_and_a_persons_file_is_kept` |
| | | D3-14 A file is Volterine's only if its content is what Volterine wrote, by the digest in its first line: any other under a carried name, changed with or without the header, in either order with the part, is neither written over nor removed, and the save names it and says what to do, without generating the source | parts: `a_file_volterine_did_not_write_is_never_written_over_nor_removed` |
| | | D3-15 The line ends of Windows do not make a file of Volterine's another's | parts: `a_file_with_the_line_ends_of_windows_is_still_volterines` |
| | | D3-16 A net, part or probe may bear the name of a carried module or of its file, with or without carried parts: a carried module is named by its whole path and never imported | parts: `no_name_of_a_carried_module_is_taken_from_the_drawing` |
| | | D3-3 A design with no carried part gives the source it gave before and no other file | generator: `the_three_designs_give_their_sources`; parts: same as D3-2 |
| T9 | Transformer (AR-35) | D3-4 Into a load in AC, the secondary voltage is that of two coupled windings at turns ratios 0.5, 2 and 10 | parts: `a_transformer_gives_the_voltage_of_two_coupled_windings` |
| | | D3-5 Reversing the secondary reverses the phase | parts: `reversing_the_secondary_reverses_the_phase` |
| | | D3-6 A coupling below 1 gives less, by the same formula | parts: `a_loose_coupling_gives_less` |
| | | D3-7 In a transient a sine gives a sine of that amplitude | parts: `a_transformer_passes_a_sine_in_a_transient` |
| | | D3-8 A secondary with no path to ground: the run fails and names the part, or is answered with the right voltage across the load; its ends to ground then mean nothing (spec, Departures) | parts: `a_floating_secondary_gives_the_voltage_across_it_or_is_refused` |
| T10 | Centre tap | D3-9 Each half gives half the secondary voltage, opposite about a grounded tap; the tap may be left open | parts: `a_centre_tap_halves_the_secondary` |
| T11 | Numbered port (AR-36, the part alone: S parameters are delivery 4) | D3-10 In the operating point, AC and transient it is a source behind its impedance, and a load | parts: `a_port_is_a_source_behind_its_impedance` |
| | | D3-11 Placed ports are numbered in order, a freed number is given again, a pasted one takes a new one | model: `numbering.test.ts` |
| T12 | Faults in a carried module (AR-39, AR-40) | D3-12 A `where` of a carried module that is false is on the part; a fault naming something inside it names the part | parts: `a_fault_inside_a_carried_module_is_on_the_part` |
| T14 | What is said | D3-17 The transformer says in its help that its core does not saturate; a port's number is under it; a transformer's caption is two short lines | browser: `transformer.test.ts` |
| T13 | Use in the app | D3-13 From the palette, a half-bridge with a transformer is drawn and run; the port places, turns and flips | browser: `transformer.test.ts` |
