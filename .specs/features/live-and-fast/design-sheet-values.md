# The values of the moment on the sheet (B2, B3, the small form)

What is built, and what of VL-35 to VL-40 is left out.

- **Source.** The summary of a live run already carries the value of each signal at its last row (`readings`), and the
  page already asks for it while the run goes. Nothing new in the core and nothing more is read.
- **When.** While the Live tab is in front: net voltages by the `Values` switch, meters always. Stopped or ended, they
  stay. Another tab brings back what the sheet showed before.
- **Digital wires** of one bit are drawn in the colour of their level, high or low, over the wire; none when the
  result is before the last change. Analog wires keep their ink (QB4, accepted by the user).
- **Cost.** A value's place is chosen once for a drawing, with room for a usual number, and only its text changes
  after: a new draw is one pass over the nets. The levels are an overlay, so the wiring is not drawn again.
- **Left out.** Currents, the choice of mean, RMS or peak to peak, the swing of VL-36, values at cursor A, buses'
  colour and the legend of the colours (red high, blue low).
