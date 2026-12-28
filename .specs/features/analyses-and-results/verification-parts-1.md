# Analyses and results, delivery 3 (transformers, port, carried modules): verification 1

Verdict: **FAIL**, three faults: a silent wrong voltage (D3-8), a person's file lost (D3-2), and an old project that no
longer generates (D3-3). The rest of the delivery holds.

Judged: `feature/transformer-and-logic` at 4871708, by an agent that wrote none of it, through the commands of the
browser shell and in headless Chrome with a real pointer, light and dark. No native window was opened. Logic parts are not judged.

## Faults

### F1. A floating secondary gives a number that nothing fixes, and says nothing (D3-8)

1. New project. Place *AC small signal* (1 V), *Transformer* with the values it is placed with, *Resistor* of 100 Ω.
2. Wire V1 to the primary and R1 across the secondary. Ground V1's minus only.
3. Put a voltage probe on the wire from `p2` to R1. Run AC.

- **Seen:** "Done", "No problems", and `probe1` at -113 dB. With the lower end grounded the same probe gives -20 dB.
- **Expected:** a refusal that names T1, which is what the same drawing gives with R1 at 1 kΩ.

Whether the run is refused depends on rounding. Turns ratios 1, 2, 5 and 10, each with 11 loads from 1 Ω to 10 kΩ:

| Part | Refused | Answered |
|---|---|---|
| Transformer, 44 drawings | 28 | 16: every ratio with 10, 33, 100 and 470 Ω |
| Centre-tapped, tap open, 44 drawings | 8 | 36: every ratio with 10 Ω and more |

The operating point, AC and the transient answer alike. The voltage *across* the load is right. The voltage of each end to
ground is residue: in AC with a centre tap, ratio 5 and 33 Ω, the ends sit up to 5.3 V from ground while 0.2 V is across them.

The test `a_floating_secondary_gives_no_silent_value` runs one load, which happens to be refused.
The cause is in the pinned Piperine, which looks for an exact zero pivot: a battery with 10 mΩ and 100 Ω in a floating loop,
all old parts, is answered too. A newer Piperine finds it from the structure (`E0503: no path to gnd`, a warning of `check` and an error of `run`).
Volterine can also find it before the run, once the catalog says which ports of a part conduct to each other.

### F2. A person's own `src/transformer.msl` is overwritten, then deleted, without a word (D3-2)

1. In a project without a transformer, write `src/transformer.msl` by hand.
2. In Volterine, place a transformer and wire it so that the design has no problem. Save.
3. Delete the transformer. Save.

- **Seen:** after step 2 the file holds Volterine's module; after step 3 it is gone. No message at either step.
- **Expected:** the file is kept, and the save says that the name is taken. The same holds for `port.msl` and
  `centre_tapped_transformer.msl`.

The test covers only a file whose module the design does *not* use. A carried file whose first line the person removed, to
make it their own, is lost the same way.

### F3. An old project with a net, part or probe called `Port` or `Transformer` no longer generates (D3-3)

1. Take a project saved before this delivery, a 5 V source and a resistor, with the net labelled `Port`.
2. Open it and save, or run.

- **Seen:** "`Port` is not a name MSL accepts: letters, digits and `_`, not a reserved word". `src/lib.msl` becomes the stub
  "Not generated". A build without the carried parts accepts the same design and generates it. `Transformer` and
  `CentreTappedTransformer` do the same.
- **Expected:** a design with no carried part gives the source it gave before.

The names of the carried modules joined the names taken in every design, used or not.

## What holds

**Transformers**, against equations solved apart from the code:

| Case | Largest difference |
|---|---|
| AC 10 Hz to 10 MHz, six sets: ratio 0.05 to 20, coupling 0.3 to 1, load 1 Ω to 10 kΩ, winding 10 mΩ to 2 Ω; load voltage, both currents | 1.4e-9 |
| AC, centre tap, unequal loads, tap at ground or through 5 Ω, coupling 0.8 to 1 | 1.2e-12 |
| Transient, sine with an offset straight on the primary, against a fixed-step integration | 2 mV in 1.45 V; 4 mA in 6.5 A |
| DC through a winding of 0.5 Ω at 2 V: 4 A, and 0 V at the secondary; DC sweep of the source and of the resistance | exact |

- **Dots:** in 12 placed parts over turns and flips, the drawn dots stand at `p1` and `p2`, and the third at the tap end of
  the lower half.
- **Limits:** a ratio, inductance or winding resistance of 0, and a coupling of 0, below 0 or above 1, are refused, on T1.
- An open tap runs; any other open end is refused.

**Port.** Operating point, DC sweep of its voltage and of its impedance, AC with phase, and a pulse are those of a source behind
its impedance; as a load it loads. The numbers are right over place, repeated place, delete, undo, redo, paste, duplicate and cut.

**Mechanism.** Only the files used are written; the file of a removed part goes; a design with a problem drops them and they come
back; an edited carried file is restored, as its header says; a missing one is written again by a run; a renamed folder runs.
`piperine check` and `piperine run` work in the folder with `design.json` taken away. Nets, parts and
signals called `port`, `transformer` or as a node inside the module do no harm. The expected sources of the three sample designs did not change.

**Rules.** No part is named in the generator, the netlist or the canvas; params are descriptive with units; no path of a
machine and no personal detail in what the branch changes.

**The gate**, once, on 4871708: green. Format, clippy, 55 tests of the core and the guards, lint, 102 tests of the model, build, 66 tests in the browser.

## The half-bridge of plain NMOS

- **A newer Piperine does not solve it:** the same `E0508` at 5.83 ns.
- **The values are sensible:** 10 mm by 1 µm at 110 µA/V² is about 80 mΩ at 12 V; 24 V, 100 kHz, 0.3 µs of dead time, 10 mH.
  What is missing is charge: the plain model has no capacitance until it is given, so the switched node has nothing to slow it.
- With `cbd` and `cbs` of 200 pF, `cgso` of 1n and `cgdo` of 100p it runs in Volterine today.

## Frictions, which do not fail the delivery

1. **Nothing says that the core does not saturate**: not the part, the module or the README. A 10 mH winding takes any current.
2. **The port's number is not on the sheet**, only in Properties, and need not be that of its name. Two ports may have
   one number without a word; AR-30 asks the dialog of delivery 4 to say it.
3. **Captions crossed by wires.** Not worse than older parts for the most part: a pulse source's caption over a MOSFET's is
   less readable. The transformer's is as wide as its symbol (`5:1 CT 10 mH`), so a wire that goes down from a lower terminal always
   touches it; on a turned one, a wire that leaves to the right crosses name and caption. Two short lines would mend both.
4. **A label at `n1` is written over the coil**, as a label at the left terminal of any part is; the transformer only shows it more.
5. The message of a false `where` is Piperine's own: "E0317 the `where` of the param `Top.T1.coupling` is false for the value
   1.2". It does not say what is allowed.
6. A carried file that git gave Windows line ends is not known as Volterine's, and stays when its part goes.
7. The design allowed a negative coupling; the module refuses it. Sensible, since the dots say it, but not recorded.

## Not judged

The native window; S parameters, and the port's opening in that analysis (delivery 4); logic parts; the half-bridge beyond the above.
