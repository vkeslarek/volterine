# Symbols

**Status**: an idea, written 2026-12-29. Not refined, not approved, no design. It starts after release 0.1.0.

**Deliverable**: a module with a symbol of its own.

- Without one, a module is a block with its ports named.
- A symbol is chosen among those that exist, or drawn in a tab of its own: lines, arcs, text and pins on the grid, each pin tied to a
  port.
- The symbol is a file beside the module, and the module names it by a mark. Module, symbol and footprint stay apart, so one symbol
  serves many modules.
- A port without a pin, or a pin without a port, is told while drawing and not at the run.

**To settle**: the format of the file, and whether the symbols Volterine has today move to it; turned and mirrored text; symbols that
change with a param, such as a gate of N inputs.
