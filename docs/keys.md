# Keys and gestures

Each line here was tried in the program. The sheet and the plot also print the gestures that fit the moment in a line
at their lower edge.

## On the sheet

| Key or gesture                                 | What it does                                                                                   |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `W`                                            | wire: click a terminal or a wire to start, click to turn a corner, end on a terminal or a wire |
| `Enter` or click, on an offered converter      | places the converter where the wire ended, joined on both sides; one undo takes it all         |
| `Tab`, on an offered converter                 | the next converter that fits, when there is more than one                                      |
| `Esc`, on an offered converter                 | back to the wire in hand                                                                       |
| `/`                                            | the search of the palette; arrows choose, `Enter` takes, `Esc` leaves                          |
| `*`, on a part of the palette                  | keeps it among the favourites, or takes it from them                                           |
| `Space`, while wiring                          | swaps the two legs of the corner                                                               |
| double click, while wiring                     | ends the wire on a free point                                                                  |
| `G`                                            | ground                                                                                         |
| `L`                                            | label: click a wire, type the name of the net, `Enter`                                         |
| `P`                                            | probe: on a wire a voltage, on a terminal a current; type its name, `Enter`                    |
| `R` / `Shift`+`R`                              | turn right, turn left, the part in hand or the selection                                       |
| `X` / `Y`                                      | flip top to bottom, flip left to right                                                         |
| double click on a part                         | the keys go to its value                                                                       |
| right button on a part                         | a menu with turn, flip, duplicate, delete and copy                                             |
| `Ctrl`+`D`, `Del`                              | duplicate, delete                                                                              |
| `Ctrl`+`C`, `Ctrl`+`X`, `Ctrl`+`V`, `Ctrl`+`A` | copy, cut, paste, select all                                                                   |
| `Ctrl`+`Z` / `Ctrl`+`Shift`+`Z`                | undo, redo                                                                                     |
| `Ctrl`+`S`                                     | save: writes `design.json` and the MSL                                                         |
| wheel                                          | zoom at the pointer                                                                            |
| middle button and drag                         | pan                                                                                            |
| `F`                                            | fit the drawing in the sheet                                                                   |
| `Esc`                                          | leave the tool in hand                                                                         |

## Runs and results

| Key or gesture                                      | What it does                                                    |
| --------------------------------------------------- | --------------------------------------------------------------- |
| `F5`                                                | the run dialog                                                  |
| `Ctrl`+`Enter`                                      | run again with the last settings, without the dialog            |
| `Ctrl`+click on a net                               | add its curve to the plot, or take it away                      |
| `F4`, then `Esc`                                    | the results over the whole window, and back                     |
| `Shift`+`F4`                                        | close the results area, and open it                             |
| `A`, `B`, over the plot                             | put cursor A or B under the pointer, on the nearest curve       |
| `[` / `]`, over the plot                            | the cursor on a digital signal to the edge before it, or after  |
| `M`, over the plot                                  | put a marker there; its name is typed in the column of readings |
| wheel, over the plot                                | zoom along time or frequency, about the pointer                 |
| `Shift` and wheel, over the plot                    | zoom the values                                                 |
| wheel, over the numbers of an axis                  | zoom that axis alone                                            |
| drag along the numbers of an axis                   | stretch it: up or right magnifies, about where it was taken     |
| `-`, `+` and the double arrow by an axis            | less, more, and all of that axis; they show under the pointer   |
| drag, over the plot                                 | move, with the Move tool (pressed at the start)                 |
| drag, over the plot with Zoom to a box              | zoom into the box                                               |
| `Shift` and drag, over the plot                     | zoom into the box, with any tool                                |
| click, with Cursor A, Cursor B or Marker            | put it there; Move is pressed again; `Esc` puts nothing         |
| `Ctrl` or middle button and drag, on plot or axis   | pan                                                             |
| drag the window of the bar under the plot           | move along the whole run                                        |
| drag an end of that window                          | magnify or show more                                            |
| double click on that bar                            | the whole run                                                   |
| double click on the numbers of an axis              | type its range, also beyond the data, and linear or logarithmic |
| `Fit`, `Fit height`, above the plot                 | all of the curves; the values to what shows of the scale now    |
| `Show without them`, in the line about peaks        | leave short peaks off the axis; they are marked at its edges    |
| `F`, over the plot                                  | fit the curves again                                            |
| arrows, over the plot                               | move the view of the pane under the pointer                     |
| `Tab` to the buttons of an axis, then its arrows    | move that axis                                                  |
| `Tab` to the bar, then `Left` / `Right`             | move along the whole run                                        |
| `+` / `-` / `Home`, on the bar                      | magnify, show more, the whole run                               |
| `Show all`, in an empty plot                        | all of the curves again                                         |
| click, `Shift`+click, then `Ctrl`+`C`, in the table | select rows and copy them, tab-separated                        |

The wheel, a drag and the buttons stop at the data: zooming out ends with a little room around it, a pan keeps some of it
in sight, and zooming in ends where numbers no longer tell points apart. A typed range may go beyond,
and stays as typed through the next runs until Fit; a view set by the wheel, a drag or a cut follows what they give.
