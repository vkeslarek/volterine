# Analyses and Results Design

**Spec**: `.specs/features/analyses-and-results/spec.md`
**Status**: Approved by the user, 2026-12-28

**Amended 2026-12-28**: in section 7 the part "Logic" is withdrawn by the user and replaced by
`.specs/features/typed-wires-and-library/design.md` (approved), whose section 10 says what of it is reused. Sections 10
and 11 say where that changes them.

## 1. What Piperine gives (tried at the pinned revision `8b5e8bcb1`)

Run on small circuits with the `piperine` program of that revision. The library takes the same requests: every option is a field
of `RequestOverrides`, which `Piperine::run` already fills for four analyses. The new fields were read, not called from Rust.

| Analysis | Asked by (`RequestOverrides`) | Result | Seen |
| --- | --- | --- | --- |
| Operating point `op` | `print` | a row for each signal: nets, `i(R3)`, and values inside a device (`Q1.gm`, `Q1.ic`, `M1.vdsat`) | right; the names differ by model, their list comes with their doc comments in `Session::metadata()` |
| Noise `noise` | `output` (node, `v(a, b)`, `i(X)`), `input` optional, `from`, `to`, `per_decade` | `freq`, `onoise`, `inoise` in V/√Hz; totals and the density of each noisy part in `Session::outcome().noise` | right for the port and 50 Ω divider (0.303 nV/√Hz) |
| S parameters `sp` | `ports` (nodes, to ground), `z0`, `from`, `to`, `per_decade` | `mag` and `phase` of `S11`, `S12`… | right for an LC low-pass and a divider |
| Poles, zeros `pz` | `input` (instance), `output` (node) | `pole` or `zero`, real and imaginary part in rad/s | runs; a common-emitter stage gives 3 and 3 |
| Transfer `tf` | `input`, `output` | gain, input and output resistance | at DC: 0 and 1e20 Ω through a coupling capacitor |
| Sensitivity `sens` | `print`, `with_respect_to` | a row for each param, `d(signal)` | runs; optional params (`Q1.vaf`) are refused, `E0809` |
| Periodic `pss` | `period`, `tstab`, `max_step` | one period over time | see below |

Opening a design again takes 0.5 to 1.5 s, the first compile 3 to 10 s, the analyses themselves far less. A name that does
not exist is `E0801` with the name; the app offers lists, so it should not come up.

**What Piperine lacks, and what is done instead**

| Lack | Seen | Instead |
| --- | --- | --- |
| `pss` fails on a circuit with a bipolar transistor | `the orbit does not repeat`, at every step tried; the residue is one period, on a value the model keeps from the last point. The source of `Bjt` stores the time itself, which never repeats; `Jfet2`, `Hisim2` and the lossy line store it too (read, not run) | The catalog marks these models; the dialog names the part before the run (AR-34). To be repaired in Piperine |
| `pss` fails with the logic parts | tried with a flip-flop; Piperine's gap H15 says that `transition` holds an absolute time | the same mark |
| `pss` is sensitive to its step | a MOSFET and a diode fail at the default step and pass at period / 500; an RL transformer passes at the default and fails with `tstab` | the app asks for period / 500 and, after a failure, once more at period / 2000 (the second is not tried) |
| No region of a transistor | `M1.region` does not exist | a rule in the catalog over `vgs`, `von`, `vds`, `vdsat` |
| No current by terminal | `i(Q1.c)` is `E0801` | `ic`, `ib`, `id` of the device; elsewhere the 0 V branch of AD-010 |
| A port is a node only, and a source on it is a short: `S11` = −1 | tried | the port part of section 7 |
| No arithmetic on results | the language leaves it to the host (Appendix G.24) | section 4, with the names of MSL where it has them (`v`, `i`, `db20`, `db10`, `abs`) |

## 2. The path of a result

```
SimulationWorker (child)                       app (Rust)                              page
RunSink::row ─► ColumnWriter ─► target/results/ ─► ResultStore ─► Window ── bytes ─►  Raster ─► canvas
                                <analysis>/*.f64    Pyramid, Expression, Measurement   (only what is seen)
```

- **ColumnWriter** writes each signal as a file of 64-bit numbers, as the rows come. Today the whole table is a JSON line through a
  pipe, cut at 100 000 rows. With `table_file` set, Piperine drops each row once written, so memory stays flat: the command
  line wrote a transient of 1 000 002 rows as CSV with a peak of 55 MB (37 s, limited to 2 cores). `table_file` is a CSV we do not want: it goes to the null
  device (on Windows its own), until Piperine has a run that hands out rows and keeps none.
- **ResultStore** holds, for each signal, the least and greatest of every 16 samples (a *pyramid*, 10 MB for 10 million points) and
  the time at every 16th. The samples stay on disk.
- **Window**: the page asks "these signals, from x0 to x1, in 1500 columns". It gets the least and greatest value in each
  column, or the samples themselves when there are fewer than two for each column. Nothing is skipped, so a peak of one sample
  shows at every zoom.
- The answer is bytes: `ipc::Response` in Tauri, `application/octet-stream` in the browser shell. All curves of a plot are one
  request; while one is out, the last wanted range replaces those waiting, and the plot is drawn scaled from what it has.

`result.json` beside the columns names them, their units, the analysis, its settings and the hash of the circuit that ran, probes left out; the
mark "before the last change" is a comparison of that hash.

**Measured** with a prototype: 10 million uneven points for each of six signals, 1500 × 500 pixels, a zoom of 240 steps from all to
1/100 000, on a laptop in use, limited to 2 or 3 cores, no GPU:

| | Chrome 159 | WebKitGTK 2.54 |
| --- | --- | --- |
| Writing a signal and its pyramid | 49 ms | |
| One window, in Rust | 0.004 to 2.1 ms | |
| uPlot, one curve, all points in the page | first 158 ms, each zoom 33 to 156 ms, 160 MB of data for the curve | not run |
| Six curves, canvas lines: drawing, median / 95 % | 44 / 225 ms | 43 / 320 ms |
| Six curves, own pixels: drawing, median / 95 % | 1.9 / 5.4 ms | 2 / 3 ms |
| Six curves, own pixels: whole frame, median / 95 % | 16.7 / 50 ms (another test ran beside it) | 16 / 30 ms |
| One curve, own pixels: whole frame, median / 95 % | 16.7 / 16.8 ms | 17 / 26 ms |

The prototype kept 98 MB for the six signals. WebKitGTK ran off screen without acceleration, not inside the Tauri window; that
is measured first when it is built.

**uPlot goes.** Lines with many turns are slow in both engines, it needs the samples in the page, and it has no Smith chart,
polar or SVG. In its place, in `ui/src/plot` (no React):

- `Raster` fills the columns of dense curves into an `ImageData`; `Stroke` draws curves of few points as canvas lines, smooth.
- `Frame` is the axes, grid and ticks of a kind of plot: `CartesianFrame` (linear, logarithmic), `SmithFrame`, `PolarFrame`.
- `Scene` is a frame, curves, markers and cursors; `CanvasPainter` and `VectorPainter` (SVG) draw the same scene.
- Cursors are a layer of their own, so moving one does not draw the curves again.

A kind of plot is a frame, a way to make points from columns, and a default. Histogram is bars on `CartesianFrame`; scatter is
marks; a family is curves that carry one varied value. Bode is two frames with one x axis.

## 3. The results area

Light use: draw, put a probe, Run. The sheet stays, the results open under it.

```
+------------------------------------------------------------------------------------------+
| New Open Save | Undo Redo | Wire Label Ground Probe | Run ▾ | Values: off V V+I  [theme]  |
+----------------+--[ low_pass * ]---------------------------------------+------------------+
| Palette        | . . vin  .--[ R1 1k ]--. vout (V)filtered . . . . . .  | Properties       |
|                | . . . . (V1) . . . . . === C1 . . . . . . . . . . . .  |                  |
+----------------+====================== drag ==========================+------------------+
| Transient  20 µs, 348 points, 0.4 s   |Transient|AC|              + Plot   ⤢ full   ✕     |
| Signals        | filtered                                                                 |
| ● filtered   V | 1V|      ____      ____                                                  |
| ○ vin        V |   |     /    \    /    \        A 2.18 µs  692.8 mV                       |
| ○ i(R1)      A | 0 |____/      \__/      \__                                              |
| + expression   |   0        5        10       15        20 µs                             |
+----------------+--------------------------------------------------------------------------+
```

Heavy use: the same area with the whole window (one key), six plots on the board.

```
+------------------------------------------------------------------------------------------+
| ⚠ before the last change  [Run again]  |Transient|AC|S|Noise|         + Plot   ⤡ sheet  ✕ |
+-----------+-----------------------------------+------------------------------------------+
| Signals   | Output                       ⋮    | Bode: v(out)                        ⋮    |
| search    |  ~~~~A~~~~~~~~B~~~~               |  dB ‾‾‾‾‾\____       bandwidth 1.59 MHz   |
| Nets      |  Δx 5 µs  Δy 12 mV  1/Δx 200 kHz  |  °  ‾‾‾\______       phase margin 61.3°   |
|  ● out  V +-----------------+-----------------+------------------+-----------------------+
|  ○ in   V | Power           | S11 (Smith)     | Noise by part    | Stage gain            |
| Parts     | v(out) * i(R3)  |    ( ◠ )        | R1  61 %         | db20(v(out)/v(in))    |
|  ○ i(R3)A | mean  12.4 mW   |    ( ◡ )        | Q1  34 %         |  ‾‾‾‾\__              |
+-----------+-----------------+-----------------+------------------+-----------------------+
```

- A tab of the area for each analysis that ran; the board belongs to the project and may hold plots of several analyses, each
  plot of one. A tab picks which signals are listed and what a new plot shows.
- A probe placed while results show gives its curve at once from what was recorded. Ctrl+click on a net, or its "Plot" button, adds the
  curve without leaving a probe. A plain click still selects; Ctrl with a drag still pans. Alt is left alone: some Linux desktops move
  the window with it.
- The dialog keeps the settings only; run state and faults show in the area's head, and faults on the sheet as today.
- `plots.json`: version, and for each plot kind, analysis, place, title, curves (expression, colour, axis), ranges, markers,
  measurements. Written on Save, one curve to a line. Results: `target/results/`, the last of each analysis.

## 4. Expressions and measurements

Evaluated in Rust (`Expression`), block by block over the files, into a column with its own pyramid; the page never computes a
sample.

- Values: numbers with suffixes (`4.7k`), `v(out)`, `v(a, b)`, `i(R1)`, a probe's name, `S21`, `onoise`, `time`, `freq`, `pi`.
  Names are those on the sheet. Within an AC or S-parameter result they are complex.
- Operators: `+ - * / ^` and brackets. Units are followed: `v(out) * i(R1)` is W, `v(out) / i(R1)` is Ω; a sum of volts and
  amperes is an error, a product without a name shows both units.
- Curves from curves: `abs`, `sqrt`, `exp`, `ln`, `log10`, `sin`, `cos`, `atan`, `min(a, b)`, `max(a, b)`, `derivative`, `integral`,
  `mag`, `phase`, `real`, `imag`, `db20`, `db10`.
- One number: `at(a, x)`, `minimum`, `maximum`, `mean`, `rms` (weighted by the uneven steps), `peak_to_peak`, `crossing(a, level, n)`,
  `frequency`, `duty`, `rise_time`, `fall_time` (10 % to 90 %), `overshoot`, `settling_time`, `gain`, `bandwidth` (−3 dB from
  the greatest), `unity_gain_frequency`, `phase_margin`, `gain_margin`, `total(a, from, to)` (noise).

```
db20(v(out) / v(imput))
              ~~~~~~~~   No net or probe is named `imput`. Is it `input`?
phase_margin(v(out)/v(in))     no value: the gain never crosses 0 dB
```

## 5. The operating point on the sheet

`Values` beside Run: off, voltages, voltages and currents. A voltage is small text in the colour of voltage probes, no box, three
significant digits (`6.13 V`), one for each net; a current is under the part's value with an arrow. `Placement` tries the free
places along the wires of a net and beside its terminals, then a little farther, against what is drawn; without a free one the
value is left for hover. Ground shows nothing. F leaves room for the values.

**Where each number of Properties comes from.**

| What | From | How |
| --- | --- | --- |
| Current into each terminal | the solved circuit | a voltage source of 0 V, the *meter*, in series with each terminal of a part that names `voltages` in `palette.json` or has more than two ports |
| Voltage between terminals (VDS, VGS, VBS; VCE, VBE ...) | the solved circuit | the pairs are `voltages` of the part in `palette.json` |
| gm, output conductance, gmb, threshold, saturation voltage | the model | `catalog/readings.json` |
| Voltages inside the series resistances | the model | under "All values", with that title |

No sign or factor of a current or voltage is worked out from a model. The meters are in the circuit that is run
(`target/operating/`, kept as `results/op/circuit/`), not in the project's `src/`; a fault names the terminal, not the meter.

A small-signal value is the model's, so that of the transistor inside its series resistances. Its sign and multiplier are
data (`value`, and `exchanged` for a model that goes on reporting by the port names after drain and source changed places), and
each is held by a finite difference of the terminal current in three operating points, N and P, and with a multiplier
(`tests/core/proof.rs`; `cargo test` proves one model of each family; every model, BSIM, HiSIM and SOI included, is the target `proofs`, run by name). A value that does not agree is not shown.

**Region.** A voltage times the part's `polarity` is written as of its N twin. Drain and source are taken as they conduct: the
lower of the two is the source (`reversed` is added when that is the port `d`).

| Family | Told | When |
| --- | --- | --- |
| channel | cut off | gate to the lower end at or under the threshold, so at both ends, and under 1 mA of drain current |
| | off, conducting | the same with 1 mA or more (a body diode) |
| | linear | otherwise, `VDS` under the saturation voltage, or under gate overdrive for a model that reports none |
| | saturation | otherwise |
| junctions | cut off | collector and emitter under 1 nA |
| | active | the forward junction carries, the reverse under a hundredth of it |
| | reverse active | the other way round |
| | saturation | both carry |

The voltages of a channel are those inside the series resistances: the ones the model reports (`across`, `gate` and
`gate_exchanged` in `readings.json`), or for HiSIM HV the terminal voltages less the drops it reports. Where a formula cannot
be read there is no region. A model set to keep its resistances inside its equations (`folded`:
HiSIM 2 and HV with their analytic `corsrd`) has none. The limit under which a part is cut off is told in the region's hint.

**The body diode.** An output (or body) conductance is the slope of the terminal current: a model that reports `gbd` and `gbs`
has them in its formula, `tied` being the one for a reversed channel whose bulk and source are one net (two nets at one
voltage are not tied). For one that does not (VDMOS, BSIM3 v1), `diode` names its diode currents and a value is held back
when the conductance one of them adds, its slope at the point, is over a thousandth of it: `I`/25 mV forward; none backward
while the current is no more than a leak of 1 nS drives, and as forward past that (breakdown). A value held back shows a
mark that gives the reason; a value the model does not report is not listed.

A junction's current is what the model reports (`cbe`, `cbc`; VBIC from `gpi`, `gmu` and `kT/q`). When neither accounts for what
the terminals carry, or a model gives no threshold, no region is said.

**The wait.** A run asks for the circuit's currents and voltages alone, so it is no longer than before. The models' values need
a second run that prints them all; it is started the first time a part is looked at (selected), kept in `values.json` beside the
result, and the panel shows the same lines before and after, with `…` for a number on its way. It says what the reading is
doing and can stop it; a failed or stopped one is asked again by "Try again". A reading waits for a run in course and ends
when its project is closed. Nothing is said from a result in words while the drawing is not the one it came from.

## 6. The analyses in the dialog

| Analysis | Fields | Filled with | More |
| --- | --- | --- | --- |
| Operating point | none | | temperature (for all) |
| DC sweep | source, from, to, step | as today | |
| AC | from, to, points in a decade | as today | |
| Transient | stop | two periods of the slowest source | largest step, start of recording, what is recorded |
| Noise | output, input source, from, to | the voltage probe, the source with an AC magnitude, 10 Hz to 100 MHz | points in a decade |
| S parameters | from, to | the ports of the sheet, listed | points in a decade |
| Poles and zeros; transfer function | input source, output | as in noise | |
| Sensitivity | output; ticked params | the probe; the first common param of each part | |
| Periodic steady state | period | the longest period of the sources; a fault when the others are no whole fraction of it | settling time, largest step |

The largest step left empty follows the fastest period, time constant and line delay (a line too fast for the run is refused,
saying to set a step, shorten the run or give the line a longer delay). While an edge of a source or of a logic output
lasts, no step moves it by more than a two-hundredth of its whole swing, by `bound_step` (`catalog/library/edge_step.msl`, `converters.msl`), and no
finer than a millionth of the run (`finest_edge_step`): a shorter edge is too thin to be seen.

A field's kind (source, net, params, number with a unit) and default rule are data in `catalog/analyses.json`; the form, the order
to Piperine and the default plots read it. No analysis is named in the generator or the canvas.

## 7. Parts

**Carried modules.** Volterine carries MSL files in `catalog/library/` (`magnetic.msl`, `logic.msl`, `port.msl`). The catalog reflects
them as it does `std::spice`; the generator writes the files a design uses to `src/` and `mod logic;` at the head of
`lib.msl`. A part stays one instance.

**Transformer.** `std::spice` couples two inductors by a third instance that takes their `link` nodes. The request was one part that
expands into several instances by a general rule. A carried module does the same with no new rule in the generator, and a fault
inside it already names `T1`:

```rust
pub module Transformer(p1: Electrical, n1: Electrical, p2: Electrical, n2: Electrical) {
    l1: f64 = 10m where l1 > 0.0;
    ratio: f64 = 10.0 where ratio > 0.0;
    k: f64 = 0.999 where k.abs() <= 1.0;
    r1: f64 = 10m where r1 > 0.0;
    r2: f64 = 10m where r2 > 0.0;
    signal a: Electrical;
    signal b: Electrical;
    let primary_loss = Resistor(p1, a) { r: r1 };
    let secondary_loss = Resistor(p2, b) { r: r2 };
    let primary = Inductor(a, n1) { l: l1 };
    let secondary = Inductor(b, n2) { l: l1 / (ratio * ratio) };
    let coupling = MutualInductor(primary.link, secondary.link) { k: k };
}
```

Run: 1 V at 10 kHz, 10 to 1, 100 Ω gives 0.09989 V. The winding resistances are never 0, so that a source straight on the primary
has an operating point.

**Port.** One terminal to ground, a number, `z0`, and the params of a voltage source. It opens when the run sets the session
parameter `port_measurement`, which the app does for S parameters, so the source text is the same for every analysis:

```rust
analog<W> for Port<W> {
    if simparam("port_measurement").is_none() {
        i(p, inner) +> v(p, inner) / z0;
    }
}
```

Run on 50 Ω in series between two ports with 1 nF at the second: `S11` 0.3333, `S21` 0.6667 at 1 kHz, as the formula says; in AC the
same drawing gives the loaded divider, 0.6667 V of 2 V.

**Logic.** *Withdrawn by the user, 2026-12-28: logic parts have digital terminals, and a converter stands where logic meets
a circuit (`typed-wires-and-library`, design sections 2, 4 and 6). The text below is kept as the record of what was tried;
`LogicInput` and `LogicOutput` live on as the converters Logic input and Logic output.*

First set: inverter, Schmitt inverter, buffer, tri-state buffer; AND, NAND, OR, NOR with 2 to 4 inputs; XOR, XNOR with 2;
D flip-flop with reset, JK flip-flop, SR latch, D latch; 4-bit counter and shift register; multiplexers 2 to 1 and 4 to 1; decoder
2 to 4; full adder; comparator. A clock is the pulse source, already there. Gates have the IEEE shapes, the rest a box with named
pins and a triangle at a clock. Supply is a param (`supply`, 5 V), as the user accepted: no pins, no wires to it; the current from the
supply is then not in the drawing.

An array port is written from its pins in order and the module's `N` is their count (`AndGate::<2>([clk, en], gated)`), a rule for
any part.

```rust
/// Reads a terminal as a level: it turns high above `threshold` of the supply and low below it, `hysteresis` apart.
pub module LogicInput(a: Electrical, out level: Bit = false) {
    supply: f64 = 5.0;
    threshold: f64 = 0.5;
    hysteresis: f64 = 0.1;
    rin: f64 = 1G;
    signal over: Tracked;
    signal under: Tracked;
    let rises = above(over);
    let falls = above(under);
}

analog for LogicInput {
    potential(over) +> v(a) - (threshold + hysteresis / 2.0) * supply;
    potential(under) +> (threshold - hysteresis / 2.0) * supply - v(a);
    i(a) +> v(a) / rin;
}

digital for LogicInput {
    on rises || falls {
        level <- rises;
    }
}

/// Drives a terminal to 0 or to the supply through `rout`, `delay` after its level changes, over `edge`.
pub module LogicOutput(in level: Bit, y: Electrical) {
    supply: f64 = 5.0;
    rout: f64 = 50.0;
    delay: f64 = 10n;
    edge: f64 = 2n;
}

analog for LogicOutput {
    let high = transition(if level { 1.0 } else { 0.0 }, delay, edge, edge);
    i(y) +> (v(y) - high * supply) / rout;
}

/// AND gate: high while every input is high.
pub module AndGate<const N: usize>(a: [Electrical; N], y: Electrical) {
    // supply, threshold, hysteresis, rin, rout, delay and edge, each with its `where`
    signal levels: [Bit; N];
    signal upto: [Bit; N + 1];
    upto[0] = true;
    for k in 0..N {
        upto[k + 1] = upto[k] && levels[k];
        let input = LogicInput(a[k], levels[k]) { supply: supply, threshold: threshold, hysteresis: hysteresis, rin: rin };
    }
    let output = LogicOutput(upto[N], y) { supply: supply, rout: rout, delay: delay, edge: edge };
}

/// D flip-flop: `q` takes `d` at each rise of `clk`; a high `reset` clears it at once.
pub module DFlipFlop(d: Electrical, clk: Electrical, reset: Electrical, q: Electrical, q_bar: Electrical) {
    // the same params; three LogicInput, two LogicOutput
    signal state: Bit = false;
    signal inverse: Bit;
    inverse = !state;
}

digital for DFlipFlop {
    on reset_level.changed() || clk_level.rise() {
        if reset_level {
            state <- false;
        } else if clk_level.rise() {
            state <- d_level;
        }
    }
}
```

Checked and run: a clock through the AND gate into the flip-flop wired to divide by two, its `q` through 10 kΩ into an NPN transistor
with a 1 kΩ load. The gate answers 11 ns after the clock, `q` changes 11 ns later and turns at every second edge, the collector
goes between 5 V and 0.069 V, and a reset in the middle of a cycle clears `q`. A counter of 3 bits, in an earlier form with supply
pins, counted 0 to 7 and again. Operating point, AC and noise of such a circuit also run.

## 8. Code

| New | Where | Owner of |
| --- | --- | --- |
| `ColumnWriter`, `ResultStore`, `Pyramid`, `Window` | `crates/core/src/results/` | the files of a result and what is read of them |
| `Expression`, `Measurement`, `Unit` | `crates/core/src/expression/` | text to column or number |
| `PlotsFile` | `crates/core/src/plots_file.rs` | `plots.json` |
| `Library` | `crates/core/src/library.rs` | the carried MSL |
| `Raster`, `Stroke`, `Frame`, `Scene`, painters | `ui/src/plot/` | drawing, no React |
| `Board`, `Cursors`, `Placement` | `ui/src/model/` | arrangement, readouts, values on the sheet |

`Application::call` stays for JSON. One more entry, `Application::bytes(name, arguments)`, carries windows; both shells pass it on
and hold no rule. `RunReport` and `uplot` go. `design.json` goes to version 2, which reads version 1: `run` holds a list of ticked
analyses with their settings.

## 9. Tests

- Core: a peak of one sample in 10 million at every zoom; a window against the plain computation on random data; every function of
  section 4 against a formula, on uneven steps; every error by its text and place; the results of each analysis against a formula
  (the numbers of sections 1 and 7).
- Parts: each carried module checked, and run against its truth table or sequence.
- `ui/src/plot` with `vitest`: the scene of each kind, ticks, zoom and pan, the Smith transform, SVG text; no pixels compared.
- Browser: probe to curve, Ctrl+click, board kept over a reopen, stale and undone, export.
- Speed: one program that makes 10 million points and prints the numbers of AR-41 to AR-45, in Chrome and in the native window; run
  at the end, not in the gate, because it depends on the machine.

## 10. Order of delivery

Each step is merged on its own and leaves the app better than before.

| | Piece | Size | What the user can do after it |
| --- | --- | --- | --- |
| 1 | The path of a result, the area under the sheet, curves, zoom, cursors, Bode, table | large | Today's four analyses, fast, with cursors, beside the drawing |
| 2 | Operating point on the sheet and in Properties | medium | Read a bias point off the drawing |
| 3 | Transformer and port (the logic parts went to `typed-wires-and-library`, 2026-12-28) | small | Draw supplies; measure S parameters |
| 4 | Noise, S parameters, poles and zeros, transfer, sensitivity, periodic; Smith and polar | medium | Every analysis of the request |
| 5 | Expressions, measurements, export to CSV, PNG and SVG | medium | Measure and take results out |
| 6 | The board of many plots, `plots.json`; histogram, scatter, families | medium | Six plots that come back; ground for Monte Carlo |

Pieces 2 and 3 do not need piece 1. Pieces 4 to 6 stay as they are and run as a lane beside `typed-wires-and-library`, whose
design, section 9, gives the joint order and what types change in each.

## 11. Questions, all decided as recommended (user, 2026-12-28)

1. **Results under the sheet, or in a window of their own?** Recommended: under the sheet, with one key for the whole window.
   Example: change R1, Ctrl+Enter, and the curve moves while you look at the resistor.
2. **How is a curve picked from the drawing?** Recommended: put a probe, as today, and its curve shows at once without a new run;
   Ctrl+click on a net to look at it without leaving a probe. Example: Ctrl+click on `vout` puts it in the plot, again takes it out. The
   other way: while results show, a plain click plots instead of selecting.
3. *(No longer applies since 2026-12-28: a logic part has no supply; the levels are params of the converters.)*
   **Supply of the logic parts: a param or pins?** Recommended: a param of 5 V, as accepted. Example: an AND gate has three terminals
   and no wire to VCC. Lost: the current it takes from the supply, and a supply that falls during a run.
4. **What does a run record?** Recommended: every net up to 32 nets, else the probes. Example: 20 nets and 10 million points are
   1.7 GB on disk until the next run; with probes alone, 80 MB each.
5. **Periodic steady state now, with its limits?** Recommended: yes, with the warning, and the repair asked of Piperine. Example: a
   MOSFET stage works; an amplifier with a bipolar transistor is refused by name until the repair.
