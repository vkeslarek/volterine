# Drawing as component

**Status**: an idea, written 2026-12-29. Not refined, not approved, no design. It starts after release 0.1.0.

**Deliverable**: a drawing placed inside another as one block.

- Port parts on a drawing are the ports of its module. Marked as a component, it is in the palette.
- Double click goes in, as a drawing when it has one and as code otherwise. The way back is always in sight.
- Values and probes are read inside one instance: which of the three filters one is looking at is said on the tab.
- A selection can be made into a drawing of its own, with the wires cut at its edge as ports.

**To settle**: params of a drawing; the name of the port part, which today means a port of S parameters; probes kept by instance.
