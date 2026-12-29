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
| Operating point on the sheet | Read the voltage of each net and the current of each part off the drawing; gm, output conductance and region of a transistor | In hand |
| Transformer and port | Draw isolated supplies; place the ports of an S-parameter run | On `main` |
<<<<<<< HEAD
| Every analysis | Noise, S parameters, poles and zeros, transfer function, sensitivity, periodic steady state; Smith and polar plots | On `main` |
=======
| Every analysis | Noise, S parameters, poles and zeros, transfer function, sensitivity, periodic steady state; Smith and polar plots | Written, under review |
>>>>>>> origin/feature/new-analyses
| Measure and export | Arithmetic on curves, measurements, CSV, PNG and SVG | Next |
| The board | Many plots in one run that come back with the project; histogram, scatter and families of curves | Next |

## Typed wires and the block library

Specified in [`typed-wires-and-library`](.specs/features/typed-wires-and-library/spec.md). A wire is electrical, digital or a
signal, takes its type from the terminal it starts at, and converters join the worlds. 154 new parts.

| | Piece | What you can do with it | State |
| --- | --- | --- | --- |
| 1 | Types on the sheet, with the first nine digital parts | Draw logic, and logic that drives a circuit | On `main` |
| 2 | A converter offered where two types meet; the palette by type, with search and favourites | Draw a mixed sheet without leaving the wire | On `main` |
| 3 | The logic library and buses | Counters, registers, adders, multiplexers | In hand |
| 4 | Logic tracks under the analog curves | Read a timing diagram against a voltage | Next |
| 5 | The signal wire: sources, maths, integrators, transfer functions, PID, limits, discrete blocks | Close a control loop of boxes around a circuit | In hand |
| 6 | ADC and DAC of N bits, sample and hold, PWM, sensors, meters | Build conversion chains; measure RMS, frequency and duty | Next |
| 7 | Tables: lookup, ROM, truth table, state machine, state space | Fill in a table, or point at a file | Next |
| 8 | Switches and power electronics | A half bridge with its gate driver, a motor and a controller | Next |
| 9 | Shared digital nets and thermal wires | Tri-state buses; how hot a part gets | Next |
| 10 | Polish: how it feels and how fast it is, see below | Work without reading a manual or waiting | Next |
| 11 | Releases: see below | Download it and start | Next |

### Piece 10: polish

Before anything is released, somebody who did not write the program uses all of it, as a newcomer and as a daily user, and measures
it: what one must guess, what takes too many moves, what is told in words and should be seen or grabbed, what stutters or waits on
large drawings, long results and big libraries. What is found is put in order of worth, approved, and repaired here.

### Piece 11: a program to download

It waits for Piperine to be ready: the first release stands on a released Piperine with its faster analog solver and its libraries of
modules compiled beforehand, so that a downloaded Volterine does not make a person wait for models to compile. Until then it is built
from source.

It closes the feature.

- **Checks on every change.** The same gate that is run by hand today (format, lint, tests, front end, browser) on each branch, and
  nothing reaches `main` without it.
- **Releases.** A version tag builds the packages and puts them on the releases page with their checksums. Linux first; Windows and
  macOS depend on Piperine running there.
- **Stands alone.** Unpack the zip and start: no Rust, no Node, no compiler to install. This is the hard part. Piperine turns each
  circuit into native code, so it needs a Rust compiler and a linker on the machine. The package has to carry them, which makes it
  large, or fetch them once at the first run. Models compiled ahead of time would shorten the first run. The choice is made when the
  piece is specified, after measuring size and start time, and with the licences of what is carried.
- **An entry in the menu of applications**, with the icon (`assets/icon.svg`, already on the window and the page).

## Later

- **Variations:** sweeps of a param, Monte Carlo, optimisation, Fourier and distortion, variables on the sheet, live tuning.
- **Documentation:** texts and shapes on the sheet, printing to PDF.
- **Sources by equation**, and import of SPICE models.
- **Your own parts:** one library tied to the models, with their symbols, once Piperine can hold them.
- **Harmonic balance**, when Piperine has it.

## Not planned now

Subcircuits, RF and microstrip parts, Verilog-A, board layout, and a catalogue of real parts by number.
