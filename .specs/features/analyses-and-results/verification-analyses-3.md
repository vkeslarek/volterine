# Analyses and results, delivery 4 (the other analyses, the largest step): verification 3

Verdict: **PASS**. F8 is repaired, nothing it touched gives a wrong value, and frictions 1 to 4 are gone. Five frictions are left, and
the first, the cost of a source with many points, is worth a task before a person pastes a measured waveform.

Judged: `feature/new-analyses` at f6040a8 (`git diff 9e7db81..f6040a8`), by an agent that wrote none of it, against ngspice 47 and
closed forms, through the commands of the browser shell and in headless Chrome, light and dark. 49abae0 and 9e7db81 were built
beside it to compare. Run of the tests: clippy clean, the 13 `steps` tests pass (137 s). The whole gate was not repeated, as asked.

## F8: the curves, with the largest step empty

The triangle, the NMOS (10 kohm to 5 V) and the clipper (1 kohm and a diode) are those of verification 2. "Drawn" is the largest
distance between the drawn line and ngspice, stepped at 1 us or finer.

| Circuit | Run | Rows | Drawn, was | Drawn, now |
|---|---|---|---|---|
| Triangle into the NMOS | 5 ms | 2 010 | 0.72 V | 0.016 V |
| Same | 20 ms | 8 040 | 1.98 V | 0.016 V |
| Same | 100 ms | 40 200 | 3.22 V | 0.016 V |
| Triangle into the clipper | 20 ms | 8 040 | 0.36 V | 0.4 mV |
| Points `0 -5, 1m 5, 2m -5` into the clipper | 200 ms | 515 | 0.49 V | 1.6 mV |
| Same triangle from a port | 20 ms | 8 040 | | 0.4 mV |
| Two pulse sources in series, edges of 30, 70 and 500 us, periods 170 us and 1 ms, NMOS | 10 ms | 26 015 | | 0.022 V |
| Triangle, AM and exponential in series, NMOS (against its own run at 1 us) | 20 ms | 8 040 | | 0.030 V |
| Points with a step of 100 ns, the last segment ending with the run | 10 ms | 267 | | 0.4 mV |
| Points repeated from 1 ms, delayed 0.3 ms | 60 ms | 7 987 | | 0.4 mV |
| `np` 3, delay 0.2 ms | 40 ms | 1 367 | | 0.4 mV |
| Logic output with an edge of 2 ms into a diode (against its own run at 2 us) | 100 ms | 4 287 | | 0.4 mV |

An edge that starts at 0, late, before 0, or ends with the run is stepped where it is and nowhere else. A pulse whose edges overrun its
period differs from ngspice only at the instant of the jump. A name already taken (`V1_edge1`) is stepped round.
The operating point, AC, noise, transfer function, poles and zeros and sensitivity run with the edges present and show nothing of them.
Two points at the same time are refused by name, as before.

## The loosened tolerance: not a fault

Pulse with an edge of 0.1 ns, 10 ohm, a 5 ns line, 1 kohm, 0.9 us: where the first edge at the far end crosses its middle.

| Program | Largest step | Off by |
|---|---|---|
| 49abae0 | 9 ns | 1.17 ns; the fourth reflection is lost |
| 9e7db81 | 0.5 ns | 0.02 ns |
| f6040a8 | 0.5 ns | -0.19 ns |
| ngspice, same largest step | 0.5 ns | 0.11 ns |

The step across the edge is 0.5 ns in both of ours: nothing lands on a delayed edge, and where the grid falls against it is chance. Over six delays
from 4.3 to 13.7 ns the edge is off by -0.040 to 0.035 of the delay at 9e7db81 and by -0.044 to 0.041 at f6040a8. The person sees the
same reflection as before the repair and a far better one than at 49abae0; the old 0.3 ns held by luck of one delay.

## The floor

NMOS above, crossing of 2.5 V in the last edge, as a part of the edge (0.2748 is right).

| Edge, run | Points in the edge | Crossing, f6040a8 | Crossing, 9e7db81 | ngspice at its defaults |
|---|---|---|---|---|
| 1 us, 10 ms | 100 | 0.2747 | 0.5596 | |
| 1 us, 100 ms | 9 | 0.2663 | 0.5596 | 0.2420 (3 points) |
| 50 ns, 10 ms | 6 | 0.2420 | 0.5596 | 0.2420 (3 points) |
| 100 ns, 100 ms | 2 | 0.5596 | 0.5596 | |
| 10 ns, 10 ms | 2 | 0.5596 | 0.5596 | |

So a person who zooms to one edge can still see a coarse line, off by up to 3.1 V inside an edge of a millionth of the run. The points are right,
the edge starts and ends where it should, it is recorded in the design, never worse than before, and at 50 ns in 10 ms equal to ngspice. Friction 2.

## The cost

Loaded machine, debug build, two processors, the first run with its compile: read the rows, and the seconds only side by side.

| Circuit | 9e7db81 | f6040a8 |
|---|---|---|
| PWM 100 kHz, 50 ns edges, on a resistor, 10 ms | 24 000 rows, 3.1 s | 43 998 rows, 2.8 s |
| Buck with that PWM (switch, diode, 47 uH, 47 uF), 1 ms | 60 475 rows, 22.6 s | 62 173 rows, 21.2 s |
| Clock of 100 kHz and logic output, 50 ns edges, 10 ms | 26 028 rows, 15.3 s | 46 021 rows, 6.0 s |
| Pulses of 1 us, 10 ns edges, 1 s | 367 998 rows, 33.9 s | 367 998 rows, 31.9 s |
| Triangle of 20 kHz into the NMOS, 100 ms | 191 rows, 8.8 s, wrong | 800 043 rows, 91.8 s |
| 100 points into the clipper, 4 ms | 413 rows, 6.7 s | 19 911 rows, 10.4 s |
| 400 points, 4 ms | 1 597 rows, 8.6 s | 80 211 rows, 47.7 s |
| 1000 points, 4 ms | 2 000 rows, 14.8 s | 200 811 rows, 363 s |

The buck is one made for this check from the palette, not a project of the shelf; it was run for 1 ms, not 10.

## By `piperine` alone

With a recent `piperine` (not the pinned revision) the saved projects check and run. The triangle in 5 ms gives the same 2 010 rows. The PWM
in 10 ms gives 446 002 rows in 11.5 s instead of 43 998: right, and dearer, because the floor is not passed.

## Frictions 1 to 4 of verification 2

Gone, by eye in both themes: `40.71 µ` and `V rms` stay on one line; a bad number is told once, under its field; `More` stands open on a hidden
fault, also when the dialog opens again; a pulse source is refused once in a periodic run; a too fine step says what to change.

## Frictions left

1. **Many points are slow.** Each segment is one more instance, evaluated at every step, and each asks for 200 steps, so the time grows
   with the square of the points: 1000 points took 363 s where they took 15. A larger largest step does not help. Cancel works.
2. **The floor is silent.** Nothing tells the person that an edge under about 1/200 000 of the run has few points in it.
3. **`More` can be closed over a fault.** Then nothing on the dialog shows it; Run refuses with the right text.
4. **The dearer run by `piperine` alone** is not told in the project.
5. **Two points at the same time** are refused with "the `where` of the param `points` is false", which does not say what to change.
