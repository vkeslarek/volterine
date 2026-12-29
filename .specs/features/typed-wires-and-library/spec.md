# Typed Wires and Library Specification

**Status**: approved by the user, 2026-12-28, with the five recommendations of design.md section 12.

**Replaces**: the logic parts with electrical terminals of `analyses-and-results` (its behaviours AR-37 to AR-40 for the logic
group, and the logic part of its design, section 7). The transformer and the port stay there.

## Problem Statement

Every wire of Volterine is electrical. A person cannot draw a circuit that is only logic, or a control loop of boxes, and a
logic gate had to carry a supply, a threshold and an output resistance as params to exist at all. The palette has 46 parts, all
of SPICE. The user asks for wires with a type, converters between the types, and a very complete library in the manner of
Simulink and Simscape.

## Goals

- [ ] A sheet of logic alone, a sheet of control boxes alone and a mixed sheet are drawn, checked and run, and the type of
      every wire is seen without a click, also by a person who does not see colours.
- [ ] A wrong join is never drawn silently and never refused without a way out: the converter is offered where the wire ends.
- [ ] The library of design.md section 6 (154 new parts in 12 groups, 203 with those of today) is in the palette, each part
      found in at most two steps.
- [ ] A new type or a new part is data: no part, no type and no group is named in the canvas, the netlist or the generator.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Subcircuits, variables on the sheet, sources and boxes by a typed equation | The next feature (user, 2026-12-27) |
| RF, microstrip, Verilog, a library of real parts by number | Not to be added (user, 2026-12-27) |
| Signals that carry a vector (Simulink's Mux), fixed-point number types, frames | Not asked; a digital bus covers the circuit cases |
| Mechanical, hydraulic and magnetic types | The editor takes them as data later (TW-45); no part of them now |
| Scope and display blocks, "to workspace" | Probes and the results area do this |
| A timing view of 10 million changes held to the speed figures of AR-41 to AR-45 | Stated as a figure of its own (TW-32) |

## Assumptions

| Decision | Chosen | Rationale |
| --- | --- | --- |
| The types | electrical, digital (with a width), signal; later shared and thermal by data alone | design.md section 2: each was written and run in Piperine |
| Where a type is kept | Nowhere in `design.json`: the type of a net is worked out from its terminals | Old projects open unchanged; a wire can never disagree with its ends |
| Signal and electrical | Join freely, as Piperine joins them: an output is an ideal source, an input reads and loads nothing | Tried; no sensor is needed to read a voltage into a box |
| Digital and anything else | Joined only through a converter, which is a part on the sheet | Piperine refuses it (`E0250`) and inserts none; a hidden converter would hide its threshold |
| Levels of logic | In volts on each converter (0 V, 5 V, threshold 2.5 V), not a fraction of a supply | A digital part has no supply any more |

## Behaviours

### P1: Types on the sheet

1. Every terminal SHALL have a type, read from the module of its part by Piperine's reflection; every part of today's palette
   is electrical (TW-01)
2. A net SHALL have the type its terminals give it by the rule of design.md section 3, worked out again at each change and
   never stored; a wire SHALL never be asked for its type (TW-02)
3. A wire SHALL be drawn in the colour and line of its net's type, and a terminal in the shape of its own type: a circle for
   electrical, a square for digital, a triangle that points the way the value goes for signal; filled where joined and an
   open ring where not, as today. A digital net wider than one bit SHALL be drawn thicker with its width written once on it
   (TW-03)
4. The colour of every type SHALL have a contrast of at least 4.5 to 1 against the sheet, in light and in dark, and no type
   SHALL be told from another by colour alone (TW-04)
5. A wire that belongs to no terminal SHALL be drawn muted and dashed and SHALL take a type when an end reaches a terminal
   (TW-05)
6. WHILE a wire is drawn, every terminal and wire it may join SHALL light up, those that need a converter SHALL show the
   converter's mark, and those it cannot join SHALL dim (TW-06)
7. WHEN a wire is ended on a terminal or wire that its type cannot join THEN the converter of design.md section 4 for that
   pair SHALL be shown as a ghost at the end, with its name in the hint line; Enter or a click SHALL place it and join both
   sides, Tab SHALL go to the next converter of the pair, Escape SHALL leave the wire in hand. One Undo SHALL take back the
   converter and the wire. IF the pair has no converter THEN the end SHALL be refused with the reason in the hint line (TW-07)
8. IF a digital or signal net has no output on it THEN the net SHALL be flagged "nothing drives this net" before a run, with
   the offer to place a constant; IF it has two outputs THEN both SHALL be flagged and named. An input left open SHALL be a
   fault; an output left open SHALL not (TW-08)
9. IF two digital terminals of different widths are joined THEN the join SHALL be refused as in TW-07, the splitter or joiner
   being the converter offered (TW-09)
10. A label SHALL name a net of any type and be drawn in its colour; IF two nets of different types carry one name THEN both
    labels SHALL be flagged with both types. Ground and supply symbols SHALL be electrical (TW-10)
11. A probe SHALL be placed on a net of any type and show the letter and unit its type gives; a current probe on a terminal
    that has no current SHALL be refused with the reason (TW-11)
12. Moving, turning, sliding a segment, junctions and deleting SHALL behave for every type as they do today; no drag SHALL
    change the type of a net (TW-12)
13. WHEN a project written before this feature is opened THEN it SHALL open, look and generate the same source as before
    (TW-13)
14. The generated source SHALL declare each net by its type and SHALL carry into `src/` only the library files it uses, so
    that `piperine check` and `piperine run` work in the folder without Volterine (TW-14)
15. A fault of Piperine about a join or a drive (`E0220`, `E0242`, `E0250`, `E0251`) SHALL be shown on the net or terminal at
    fault, in plain words (TW-15)

### P1: Results of digital and signal nets

16. A digital net or probe SHALL be drawn in a logic track: one bit as a line at two heights, a bus as a band with its value
    written in it, in hexadecimal by default and in decimal, signed decimal or binary by choice (TW-16)
17. Logic tracks SHALL share the time axis, the zoom and the cursors A and B of the analog curves of the same run; the
    readout SHALL give each track's value at A and B (TW-17)
18. Every change SHALL be represented: a pulse of one tick SHALL be visible at every zoom, and several changes at one time
    SHALL be drawn as one mark and listed in the readout (TW-18)
19. A cursor dragged near an edge of a track SHALL snap to it; period, frequency, duty, count of edges and the time between
    edges of two tracks SHALL be measurements (TW-19)
20. WHEN an operating point has been run THEN a digital net SHALL show its level or code on the sheet, and a signal net its
    value, by the switch of AR-22 (TW-20)
21. A signal net SHALL be a curve like a voltage, on an axis without a unit (TW-21)
22. Every change of a recorded digital net SHALL be kept with its time, whatever the steps of the analog solver (TW-22)

### P1: Converters

23. The palette SHALL have the converters of design.md section 4: logic input, logic output, comparator, level shifter, ADC
    and DAC of N bits, sample and hold, PWM, oscillator set by a signal, bus splitter and joiner, and the sensors and sources
    between signal and electrical (TW-23)
24. A converter placed by TW-07 SHALL be an ordinary part: selected, moved, set and deleted like any other, its params those
    of the palette's (TW-24)

### P1: The library

25. The palette SHALL have the parts of design.md section 6, each with the terminals, params and starting values written
    there (TW-25)
26. Every param SHALL have a title in descriptive words with its unit, the simulator's name small beside it, as today (TW-26)
27. A part whose number of inputs or bits can vary SHALL take it as a param and redraw its terminals; terminals that hold a
    wire SHALL not be removed without a word (TW-27)
28. A param that is a table (lookup points, truth table, state machine, ROM) SHALL be edited as a grid in Properties, pasted
    from a spreadsheet, or read from a file copied into the project (TW-28)
29. What each part does SHALL be held by a test that runs it in Piperine against its table, sequence or formula (TW-29)
30. A part that an analysis cannot treat SHALL be named in the run dialog before the run (TW-30)

### P1: The palette

31. The palette SHALL show the groups of design.md section 7 under their type, each type with its colour and terminal shape
    (TW-31)
32. Search SHALL find a part by its title, its other names, a param's title and the simulator's name, in every group at once
    (TW-33)
33. A part SHALL be made a favourite by a star; favourites and the eight parts last placed SHALL be at the top (TW-34)
34. WHILE a wire is drawn, the palette SHALL show only the parts that have a terminal the wire can join, and a part chosen
    there SHALL be placed with that terminal on the wire's end (TW-35)

### P2: More types

35. A shared digital type (several outputs, the strongest wins, none gives high impedance) and a thermal type SHALL be added
    by data and library files. Where one needs a mechanism that was not there, the change SHALL be a general rule read
    from data, which names no type and no part (TW-45)

### Speed

36. A logic plot of 16 tracks with one million changes each SHALL zoom and pan with a frame time under 33 ms at the 95th
    percentile, in the native window (TW-32)

### Edge cases

37. IF a param that sets a number of terminals would remove one that holds a wire THEN the change SHALL be refused, naming
    the terminal (TW-40)
38. IF a table file of a part is missing or does not parse THEN the part SHALL be flagged with the file and the line, and the
    project SHALL open (TW-41)
39. IF a library file a project needs is of a newer Volterine THEN the part SHALL be flagged by name and the rest of the
    sheet SHALL work (TW-42)
40. IF the ghost converter of TW-07 would lie over a part or a wire THEN it SHALL be placed at the nearest free place along
    the wire, and the wire SHALL be routed to it (TW-43)

## Sources

- The user, 2026-12-28: "I want two changes in the spec [...]. One is that each wire has types so that we can make circuits
  purely analog or purely digital, with ADC and DAC components for interchange, and the digital wire should have a slightly
  different colour (a dark blue, perhaps?). I would like inspiration from MATLAB to create new components and boxes [...].
  I would like a very complete library." (translated)
- The user's taste, 2026-12-27 and 2026-12-28: a wire is not an element; nothing disconnects by a drag; params by descriptive
  names; what the app knows is shown on the sheet before a run.
