# The values of the moment on the sheet (B2, B3, the small form)

What is built, and what of VL-35 to VL-40 is left out.

- **Source.** The summary of a live run already carries the value of each signal at its last row (`readings`), and the
  page already asks for it while the run goes. Nothing new in the core and nothing more is read.
- **When.** While the Live tab is in front: net voltages by the `Values` switch, meters always. Stopped or ended, they
  stay. Another tab brings back what the sheet showed before.
- **Digital wires** of one bit are drawn in the colour of their level, high or low, over the wire; none when the
  result is before the last change. In a live run the analog wires take the colour of their voltage (design-live-sheet.md replaces QB4).
- **Cost.** A value's place is chosen once for a drawing, with room of its kind, and on a drawing that runs only so
  many at a look. The values and levels are a layer of their own over the drawing, which is then not painted again,
  and only the values the view shows are written in it; a part is drawn again only when what it shows changes.
- **Left out.** Currents, the choice of mean, RMS or peak to peak, the swing of VL-36, values at cursor A, buses'
  colour and the legend of the colours (red high, blue low).
