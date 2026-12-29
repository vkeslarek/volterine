# Operating point, third verdict

Judged: `61c9b93`, only the faults P1 to P3 of `verification-op-2.md`, the frictions said to be done, and what the repairs can
break. **Verdict: FAIL**, for one new and narrow fault (P4). P1, P2 and P3 are repaired.

## The three faults

| Fault | First steps | Near variants | Result |
| --- | --- | --- | --- |
| P1 stale sentence | the sine source given an offset of 5 V: dialog and results area no longer say the circuit is at rest | undo brings the sentence back, redo takes it away, a new run says `V1 5 V`, a failed run says no value | repaired |
| P2 body diode | `nmos` Mos1 `d` -0.7 V: 219.2 mS, as the difference; `nmos-power` `d` -0.9 V: no value | P twins, `m` = 3, `gamma`, bulk forward biased on its own net, diode at its knee, BSIM4 `nmos` and `pmos4` | repaired |
| P3 region inside | `nmos4` with `rd` 300 and `nmos-power` with `rd`, `rs`: `linear` | `pmos4`, reversed with `rs`, `njfet` both ways, 8 V, 30 V and 1 V on the power part | repaired |

## Fault

**P4. A power MOSFET that blocks 25 V or more shows no output conductance.** Made by the repair of P2.

1. Draw 48 V, 10 ohm, an `nmos-power` as it comes from the palette (`Vdmos`) with its source at ground, and 3 V at its gate.
2. Run the operating point and select the transistor.

- Seen: `Output conductance —`, with the hint "Inside the series resistances." The same circuit on 24 V shows `0 S`.
- Expected: `0 S` (the difference of the current gives 1e-12 S), as before the repair. The recorded departure is "no value while
  the diode carries"; here it is reverse biased and leaks 47 pA.
- With `kp` 20 and `rd`, `rs` the same at 30 V; also at 100 V, for `pmos-power`, and for a part that is cut off. With `lambda`
  set it shows, since the allowance then grows with the value.
- Cause: a diode is taken as quiet when `|I| / 0.025 V` is under `1e-3 * |value| + 1e-9`, whatever the sign of its current.
  The leakage grows as 1e-12 S times the voltage and passes the limit at 25 V, though its slope stays 1e-12 S.

## HiSIM HV v1 on a reversed channel

Hiding is not told on the screen, and the reason recorded is not right.

- On the screen: `—` for the three values and no reason; the hint is the general "Inside the series resistances."
- The numbers of ngspice were taken again. Its values are 3 % to 54 % above the terminal slope, not 1 % to 10 %. For
  `gm` and `gmbs`, wherever the channel conducts (six points), the excess is that of one constant resistance of 997 ohm: the
  model's own drain resistance. With `corsrd` = 0 the three values equal the slope to 0.1 % at every point.
- So they are the values inside the series resistances, which is what the design promises and the hint says. On a forward
  channel the same excess is there (13.5 % at `d` 0.2 V, `g` 6 V) and the value is shown.
- Not a fault by the rules, as the departure is recorded and nothing wrong is shown. But right values are hidden and the
  departure in `tasks.md` and the sentence in `design.md` give a wrong cause. Either show them, with the proof made at
  `corsrd` = 0 or with the resistance taken out, or correct the text.

## The frictions of verdict 2

| # | Now |
| --- | --- |
| 1 | done: stage and seconds, Stop, Try again; closing the project ends the reading |
| 2 | done: a reading waits for a run ("waiting for the run"); one simulator at a time |
| 3 | done: each name once |
| 5 | done: the sine's caption goes to the left of the wire |
| 6 | done: on hover |
| 7 | done: 1 nA for a bipolar, 1 mA kept for a channel, both told on hover |
| 8 | done: a failed reading is read by Try again |

## New frictions

1. A value held back (P4, HiSIM HV v1, a diode that carries) looks like one the model does not have; no reason is given.
2. `nmos4` reversed, bulk and source on different nets at exactly the same voltage: the bulk is taken as tied. `Mos1`, `d` -0.7 V,
   `g` 2 V: 220.7 mS with the bulk's own source at 0 V, 1.43 mS with it at -1 mV. Right with a 0 V source as an ammeter, not with
   a separate supply.
3. Lines under Operating point move by up to 42 pixels when the status line wraps or goes.

## Tests

- `cargo test` keeps one model per family: `Bjt`, `Mos1` (also with the diode and with the bulk tied), `Vdmos`, `Jfet`, `Mesfet`,
  `Hfet1`, `Diode`; the two tests pass.
- `proofs quick` runs and passes: 2 tests, 0 disagreements, 16 minutes on a loaded machine.
- Heavy models sampled by an own circuit, not by the target: `Bsim4` (9 points, diode, tied, P) agrees; `HisimHv1` as above.
- No proof has a power MOSFET that blocks more than a few volts with its diode's leakage in view, so P4 went unseen.

## Not judged

The gate, the whole browser suite, `proofs heavy`, the other heavy models (`Bsim3V1` has the same rule for its diodes as `Vdmos`),
the native window, a reading that waits for a run of another project.
