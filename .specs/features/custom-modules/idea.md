# Custom modules

**Status**: an idea, written 2026-12-29. Not refined, not approved, no design. It starts after release 0.1.0.

**Deliverable**: a module written in the project is a part like any other.

- "New module" makes a file with a small working module and opens it in a tab.
- A module marked `#[Component(...)]` is in the palette, under the project's own group; one without the mark is not.
- On the sheet it is a block with its ports named, on the side the mark says, or else in the order they are written.
- Its panel comes from the module: params with their units, defaults and limits, and the text of its doc comments. The mark gives what
  the language does not say, such as the title, the group and the look of a field.
- Double click opens its code. Save, go back, run.
- A port that was renamed or removed leaves its wires where they are, marked, instead of dropping them.
- The marks live in a small MSL library, `volterine/core`, that a project depends on. Volterine's own parts are marked by it too, from
  outside for those of `std`, so there is one way to describe a part and no list kept in the program.

**To settle**: the marks and their names; how the project gets `volterine/core`; how today's catalogue moves to the marks; what an old
project does when a module lost a param.

**Needs**: `design-attributes` of Piperine.
