# Roadmap

What Volterine will be able to do next, and in what order. What it does today is in the [README](README.md); how each piece is
specified, designed and verified is in `.specs/features/`. There are no dates: a piece reaches `main` when its tests pass and
somebody who did not write it has judged it.

| | |
| --- | --- |
| **On `main`** | you can use it now |
| **In hand** | written or being written, on a branch of its own |
| **Next** | specified, waiting its turn |
| **Later** | agreed, not yet specified |

## Analyses and results

Specified in [`analyses-and-results`](.specs/features/analyses-and-results/spec.md).

| Piece | What you can do with it | State |
| --- | --- | --- |
| Results area | Curves under the drawing with zoom, cursors, Bode and a table, for operating point, DC sweep, AC and transient | On `main` |
| Operating point on the sheet | Read the voltage of each net and the current of each part off the drawing; gm, output conductance and region of a transistor | On `main` |
| Transformer and port | Draw isolated supplies; place the ports of an S-parameter run | On `main` |
| Every analysis | Noise, S parameters, poles and zeros, transfer function, sensitivity, periodic steady state; Smith and polar plots | On `main` |
| Measure and export | Arithmetic on curves, measurements, CSV, PNG and SVG | On `main` |
| The board | Many plots in one run that come back with the project; histogram, scatter and families of curves | On `main` |

## Typed wires and the block library

Specified in [`typed-wires-and-library`](.specs/features/typed-wires-and-library/spec.md). A wire is electrical, digital or a
signal, takes its type from the terminal it starts at, and converters join the worlds. 154 new parts.

| | Piece | What you can do with it | State |
| --- | --- | --- | --- |
| 1 | Types on the sheet, with the first nine digital parts | Draw logic, and logic that drives a circuit | On `main` |
| 2 | A converter offered where two types meet; the palette by type, with search and favourites | Draw a mixed sheet without leaving the wire | On `main` |
| 3 | The logic library and buses | Counters, registers, adders, multiplexers | On `main` |
| 4 | Logic tracks under the analog curves | Read a timing diagram against a voltage | On `main` |
| 5 | The signal wire: sources, maths, integrators, transfer functions, PID, limits, discrete blocks | Close a control loop of boxes around a circuit | On `main` |
| 6 | ADC and DAC of N bits, sample and hold, PWM, sensors, meters | Build conversion chains; measure RMS, frequency and duty | On `main` |
| 7 | Tables: lookup, ROM, truth table, state machine, state space | Fill in a table, or point at a file | On `main` |
| 8 | Switches and power electronics | A half bridge with its gate driver, a motor and a controller | On `main` |
| 9 | Shared digital nets and thermal wires | Tri-state buses; how hot a part gets | On `main` |
| 10 | Polish: how it feels and how fast it is, see below | Work without reading a manual or waiting | Next |
| 11 | Releases: see below | Download it and start | Next |

### Piece 10: polish

Before anything is released, somebody who did not write the program uses all of it, as a newcomer and as a daily user, and measures
it: what one must guess, what takes too many moves, what is told in words and should be seen or grabbed, what stutters or waits on
large drawings, long results and big libraries. What is found is put in order of worth, approved, and repaired here.

### Piece 11: a program to download

It comes right after Piperine 0.5.0, on which it stands, and it is release 0.1.0. Making models compile beforehand comes to Piperine
later and is not waited for. Until then Volterine is built from source.

It closes the feature.

- **Checks on every change.** The same gate that is run by hand today (format, lint, tests, front end, browser) on each branch, and
  nothing reaches `main` without it.
- **Releases.** A version tag builds the packages and puts them on the releases page with their checksums. Linux first, in 0.1.0;
  Windows and macOS follow in 0.1.1, for Piperine already runs there.
- **Stands alone.** Unpack the zip and start: no Rust, no Node, no compiler to install. This is the hard part. Piperine turns each
  circuit into native code, so it needs a Rust compiler and a linker on the machine. The package has to carry them, which makes it
  large, or fetch them once at the first run. Models compiled ahead of time would shorten the first run. The choice is made when the
  piece is specified, after measuring size and start time, and with the licences of what is carried.
- **An entry in the menu of applications**, with the icon (`assets/icon.svg`, already on the window and the page).

## Releases

| Release | What it is |
| --- | --- |
| 0.1.0 | The first to download, for Linux, right after Piperine 0.5.0 |
| 0.1.1 | The same for Windows and macOS |
| 0.2 | The workspace: modules of your own beside the drawing |
| 0.3 | Firmware on the sheet, the live bench, documenting, daily use |
| 0.4 | Working together with KiCad |

## Release 0.2: the workspace

One window with a tab for each file, modules of your own, and code and drawing that follow each
other. Ideas only, one folder each, listed in [`workspace-improvements`](.specs/features/workspace-improvements/idea.md).

| | Piece | What you can do with it | State |
| --- | --- | --- | --- |
| 1 | Workspace tabs | Several files of a project open in one window, drawings and MSL | Later |
| 2 | Custom modules | Write a module, place it as a block, double click it to change it | Later |
| 3 | Code and drawing | Change the code and see it on the drawing, and the other way round | Later |
| 4 | Drawing as component | Place a whole drawing inside another | Later |
| 5 | Symbols | Give your module a symbol of its own | Later |
| 6 | Code help | Completion, errors while you type, go to the definition, rename | Later |

## Release 0.3: the circuit alive

Ideas only. The microcontroller comes first.

| | Piece | What you can do with it | State |
| --- | --- | --- | --- |
| 1 | [Microcontroller](.specs/features/microcontroller/idea.md) | Run your firmware together with the circuit | Later |
| 2 | [Live bench](.specs/features/live-bench/idea.md) | Turn a knob while it runs, for as long as you like | Later |
| 3 | [Documenting](.specs/features/documenting/idea.md) | Texts and a frame on the sheet, and PDF | Later |
| 4 | [Daily use](.specs/features/daily-use/idea.md) | Draw by keyboard, make room, read names that mean something | Later |

## Release 0.4: with KiCad

Room is made in the parts for footprints, and a design goes to KiCad for its board. Volterine works with KiCad and does not replace it.

## Without a release yet

- **Design by variation:** sweeps of a param, Monte Carlo, optimisation, Fourier and distortion, variables on the sheet.
- **Parts:** a real op amp, sources by equation, import of SPICE models.
- **[Interactive components](.specs/features/interactive-components/idea.md):** buttons, knobs, LEDs and screens on the sheet, alive while the circuit
  runs, and the same for the parts you write.
- **[More parts](.specs/features/more-parts/idea.md):** sources that start and stop, and the digital and mixed parts of XSPICE worth having: open
  drain outputs, RAM, a two-way pin, voltage-controlled oscillators, a magnetic core.

## Not planned now

RF and microstrip parts, Verilog-A, a board editor of its own, and a catalogue of real parts by number.
