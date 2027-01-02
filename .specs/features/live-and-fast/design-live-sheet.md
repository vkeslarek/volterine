# The sheet of a live run

Decided by the user on 2027-01-02. It replaces QB4 of amendment-bench.md.

- **Values without asking.** A live run shows V while `Values` is Off. What the person chooses while it is in front
  is kept for the live runs after it, and does not change what an operating point shows.
- **Steady labels.** Three digits at most; written at most some 8 times a second (120 ms); a number is written again
  only once it moved by more than 0.6 of its third digit; a current under 1 nA is 0 A. Each label keeps its place and
  has a rim of the sheet's colour, to be read over the drawing. A switched node still changes at each writing: what is
  written is the last value, not a mean (criterion 36 is not done).
- **Currents.** V + I shows the current of each part of two terminals. A live transient records one signal for each,
  up to 128 parts, and the voltage of every analog net up to 256 nets; over that the note on the sheet says what is
  not followed. Parts of more than two terminals show none.
- **Colour.** Electrical wires only: ground grey, above zero orange, below zero violet (apart for the common colour
  blindnesses, and unlike the red and blue of digital levels), stronger the further from zero. They are drawn thicker
  than a wire of ink, and no other type is recoloured. One scale for the sheet, shown in a legend: it reaches 98% of
  the voltages, grows after 3 looks in a row ask for it and shrinks after 20. The switch `Colour` stands beside
  `Values` while a run is in front, on by default.
- **Cost.** A look rewrites only the labels in the window and the wires whose step of the scale (8 each side) changed.
  To be held: 16 ms on 1000 parts, and the pace with and without the recording on a buck and on 200 parts.
