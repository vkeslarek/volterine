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
| T7 | Speed program: 10 million points made by a generator, AR-41 to AR-44 printed | AR-41 to AR-44 | `cargo run -p volterine-core --example generate_result` and `npm run speed` |

AR-12 in delivery 1 is the two frames of a Bode plot over one x range; sharing between several plots comes with the board.

## Later deliveries

2. Operating point on the sheet and in Properties (AR-22 to AR-25).
3. Transformer, port and logic parts (AR-35 to AR-40).
4. Noise, S parameters, poles and zeros, transfer, sensitivity, periodic; Smith and polar; ticked analyses (AR-16, AR-26 to AR-34).
5. Expressions, measurements, export to CSV, PNG and SVG (AR-19 to AR-21, AR-45).
6. The board of many plots, `plots.json`; histogram, scatter, families (AR-05, AR-06 board, AR-48, AR-10 others, AR-12 sharing).
