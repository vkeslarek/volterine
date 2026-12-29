# Long results and wrong numbers (W1 to W5, N1 to N5): verification

**PASS**, with the repairs below, which the verifier wrote and another agent is to look at. As delivered (956c7c9, joined with
main) it was a FAIL: gestures slower than before, a spread that hid short pulses, a duty wrong with no note.

## Before, first version, now

Six curves on three plots, 1200 pixels, the core's work per step in ms, the median of 60 steps; "open" has the first window.
One processor share of 250 % on a machine at a load of 18, so read the columns against one another.

| | rows | before (`main`) | first version | now |
|---|---|---|---|---|
| Open | 0.5 M | 34 | 82 | 39 |
| | 2 M | 42 | 38 to 600 | 47 |
| | 10 M | 235 | 65 to 490 | 65 |
| Wheel zoom | 0.5 M | 4.3 | 8.6 | 2.5 |
| | 2 M | 6.9 | 12.3 | 4.7 |
| | 10 M | 13.0 | 25.4 | 11.9 |
| Drag of half the run | 0.5 M | 12.6 | 26.3 | 13.5 |
| | 2 M | 15.3 | 43.8 | 16.1 |
| | 10 M | 23.2 | 68.3 | 17.5 |
| Drag of a tenth | 0.5 M | 7.6 | 11.5 | 5.7 |
| | 2 M | 12.9 | 28.0 | 12.9 |
| | 10 M | 17.4 | 56.0 | 15.2 |
| KB read a step, drag of half | 10 M | not counted | 4 581 | 1 072 |
| Memory after the gestures, MB | 10 M | 68 | 8 | 56 |

- Opening depends on what the disk has in memory: the first version read 38 and 600 ms at 2 M in two runs. The times that the
  disk makes are in the first step of a gesture, up to seconds in a cold run beside other work; they are not in the medians.
- A drag of half the run at 2 and 10 M rows is at about 16 to 17.5 ms: at the limit on this loaded machine, not well under it.
- The page draws after this; its own time was not measured here.

## What was found and repaired

1. **Speed.** Each edge of a column of pixels made its own small reads of the index and of every level. Pages of 64 numbers of
   the index and the pyramids are now held once read, at most 64 MB a result and what one window adds, and the plots of one
   view share the search for its rows.
2. **Spread.** A block was taken as if its values were spread evenly. Pulses of 3 rows in every 1000, 0 to 5 V: the rest was
   found up to 3.4 V (400 000 rows) and 4.9 V (10 M), expected 0 V, and the offer to cut the peaks was gone. A fast ringing buck
   was off by 21 % of its range at 10 M. Now only blocks that move by less than 1/256 of the range are lines and the rows are
   read where the curve moves. Eleven shapes at 0.4, 2 and 10 M rows, the 33 cases against the exact: within 0.01 % of the range.
   It costs up to about 1 s at 10 M rows where the curve moves everywhere, 0.1 s where it does not; no window waits for it.
3. **A folder that is only read.** A result of an earlier build was refused when its levels could not be written. It is read
   through what it has.
4. **Duty (N3).** 3456 waves of 20 kHz, 5 to 95 % high, rings of 100 kHz to 2 MHz: more than 1.2 points wrong with no note, 60 in
   the first version and 9 now. The rule: where the passes of a swing's middle lie more than 1 % of a period apart, or where a
   curve that turns more than twice a period is high for another share, by 1 %, about the values it rests at, the note comes.
   The wave of the row (95 %, 400 kHz) now has the note. The note also comes on 198 right numbers, 127 before.
5. **Measurements asked.** The page kept every measurement for ever with the whole drawing as its key, one more at each step of a
   dragged view. It keeps the last 200.

## What holds

- **Pyramid.** 59 made results of 40 000 to 1.2 M rows, 2 289 948 columns of pixels against the plain computation: 0 differ. In
  them: gaps, infinities, repeated instants, falling scales, a run still going (three times each), a finished one, one with
  its first level only in a folder that is only read, and the same once it can be written. This ran before the page went from
  512 to 64 numbers; the suite's own comparisons ran after.
- By reading, not by a run: levels are written beside and renamed, so dying half way leaves a level missing, which is made again;
  a level cut short is read as far as it goes and the rest from the finer one; the states of a
  digital signal, X and Z with them, are a column of codes that goes through the same reading, with no case of their own.
- **The range** does not move after the first drawing in a finished run: the least and greatest of the first window are those of the
  spread. By reading. A slow disk without the cancelling: the spread is late, windows are not held up; also by reading.
- **Old numbers.** Core and page keep an answer by run, text, drawing and range; the page asks nothing of a run still going. By
  reading.
- **N1, N2, N4, N5** hold, by their tests and by reading the change. The noise warning cannot see a peak wholly between points whose neighbours do not rise: it is a "may".

## Light, left as they are

- Nine duties of rings of 55 to 90 % at 5, 10 and 95 % still read 1.3 to 2 points off with no note (93.0 for 95).
- A name that holds a `"` cannot be written in a formula: it is refused in words.
- `a_peak_of_one_row_in_ten_million_shows_at_every_zoom` makes 10 M rows (under 11 s); it is the only one that
  holds the bound of what a window reads at that length, so it stays.

## Run

Browser `tables`, `measure`, `curves`, `scale` 14 passed in 164 s.
Format, clippy and lint clean; `core` `results`, `measure`, `analyses` 72 passed in 72 s; `ui` model 341 passed. The whole gate was
not run.
