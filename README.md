<div align="center">

<img src="assets/icon.svg" alt="" width="96"/>

# Volterine

### Draw a circuit. Run it. Read the curves. Keep the code.

[![checks](https://github.com/vkeslarek/volterine/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/vkeslarek/volterine/actions/workflows/ci.yml?query=branch%3Amain)

**Volterine** is a mixed-signal circuit simulator you draw in.<br/>
You place the parts and wire them, run the analyses, probe any point and read the curves.<br/>
[Piperine](https://github.com/vkeslarek/piperine) does the solving, and the circuit stays on disk as source code that it runs without Volterine.

</div>

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/editor-dark.png">
  <img src="assets/editor-light.png" alt="The Volterine window: the palette of parts at the left, a mains transformer with a rectifier, a capacitor and a load drawn on the sheet, the properties of the transformer at the right, and under the sheet the plot of the secondary voltage and of the output over 100 ms" width="900">
</picture>
</p>

The picture is the whole window. On the sheet: 230 V mains (a 325 V, 50 Hz sine), a 20:1 transformer, a diode, 1000 µF
and a 220 Ω load. The two blue circles are probes; their curves are in the plot under the sheet, from a 100 ms transient.
The output settles between 14.49 V and 15.77 V: the numbers are read [further down](#a-mains-supply-and-its-ripple).

> [!NOTE]
> Volterine is young. There is no release to download: you build it from source, on Linux. It runs ten analyses and its
> parts are the analog parts of SPICE and a library of logic and conversion, 54 signal blocks, ideal switches, power electronics and motors. What it does not do yet is listed under [Status](#status-and-what-comes-next).
> Every picture and number on this page comes from the program as it is on `main`.

**Contents:** [Four circuits](#four-circuits) ·
[What you can do](#what-you-can-do) ·
[Plain files](#a-project-is-plain-files) ·
[Build and start](#build-and-start) ·
[Status](#status-and-what-comes-next)

## Four circuits

Each was drawn with the pointer on an empty sheet, and each number below was read in the program.

### A low-pass filter and its Bode plot

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/low-pass-sheet-dark.png">
  <img src="assets/low-pass-sheet-light.png" alt="An AC source of 1 V, a 1 kΩ resistor and a 100 nF capacitor to ground, with a probe named vout between them" width="400">
</picture>
</p>

**Asked:** an AC analysis from 10 Hz to 1 MHz, 100 points per decade.

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/low-pass-bode-dark.png">
  <img src="assets/low-pass-bode-light.png" alt="Magnitude in decibels over phase in degrees, on a logarithmic frequency axis, with cursor A at 1.592 kHz and cursor B at 15.92 kHz and their readings in a column at the right" width="900">
</picture>
</p>

**Answered:** magnitude and phase, one over the other. The corner of 1 kΩ and 100 nF is 1/(2πRC) = 1.592 kHz. Cursor A
stands there and reads −3.01 dB and −45.00°. Cursor B, a decade higher, reads −20.04 dB and −84.29°. `A` and `B` on the
keyboard put a cursor under the pointer; the column at the right also gives the distance between the two.

### A mains supply and its ripple

The circuit of the first picture: transformer, diode, capacitor, load.

**Asked:** a transient of 100 ms.

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/supply-plot-dark.png">
  <img src="assets/supply-plot-light.png" alt="The secondary voltage as a sine of about 16 V and the output as a sawtooth near 15 V, with cursor A on a crest of the output at 65 ms and cursor B on the next trough at 83.7 ms" width="900">
</picture>
</p>

**Answered:** the output's crest is 15.77 V (cursor A, at 65 ms) and its trough 14.49 V (cursor B, at 83.7 ms): a ripple
of 1.281 V. A hand estimate agrees: the capacitor feeds 220 Ω alone for those 18.7 ms, and
15.77 V · (1 − e<sup>−18.7 ms / 220 ms</sup>) is 1.285 V. The plot here takes the whole window (`F4`); `Esc` gives the
sheet back.

### A transistor stage and its transfer curve

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/nmos-stage-sheet-dark.png">
  <img src="assets/nmos-stage-sheet-light.png" alt="An NMOS transistor with its source grounded, a 10 kΩ resistor from its drain to a 5 V supply, a source named Vin on its gate and a probe named vout on its drain" width="420">
</picture>
</p>

**Asked:** a DC sweep of `Vin` from 0 V to 3 V in steps of 10 mV.

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/nmos-stage-sweep-dark.png">
  <img src="assets/nmos-stage-sweep-light.png" alt="The output voltage against the input voltage: flat at 5 V up to 0.7 V, then falling steeply, then flat near 0.2 V; a cursor at 1.374 V reads 2.501 V" width="900">
</picture>
</p>

**Answered:** the output stays at 5 V until the input reaches the threshold of 0.7 V, then falls. The square law of the
model (level 1, kp = 110 µA/V², W/L = 10) puts the output at half the supply for an input of 1.374 V; the cursor there
reads 2.501 V. The same result as a table, one row for each step:

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/nmos-stage-table-dark.png">
  <img src="assets/nmos-stage-table-light.png" alt="A table with the columns Vin.dc and vout, from 1.32 V and 2.886 V to 1.39 V and 2.381 V" width="900">
</picture>
</p>

Rows are selected with the mouse and copied with `Ctrl`+`C`, tab-separated, for a spreadsheet:

```text
Vin.dc (V)	vout (V)
1.32	2.885799971041999
1.33	2.8170499717295003
1.34	2.747199972427999
```

**Asked:** an operating point with `Vin` at 1 V. **Answered,** on the drawing: 4.5 V on the drain and 49.5 µA through
the transistor; in its properties: saturation, with a transconductance of 330 µS.

The model of the transistor is a choice in its properties. With BSIM4 in place of level 1, the same sheet ran with no
other change. The first run of a large model compiles it and took 40 seconds here; later runs come from a cache.

### A clock divided by two, then smoothed

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/divided-sheet-dark.png">
  <img src="assets/divided-sheet-light.png" alt="A 1 kHz clock into a D flip-flop whose inverted output goes back to its data input, a logic constant on its reset, then a logic output of 0 to 5 V into a 1 kΩ resistor and a 1 µF capacitor to ground; a probe named q on the logic wire and one named vout on the capacitor" width="700">
</picture>
</p>

The thick wires with square terminals are logic; the thin ones are the circuit. A logic output turns a level into a
voltage, and a logic input does the reverse.

**Asked:** a transient of 10 ms.

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/divided-plot-dark.png">
  <img src="assets/divided-plot-light.png" alt="The level q as a square wave of 500 Hz and the voltage vout charging and discharging between about 1.4 V and 3.6 V, with cursor A at 8 ms and cursor B at 9 ms" width="900">
</picture>
</p>

**Answered:** `q` changes at each rise of the clock, so it is a square wave of 500 Hz, and the capacitor swings between
1.391 V (cursor A) and 3.608 V (cursor B). By hand: the resistor and the 50 Ω of the logic output give a time constant of
1.05 ms, and with 1 ms at each level the swing is 5 V / (1 + e<sup>−1/1.05</sup>) = 3.608 V and 5 V less that, 1.392 V.

## What you can do

- **Draw.** Click a part in the palette and click the sheet, or drag it there. `R` turns it and `X` or `Y` flips it,
  before or after it is placed. Click a terminal to start a wire. A part that is moved or turned keeps its wires. Undo,
  redo, copy, paste and duplicate work as elsewhere.
- **Choose from 206 parts:** resistors, capacitors, inductors, two transformers (one centre-tapped), voltage and current
  sources (DC, AC, pulse, sine), diodes (Zener, Schottky, LED, varactor), bipolar transistors, MOSFETs, JFETs, MESFETs,
  an ideal operational amplifier, controlled sources, switches and transmission lines; switches set by hand, by logic, by time or by a signal,
  ideal diodes, half, full and three-phase bridges with a gate driver and a three-phase PWM, a three-phase source, and DC, synchronous and induction motors; clocks and other sources of levels, gates of 2 to 8 inputs,
  flip-flops and latches, counters, registers, multiplexers, decoders, adders and comparators over buses of up to 32 bits,
  splitters and joiners, delays, and a logic input and output between logic and the circuit; comparators, ADCs and DACs of up to 32 bits, sample and hold, PWM, sensors and meters; signal sources, maths,
  continuous blocks (integrator, transfer function, PID, delay), discontinuities and sampled blocks; lookup tables of one
  and two inputs, a nonlinear resistor, a signal from a table of times, state space, ROM, truth table and state machine. A transistor's model is chosen from the device models of SPICE, from level 1 to BSIM4, HiSIM and SOI.
- **Fill in a table.** Parts that are tables have a grid in Properties: paste cells from a spreadsheet, add and drop
  rows, and see the curve or the diagram of the states as you go. A fault is marked at its cell. A table can also come
  from a file, read with the units of its header and copied into the project, so that the project opens elsewhere.
- **Find a part.** The groups stand under the colour and shape of the kind of wire they work with. The search reads
  names, other names (`flip-flop`, `not gate`), SPICE letters, parameter titles and the simulator's own names (`vth0`),
  and `Enter` takes the first. Star the parts you use; they and the last placed stay at the top.
- **Draw block diagrams.** A signal is a third kind of wire, with triangle terminals: one output drives it and any
  number of inputs read it. The signs of a sum are buttons. A loop with no delay is solved with the circuit, and one
  with no answer, like a division by zero, fails with the name of the part.
- **Mix logic and analog on one sheet.** A wire is electrical, signal or digital and takes its type from the terminal it starts
  at; each has its own line and terminal shape, so it is read without colour. End a wire of one on the other and the
  converter between them is offered where the wire ends, with buttons to place it or go back. While a wire is in hand the
  terminals it can join are lit, and a part taken from the palette lands on its end. A digital net that nothing drives is flagged while
  you draw, with the offer of a constant. A bus is drawn thicker with its width on it; where two widths meet, a splitter,
  joiner or bit select set to fit is offered.
- **Share a wire.** Tri-state outputs, pull-ups, pull-downs and a keeper meet on one wire of 1 to 26 bits, drawn as two lines.
  Each bit holds 0, 1, Z (nothing drives it) or X (its drives disagree), a bus reads as its number or bit by bit
  (`ZZ01`), and the result says when a wire was Z or X.
- **See how hot a part gets.** A thermal wire holds a temperature in °C: thermal resistance and mass, heat sink, ambient,
  a heating resistor, a thermal switch and a power MOSFET with its junction and case. A junction above its highest
  temperature is told in the notes, and heat that runs away stops the run in those words.
- **Set values with their units.** Each parameter has a title and a unit (`Capacitance (F)`, `Threshold voltage (V)`);
  values take SI suffixes (`100n`, `10k`). The common parameters come first, and the rest of a model's unfold below.
- **Name things.** A label names a net, and the name is the net's name in the code. Ground and the supply symbols
  (VCC, VDD, VEE, VSS) are always at hand above the properties.
- **Probe.** A probe on a wire measures a voltage, on a terminal a current. Or hold `Ctrl` and click a net after a run
  to see its curve without a probe.
- **Run** an operating point, a DC sweep, AC, a transient, noise, S parameters, poles and zeros, a transfer function,
  sensitivity or a periodic steady state. `F5` opens the settings, filled from the drawing; several ticked analyses run
  one after another. `Ctrl`+`Enter` runs again without the settings. What stops a run is said before it starts. The
  largest step of a transient follows the periods and time constants of the sources and the delays of the lines, and can
  be set.
- **Read results** under the sheet or over the whole window: move by dragging, zoom with the wheel or a box, two cursors with their
  difference and slope, named markers, Bode for AC, a table of every row. Each analysis keeps its own tab. After you
  change the drawing, the old result stays, marked as older than the drawing, with a button to run again. Results are
  still there when you open the project again.
- **Read timing** on tracks under the analog curves: each digital signal has its own, on the same time axis, with the
  same zoom and cursors. A bus is written in hexadecimal, decimal, signed decimal or binary and opens into its bits, and a
  cursor steps from edge to edge. Period, duty and delay are measured on them as on any curve.
- **Compute and measure** on the curves. `+ Expression` draws a curve made of others (`v(out) - v(in)`,
  `v(out) * i(R1)`, `db20(v(out) / v(in))`), with the unit that follows from the arithmetic. "+ measure" in the readings
  measures a curve: RMS, mean, peak to peak, frequency, duty, rise and fall, overshoot, settling,
  delay between two curves, bandwidth, unity-gain frequency, phase and gain margin, total noise, over the whole run or
  between the cursors. A measurement the curve does not hold says why in place of a number.
- **Take results out:** `Export` saves the plot as PNG or SVG, in light colours or as shown, and the numbers as CSV, of
  the range in view or of the whole run; a table of an analysis is saved as CSV too.
- **See the operating point on the sheet:** `Values` in the top bar writes the voltages and currents beside the parts,
  and the properties of a selected part list what its model reports.
- **See what a curve does not say:** S parameters on a Smith chart or a polar plot, poles and zeros on the complex plane,
  and tables for the noise of each part, the gain and resistances of a transfer function and the sensitivity to each
  value.
- **Be told what is wrong.** A drawing with a fault is not run: the fault is named on the status line (a terminal left
  open, no ground, a name the language reserves) and marked on the sheet. `Check only` in the run dialog checks without
  running.
- **Work on several projects** in tabs, in light or dark colours.

The keys are in [docs/keys.md](docs/keys.md).

## A project is plain files

```
supply/
├── Piperine.toml          the Piperine project
├── design.json            the drawing: parts, wires, probes, run settings; readable, and friendly to git
├── src/lib.msl            the circuit in MSL, Piperine's language, written again at each save
├── src/transformer.msl    the module of a part that Piperine's library does not have, carried by Volterine
└── target/results/        the last results, kept out of git
```

This is `src/lib.msl` of the mains supply above, as Volterine wrote it:

```rust
//! Generated by Volterine from `design.json`. A change made here is lost at the next save.

mod transformer;

use std::spice::diode::Diode;
use std::spice::passive::{Capacitor, Resistor};
use std::spice::source::{VoltageSource, sine};

/// The design `supply`.
pub module Top() {
    signal n1: Electrical;
    signal n2: Electrical;
    signal n3: Electrical;
    let C1 = Capacitor(n1, gnd) { c: 1000u };
    let D1 = Diode(n2, n1);
    let R1 = Resistor(n1, gnd) { r: 220.0 };
    let T1 = crate::transformer::Transformer(n3, gnd, n2, gnd) { primary_inductance: 10.0, turns_ratio: 20.0, coupling: 0.999 };
    let V1 = VoltageSource(n3, gnd) { waveform: sine { vo: 0.0, va: 325.0, freq: 50.0 } };
}

digital for Top {
    on settle() {
        emit("probe", vout: v(n1), vsec: v(n2));
    }
}
```

The folder is an ordinary Piperine project, so you can go on from the command line with
[Piperine](https://github.com/vkeslarek/piperine) and without Volterine:

```console
$ piperine check
ok: supply (2 crates, 1 runs)
$ piperine run main --analysis transient --stop 0.1 --print-step 0.02
time         Top.n1      Top.n2        Top.n3
0.000000e0   0.000000e0  0.000000e0    -0.000000e0
2.000000e-2  1.447572e1  -5.156088e-8  5.200603e-8
4.000000e-2  1.474733e1  -1.077765e-7  1.707256e-7
6.000000e-2  1.473257e1  -1.508380e-7  -2.373304e-7
8.000000e-2  1.473955e1  -1.857928e-7  1.780951e-7
1.000000e-1  1.473924e1  -2.510070e-7  -3.980102e-13
```

(The lines that `piperine run` prints before the table, the probe's records among them, are left out here.) `Top.n1` is
the output: the same 14.7 V. The path goes one way: a drawing becomes code, and code does not become a drawing.

A flip-flop made of gates starts at rest in Volterine, which looks for that state first. A loop that has none, such as a
ring of three inverters, needs a push to start, and Volterine gives it: one gate holds its first level until its delay has
passed, and the result says which. `piperine` alone does neither: such a sheet, and also a latch with nothing pressed,
may end there with a fault that names the loop (`E0501`). The start is then a param of the gate:

```console
$ piperine run main --analysis transient --stop 20u --param U1.looped=true
```

## Build and start

You need Linux, Rust (`cargo`, `rustc`), a C compiler (`cc`) and Node 22 or newer. The desktop window also needs the
[libraries Tauri asks for](https://tauri.app/start/prerequisites/); on Debian and Ubuntu:

```sh
sudo apt install build-essential libwebkit2gtk-4.1-dev libssl-dev libxdo-dev librsvg2-dev libayatana-appindicator3-dev
```

Then:

```sh
git clone https://github.com/vkeslarek/volterine.git
cd volterine
(cd ui && npm ci && npm run build)    # the front end, which both programs embed
cargo run -p volterine                # the desktop window
cargo run -p volterine-browser        # or the same program in your browser: open the address it prints
```

The first build compiles Piperine and takes around ten minutes and a few gigabytes. Rust is also needed while the
program runs: Piperine compiles each circuit to native code, and links it with `cc` or, where there is none, with the
linker the Rust compiler carries. The first run of a circuit takes some seconds, and up to a minute with the large
transistor models; after that, runs come from a cache.

## Status and what comes next

Volterine is at the start. Today:

- There is no release and no installer, and it is built and run on Linux only.
- Ideal switches change in no time, so they have no switching losses; the transistor models do.
- AC, noise, S parameters, poles and zeros, the transfer function and sensitivity hold logic at its operating
  point.
- A periodic steady state cannot run a circuit with some transistor models (the Gummel-Poon BJT among them), with a
  lossless or lossy line, with a pulse or piecewise-linear source (use a sine, or a long transient), with logic that
  keeps a value (a D flip-flop, or gates in a closed loop) or with the oscillator set by a signal; and it finds no periodic
  state for most circuits that switch by themselves (a clock, a PWM, a bit pattern, a pulse train, the sampled blocks) or
  that drive a logic output from a level that changes; the dialog says which part.
- The operating point is read off the drawing: `Values` in the top bar writes voltages and currents on the sheet, and
  Properties lists those of a part, with its gm, output conductance, region and every value its model reports.
- No subcircuits, no symbols of your own, no library of real parts by number.
- Expressions and measurements are made when a run has ended; the plots that hold them are kept with the project.
- A design is not made from code.

Planned, in the order of the [roadmap](ROADMAP.md): polish, and a release to download.

## For developers

How the code is laid out, its rules and how to test it are in [CLAUDE.md](CLAUDE.md); the specification of each
feature is under `.specs/features/`.

```sh
cargo test --workspace                   # the core, the server and the repository's rules
cargo test --release -p volterine-core --test proofs -- --nocapture   # every model and random sheets, by name: `quick` minutes, `heavy` hours
(cd ui && npm run lint && npm test)      # the front end's rules and model
(cd ui && npm run test:browser)          # the application in an installed Chrome
```

## License

[MIT](LICENSE). The catalog's notices are in [catalog/NOTICE](catalog/NOTICE).
