# Code help

**Status**: an idea, written 2026-12-29. Not refined, not approved, no design. It starts after release 0.1.0.

**Deliverable**: the code tab helps while one types.

- Errors at their place while typing, with the fix when Piperine offers one.
- Completion of modules, params and units, with their documentation.
- Go to the definition, in the project and in the standard library. Find the uses. Rename everywhere.
- From a part of the drawing to its line, and from a line to its part.

**To settle**: whether the language server runs beside the program or inside it; what of this `workspace-tabs` should already have.

**Needs**: `lang-server` of Piperine, to be specified, with rename standing on `source-edits`.
