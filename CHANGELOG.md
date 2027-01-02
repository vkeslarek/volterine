# Changelog

What changes for the person using Volterine, version by version, the newest first.

## 0.1.1 — unreleased

### New

- A live run shows on the sheet the voltages of the moment (with `Values` at V) and what each meter reads, and draws
  each digital wire of one bit in the colour of its level: red high, blue low. A live run records
  every such wire for it, also where the setup records the probes alone, up to 64 of them; on a larger drawing the
  sheet says how many are followed.
- A package for macOS, Apple silicon and Intel. **It needs Apple's Command Line Tools** to build your circuits: a free
  download from Apple, installed once with `xcode-select --install`. The application is not signed with an Apple
  account; the README says how to open it. It has been tested on GitHub's Mac machines, not yet by hand on a Mac.
- A run that failed keeps the sentence of why with its result, and says it again when the project is opened: also a
  live run, which a project with no other result opens on, and one that failed before its first row, which is a result
  of its own with no rows. Where that cannot be written, the reason stays on the screen and the fault of writing is said
  beside it.

### Fixed

- The scope lets go of an old trigger: when the signal stops crossing the level, the screen follows it again and says
  "no trigger". A crossing is held for two screens, and longer, up to some ten screens, for a signal whose crossings
  come further apart. Armed for a single shot, nothing is let go.
- Auto-set with large peaks: the scale is chosen from where a signal spends its time, so a peak that does not repeat
  no longer flattens it, while one that comes back at a regular period is framed as part of the signal; the time a
  division comes from the median period; and a signal that had not settled is measured once more, unless you changed a
  scale meanwhile.
- The scope says on a line of its own what each channel has above or below the screen, on the rows it shows and all
  the run still keeps, whether auto-set or you chose the scale, and stops saying it once that is no longer so.
- The trigger line of the scope keeps its height, so a long message no longer moves the controls under it.
- A fast run watching a level no longer stops by itself after two seconds of circuit time.
- On Windows, creating a project no longer shows a red line about a missing menu entry.

### Known limits

- You cannot make components of your own yet.

## 0.1.0 — 2026-12-30

The first version of Volterine to download, for Linux and Windows on x86-64. You draw a circuit with analog, logic,
control and thermal parts on one sheet, and run it: an analysis, or live with a scope.
[Piperine](https://github.com/vkeslarek/piperine) does the solving.

### New

- A sheet with 207 parts: the devices of SPICE with their transistor models, sources, logic, ADCs, DACs and PWM,
  control blocks, switches, bridges, motors and thermal parts.
- Ten analyses: operating point, DC sweep, AC, transient, noise, S parameters, poles and zeros, transfer function,
  sensitivity and periodic steady state.
- Plots with zoom, cursors, markers, measurements and expressions, Bode, Smith and polar charts, tables, and export of
  pictures and numbers.
- The operating point written on the drawing.
- Live runs with a scope: time and units a division, trigger, auto-set, hold, single, and logic lanes.
- Projects are folders of plain files, with the circuit also written as Piperine source.
- Nothing else to install to build your circuits: the download carries its own compiler and needs no network.

### Known limits

- The oscilloscope may stop following the signal partway through a live run.
- Auto-set may choose a poor scale for a signal with large peaks.
- On Windows, a red line saying "no home folder" appears when you create a project.
- There is no download for macOS.
- You cannot make components of your own yet.
