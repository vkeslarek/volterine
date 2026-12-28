# Analyses and results, delivery 3 (transformers, port, carried modules): verification 2

Verdict: **PASS**. F2 and F3 of verification 1 are repaired; F1 is a departure recorded in the spec. No new fault.

Judged: `feature/transformer-and-logic` at dca49be, by an agent that wrote none of it: the repairs and what they could have
broken, through the commands of the browser shell and in headless Chrome, light and dark. No native window was opened.

## F2: a person's files

A design with a transformer was saved and run over each of these at `src/transformer.msl`, then saved without the transformer:

| What stands there | Save and run | The file |
|---|---|---|
| Text of one's own, empty, or bytes that are no text | refused, naming the file | as it was |
| Volterine's file edited, with a byte order mark, with a line more or without its last line end | refused | as it was |
| A link to one's own file, to a true copy of Volterine's, or to nothing | refused | link and target as they were |
| A folder of that name; a file that cannot be read | refused | as it was |
| Volterine's own, with all or one of its line ends as Windows writes them | done | written anew, then removed with the part |

- **Both orders** hold: the file before the part, and a file changed after the part was placed. A run or a check started without
  a save is refused too, so no foreign module is run in the place of Volterine's.
- **Moved away**, as the message asks, the design saves and runs, and the moved file stays.
- **Two projects** do not touch each other. **Undo** of the part takes Volterine's file away, redo brings it back; neither
  touches a person's.
- A folder `src/transformer/` with a `mod.msl` is left alone; Piperine then refuses the run as ambiguous.

## F3: names

- 13 names (the modules, their files, names inside them, `std_`, `spice`, `piperine` and others), each as a net, a part and a probe,
  beside all three carried parts: 39 designs saved, run, and right.
- Projects called `Transformer`, `port`, `Port` and `centre tapped-transformer` run, and `piperine check` accepts their folders.
- **Old projects:** 162 designs without a carried part, the three samples, nine saved ones and one for each model of the
  palette, give byte for byte the source of a build without the carried parts, and no other file.

## F1: the departure

The spec now says what verification 1 measured: refused or answered by rounding, right across the load, meaningless to ground, cured
by moving the pin. D3-8 and its test say the same. Not judged further, as the user wants no electrical check in the application.

## Captions and help

The transformer's caption is two short lines, clear of the wires that leave its lower terminals. That the
core does not saturate is in the tooltip, in Properties and in the README. The port shows `#1 50 Ω`, except as said below.

**The gate**, once, on dca49be: green. Format, clippy, 58 tests of the core and the guards, lint, 102 tests of the model, build, 66 in the browser.

## Frictions, which do not fail the delivery

1. **The fault of a foreign file is easily missed; no work is lost by it.** The save tells it, and the check of the drawing, which
   does not look at the folder, wipes it.
   - Type a value and press Ctrl+S at once: "No problems", no mark on the tab, and `src/lib.msl` is the "Not generated" stub.
   - *Save and close* shows nothing, and on opening again the project says "No problems".
   - After a save that did tell it, any edit wipes it, even one undone.

   In each case the drawing is on disk, the person's file is as it was, and every run or check is refused with the whole message.
   What a person can miss is that the source was not generated. Keeping the faults of the save apart from those of the drawing,
   until the next save, would mend it.
2. **A port with a waveform loses its number on the sheet**: choose *sine* and `#1 50 Ω` becomes `1 V 1 kHz`. The captions of a
   waveform take the place of the part's.
3. **Projects saved by a build of this branch before dca49be** have carried files without a digest. They are taken for a
   person's, and the save asks to move them. It concerns only who tried such a build, the preview of `feature/wire-types` included.
4. The message is of the sheet, so the part that needs the file is not marked on it.

## Not judged

The native window; S parameters; logic parts; what verification 1 found to hold and these repairs do not touch.
