# Live and fast: verification

## VL-18: a result that grows (T12)

`cd ui && npm run speed`, 2026-12-29, release build, headless Chrome, a machine with other work (load 13). A low-pass
with a sine source runs while the page is watched; five looks of 8 s.

| Rows | Frame time, 95th percentile | Memory of the simulating process |
| --- | --- | --- |
| 148 512 | 16.7 ms | 57 MB |
| 280 000 | 16.7 ms | 57 MB |
| 486 304 | 16.7 ms | 57 MB |
| 748 624 | 16.7 ms | 57 MB |
| 940 337 | 16.7 ms | 57 MB |

The frame time holds under the 33 ms of AR-42 and the process does not grow with the rows (AR-44). Chrome is not the
desktop's web view: the figures say what the program's own drawing costs.
