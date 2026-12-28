# Analyses and Results Tasks

**Spec**: `spec.md` (numbered behaviours, cited AR-nn). **Design**: `design.md`, section 10 for the order of delivery.

## Delivery 1: the path of a result and the results area

Tests: `core` is `crates/core/tests/core`, `model` is `ui/tests/model` (vitest), `browser` is `ui/tests/browser`.

| Task | What | Behaviours | Proof |
| --- | --- | --- | --- |
| T1 | `ColumnWriter`, `ResultStore`, `Pyramid`: files of a result, windows, values at a point, rows of a table | AR-13, AR-17, AR-41, AR-43, AR-47 | core: a window against the plain computation on random uneven data; one peak in 10 million at every zoom; a damaged file is named |
| T2 | The worker streams rows to the result files; results kept in `target/results/`; recording rule; disk guard | AR-06 (results), AR-09, AR-44, AR-46, record assumption | core: each analysis against its formula, read back from the files; over 32 nets records probes; a cancel keeps what came |
| T3 | Commands `results` and `bytes`, both shells; the mark of a result made before the last change | AR-07, AR-08, AR-47 | core: stale after a change and clear after its undo; browser: reopen |
| T4 | `ui/src/plot`: frames, ticks, `Raster`, `Stroke`, painter; `ui/src/model`: ranges, zoom, pan, cursors, curve matching | AR-10 (curves, Bode), AR-11, AR-13, AR-14, AR-15, AR-18 | model: ticks, zoom and pan, peak filled in the raster, readout values, curve matching across a rename |
| T5 | The results area under the sheet: tabs, signal list, plot, cursors, table, run head, full window, keys; the run dialog keeps settings; uPlot goes | AR-01, AR-02, AR-03, AR-10 (table), AR-12, AR-16 not here, AR-17, AR-18 | browser: run, area, full window and back, table, cursors, keys and focus, small window, light and dark |
| T6 | From the drawing to a curve: probe, Ctrl+click, "Plot" in Properties and menu, signal list | AR-04, AR-08 | browser: probe shows its curve; Ctrl+click adds and removes; a current probe with its unit |
| T7 | Speed program: 10 million points made by a generator, AR-41 to AR-44 printed | AR-41 to AR-44 | in Chrome: `cd ui && npm run speed`; in the native window: see "The native measure" |

AR-12 in delivery 1 is the two frames of a Bode plot over one x range; sharing between several plots comes with the board.

Departures of delivery 1 from the design:

- The curves a plot starts with, without probes, are those of the labelled nets; with no label, of the nets (at most six).
- `design.json` stays at version 1 with an optional `run.record`; version 2 comes with the ticked analyses.
- The commands are `results` and `values` (JSON) and `window` and `table` (numbers); the pyramid has one level of 16 rows.
- When the results open under the sheet and would hide the lower part of a drawing, the drawing moves up.

## The native measure

**Not measured. AR-41 to AR-44 are open, not passed, in the native window**: no hidden display was to be used and no window
was to be opened on the person's desktop when delivery 1 was made. The person runs, in the repository, on the desktop:

```sh
(cd ui && npm ci && npm run build) && cargo run --release -p volterine -- measure
```

It writes a result of 10 million rows of 6 signals under `/var/tmp`, opens a window, zooms and pans for 20 seconds, prints
the figures against the targets, removes the sample and ends. `-- measure ROWS` makes a smaller one.

AR-42's second case, six plots of one curve, needs the board (delivery 6).

In a headless Chrome (`npm run speed`, 1360 x 820, 10 million rows of 6 signals, the machine busy with other work), which
is not the native window: opening the project to the first curves 321 ms; first curve after a run's last row at most
81 ms; frame time 16.7 ms at the 95th percentile (worst 33.4 ms); memory of the app 11.1 MB a signal; the simulating
process stayed at 54 MB from 0.27 to 1.5 million rows.

## Later deliveries

2. Operating point on the sheet and in Properties (AR-22 to AR-25).
3. Transformer and port (AR-35, AR-36, AR-38 to AR-40). The logic parts were withdrawn by the user on 2026-12-28 and are
   deliveries 1 and 3 of `.specs/features/typed-wires-and-library/` (not yet approved).
4. Noise, S parameters, poles and zeros, transfer, sensitivity, periodic; Smith and polar; ticked analyses (AR-16, AR-26 to AR-34).
5. Expressions, measurements, export to CSV, PNG and SVG (AR-19 to AR-21, AR-45).
6. The board of many plots, `plots.json`; histogram, scatter, families (AR-05, AR-06 board, AR-48, AR-10 others, AR-12 sharing).
