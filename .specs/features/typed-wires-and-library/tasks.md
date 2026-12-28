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
