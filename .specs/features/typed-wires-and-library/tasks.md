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
