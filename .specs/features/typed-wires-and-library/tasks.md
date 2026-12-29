# Typed wires and library, delivery 1: tasks

Bounds: design.md section 9, row 1. Branch `feature/wire-types`. Behaviours are those of spec.md.

## Behaviours of this delivery

In: TW-01, TW-02, TW-03, TW-04, TW-05, TW-08, TW-10, TW-11, TW-12, TW-13, TW-14, TW-15, TW-22 (rows at every change), TW-24,
TW-25, TW-26, TW-29, TW-40, TW-45 (nothing names a type), and of TW-07 the refusal of a wrong join with its reason (the
converter offered on the spot is delivery 2). Parts: clock, logic constant, buffer, inverter, AND, OR, D flip-flop, logic
input, logic output.

Not in: the ghost converter and the lighting of targets (TW-06, delivery 2), buses (TW-09, delivery 3), logic tracks
(delivery 4), the signal type and its parts (delivery 5).

## Tasks

| # | Task | Behaviours | Proof |
| --- | --- | --- | --- |
| T1 | `catalog/types.json` and `WireTypes`: ranks, joins, drivers, look, probe, the nature a net is declared as; a port's nature and direction from reflection; a port no type names is refused when the catalog is built | TW-01, TW-45 | core `types`: every port of every module has a type; an unknown nature is refused by name |
| T2 | The type of each net by the rank rule; faults: a join of types that do not join, no output, two outputs, an input open, a label name on two types, a ground or supply on a digital net | TW-02, TW-08, TW-10 | core `types`: each fault by its text and element, for every pair of types, with a third type made up in the test |
| T3 | The front end's copy of the rule (`WireTypes`, `NetTypes`): types of nets and wires while drawing | TW-02, TW-05 | vitest `types` |
| T4 | The look: wire colour and dashes by the net's type, terminal shapes, junction colour, labels, the loose wire | TW-03, TW-04, TW-05 | browser `typed`: contrast of the inks on the sheet in both themes, squares at digital terminals |
| T5 | A wrong join is refused with its reason: a wire ended, a part placed, moved or pasted, a wire slid | TW-07 (refusal), TW-12 | vitest `types`; browser `typed` with a real pointer |
| T6 | Probes by type: letter and unit; a current probe on a digital terminal refused | TW-11 | core `types`; browser `typed` |
| T7 | Generation by type: `Bit` nets with starting values from their outputs, the carried library, emit at each change of a recorded digital net; old drawings give the same bytes | TW-13, TW-14 | core: whole texts of a logic and a mixed sheet; every drawing of `tests/designs` and the sample generates the text of `main` |
| T8 | The rows of a logic run: a row at every change, the analog columns read between the rows around it | TW-22 | core: a logic-only run has a row at each edge; a mixed run's analog columns are unchanged in value |
| T9 | The library `catalog/library/logic.msl` and `converters.msl`, the palette entries, symbols, titles; repeated ports for AND and OR | TW-25, TW-26, TW-29, TW-24 | core: each part run against its table or sequence; thresholds and hysteresis with a slow ramp; levels and output resistance into a load |
| T10 | Inputs of AND and OR: terminals redrawn, a wired one is not removed | TW-40 | vitest `types` and browser `typed` |
| T11 | Faults of Piperine about joins and drives said on the net | TW-15 | core: sentences for `E0220`, `E0242`, `E0250`, `E0251`, `E0187` |
| T12 | The offer of a constant on an undriven net | TW-08 | vitest and browser |
| T13 | Use in headless Chrome, light and dark, at 60 %; README | all | browser suite, pictures read |
| T14 | The whole gate | all | fmt, clippy, cargo test, npm lint, test, build, test:browser |

# Typed wires and library, delivery 2: tasks

Bounds: design.md section 9, row 2. Branch `feature/palette-and-converters`, on `feature/wire-types`. Behaviours are those of
spec.md; the split of the catalog is design.md section 8 and has no TW number of its own.

## Behaviours of this delivery

In: TW-06, TW-07 (the converter offered), TW-24, TW-31, TW-33, TW-34, TW-35, TW-43, TW-13 (old projects, byte for byte, held
through the split). Not in: converters of N bits and buses (deliveries 3 and 6), the signal type (delivery 5). The offer,
the filter and the headings read `types.json` and the catalog, so those parts take their place by data.

## Tasks

| # | Task | Behaviours | Proof |
| --- | --- | --- | --- |
| T15 | The catalog split: `groups.json` for the order, `palette/`, `symbols/` and `titles/` with one file to a group, read by one loader that names the file at fault (missing, not listed, a symbol or a title written twice) | design 8, TW-13 | core `catalog_files`: each fault by its file; the source of every design of `tests/designs` and the sample unchanged; the catalog as loaded equal to that before |
| T16 | What a wire in hand may join, and through which converters, worked out once from the types (`Offering`) | TW-06, TW-07 | vitest `offering`: each pair of types, a third type made up, a part with no fitting terminal |
| T17 | While a wire is in hand: terminals it joins are lit, those that need a converter carry its mark, the others dim | TW-06 | browser `palette` with a real pointer, both themes |
| T18 | A wire ended where it cannot join: the ghost of the converter with name and values; Enter or a click places and joins, Tab the next, Esc back; one Undo | TW-07, TW-24, TW-43 | vitest `offering`; browser `palette`: moves counted, one Undo gives the sheet of before |
| T19 | The palette by type: headings with colour and shape, transistors folded, one group open, keyboard | TW-31 | vitest `palette`; browser `palette` |
| T20 | Search over titles, letters, other names from data, params' titles and the simulator's names; Enter places the first; speed with 200 parts | TW-33 | vitest `palette`: each way of finding, and 200 parts made up in the test under 16 ms a search |
| T21 | Favourites and the eight last placed, kept for the person | TW-34 | vitest `palette`; browser: kept over a reload and over two projects |
| T22 | The palette filtered to what joins the wire in hand; a part chosen is placed on the wire's end | TW-35 | vitest `offering`, `palette`; browser `palette` |
| T23 | Use in headless Chrome, light and dark; README and `docs/keys.md` | all | pictures read |
| T24 | The whole gate | all | fmt, clippy, cargo test, npm lint, test, build, test:browser |
| T25 | Repair of verification 1: a search with a wire in hand sets apart what it cannot join, and no click leaves a loose piece in silence; the marked hit stays in sight, a key lays one part, a missing file is named, an offer goes with its drawing | TW-35, TW-07, TW-13 | vitest `offering`; browser `palette`; core `catalog_files` |
| T26 | Search names a person uses, whole words first, the tools with their own buttons; a second output marked as the checks judge it | TW-33, TW-06 | vitest `palette`, `offering` |
| T27 | Buttons in place of key names: place, next and close beside the offer, the x of the filtered palette, one thing in the wiring hint | TW-07, TW-35 | browser `palette` |

# Typed wires and library, delivery 3: tasks

Bounds: design.md section 9, the row of the logic library (tables and shared nets apart), buses with a width, splitter and
joiner. Branch `feature/logic-library`, on `feature/palette-and-converters`.

## Behaviours of this delivery

In: the parts of design.md section 6 "Logic" that need neither a table nor a shared net (NAND, NOR, XOR, XNOR, the flip-flops
and latches, the counters and registers, the choosing and arithmetic parts, the bus parts, the sources of levels and the
time parts), each held against its table or sequence (TW-29) with no edge made by the start; a bus whose width is that of
what joins it, drawn apart from a single wire with the width written on it (TW-03); two widths refused by a word that says
both, the splitter or the joiner offered (TW-09); splitter and joiner with groups chosen by buttons; params of widths and
counts with their titles (TW-26); a terminal that a smaller width would remove not removed in silence (TW-27, TW-40).

Not in: ROM, truth table and state machine (tables, delivery 7), shared nets (delivery 9), logic tracks and hex display
(delivery 4: a probe and a plot show a bus as steps of a number), signal parts (delivery 5). A bus dropped on the terminals
of several single inputs does not open onto them by itself: the splitter is placed for it. It needs a way to say which
terminals are meant and wires routed from outputs two steps apart to inputs at any pitch, which design.md does not give.

## Tasks

| # | Task | Behaviours | Proof |
| --- | --- | --- | --- |
| T28 | The logic library in MSL, its parts, symbols (IEEE shapes for gates, else a box with named pins) and titles | TW-25, TW-26, TW-29 | core `logic_library`: the parts with no memory in one design, those with a memory in another |
| T29 | The width of a bus: from the params to the terminals, the nets, the checks, the source written and the parts that shape the sheet | TW-09, TW-27, TW-40 | core `logic_library`: refused joins, groups and bits that do not add up, saved and opened again |
| T30 | On the sheet: a bus drawn thicker with its width, the splitter or joiner offered and set to fit, the groups by buttons | TW-03, TW-09 | browser `buses`: draw, split, join |
| T31 | The whole gate | all | fmt, clippy, cargo test, npm lint, test, build, test:browser |

# Typed wires and library, delivery 5: tasks

Bounds: design.md section 9, the delivery "The signal type; sources, maths, continuous, discontinuities, discrete".
Branch `feature/signal-blocks`, on `feature/palette-and-converters`. Behaviours are those of spec.md.

## Behaviours of this delivery

In: for the signal type TW-01 to TW-05, TW-07, TW-08, TW-11, TW-14, TW-15, TW-21; TW-23 to TW-27, TW-29, TW-40, TW-45 (the
type is a row of `types.json`); 49 parts of design.md section 6: 9 sources, 16 of maths, 10 continuous, 7 discontinuities,
7 discrete.

Not in: From table and Three-phase sine (deliveries 7 and 8), State space (7), the converters of section 4 that are not
there yet (6), digital logic tracks (4).

## Rules this delivery fixes

| Rule | What it is |
| --- | --- |
| Which terminal drives | A port of `VSignal` takes no `in` or `out` (`E0310`): the part's `outputs` in the palette says it, for a type marked `direction_by_part` |
| Outputs on a circuit node | An output on a ground or a supply, and two outputs on one net of any type, are faults while drawing |
| Operating point and DC sweep | An integrator, a PID's integral and a discrete part with a pole at z = 1 hold their initial value; a transfer function with a pole at s = 0 holds its states at 0 and gives its direct part; every other state rests; a transport delay gives its input |
| A loop with no delay | Solved by the simulator with the circuit; one with no answer fails and names the parts |
| A value with no answer | A divisor of 0, the root or logarithm of what has none, stop the run with the part's name (`fatal`); the run fails |
| Sampled parts that share an instant | One difference equation: each opens at the instant, giving g(x, u) of its input as it is, so that chains and loops are solved together; a ten-millionth of its period later (4 fs at least) each takes its next state and closes. An edge within that time after an instant is seen at it |
| Small signal of a discrete part | The difference equation at z = exp(jwT), without the droop of the hold |
| Stimulus | Constant, Step and Sine wave have an AC magnitude and phase, as the electrical sources do |
| A list terminal on a circuit node | MSL takes no `Electrical` node as an element of a `VSignal` array (`E0180`), though it does at a terminal alone: the source reads the node through one gain, the `reader` of the type |
| A list that may be empty | MSL takes no length from a default, so a param named in the part's `empty` is written `[]` |
| Edges and corners | A source says each jump and corner at its instant and bounds the step while it moves (never finer than `finest_edge_step`); a discontinuity is located with `cross`; a transport delay bounds the step to a fiftieth of its delay |

## Tasks

| # | Task | Behaviours | Proof |
| --- | --- | --- | --- |
| T28 | The signal type: its row, `direction_by_part`, `outputs`, the converters to and from digital, the colour; the faults of outputs on a mark or doubled | TW-01 to TW-05, TW-07, TW-08, TW-11 | core `signals` (refusals); browser `signals` |
| T29 | The five library files, their palette, symbols and titles; params of lists and of signs | TW-23 to TW-27, TW-29 | core `signals`: every part of the five groups in one transient against its closed form, those with a response in one AC run |
| T30 | A run that a model ends with `fatal` fails with the part's name, where it was reported done | TW-15, fail loud | core `signals` (refusals) |
| T31 | The signs of a sum as buttons, marked at its inputs | TW-27 | vitest `signals`; browser `signals` |
| T32 | A journey in headless Chrome: draw a loop of blocks, take the offered converter, set signs, save and reopen; README | TW-03, TW-07 | browser `signals` |
| T33 | The whole gate | all | fmt, clippy, cargo test, npm lint, test, build, test:browser |

# Typed wires and library, delivery 8: tasks

Bounds: design.md section 9, the delivery "Switches and power electronics". Branch `feature/power-electronics`, on
`feature/logic-library`. Behaviours are those of spec.md.

## Behaviours of this delivery

In: TW-23 to TW-27, TW-29 for the 7 parts of "Switches", the 13 of "Power electronics" and Three-phase sine (design.md
section 6), in two groups of their own.

Not in: the PWM of one reference (delivery 6): a clock or a relay gives the levels here. Switching losses: the switches
change in no time, as design.md gives them only resistances and a diode drop.

## Rules this delivery fixes

| Rule | What it is |
| --- | --- |
| Ideal switch | An on and an off resistance, both above 0, so that no drawing of switches is singular: a short is a large current and an opened coil a very high voltage, which the help says |
| Shoot-through | Both switches of a leg on once an instant has settled stops the run, naming the bridge |
| Gate drive | The switch that turns on waits the dead time; the PWM's carrier is a triangle at 1 when the run starts |
| Machines at the start | A DC motor starts a transient at its initial speed with no current and shows its steady speed at an operating point. A motor fed by alternating voltages has no such point: the start, an operating point and a DC sweep hold its currents, speed and angle at their own params, 0 unless set |
| Two switches across a supply | Two switches with diode in series across nets held at a voltage, both on, stop the run, named both; any other pair in series may both be on |
| A starved constant-power load | Its power taken is one of its readings |
| A value drawn | A symbol that is one value writes it in its body, which grows with the text |
| A load | The load terminal of a motor is a signal input like any other: something drives it, a constant 0 for none |
| Constant-power load | Below its lowest voltage the current falls to nothing at 0 V, so that Newton finds the point from nothing |
| A port of a fixed width | A number written in a port's type is its width on the sheet |
| A loop through signals and the circuit | A signal output that a terminal of the circuit reads is on the way of values, so that such a loop is named as one |

## Tasks

| # | Task | Behaviours | Proof |
| --- | --- | --- | --- |
| T34 | The two library files, their palette, symbols, titles and help; Three-phase sine; speed and torque of the motors | TW-23 to TW-27, TW-29 | core `power`: every part in one transient against its closed form, a motor's operating point; core `signals` for the sine |
| T35 | A bus of a fixed width; a loop closed through a signal and the circuit named; what the parts refuse | TW-09, TW-15 | core `power` (refusals) |
| T36 | A journey in headless Chrome: a half bridge and a DC motor drawn and run, its speed and torque read; README | TW-29 | browser `power` |
| T37 | The whole gate | all | fmt, clippy, cargo test, npm lint, test, build, test:browser |

# Typed wires and library, delivery 6: tasks

The converters of N bits, sample and hold, PWM, the sensors and the meters (design, sections 6 and 9). The new parts
are in `interfaces.msl` and `measuring.msl`: `converters.msl` stays as it was, so that a project of before generates
the same text.

## Behaviours of this delivery

- Comparator, level shifter, ADC and DAC of N bits (each also with a reference), sample and hold, oscillator set by a
  signal, voltage and current sensors and sources, number and bus both ways.
- PWM of a signal or of a bus: sawtooth or triangle, dead time between the outputs, 0 and all of a period; the duty
  is taken at the start of each period, by the mechanism the sampled blocks share.
- Mean and RMS over a window, peak and minimum hold, power, frequency, phase, duty, edge count, stop the run. A meter
  gives a signal or a bus, which probes, plots and the values on the sheet read as any other.
- What the operating point gives, and what a value at an edge does, is said in the part's help.

## Tasks

| # | Task | Behaviours | Proof |
| --- | --- | --- | --- |
| T34 | The two library files, their palettes, symbols, titles and the group Measuring | all | core `interfaces`: every part on one sheet against closed forms, a buck converter under a sampled controller among them |
| T35 | On the sheet: a buck drawn with the palette, run and read | PWM, meters | browser `converters` |
| T37 | A meter shows beside itself what a transient or a DC sweep ends at (`shows` of the palette), grey after a change | the meters | core `interfaces`, browser `converters` |
| T38 | A voltage met with a bus is offered the ADC or the DAC of its width; "Stop the run" says its message; a loop with no delay through the number of a bus is named | converters | browser `converters`, core `logic` |
| T36 | The whole gate | all | fmt, clippy, cargo test, npm lint, test, build, test:browser |

## Not in

- The comparator among the converters offered on the spot: its second input would be left open.

# Delivery 7: tables

## Behaviours of this delivery

TW-25 to TW-29 and TW-41 for: Lookup table, Lookup table of two inputs, Nonlinear resistor, From table, State space,
ROM, Truth table, State machine. The grid and file editors of Properties.

## Rules this delivery fixes

| Rule | What it is |
| --- | --- |
| A table in `design.json` | The text of its param, as today: pairs `x y, x y`; numbers `1 2`; rows of numbers `1 2; 3 4`; levels `0110`, where `?` is a row with no output and `!` one with two |
| A file | Copied to `tables/` of the project; the param holds `file:tables/name.csv#digest`. Volterine reads it and writes its numbers into the source, so the project runs alone and the units of a header (`time [ms]`) are taken, which `parse_table` cannot |
| A file gone, or that does not read | A fault of the part, with the file and the line; the project opens |
| A file changed since it was chosen | Told under the field; the run takes what it holds |
| Unsorted rows, equal abscissas | Refused: abscissas must grow. A jump is two points a little apart |
| A state that goes only to itself | A final state, drawn as one. A next state that does not exist is refused; a state nothing reaches from state 0 is remarked under the grid |
| Between points of a table of two inputs | Straight lines or the nearest point: Piperine's `table_model` has one dimension, so no smooth one is offered |
| A clock edge together with its input | The new level is taken, as in the logic library |
| Where a part stands | All in groups of their own, `tables` and `logic-tables` |

## Tasks

| # | Task | Behaviours | Proof |
| --- | --- | --- | --- |
| T34 | `tables.msl`, two palette, symbol and title files; kinds of rows of numbers and words; sizes by the entries of a table; the faults of a table | TW-25 to TW-29 | core `tables`: one sheet with every part against closed forms; the refusals by text |
| T35 | Files: taken into the project with their units, read, gone, changed, unreadable | TW-28, TW-41 | core `tables` |
| T36 | The grid: cells, paste, rows added and dropped, faults at the cell, curve and state diagram, file | TW-28 | vitest `grids` |
| T37 | A journey in headless Chrome; README | TW-28 | browser `tables` |
| T38 | The whole gate | all | fmt, clippy, cargo test, npm lint, test, build, test:browser |

## Numbers into a table (repairs after verifications 1, 2 and 3)

One reader (`number_block.rs`) serves typed cells, pasted blocks and files, by one rule:

- Cells are set apart by tabs if the text has any, else by semicolons, else by blanks or by commas.
- A comma may be a decimal one, one of thousands or (where no tab or semicolon is there) set cells apart. A
  point is the decimal mark, as in MSL, and is never asked: `1.234` is 1.234, also as Portuguese Excel copies 1234 with its
  mark; only decimal commas beside it, or two points in one number, make it one of thousands (`1.234,56`, `1.234.567`).
  Every reading by the comma of the whole text in which each cell is a number is kept, then those
  that fit the table's columns (in a file, a point has a time and a value). One left is used, several are asked side by
  side (`0,5` is 0.5 / `0,5` is 0 and 5) and a file keeps the choice in its param (`:comma`), none is refused.
- A typed cell is one number, never two. What is refused or asked stays in its cell, marked, until it is settled:
  it belongs to that part (its identity, not its name) and goes with any undo or redo, with the part, with a row dropped or
  added, and with a paste over it. Until then it is a problem of the sheet: the footer names the part and the row, a run
  stops there, closing asks, and the file keeps the last good value.
- Beside the grid of a file or of a paste stands how it was read: `2 columns, comma between`.
- A save and an undo wait for what is still being read, a cell open at the save included.
- A line before the numbers that begins with `#` and a blank or a word is a comment; `#N/A`, `###` and `#DIV/0!` are
  faults at their cell.
- A first row is a header only when no cell of it can be a number and each reads as a name or a unit; a unit scales its
  column. A byte order mark is skipped.
- An empty cell stays empty (`?` in the text of the param), marked at its cell and refused in a file.
- A paste wider than the table, or a truth table's rows of other than inputs and output, is refused with the counts.
- A ROM file holds words alone, or `address,word` under that header with the addresses in order.
- Smooth is a monotone cubic (harmonic mean of the neighbouring slopes, level where they turn), and the curve beside
  the grid is drawn by the same rule.


# Typed wires and library, delivery 4: tasks

Bounds: design.md sections 5 and 9, the delivery "Logic tracks under the curves". Branch `feature/logic-tracks`, on
`feature/board`. Behaviours are TW-16 to TW-19 and TW-22 of spec.md.

## Behaviours of this delivery

In: a digital signal is a track under the analog curves of its plot, with their time axis, zoom and cursors; a bus is
hexagons with its value in hexadecimal, decimal, signed decimal or binary, and opens into its bits; a stretch with no value is
hatched; a pulse shows at every zoom; step to the next edge and cursors that snap; tracks reordered
and carried between plots; CSV (the changes), PNG and SVG; period, duty and delay between edges by the measurements that
exist.

Also: several changes at one time are listed in the readout; after an operating point a digital net says its level or
count on the sheet in its colour (TW-20); a bit of a type with states is a middle line when Z and hatched when X.

Not in: the frame time of TW-32 in the native
window, which is of the speed figures and not of the gate.

## Tasks

| # | Task | Proof |
| --- | --- | --- |
| T34 | Core: the bits of a digital signal; the next, previous and nearest edge; `bit(x, n)` and `edges(x)`; a CSV of changes with whole values | core `measure` |
| T35 | Tracks in the plot: their frames, their shapes (bit, bus, unknown), the values in the number forms | vitest `tracks` |
| T36 | On the screen: painted and exported, stepped, snapped, reordered, the form and the bits of a bus | browser `tracks` |
| T37 | The whole gate | fmt, clippy, cargo test, npm lint, test, build, test:browser |

# Delivery 9: shared and thermal wires

## Behaviours of this delivery

| What the person does | What happens |
| --- | --- |
| Puts Tri-state outputs, pulls and a keeper on one wire | The wire is shared (the digital colour, two lines). It holds what one table gives: the stronger drive wins, two equal ones that differ give X, none gives Z. Z and X show on the sheet, in probes and in the result's notes |
| Reads a shared wire | The Reader says what Z and X read as; a digital terminal drawn onto a shared wire is offered the Reader or the Tri-state output |
| Draws heat | A thermal wire holds a temperature in °C and carries power in W: thermal resistance, thermal mass, heat sink, ambient, heat source, temperature sensor, heating resistor, thermal switch, a power MOSFET with its junction and case |

## Rules this delivery fixes

| Rule | What it is |
| --- | --- |
| A net read through a module | A type whose value is no number names a module that gives one (`read_through`), and what each number is (`states`); such a net is recorded whatever is asked |
| Devices that count from their own ambient | A part's `rise` puts a module between its thermal terminals and the wire, so that a thermal wire is always in °C |
| Buses | A shared wire of N bits (1 to 26, the most whose states fit one number) is N wires of one bit, each resolved on its own; it is said by its number when all are driven, else bit by bit (`ZZ01`). No splitter: a wire of the std joins no part of another |
| A result of wires with states | Decoded once, where it is written: one column holds the number, none where a wire holds neither 0 nor 1, and another what each wire holds (`coded`). Curves, cursors, measures and expressions read the first; what is written for a person, and a logic track, the second with the states |
| A port that is one wire of N | A part's `wires` names the array ports that are one terminal, of as many bits as the generic `N` |
| What a shared wire is told of | A state is told when it lasts between settled instants, not for 1 ps or less |
| Which side says the way | Between a type that takes one output and one that takes several, the first says which way the value goes |
| Watching and guarding | A part's `watch` puts a module on a terminal's wire and offers a param of it; a type's `guard` stands on each of its wires and stops what nothing real does |
| A solution not found | A type says in its `unsolved` what that means for its wires |

Not there, because Piperine lacks it or the design does not ask: a thermal terminal on the std's resistor (the Heating
resistor is Volterine's own module), convection and radiation, the self-heating variants of the diode and of the bipolar
and SOI transistors (in the std, not in the palette), loop starts through a shared wire.

## Tasks

| # | Task | Behaviours | Proof |
| --- | --- | --- | --- |
| T39 | The shared type and its five parts; the thermal type and its nine parts; reading through a module; states and their notes; the double line, the diamond and the colour | TW-35, TW-45 | core `shared_thermal`: one sheet for each world against the table and closed forms |
| T40 | A journey in headless Chrome: draw a shared wire and a thermal one, run, read Z and a temperature | TW-35 | browser `shared` |
| T41 | The whole gate | all | fmt, clippy, cargo test, npm lint, test, build, test:browser |
