# Code and drawing

**Status**: an idea, written 2026-12-29. Not refined, not approved, no design. It starts after release 0.1.0.

**Deliverable**: the MSL is the project. A change of the code is seen on the drawing, and a change of the drawing is the smallest
change of the code. It takes the place of [`import-from-code`](../import-from-code/spec.md), whose wish, a drawing made from code, is
its first half.

- `design.json` stops being the truth. Beside the MSL a file keeps only what the code has no word for: where the parts stand and how
  the wires run.
- The drawing asks Piperine for an edit of the source and reads the source again. Comments, order and layout written by hand stay.
- After a change by hand, what is the same part keeps its place. A part that is new is put in a free place, marked as just arrived.
- What the drawing cannot show is never hidden nor rewritten: a quiet mark says how many items exist only in the code and leads there.
- A loop is one block "×N"; it is changed in the code.
- One undo, whichever side the change came from.
- Projects of today are turned over once, after a copy is kept.

**To settle**: how a drawing is laid out from code that never had one; a file that does not parse while its drawing is open; changes
made by another program at the same time; what of the run settings stays outside the MSL.

**Needs**: `source-edits` of Piperine (specified and approved), and `module-libraries`, so that an edit builds one module.
