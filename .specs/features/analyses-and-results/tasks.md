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
4. Noise, S parameters, poles and zeros, transfer, sensitivity, periodic; Smith and polar; ticked analyses (AR-16, AR-26 to AR-34):
   below.
5. Expressions, measurements, export to CSV, PNG and SVG (AR-19 to AR-21, AR-45): below.
6. The board of many plots, `plots.json`; histogram, scatter, families (AR-05, AR-06 board, AR-48, AR-10 others, AR-12 sharing): see delivery 6 below.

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

## Delivery 4: the other analyses

`analyses` is `crates/core/tests/core/analyses.rs`. Each number is one behaviour and its test.

| Task | What | Behaviour | Test |
| --- | --- | --- | --- |
| T15 | Three small faults of earlier deliveries | 4.1 A fault of the save (a file in `src/` that is not Volterine's) stays on screen until a later save answers, over edits, a check and `Save and close` | model: `save-faults.test.ts` |
| | | 4.2 A port with a waveform keeps its number under it | model: `caption.test.ts` |
| | | 4.3 The random tests of wires run within the time limit, with every case and seed | model: `wires.test.ts` |
| T16 | `catalog/analyses.json`, the form of an analysis (`analysis_form`), its settings in `design.json` version 2 | 4.4 A version 1 file is read as before; a version 2 file keeps the ticked analyses and their fields | analyses: `a_version_1_file_is_read_and_version_2_keeps_the_ticks` |
| | | 4.5 A form is filled from the circuit: the probe as output, the source with an AC magnitude as input, the ports by number, the longest period (AR-27, AR-28) | analyses: `a_form_is_filled_from_the_circuit` |
| | | 4.6 A form says before the run what stops it, naming the field or the part (AR-28, AR-30, AR-34) | analyses: `a_form_names_what_stops_the_run` |
| T17 | Noise, by element, and the noise of a port's impedance | 4.7 The output density, input density, totals and the share of each noisy part (AR-29) | analyses: `the_noise_of_an_rc_is_kt_over_c`, `the_noise_figure_of_a_divider`, `a_port_makes_the_noise_of_its_impedance` |
| T18 | S parameters | 4.8 Between the ports in the order of their numbers, each with its impedance (AR-30) | analyses: `a_matched_and_a_mismatched_line`, `an_lc_filter_is_reciprocal_and_loses_nothing` |
| T19 | Poles and zeros, transfer function, sensitivity | 4.9 Poles and zeros with frequency and damping; a positive real part is called unstable (AR-31) | analyses: `poles_and_zeros_of_rc_rlc_and_an_amplifier` |
| | | 4.10 Gain and both resistances; the note that it is DC when the gain is 0 (AR-32) | analyses: `a_transfer_function_gives_gain_and_resistances` |
| | | 4.11 Derivatives and the change for 1 %, the largest first (AR-33) | analyses: `a_sensitivity_agrees_with_a_finite_difference` |
| T20 | Periodic steady state | 4.12 One period as curves; a second try with a finer step; a failure in plain words (AR-34) | analyses: `a_periodic_rectifier_agrees_with_a_long_transient`, `a_periodic_failure_says_what_to_try` |
| T21 | The run dialog | 4.13 A tick for each analysis; the ticked run in order and a fault of one stops none of the others (AR-26) | browser `analyses` |
| | | 4.14 Only the fields of design section 6, the rest under `More`; lists, never typed paths (AR-27, AR-28) | browser `analyses` |
| T22 | What is shown | 4.15 Tables of noise shares, poles and zeros, transfer and sensitivity | browser `analyses` |
| | | 4.16 Pole-zero map; Smith chart and polar plot with a readout of frequency, magnitude, angle and impedance; S in dB (AR-16, AR-31) | model `charts`, browser `analyses` |
| T23 | The largest step of a run in time, when the field is empty (decided by the coordinator after delivery 4) | 4.17 A fiftieth of the shortest time of the waveforms and clocks, never above a hundredth of the run, the simulator's own; the field shows it and where it comes from | steps: `a_rectifier_is_right_with_the_field_empty`, `every_edge_of_a_fast_sine_reaches_a_logic_input`, `a_very_short_pulse_is_not_stepped_over`, `a_circuit_with_no_waveform_keeps_the_simulators_own_step` |
| | | 4.18 Beyond five million points the run is refused until the person sets a step | steps: `a_step_that_asks_for_too_many_points_is_left_to_the_person` |
| | | 4.19 The other analyses hold logic: no logic wire is an output, and a periodic run names the parts whose logic switches | mixed_analyses |
| | | 4.20 A periodic run that fails is tried with a finer step; an all-zero sensitivity says why | `a_periodic_run_that_fails_is_tried_again_with_a_finer_step`, analyses: `a_sensitivity_that_is_nought_everywhere_says_why` |
| | | 4.21 An operating point asks a current only of a terminal whose wire carries one, so a sheet with logic runs | logic, logic_start |

### Repairs after verdict 1 (`verification-analyses-1.md`)

T23 and 4.17 are replaced by 4.25.

| Fault | Behaviour | Test |
| --- | --- | --- |
| F1 | 4.22 A port keeps its `dc` and its load at the operating point of the S-parameter run | analyses: `a_port_keeps_its_bias_and_its_load_while_s_is_measured`, `a_port_biases_a_diode` |
| F2 | 4.23 A periodic run with a part that keeps a past, read from its body, is refused on the part before it runs | analyses: `a_periodic_run_with_a_line_is_refused_on_the_line` |
| F3 | 4.24 A pulse or piecewise-linear source is refused in a periodic run, on the source, with what works | analyses: `a_periodic_run_with_a_repeating_edge_source_is_refused_on_the_source` |
| F4, friction 2 | 4.25 With the field empty the step is a fiftieth of the fastest period or time constant and a tenth of a line's delay; edges the simulator lands on bound nothing | steps: `the_reflections_of_a_line_are_where_they_belong_with_the_field_empty`, `a_damped_sine_is_followed_to_its_death`, `a_modulated_sine_is_drawn_through_its_fastest_swing`, `a_narrow_pulse_in_a_long_run_costs_no_points_of_its_own`, `every_time_of_a_waveform_or_part_is_known_to_the_rule` |
| F5 | 4.26 Noise referred to a current source is in amperes | analyses: `the_noise_referred_to_a_current_source_is_in_amperes` |
| F6 | 4.27 The parts of the noise add up to the total | analyses: `the_parts_of_the_noise_add_up_to_the_total` |
| F7 | 4.28 S parameters carry the numbers of their ports | analyses: `s_parameters_carry_the_numbers_of_their_ports` |
| friction 1 | 4.29 Cancelling one of several analyses keeps the rest, says which, and offers to run them | model: `pointer.test.ts` |
| friction 4 | 4.30 Each part of a complex value has its own prefix and unit | model: `charts.test.ts` |
| frictions 5, 9, 11 | 4.31 A faulty number marks its field; a period is filled in as `10u`; the gain from a current is in ohms | analyses: `a_value_that_is_no_number_is_marked_on_its_field`, `a_period_is_filled_in_as_a_person_writes_it`, `the_gain_from_a_current_is_in_ohms` |

### Repairs after verdict 2 (`verification-analyses-2.md`)

| Fault | Behaviour | Test |
| --- | --- | --- |
| F8 | 4.32 While an edge of a source or a logic output lasts the run is stepped at a two-hundredth of it, and no finer than a millionth of the run; nothing elsewhere | steps: `a_slow_ramp_is_drawn_through_the_bend_of_a_part_that_stores_nothing`, `the_segments_of_points_are_drawn_through_a_bend`, `the_slow_edge_of_a_logic_output_is_drawn_through_a_bend`, `a_narrow_pulse_in_a_long_run_costs_no_points_of_its_own` |
| frictions 1 to 4 | 4.33 A number and its unit stay on one line; a fault is told once, on its field, which stands open; one reason for one source; a too fine step says what to change | model: `pointer.test.ts`; analyses: `a_periodic_run_with_a_repeating_edge_source_is_refused_on_the_source`; steps: `a_step_that_asks_for_too_many_points_is_left_to_the_person` |

### After verdict 3 (`verification-analyses-3.md`)

4.32 is now: no step moves a source by more than a two-hundredth of its whole swing while an edge of it lasts, and no finer
than a millionth of the run; a flat segment, and one that moves less than that part, asks for nothing.

| Friction | Behaviour | Test |
| --- | --- | --- |
| 1 | 4.34 A waveform of 1000 points costs about what its corners cost | steps: `a_waveform_of_a_thousand_points_is_drawn_through_a_bend_without_a_cost_for_each` |
| 3 | 4.35 `More` is not closed over a fault | browser `analyses`: `keep More open over a fault on one of its fields` |
| 5 | 4.36 Two points at one time, or out of order, are named with what to change | generator: `two_points_at_one_time_are_named_with_what_to_change` |

Measured, 1000 points over 4 ms into the NMOS: a step by the segment, 200 800 rows and 369 s; by the source's movement, 6 600
rows, 19 s warm with one instance for each segment, and 60 s warm and 135 s more of compile with one instance holding them as a
table. One for each segment is kept.

### Left of verdict 1

- Friction 3: totals of noise over a narrow resonance are far off at 10 points a decade, as in ngspice; nothing says so.
- Friction 6: the power MOSFET in a periodic run at 100 kHz and 1 MHz fails and is not among the warnings.
- Friction 7: poles and zeros with a line, and failures of the periodic state, end in Piperine's own words.
- Friction 8: no sensitivity to the voltage of a source or to a transistor's `vaf`, and nothing says why.
- Friction 10: on the S page a colour stands for `S22` on the chart and `S12` in the plot; `S12` lies under `S21`.

### The merge of the palette, the converters and the typed wires

- A periodic steady state refuses a D flip-flop and a closed loop of gates: it failed on both with Piperine's own words.
- An operating point keeps the flags and levels its run held, so that the models' values are read from the same state.
- `LogicOutput` bounds the step while its edge lasts.

## Delivery 5: expressions, measurements and export

`measure` is `crates/core/tests/core/measure.rs`. One rule serves every measurement: an expression is evaluated on the
computed points of the result; a function either gives a curve from curves or one number from curves over a range (the
whole run, or between the cursors, its ends found by interpolation). A new measurement is a function, not a case.

| Task | What | Behaviour | Test |
| --- | --- | --- | --- |
| T24 | `crates/core/src/expression/`: text to curve or number, units followed, faults by place | 5.1 `+ - * / ^`, brackets, numbers with suffixes, `v(out)`, `v(a, b)`, `i(R1)`, probes, quantities, `time`, `freq`, `pi`; volts by amperes are watts; volts and amperes are not added, and the fault underlines the place; an unknown name suggests the nearest one (AR-19) | measure: `arithmetic_follows_the_units`, `a_wrong_expression_says_where_and_why`, `names_are_those_of_the_drawing` |
| | | 5.2 In an AC or S-parameter result the values are complex; `db20`, `db10`, `mag`, `phase`, `real`, `imag` take them apart; a function that needs a real number says so | measure: `the_frequency_measurements_of_a_two_pole_amplifier` |
| | | 5.3 A digital net is its level as a number without unit, held between its changes; an AC run has none of it | measure: `a_digital_level_is_a_number_held_between_changes` |
| T25 | Measurements on the points | 5.4 `minimum`, `maximum`, `mean`, `rms`, `peak_to_peak`, `at`, `crossing`, weighted by the uneven steps (AR-20) | measure: `levels_and_averages_of_a_sine_on_uneven_steps` |
| | | 5.5 `frequency`, `period`, `duty`, `rise_time`, `fall_time`, `overshoot`, `settling_time`, `delay` between two curves; a level is where the curve dwells, so overshoot does not move it | measure: `edges_of_a_trapezoid`, `a_second_order_step`, `the_delay_between_two_curves` |
| | | 5.6 `gain`, `bandwidth` (-3 dB from the greatest), `unity_gain_frequency`, `phase_margin`, `gain_margin`, noise `total` | measure: `the_frequency_measurements_of_a_two_pole_amplifier`, `the_total_of_a_noise_density` |
| | | 5.7 A measurement the curve does not hold says why and gives no number: no crossing, less than a period, an edge never finished, not settled, no -3 dB point (AR-20) | measure: `a_measurement_the_curve_does_not_hold_says_why` |
| T26 | Expression curves as columns with their pyramid | 5.8 An expression is drawn, zoomed, read by cursors and listed in the table as any signal; 10 million points in under 2 s (AR-45) | measure; browser `measure` |
| | | 5.9 End to end: a run of the simulator, a curve and measurements against the formula of an RC | measure: `the_rise_and_the_expression_of_an_rc_run` |
| T27 | The page: `+ Expression`, "Measure" on a curve and beside the cursors | 5.10 A curve typed in a field that keeps the text and marks the place when wrong; a function picked from a list (AR-19) | browser `measure`: `measure on a curve` |
| | | 5.11 A measurement picked from the curve's button or typed, over the whole curve or between A and B, following each run; it follows a rename (AR-20) | browser `measure`: `measure on a curve` |
| T28 | Export | 5.12 CSV of the curves, of the range in view or the whole run, every sample at full precision, names and units in the head; a table of an analysis as CSV (AR-21) | measure: `csv_holds_every_point_with_names_and_units`; browser `measure`: `export and read the file back` |
| | | 5.13 PNG and SVG of the plot as it is seen, in light colours or as shown (AR-21) | model `picture`; browser `measure`: `export and read the file back` |

Repairs after the first verdict, each one rule:

| Rule | Test |
| --- | --- |
| Period, frequency and duty count twice: passes of the middle of the levels (5 % hysteresis), and swings between turns, each rise at its own middle. A count is even with 3 periods or more within 1 % of their mean and the curve, one period later, within a quarter of its range of itself on the mean, the swings also with rises within a factor of 2 or dying away. Both even: the swings, unless they count half as many again, then the passes. One even: that one. Neither: the passes, with a note | measure: `periods_of_uneven_curves_are_all_counted` |
| A real value with no real result (root or broken power or logarithm of a negative) is a gap, which a measurement names; complex values have their complex root and logarithm | measure: `a_measurement_the_curve_does_not_hold_says_why`, `the_frequency_measurements_of_a_two_pole_amplifier` |
| `i(R1)` is what enters the first terminal of the part, `i(R1.p)` what enters that one, wherever the probe sits | measure: `names_are_those_of_the_drawing` |
| A typed band of `total` has a width and lies within the sweep, each edge compared by its own size, and `total` takes a density, not its dB | measure: `the_total_of_a_noise_density` |
| What was asked of a result that a new run replaced is dropped with nothing said | browser `curves`: `says nothing of a result replaced by the run that the person started` |

A ring too short to show three periods is given with a note that says so.

Not in delivery 5:

- Logic tracks, buses in hexadecimal and their own measurements by edge (delivery 4 of `typed-wires-and-library`);
  a digital net is measured here as the number it holds.
- Expressions and measurements while a run is still going: they come when it ends.
- Expressions of two analyses, and `plots.json` (delivery 6): curves and measurements are kept while the project is open.
- A progress bar for a long expression: the legend says it is being computed, and the page stays usable.
- Marks on the curve of the instants a measurement used.

Departures and measures:

- An expression holds the whole columns it names in memory while it is computed, not block by block as the design says.
- A computed curve is told by its text and by the names of the drawing (nets, parts, probes): moving a part computes
  nothing again, a renamed net does.
- AR-45, core built with optimisation: on 100 000 rows every curve and measurement takes under 20 ms; on 10 million, a
  curve 0.8 s, a measurement 0.8 to 1 s, and `delay` between two curves 2.3 s.

## Delivery 6: the board

`board` is `crates/core/tests/core/board.rs`; model `board` is `ui/tests/model/board.test.ts`; browser `board` is
`ui/tests/browser/board.test.ts`. A plot of the board is one analysis, one kind, a place on twelve columns and what the
person chose in it. The kinds are `curves`, `histogram`, `scatter` and `reflection` (Smith or polar); logic tracks are a
later kind, so the kind is a name and every kind goes through the same places, titles, saving and undo.

| Task | What | Behaviour | Test |
| --- | --- | --- | --- |
| T29 | `plots.json` (`crates/core/src/plots_file.rs`), written and read with the project by the same save | 6.1 A save writes the board, one curve to a line; opening gives it back whole; a board the person changed marks the project unsaved (AR-06) | board: `the_board_goes_and_comes_one_curve_to_a_line`; browser `board`: `make a board, close, reopen, run again` |
| | | 6.2 A `plots.json` that is not valid or is newer is named, the project opens with an empty board and the file is left until the person changes the board and saves (AR-48) | board: `a_board_that_cannot_be_read_is_named_and_left` |
| T30 | `ui/src/model/Board.ts`: the plots, their places and what is done with them | 6.3 Add, title, move, resize, duplicate, remove, and a curve dragged from one legend to another plot; places never overlap; all of it undone and redone apart from the drawing, leaving zoom and cursors as they are (AR-05) | model `board`: `arranging is undone apart from the view`; browser `board` |
| | | 6.4 A run that ends makes a plot for an analysis that has none; a plot the person removed stays removed at reopen (AR-03) | browser `board` |
| | | 6.5 Curve plots of one analysis share x range and cursors unless one is unlinked (AR-12) | model `board`: `linked plots share the scale and the cursors` |
| T31 | The page: the grid, the handles, the buttons of a plot | 6.6 Under the sheet the plots of the analysis in view; over the whole window the whole board; a curve that the result no longer has says so in its plot (AR-08) | browser `board` |
| T32 | Histogram and scatter, computed in the core | 6.7 A histogram gives each bin the share of the scale that the curve spends in it, linear between points; a level held in one bin gives it all; gaps are left out and said | board: `a_histogram_shares_the_scale_between_the_levels` |
| | | 6.8 A scatter gives the points of one curve against another at the same instants, thinned to what a plot shows and saying so, with the least squares line and the correlation weighed as the histogram | board: `a_scatter_has_the_line_and_the_correlation_of_its_points` |
| | | 6.9 Both over the whole run, or between cursors A and B when both are set | browser `board`: `a histogram and a scatter` |
| T33 | Families of curves | 6.10 Curves that carry one varied value are drawn in one colour scale with one legend entry that gives its range | model `board`: `a family is one scale and one legend` |

Not in delivery 6:

- Logic tracks (delivery 4 of `typed-wires-and-library`): a kind of plot when they come.
- What fills a family, and histograms of the values of many runs: the sweeps and Monte Carlo of the next feature.
- Polar, Smith and pole-zero pictures on a scale of the person's choice; the tables of an analysis stay beside the plots.
