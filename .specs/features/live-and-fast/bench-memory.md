# B8: memory of a transient whose stop is moved on

Piperine at the pinned commit, release, `Session::run_until` then `continue_to`, slice after slice, rows to a sink,
`table_file` to the null device, about a minute a case, on a machine with other work. Precise: largest step 10 ns.
Fast: largest step 100 ns, smallest detail 20 ns.

| Circuit | Mode | Simulated | Rows | Memory, first and last look |
| --- | --- | --- | --- | --- |
| RC and clock | precise | 2.1e-2 s | 2 142 015 | 42.8 / 42.8 MB |
| RC, clock, 2 us delay | precise | 1.7e-2 s | 1 734 015 | 42.6 / 42.6 MB |
| RC, clock, records | precise | 2.3e-2 s | 2 346 015 (46 001 records) | 42.5 / 42.5 MB |
| RC and clock | fast | 1.0e-1 s | 1 664 025 | 42.1 / 42.1 MB |
| RC, clock, 2 us delay | fast | 9.9e-2 s | 1 584 025 | 42.3 / 42.3 MB |
| RC, clock, records | fast | 1.4e-1 s | 2 224 025 (278 001 records) | 42.3 / 42.3 MB |

The step budget (`max_steps`) does not reset at `continue_to`: with 25 000 and slices of 10 000 steps the run fails
in its third slice. A run with no stop needs a budget for its whole length; the key holds about 4 000 million attempts.
A largest step not written becomes a hundredth of the stop at each `continue_to`, so it is always written.

Nothing grew, so the run with no stop is offered.
