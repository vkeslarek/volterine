# The gestures of a page (perf/page-gestures): verification

**PASS**, with three small repairs, which the verifier wrote and nobody has judged.

## Repaired

1. **The picture did not settle.** After a drag the page kept the window three views wide. Its columns of pixels stand between
   those of the screen, so a peak of one row could fall on the neighbour, and nothing asked again. A view that stands still for
   200 ms is now asked for alone; the wide one serves only while the hand moves.
2. **Three views could be more columns than the core gives** (8192): a plot of more than 2730 device pixels got coarser ones. The
   room beside the view is now what fits.
3. **A number beside the wrong name.** With one request at a time, a measure changed to another kept the number of the old
   one for up to two requests. A held number is now shown only for its own text. For a range that moved the last number stays
   until the new one, as before.

## Tried

- 2 M rows, two linked plots of three curves: wheel, drag of odd pixels, wheel within the drag, drag back, bar of the whole run,
  nine rounds. With answers at once, and with each up to 0.7 s late, the picture at rest equals pixel by pixel that of the
  result opened again in the same view (6 of 6). With 40 % of the windows refused the page says so and leaves the last
  window that came where it falls, as `main` does, until the view moves.
- A cursor dragged over a slow answer: two requests, the second for where it was left; the test now holds the range too.
- By reading: a new run, a cancelled one and a curve added in mid-drag. Every answer kept carries its run, and the curves asked
  are part of the request. On a logarithmic scale a view's width is a ratio, the same on each side, and stays above zero.

## Speed (3 plots of 2 curves, ms, median / worst, machine at a load of 17)

| | 2 M | 10 M |
|---|---|---|
| Wheel, first picture | 33 / 67 | 34 / 69 |
| Drag, a move each 16 ms, event to drawing | 16 / 196 | 16 / 209 |
| Requests for its 60 moves, two a plot | 6 | 6 |
| Bar of the whole run, one window | 35 / 111 | 35 / 82 |
| Two measures between the cursors, one answer | 117 / 232 | 619 / 776 |

The worst of the drag is the last event, whose next drawing is the one at rest.

**The 6.6 s of the bar** did not come again, and the likely cause is the disk. A window of a tenth to a third of 10 M rows is 4 500
to 7 200 small reads one after another, of 16 to 27 MB. With the files out of memory on a quiet disk that is 0.05 to 0.28 s;
at 1 ms a read, which a disk busy with builds reaches, it is 5 to 7 s with little processor. The store is locked meanwhile, so
the other plots wait in line. No measurement holds it: one of 0.6 s left the values at 65 ms at most. A result just run is in
memory; what a person can meet is a large result opened again on a busy disk. To cure it, the pages of a window would be read
several at a time before its columns are made: work in the core, not done here.

**The bar dragged farther than a view a move** asks at every move, one request at a time and the last place always. A wider window
would hold none of the next place, so there is nothing cheap to add.

## Tests

- `f47147c`, `fc3f6d0`: nothing weakened. The cancelled run now waits for points, not a second; the replaced result is replaced
  twice, each with answers 1.5 s late, which is the case it holds.
- Browser suite whole: 139 passed in 402 s, three files at a time under 300 % of a loaded machine. The slowest three build the devices
  of a circuit nothing had built: the half-bridge on a transformer 44 s, the values of a transistor 41 s, the rectifier over a
  period 35 s.
