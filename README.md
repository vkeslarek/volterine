<div align="center">

<img src="assets/icon.svg" alt="" width="96"/>

# Volterine

### Draw a circuit. Run it. Watch it live. Keep the code.

[![checks](https://github.com/vkeslarek/volterine/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/vkeslarek/volterine/actions/workflows/ci.yml?query=branch%3Amain)

**Volterine** is a mixed-signal circuit simulator you draw in.<br/>
You place the parts and wire them, run the analyses or let the circuit run live, and read the curves.<br/>
[Piperine](https://github.com/vkeslarek/piperine) does the solving, and the circuit stays on disk as source code that it runs without Volterine.

</div>

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/live-dark.png">
  <img src="assets/live-light.png" alt="The Volterine window while a circuit runs live: a buck converter drawn on the sheet with its loop of a sum, a gain and a PWM block, and under it a scope with the output voltage as a curve and the PWM as a lane of levels" width="900">
</picture>
</p>

A buck converter with its loop closed, running in **Live**. 12 V in, a switch and a diode, 100 µH, 220 µF and a 5 Ω
load; the output is sensed, taken from a reference, multiplied by 3 and given to a 20 kHz PWM that drives the switch.
The scope under the sheet shows what the circuit does now: the output rides between about 3.83 V and 3.88 V
(20 mV a division), and the lane under it is the PWM, on the same time.

Every picture on this page is the program itself, and every number was read in it. The circuit was drawn with the
pointer on an empty sheet.

**Contents:** [What you can do](#what-you-can-do) · [Get it](#get-it) · [Build from source](#build-from-source) ·
[Not there yet](#not-there-yet) · [Licences](#licences)

## What you can do

### Draw

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/draw-dark.png">
  <img src="assets/draw-light.png" alt="The sheet with the buck converter, the palette of parts at the left and the properties of the selected PWM block at the right: frequency 20k, sawtooth carrier, value for 100 %, dead time" width="900">
</picture>
</p>

Take a part from the palette and click the sheet; click a terminal to start a wire. `R` turns a part, `X` and `Y` flip
it, and a part that moves keeps its wires. A label names a net (`vout`, `sw`, `pwm` above). The values of the selected
part are at the right, each with its title and unit, and take SI suffixes (`100u`, `20k`).

The palette holds 207 parts in 25 groups: the analog parts of SPICE with their transistor models, ideal switches and
power electronics, motors, logic and buses, converters between the kinds of wire, signal blocks, tables and thermal
parts. A fault of the drawing (an open terminal, no ground) is named on the status line before anything runs.

### Run

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/run-dark.png">
  <img src="assets/run-light.png" alt="The run dialog: ten analyses to tick at the left, the stop time of the transient, and the choice between Precise and Fast" width="640">
</picture>
</p>

`F5` opens the run. There are ten analyses: operating point, DC sweep, AC, transient, noise, S parameters, poles and
zeros, transfer function, sensitivity and periodic steady state. `Ctrl`+`Enter` runs again without the dialog, and
`Check only` checks the circuit without running it.

### Results in tabs

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/results-dark.png">
  <img src="assets/results-light.png" alt="Under the sheet, three result tabs named Transient 4, 5 and 6 and the Live tab; the open one plots the output voltage settling near 3.85 V over 10 ms, with the PWM as a lane under it" width="900">
</picture>
</p>

Each run opens a tab under the sheet. Keep it to compare with the next run, or close it. A tab of a run made before
the drawing changed is marked. In a plot you move and zoom, set two cursors, add markers, write an expression of other
curves, measure, and export the picture or the numbers. Digital nets are lanes under the analog curves, on the same
time axis.

### Live, with a scope

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/scope-dark.png">
  <img src="assets/scope-light.png" alt="The same converter live with the gain of its loop set to 10: on the scope the output wanders between 4.7 V and 4.9 V at 100 microseconds a division, and the PWM lane shows pulses of uneven width" width="900">
</picture>
</p>

**Live** beside **Run** starts the circuit and lets it run until **Stop**. Click a wire and it becomes a channel of the
scope. The scope has what a bench scope has: time a division, volts a division for each channel, a trigger on a rising
or falling edge, **Auto-set**, **Hold** and **Single**. It keeps the last stretch of the run and lets the rest go, so
a circuit can run for as long as you like. The pace is as fast as the machine can, or a set amount of circuit time for
each second.

The picture is the buck of the top with its gain raised from 3 to 10. The loop no longer sits still: the pulses come
in uneven widths and the output wanders between about 4.7 V and 4.9 V.

### The fast mode

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/fast-dark.png">
  <img src="assets/fast-light.png" alt="A result tab marked Fast, 5 microseconds, with its note open: how many steps were taken without checking their error, what holds and what does not, and a button Run precisely" width="900">
</picture>
</p>

A transient and a live run are **Precise** or **Fast**. A fast run takes steps of a set detail and does not check the
error of most of them. Where you set none, the detail is a tenth of the shortest period set in the drawing: 5 µs for
the 20 kHz PWM here. It is less precise, and it says so: the result carries the mark `Fast · 5 µs`, and a click on the
mark lists what was not checked. For this 10 ms run it reads that 1118 of 1715 steps were taken without checking their
error, that switching instants, duty and smoothed averages hold, and that fast ringing and what dies away between two
switchings may be far off. **Run precisely** in the same note runs it again the precise way. The fast run kept 2,084
points where the precise one kept 6,719.

### Mixed circuits

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/mixed-dark.png">
  <img src="assets/mixed-light.png" alt="The buck on the sheet with black electrical wires, green signal wires and a blue digital wire, and under it one plot with the output voltage on the left axis, the duty signal on the right axis and the PWM as a lane" width="900">
</picture>
</p>

A wire is electrical, signal or digital, and takes its kind from the terminal it starts at. In the drawing above the
power stage is electrical (black), the loop is signal (green) and the PWM output is digital (blue). All of it runs as
one circuit, and one plot holds the three: `vout` in volts, the duty asked of the PWM on its own axis, and `pwm` as a
lane. Where two kinds of wire meet, the converter between them is offered at the end of the wire.

### The code beside the drawing

A project is a folder of plain files. The drawing is `design.json`; beside it Volterine writes the same circuit as
[MSL](https://github.com/vkeslarek/piperine), the language of Piperine, at each save. This is `src/lib.msl` of the buck
of this page, without its first lines:

```rust
pub module Top() {
    signal n1: VSignal;
    signal n2: VSignal;
    signal n3: VSignal;
    signal n4: VSignal;
    signal n5: Electrical;
    signal n6: Bit;
    signal pwm: Bit;
    signal sw: Electrical;
    signal vout: Electrical;
    let B1 = crate::interfaces::VoltageSensor(vout, gnd, n1) { gain: 1.0 };
    let B2 = crate::sources::Constant(n2) { value: 5.3 };
    let B3 = crate::maths::Sum::<2>([n2, n1], n3) { signs: [false, true] };
    let B4 = crate::maths::Scale(n3, n4) { gain: 3.0 };
    let C1 = Capacitor(vout, gnd) { c: 220u };
    let D1 = Diode(gnd, sw);
    let L1 = Inductor(sw, vout) { l: 100u };
    let R1 = Resistor(vout, gnd) { r: 5.0 };
    let S1 = crate::switches::LogicSwitch(n5, sw, pwm) { closed_when: crate::switches::ClosedWhen::High, on_resistance: 10m, off_resistance: 1G };
    let U1 = crate::interfaces::Pwm(n4, pwm, n6) { frequency: 20k, carrier: crate::interfaces::Carrier::Sawtooth, full: 12.0, dead_time: 0.0 };
    let V1 = VoltageSource(n5, gnd) { dc: 12.0 };
}
```

The names are those of the drawing. The text is written from the drawing and not read back: a change made in it is
lost at the next save. The folder is a Piperine project, with its `Piperine.toml` and the library files it uses under
`src/`, so the `piperine` command checks and runs it with no Volterine there.

## Get it

Volterine runs on Linux, x86-64.

1. Download `volterine-<version>-linux-x86_64.tar.xz` from the
   [releases page](https://github.com/vkeslarek/volterine/releases). `SHA256SUMS` is beside it.
2. Unpack it anywhere you can write.
3. Open `volterine` in the folder, by a double click or as `./volterine` on a terminal.

It needs WebKitGTK 4.1 and glibc 2.35 or newer, and says so if they are missing. Nothing else is installed: the package
carries the compiler that turns each circuit into native code, so the machine needs no Rust, no `cc` and no network.
That compiler is most of its size: 137 MB to download and 617 MB unpacked for 0.1.0.

The first run on a machine takes 5 to 10 seconds with a small circuit, while it and what every circuit shares are
compiled. Later runs of the same circuit come from a cache.
To remove Volterine, choose "Remove from the menu" in Settings and delete the folder; what is left is the settings, the
cache and the crash reports, in `~/.config/volterine`, `~/.cache/volterine` and `~/.local/state/volterine`.

## Build from source

You need Linux, Rust (`cargo`, `rustc`) and Node 22 or newer. The desktop window also needs the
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
linker the Rust compiler carries.

How the code is laid out, its rules and its tests are in [CLAUDE.md](CLAUDE.md); the specification of each feature is
under `.specs/features/`, and what comes next is in the [roadmap](ROADMAP.md).

## Not there yet

- **Windows and macOS.** They are the next release; today there is a package for Linux alone.
- **Values on the sheet while the circuit runs.** `Values` writes the voltages and currents of an operating point
  beside the parts. A live run shows its values on the scope only.
- **Wires coloured by what they carry** during a run.
- **Touching the circuit while Live runs.** A value changed during a live run changes the drawing, and the run goes on
  with the circuit it started with and says so. Stop and start Live to take the change.
- No subcircuits, no symbols of your own, no library of real parts by number.
- Ideal switches change in no time, so they have no switching losses; the transistor models do.
- The small-signal analyses (AC, noise, S parameters, poles and zeros, transfer function, sensitivity) hold logic at
  its operating point, and a periodic steady state refuses most circuits that switch by themselves; the dialog says
  which part.
- A drawing is not made from code.

## Licences

Volterine is under the [MIT licence](LICENSE). The descriptions of the SPICE models it shows come from Piperine's
standard library, whose models derive from ngspice: see [catalog/NOTICE](catalog/NOTICE). A package carries the Rust
compiler and the list of the libraries built into the program, with their licences, in its `licenses` folder.
