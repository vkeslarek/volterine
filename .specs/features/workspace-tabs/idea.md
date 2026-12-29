# Workspace tabs

**Status**: an idea, written 2026-12-29. Not refined, not approved, no design. It starts after release 0.1.0.

**Deliverable**: one window that holds a project, with a tab for each open file.

- The files of the project are listed at the side. A drawing opens in the schematic editor, an `.msl` file in a code editor.
- One tab is seen at a time. Each keeps its own place, selection and undo, and a mark while it is not saved.
- The code editor colours the MSL, saves, and shows what `piperine check` says at the line it says it of.
- The MSL that Volterine writes from a drawing opens for reading only until `code-and-drawing` lands.
- Results belong to the drawing or the bench that ran, as now.
- A kind of file is a kind of editor: another one, such as a board, comes in by the same door.

**To settle**: which code editor to embed, and its weight in the program; where the list of files goes beside the palette; what
opens again with the project; two windows on one project.
