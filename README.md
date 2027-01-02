<div align="center">

<img src="assets/icon.svg" alt="" width="96"/>

# Volterine

### A mixed-signal circuit simulator you draw in.

[![checks](https://github.com/vkeslarek/volterine/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/vkeslarek/volterine/actions/workflows/ci.yml?query=branch%3Amain)

Transistors, logic and control blocks on one sheet, in one run.<br/>
Run an analysis, or let the circuit run live and watch it on a scope.<br/>
[Piperine](https://github.com/vkeslarek/piperine) does the solving, and the circuit stays on disk as source code.

</div>

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/motor-dark.gif">
  <img src="assets/motor-light.gif" alt="The Volterine window while a circuit runs live. On the sheet a pulse train, a sum, a PID block and a PWM drive a half bridge and a DC motor, and the speed of the motor goes back to the sum. Under it a scope shows the speed following a target that steps between 100 and 300 rad/s, and the PWM as a lane of pulses that widen and narrow" width="900">
</picture>
</p>

A DC motor on a half bridge with its speed loop closed, running **live**. The loop is drawn in blocks (green), the
PWM is logic (blue), the bridge and the motor are electrical (black). The scope shows the speed following its target
while the load on the shaft changes, and the PWM under it on the same time.

Every picture on this page is the program itself.

**Contents:** [What it does](#what-it-does) · [Get it](#get-it) · [Build from source](#build-from-source) ·
[Not there yet](#not-there-yet) · [Licences](#licences)

## What it does

### Analog, logic and control in one circuit

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/converter-dark.png">
  <img src="assets/converter-light.png" alt="A sine source into a 4-bit ADC, a bus to a DAC, and an RC filter. One plot holds the input sine, the steps of the DAC and the filtered output; under them the clock as a lane and the bus as a lane of hexadecimal codes" width="900">
</picture>
</p>

A sine goes through a 4-bit ADC and DAC and is smoothed. A wire is electrical, digital, a bus, a signal or thermal,
and all of them are solved together: one plot holds the voltages, the clock and the codes on the bus.

The palette has 207 parts: the devices of SPICE, sources, logic from gates to counters and state machines, ADCs,
DACs and PWM, maths and control blocks, lookup tables, switches, bridges, motors and thermal parts.

### The transistor models of SPICE

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/inverter-dark.png">
  <img src="assets/inverter-light.png" alt="A CMOS inverter of two BSIM4 transistors, 180 nm long. A DC sweep of the input from 0 to 1.8 V plots the output falling from 1.8 V to 0 and the current through the pair peaking near 280 microamperes at the switching point" width="900">
</picture>
</p>

A CMOS inverter on BSIM4, swept in DC: the output, and the current through both transistors as it switches. A
transistor takes its model from a list: Gummel-Poon, VBIC and HICUM; MOS levels 1, 2, 3, 6 and 9, BSIM1 to BSIM4,
BSIM-SOI, HiSIM2 and HiSIM-HV, VDMOS; JFET, MESFET and HFET. Each parameter has its name, its title and its unit.

### Gain and phase

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/amplifier-dark.png">
  <img src="assets/amplifier-light.png" alt="A common-emitter amplifier with one NPN transistor, and its Bode plot from 10 Hz to 100 MHz: about 45 dB in the middle band, with the phase under it" width="900">
</picture>
</p>

A common-emitter stage and its Bode plot. In a plot you zoom, set two cursors, add markers, measure, write an
expression of other curves, and export the picture or the numbers.

### The operating point, on the drawing

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/pair-dark.png">
  <img src="assets/pair-light.png" alt="A differential pair with the voltage of each net and the current of each part written beside them, and at the right the selected transistor: its currents and voltages, a transconductance of 21.05 mS, its output conductance, and its region, active" width="760">
</picture>
</p>

The voltage of every net and the current of every part, written where they are. A transistor says its
transconductance, its output conductance and the region it works in.

### S parameters

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/filter-dark.png">
  <img src="assets/filter-light.png" alt="A fifth-order LC low-pass between two 50 ohm ports. S21 and S11 in dB with their phases from 10 MHz to 1 GHz, and S11 and S22 on a Smith chart beside them" width="900">
</picture>
</p>

A 100 MHz low-pass between two ports: transmission and reflection in dB, and the reflections on a Smith chart or a
polar plot.

### Poles, zeros and noise

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/active-dark.png">
  <img src="assets/active-light.png" alt="A Sallen-Key low-pass around an op-amp. The map of poles and zeros shows two poles in the stable half, and the table gives them at 1.023 kHz with a damping of 0.707; a second tab holds the noise of the same run" width="900">
</picture>
</p>

A Sallen-Key filter: two poles at 1.023 kHz with a damping of 0.707. The noise ran with it, and says what each part
adds at the output.

There are ten analyses: operating point, DC sweep, AC, transient, noise, S parameters, poles and zeros, transfer
function, sensitivity and periodic steady state. Tick several and they run one after another, each in its own tab.

### Power and heat

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/heat-dark.png">
  <img src="assets/heat-light.png" alt="A power MOSFET with thermal terminals switching a 2 ohm load, its case on a heat sink. Over 100 seconds the junction climbs to about 100 degrees Celsius and the case to about 85 each time the transistor is on, and the current falls from 1.9 A to 1.45 A as it heats" width="900">
</picture>
</p>

A power MOSFET on a heat sink, switched on and off. Heat is a wire like the others: the junction and the case warm
up, and the current falls as they do. Half bridges, full and three-phase bridges, gate drivers, transformers and DC,
permanent-magnet and induction motors are parts of the palette.

### Live, with a scope

**Live** starts the circuit and lets it run until **Stop**, as in the picture at the top. Click a wire and it is a
channel of the scope. The scope has time and units a division, a trigger on either edge, **Auto-set**, **Hold** and
**Single**, and logic in lanes under the curves. It runs as fast as the machine can, or at a pace you set; where a
screen would take seconds to fill, it rolls, with the newest at its right edge.

### Native code, and nothing to install

Each circuit is compiled to native code before it runs, and a circuit that ran once starts from a cache. The package
carries its own compiler: there is no toolchain to install, and it needs no network.

### The project is source code

A project is a folder of plain files. Beside the drawing, Volterine writes the same circuit in
[MSL](https://github.com/vkeslarek/piperine), the language of Piperine. This is the ADC and DAC above:

```rust
pub module Top() {
    signal clk: Bit;
    signal code: Bit<UInt<4>>;
    signal n1: Electrical;
    signal steps: Electrical;
    signal vin: Electrical;
    let C1 = Capacitor(n1, gnd) { c: 47n };
    let R1 = Resistor(steps, n1) { r: 1k };
    let U1 = crate::logic::Clock(clk) { frequency: 16k, duty: 50.0, delay: 0.0, starts: crate::logic::LogicLevel::Low };
    let U2 = crate::interfaces::Adc::<4>(vin, clk, code) { low: 0.0, high: 5.0, coding: crate::interfaces::CodeKind::Plain, delay: 1n };
    let U3 = crate::interfaces::Dac::<4>(code, steps) { low: 0.0, high: 5.0, coding: crate::interfaces::CodeKind::Plain, settling: 1u };
    let V1 = VoltageSource(vin, gnd) { waveform: sine { vo: 2.5, va: 2.0, freq: 1k } };
}
```

The folder is a Piperine project, with the library files it uses beside it: the `piperine` command checks and runs
it with no Volterine there. The text is written from the drawing and not read back.

## Get it

Volterine runs on Linux and Windows, x86-64, and from 0.1.1 on macOS 11 or newer, Apple silicon and Intel.
**On macOS it also needs Apple's Command Line Tools**, a free download from Apple, installed once.

On **Linux**:

1. Download `volterine-<version>-linux-x86_64.tar.xz` from the
   [releases page](https://github.com/vkeslarek/volterine/releases). `SHA256SUMS` is beside it.
2. Unpack it anywhere you can write.
3. Open `volterine` in the folder, by a double click or as `./volterine` on a terminal.

It needs WebKitGTK 4.1 and glibc 2.35 or newer, and says so if they are missing.

On **Windows** 10 or 11:

1. Download `volterine-<version>-windows-x86_64.zip` from the same page.
2. Extract the whole folder anywhere you can write.
3. Open `volterine.exe` in it. The program is not signed, so Windows may warn the first time: "More info", then
   "Run anyway".

It needs the Microsoft Edge WebView2 Runtime, which Windows 11 and most Windows 10 machines have.

On **macOS** 11 or newer (from 0.1.1):

1. Install Apple's Command Line Tools, which build your circuits: open Terminal and run `xcode-select --install`.
   They are free, need no account and are needed once. Without them Volterine draws and opens projects, and says
   this when you run.
2. Download `volterine-<version>-macos-arm64.tar.gz` for Apple silicon or `volterine-<version>-macos-x86_64.tar.gz`
   for Intel, and unpack it.
3. Put `Volterine.app` where you want it, then run in Terminal, with the place you chose:
   `xattr -dr com.apple.quarantine /Applications/Volterine.app`
4. Open it as any application.

Volterine is not signed with an Apple account, so without step 3 macOS refuses to open it; the step takes away the
mark macOS puts on downloads. The Mac package is built and tested on GitHub's Mac machines, and nobody has yet tried
it by hand on a Mac.

The compiler it carries is most of its size: 137 MB to download and 617 MB unpacked for 0.1.0 on Linux, 206 MB and
719 MB on Windows. The first run on a machine takes 5 to 10 seconds with a small circuit.

To remove it, delete the folder, on Linux after "Remove from the menu" in Settings, which also names the folders of
the settings, the cache and the crash reports. On Linux these are
`~/.config/volterine`, `~/.cache/volterine` and `~/.local/state/volterine`.

## Build from source

You need Linux, Rust and Node 22 or newer, and for the desktop window the
[libraries Tauri asks for](https://tauri.app/start/prerequisites/). On Debian and Ubuntu:

```sh
sudo apt install build-essential libwebkit2gtk-4.1-dev libssl-dev libxdo-dev librsvg2-dev libayatana-appindicator3-dev
```

```sh
git clone https://github.com/vkeslarek/volterine.git
cd volterine
(cd ui && npm ci && npm run build)    # the front end, which both programs embed
cargo run -p volterine                # the desktop window
cargo run -p volterine-browser        # or the same program in your browser: open the address it prints
```

The first build compiles Piperine and takes around ten minutes. Rust is also needed while the program runs, to
compile each circuit. The layout of the code and its rules are in [CLAUDE.md](CLAUDE.md), and what comes next in the
[roadmap](ROADMAP.md).

## Not there yet

- Subcircuits, symbols of your own, a library of real parts by number.
- Currents on the sheet in a live run, and analog wires coloured by their voltage: a live run shows voltages and
  meters there, and colours the digital wires of one bit.
- Touching the circuit while Live runs: a value changed then is taken at the next start.
- A live run keeps a bounded stretch of its past: two screens of the slowest time asked of the scope, by their peaks on
  a slow one.
- Ideal switches change in no time and lose nothing in switching; the transistor models do.
- The small-signal analyses hold logic at its operating point, and a periodic steady state refuses most circuits
  that switch by themselves; the run dialog says which part.
- A drawing is not made from code.

## Licences

Volterine is under the [MIT licence](LICENSE). The descriptions of the SPICE models it shows come from Piperine's
standard library, whose models derive from ngspice: see [catalog/NOTICE](catalog/NOTICE). A package carries the Rust
compiler and the list of the libraries built into the program, with their licences, in its `licenses` folder.
