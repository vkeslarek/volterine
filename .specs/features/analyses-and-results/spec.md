# Analyses and Results Specification

**Approved**: by the user, 2026-12-28, with the five recommendations of `design.md` section 11.

**Amended 2026-12-28**: the user withdrew the logic parts with electrical terminals. AR-37 is withdrawn, and AR-38 to AR-40
hold for the transformer and the port alone; wires with a type and a library of logic, signal and converter parts replace
them in `.specs/features/typed-wires-and-library/`, which is approved. Deliveries 4 to 6 stay (its design, section 9,
says what types change in them).

## Problem Statement

Volterine runs four analyses and shows one plot inside the run dialog. Piperine runs ten. A designer needs the others, a place
where results stay beside the drawing, plots that measure, and the transformer. (The logic parts went to
`typed-wires-and-library`, 2026-12-28.)

## Goals

- [ ] Every analysis of the request runs from the app without typing a node path.
- [ ] A result of 10 million points zooms without a visible wait, in the native window.
- [ ] One click on the drawing shows one curve; six plots with cursors keep their arrangement between runs and sessions.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Subcircuits; variables on the sheet; param sweeps, Monte Carlo and optimisation; Fourier and distortion; live tuning; texts and PDF | The next feature, or later (user, 2026-12-27) |
| RF and microstrip parts, Verilog-A, a library of real parts | Not to be added now (user, 2026-12-27) |
| Expressions that mix two analyses; comparison with an earlier run | Not asked |

Histogram, scatter and families of curves are drawn by this feature from data of a test; what fills them comes with the next one.

## Assumptions

| Decision | Chosen | Rationale |
| --- | --- | --- |
| Results of a closed project | Kept in `target/results/`, which `.gitignore` already leaves out | Large, and made again by one run |
| Arrangement of the plots | `plots.json` in the root of the project | It is the person's work; `design.json` stays the circuit |
| What a run records | Every net and probe up to 32 nets, above that the probes alone; the person can change it | 10 million points are 80 MB for each signal |
| How long a transient may be | 100 million steps (`max_steps`), not the simulator's 2 million; the free disk (AR-46) and Cancel are the real limits | A transient of 10 million points is a case of this feature |

## Behaviours

### P1: The results area

1. WHEN a run starts THEN the run dialog SHALL close and the results area SHALL open under the sheet with the state, clock, share and Cancel of the run; Ctrl+Enter SHALL run again with the last settings and no dialog (AR-01)
2. The divider SHALL be dragged; one button and one key SHALL give the area the whole window and give it back, and close it; the sheet SHALL stay usable while a run goes and while results show (AR-02)
3. WHEN a run of an analysis ends and the board has no plot for it THEN one SHALL be made: the probes as curves (without probes, the named nets, at most six), or a table where the analysis gives named values; else the plots there SHALL show the new data with their ranges, cursors and measurements kept (AR-03)
4. WHILE the results area is open, a probe placed on the drawing SHALL show its curve at once, without a new run, when its signal was recorded; Ctrl+click on a net, or "Plot" in Properties or in the right-click menu, SHALL add its curve to the active plot without leaving a probe, and again SHALL take it away; a terminal or a two-terminal part SHALL give its current when it was recorded; the signal list at the left of the area SHALL do the same (AR-04)
5. The person SHALL add, title, move, resize, duplicate and remove plots on a board of twelve columns, and put a curve in another plot by dragging its legend entry; these changes SHALL be undone and redone apart from the drawing (AR-05)
6. WHEN the project is saved THEN the board SHALL be written to `plots.json`, and SHALL come back when it is opened, with the last results when `target/results/` still has them (AR-06)
7. WHEN the drawing changes so that its circuit (the generated source without probes) or the settings of an analysis differ from those of a result THEN the result SHALL stay, marked "before the last change", with a button that runs again; undoing the change SHALL take the mark away (AR-07)
8. IF a curve's signal is not in the new result THEN its legend entry SHALL say so and keep its place; nothing SHALL be removed silently (AR-08). A curve holds the probe, the part's terminal or the net the person chose, by an identity that lives through a rename and a move, and its name is read from the drawing when it is shown; a deleted probe SHALL be said to be removed and come back at Undo
9. WHILE a transient runs, its plots SHALL show what has come so far, at least once a second; WHEN it is cancelled THEN what came SHALL stay, marked "stopped at <time>" (AR-09)

### P1: Plots

10. The kinds SHALL be: curves over time, a sweep or frequency; Bode; Smith chart; polar; table; histogram; scatter; and a family of curves with one colour scale and a legend of its varied value (AR-10)
11. WHEN the wheel turns over a plot THEN it SHALL zoom in x about the pointer, with Shift in y; the middle button or Ctrl and the left button SHALL pan; a drag on empty plot SHALL zoom to the box; F SHALL fit; a drag along an axis SHALL stretch that axis alone; a range SHALL also be typed (AR-11). The wheel, a drag and the controls on the axes and on the bar of the whole run SHALL stop at the data with a small margin, keep data in sight and stop where numbers no longer tell points apart; a typed range MAY go beyond the data. WHERE short peaks make an axis more than twice as tall as the rest of its curves needs, the plot SHALL say so with their values, offer to leave them out and back, and mark those cut at its edges (changed 28 December, the user's test of the plot)
12. Curve plots of one analysis SHALL share their x range and cursors unless the person unlinks one (AR-12)
13. Every sample SHALL be represented: a peak of one sample in 10 million SHALL be visible at every zoom (AR-13)
14. Units SHALL come with the signals; volts and amperes SHALL have an axis each, values SHALL be written with engineering prefixes; an axis SHALL be linear or logarithmic, and a range that holds zero or less SHALL refuse the logarithmic one with a reason (AR-14)
15. Bode SHALL show magnitude in dB above and phase below, unwrapped by default, over one frequency axis; an AC run SHALL open it by default (AR-15)
16. Smith and polar SHALL draw `S11` and the like as trajectories over frequency, and their readout SHALL give frequency, magnitude, angle and, on the Smith chart, the impedance for the port's reference; an S-parameter run SHALL open a Smith chart of the reflections and a dB plot of the transmissions by default (AR-16)
17. A table SHALL scroll through every row of a result without loading it whole, sort where the rows are named values, and copy its selection (AR-17)
18. WHEN A or B is pressed over a plot, or a cursor is dragged THEN the cursor SHALL stand on the nearest curve and follow it, and a readout SHALL show both points, `Δx`, `Δy`, `Δy/Δx` and `1/Δx`, and each other curve at A and B; M SHALL leave a named marker, kept with the plot (AR-18)
19. A curve SHALL be an expression (design.md section 4) of signals, numbers and functions; WHEN it is wrong THEN the field SHALL keep the text, underline the place and say why, and the other curves SHALL be drawn (AR-19)
20. The person SHALL add a measurement to a plot from a list with the names of the functions, or by typing it, over the whole curve or between the cursors; the value SHALL follow each run; IF it does not exist (no crossing, no −3 dB point) THEN it SHALL say why and never show a number (AR-20)
21. A plot SHALL be exported as PNG and SVG as it is seen, in light colours or as shown, and its curves as CSV, of the visible range or whole, every sample at full precision; a table as CSV (AR-21)

### P1: Operating point on the sheet

22. WHEN an operating point has been run THEN a switch in the top bar SHALL show nothing, voltages, or voltages and currents on the sheet: one voltage for each net, one current for each two-terminal part with an arrow in its direction (AR-22)
23. A value SHALL never cover a symbol, a wire or a name; one without room, and every one at a zoom under 0.6, SHALL be left out and shown on hover (AR-23)
24. WHEN a part is selected THEN Properties SHALL show its values at the operating point: the main ones by title and unit (for a transistor the currents into and the voltages between its terminals, then `gm`, output conductance and region where its model gives them; design.md section 5), the others closed under "All values" with a search (AR-24)
25. WHEN the drawing changes THEN the values SHALL be greyed until the next run, and those of nets and parts that no longer exist SHALL go (AR-25)

    An operating point takes a source with a waveform at its value at time 0, and SHALL say so with those values; WHEN every source gives nothing then it SHALL say that the circuit is at rest and name a source to change

### P1: The analyses

26. The run dialog SHALL list the analyses with a tick each; a run SHALL do the ticked ones in order, and the fault of one SHALL not stop the others (AR-26)
27. The dialog SHALL show for each only the fields of design.md section 6, filled from the circuit; the rest SHALL be under "More" (AR-27)
28. Sources, outputs and params SHALL be chosen from lists or by a click on the sheet, never typed as paths (AR-28)
29. Noise SHALL give output density, and input density when a source is chosen, the totals over the band, and the share of each noisy part as a table and as curves (AR-29)
30. S parameters SHALL be measured between the port parts of the sheet in the order of their numbers, each with its own reference impedance; IF there is none, or two have one number THEN the dialog SHALL say so and offer to place one (AR-30)
31. Poles and zeros SHALL be shown on the complex plane (scatter) and as a table with frequency and damping; IF a pole has a positive real part THEN the table SHALL call it unstable (AR-31)
32. Transfer function SHALL give gain, input and output resistance, and SHALL say that it is a DC analysis when the gain is 0 (AR-32)
33. Sensitivity SHALL give for the chosen output the derivative by each chosen param and the change for 1 % of its value, sorted by the size of the latter (AR-33)
34. Periodic steady state SHALL take its period from the sources and give one period as curves; IF it does not converge THEN the fault SHALL be shown in plain words with what can be tried, and IF the circuit holds a part known not to work with it THEN the dialog SHALL name the part before the run (AR-34)

### P1: Parts

35. The palette SHALL have a transformer of two windings and one with a centre tap, set by primary inductance, turns ratio, coupling and winding resistances (AR-35)
36. The palette SHALL have a port, numbered in the order placed, with its impedance and a source's waveform and AC magnitude; it SHALL work as a source behind that impedance in every analysis but S parameters (AR-36)
37. *Withdrawn by the user, 2026-12-28; replaced by TW-01 to TW-09, TW-23 and TW-25 of `typed-wires-and-library`.* ~~The palette SHALL have a Logic group with the parts of design.md section 7 in the IEEE shapes, their inputs and outputs ordinary terminals that join any part; supply, threshold, hysteresis, resistances and delays SHALL be params, with a caption for the supply~~ (AR-37)
38. The MSL of these parts SHALL be written into `src/` of the project, only the files used, so that `piperine check` and `piperine run` work there without Volterine (AR-38)
39. A fault inside such a part SHALL be shown on the part (AR-39)
40. The transformer and the port SHALL be held by a test that runs them in Piperine against their formulas; the truth tables and sequences of the logic parts are TW-29 of `typed-wires-and-library` since 2026-12-28 (AR-40)

### P1: Speed (on the user's laptop, native window)

41. After a run of 10 million points the first curve SHALL show within 300 ms of the last row (AR-41)
42. A zoom or pan over 10 million points SHALL keep a frame time under 33 ms at the 95th percentile with one plot of six curves, and under 50 ms with six plots of one (AR-42)
43. The memory of the app SHALL grow by at most 15 MB for each recorded signal of 10 million points, and that of the page by at most 50 MB for a board of six plots (AR-43)
44. The memory of the process that simulates SHALL not grow with the number of rows (AR-44)
45. An expression over 10 million points SHALL be evaluated in under 2 s, with progress, without stopping the interface (AR-45)

### Edge cases

46. IF a run would leave less than 2 GB free on the disk of the project THEN it SHALL stop, keep what came and say so (AR-46)
47. IF a result file is missing or damaged (of any kind, its length not the one the rows give) THEN the plot SHALL say that the result is gone, name the file and offer to run, and the project SHALL open (AR-47)
48. IF `plots.json` is not valid or newer THEN the app SHALL name the fault, open the project with an empty board and leave the file until the person saves a board (AR-48)

## Departures

- **A floating secondary may be answered** (verification of delivery 3, F1). A transformer's secondary with no path to
  ground has no voltage to ground, only across its ends. The Piperine that Volterine pins looks for an exact zero pivot, so
  rounding decides: some loads are refused, naming the part, and others are answered, where the voltage across the load is
  right and the voltage of each end to ground means nothing. The same holds for any floating loop of older parts. The cure
  is to move the pin to a Piperine that finds it from the structure (`E0503: no path to gnd`, a warning of `check` and an
  error of `run`). Volterine builds no electrical check of its own (the user's decision).
- **A negative coupling is refused.** A transformer's coupling is above 0 and at most 1. The design allowed a negative one;
  the dots say which way a winding goes, and swapping its ends turns it.

## Sources

- The user, 2026-12-27: "Noise, S parameters etc., the new analyses, I would do in the next feature. [...] As for results, it needs a good optimisation: several types of plots, cursors, zoom, arithmetic with the curves, export, Smith chart, polar, table, operating point voltages, all of it goes in the first. [...] I would leave several types of plots ready so that Monte Carlo and optimisation can be viewed, but Monte Carlo goes in the other feature. [...] Some parts must be there: the transformer, logic gates and some digital circuits." (translated)
