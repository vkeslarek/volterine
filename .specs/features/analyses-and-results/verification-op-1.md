# Analyses and results, delivery 2: verification 1

Verdict: **FAIL**. What the sheet writes is right: nets, currents, arrows, greying, placing and hover all hold. What
Properties says of a **transistor** is wrong in six ways, O1 to O6; all are in `catalog/readings.json` or the values it
reads.

Judged: `feature/operating-point` at 6b81dec, by an agent that wrote none of it, in headless Chrome and through the
program's own calls. No window was opened. Each terminal of a transistor hung from a source of its own, so that the
currents into it are known from the sources, apart from what the model says.

## The faults

**O1. The drain current of a BSIM or HiSIM transistor has the wrong sign when it conducts from source to drain.**
Steps: `nmos4` with model `Bsim4`, W 10 µm, L 1 µm, drain and bulk at -0.5 V, gate 1 V, source 0 V; run, select it.
Seen: Drain current 1.961 mA. Expected: -1.961 mA, what the source at the drain gives. The P twin shows -806.6 µA for
806.6 µA. Seen in `Bsim3`, `Bsim3V32`, `Bsim4`, `Bsim4V5` and `Hisim2`; the other BSIM entries have the same formula. `Mos1`
to `Mos9` are right.

**O2. The output conductance of a VBIC transistor is negative.** Steps: `npn`, `Vbic`, `vef` 50, collector 3 V, base 0.7 V,
emitter 0 V. Seen: -766 nS. Expected: about +0.8 µS, as the collector current goes from 58.75 to 58.83 µA between 3.0 and
3.1 V. In saturation (0.1 V) it says -317.6 µS where the same `Bjt` says +317.2 µS. PNP the same.

**O3. The drain current of a MESFET leaves out its multiplicity.** Steps: `nmesfet`, `vt0` -2, `beta` 1m, `m` 3, drain 3 V, gate
and source 0 V. Seen: 2.5 mA. Expected: 7.5 mA. `gm` beside it does have the 3. The other families are right with `m` 3.

**O4. The drain current of a power MOSFET leaves out its body diode.** Steps: `nmos-power` as it is laid, drain at -0.9 V, gate
and source 0 V. Seen: Drain current -1.395 pA, "cut off". Expected: -12.94 A, the current into the drain. A freewheeling
transistor therefore reads as one that carries nothing. The MESFET leaves out its gate junction in the same way.

**O5. The region is wrong against the usual definitions in three cases.**

- *Bipolar, cut off.* The rule is a junction under 0.5 V, whatever the current. `npn`, `is` 1e-14, `bf` 200, base 0.49 V,
  collector 5 V, 125 °C: 1.44 mA, `gm` 42 mS, "cut off". With `is` 974.4f, a power transistor: **140 mA, "cut off"**, and 165 µA at
  27 °C. With the collector at 0.1 V it carries 125 mA in saturation and is still "cut off". The threshold has to follow
  the current or the thermal voltage and `is`. The border of saturation, 0.4 V on the collector junction, is sound at
  27 °C.
- *JFET, reversed.* `njfet`, gate -3 V, drain -2 V, source 0 V: 1 mA flows, "cut off". The channel is open at the drain end
  (gate to drain is -1 V, over the threshold of -2 V). Cut off needs both ends under the threshold.
- *MOSFET, off with a negative drain.* `nmos4`, gate -2 V, drain and bulk -1 V, source 0 V: no current, "reverse". Expected:
  "cut off". All MOS families.

**O6. Several transistors do not show what AR-24 asks, and no departure says so.** AR-24 asks of a transistor its currents,
voltages, `gm`, output conductance and region.

| Model | Lacks |
|---|---|
| `Bsim1`, `Bsim2`, `HisimHv1`, `HisimHv2`, `Mesa`, `Hfet1`, `Hfet2`, `Bsim3SoiPd`, `Bsim3SoiFd`, `Bsim3SoiDd`, `Bsim4Soi` | everything but "All values" |
| `Mesfet`, `Jfet2` | voltages and region, for the N and the P type |
| `Hicum2` | output conductance |
| `Vdmos` | linear and saturation: it says only "on" |

Expected: the values, or a departure in `tasks.md` and a line in Properties.

## What holds

- **Currents and voltages, N and P.** `Bjt`, `Vbic` and `Hicum2` off, active, saturated and reversed; `Mos1`, `Mos2`, `Mos3`, `Mos6` and
  `Mos9` off, saturated, linear, with body bias and reversed; `Jfet`, `Jfet2` and `Mesfet` with a negative or zero gate, the P MESFET
  too; `Bsim3`, `Bsim4`, `Hisim2` forward. Each current agrees with the sources to what is left by the solver, save O1 to O4.
- **Arrows.** Resistors and diodes in the 8 positions both ways, and 24 sources, batteries and current sources in the 8
  positions: all right. A diode reversed at 0.7 V says 0 A on the sheet, and -710 fA in the panel.
- **Right net, right part.** A net cut or joined with another, or put on ground, has no value; a new part laid where one
  was deleted has none; Undo brings them back and takes the grey away. A rename and a turn keep them. Another
  temperature greys them. A copied project with the same identities shows its own values, also just after the switch
  of tabs.
- **Failures.** After a failed or refused run there is no value and the note says why; a good run brings them back. A
  cancelled run keeps the values from before. `operating.json` missing, broken, of another run, or deleted under an open
  project, and a result of delivery 1: no value and a note, never a wrong one.
- **Placing.** On sheets of 11 and 41 parts at 100 % and 60 %, light and dark, nothing covers a symbol, a wire, a name or
  another value. Under 60 % all are told on hover. On 24 resistors 3 steps apart at 166 %, 16 currents had no room and
  the hover told all 16, right.
- **Verdict 3's friction** (curves of probes whose shared identity was given anew): repaired.

## Is the listing waited for when `Values` is off?

**Yes, all of it.** The program does not know the switch: each operating point lists the models' values before it runs.
Release programs of `main` and of this branch, same drawing, cache warm, under this verification's limit of two
processors: 2 BSIM4 take 5.9 s on `main` and 8.9 s here. The debug programs give 7.2 against 9.5 s with 2, and 9.8 against
14.1 s with 50. So it is about half as long again, whatever the switch says. Properties needs the values with the switch
off too, so the cure is to list once for each circuit, or after the voltages and currents are shown.

## Frictions, which do not fail the delivery

1. **The voltages of a transistor are those inside its series resistances, and the titles do not say so.** `npn` with `rc` 1,
   `re` 0.2, `rb` 10 at 0.53 A: "Collector-emitter voltage 4.365 V" beside nets that say 5 V and 0 V.
2. In the common-emitter stage of 11 parts the collector's 6.13 V finds no room, and only the hover tells it. The 2.67 mA
   of the collector resistor is written nearer to the resistor on its left.
3. F fits the drawing without its values: those at the right edge are cut.
4. A missing file reads "No such file or directory (os error 2)", also for a result of delivery 1, which never had it.

## Browser suite, once

71 of 72. "keeps the values over a rename…" failed: it reads the panel once, before the model's values have come (line
191 of `operating.test.ts`, an `expect` without a poll). Alone it passed 4 of 4. It is a fault of the test, and it can turn
the gate red by chance.
