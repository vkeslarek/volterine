# Workspace improvements

**Status**: an idea, written 2026-12-29. Not refined, not approved, no design. It starts after release 0.1.0.

Volterine opens one drawing in one window, and the drawing is the project: the MSL is written from it and a change of the code
does not come back. This group makes it a workspace: one window, a tab for each file, and the editor that suits the file.

Each piece below is a feature of its own that can be used by itself when it lands.

| | Feature | What you can do when it lands | Needs from Piperine |
| --- | --- | --- | --- |
| 1 | [`workspace-tabs`](../workspace-tabs/idea.md) | Open several files of a project in one window, drawings and MSL | nothing new |
| 2 | [`custom-modules`](../custom-modules/idea.md) | Write a module, place it as a block, double click it to change it | `design-attributes` |
| 3 | [`code-and-drawing`](../code-and-drawing/idea.md) | Change the code and see it on the drawing, and the other way round | `source-edits`, `module-libraries` |
| 4 | [`drawing-as-component`](../drawing-as-component/idea.md) | Place a whole drawing inside another | pieces 2 and 3 |
| 5 | [`symbols`](../symbols/idea.md) | Give your module a symbol of its own | piece 2 |
| 6 | [`code-help`](../code-help/idea.md) | Completion, errors while you type, go to the definition, rename | `lang-server`, `source-edits` |

Pieces 1 to 3 are the first version. The order of the rest is open.

## Already said by the user

- One thing at a time: tabs, and no split screen. The attention belongs to the part being made.
- Only annotated modules are components, so that modules that give back a value do not crowd the palette.
- A loop of instances is one block marked "×N".
- A module of one's own is born inside the project. Making a library of it is a later choice.
- A module is tried with a bench its author writes in MSL, or placed on a drawing and run. There is no drawn bench.
- The default symbol is a plain block with its ports named.

## Later, not part of this group

A board editor and footprints: another kind of file in the same window, with module, symbol and footprint kept apart.
