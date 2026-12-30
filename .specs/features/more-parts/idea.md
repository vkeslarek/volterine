# More parts

**Status**: an idea, written 2026-12-29, asked by the user. Not refined, not approved, no design, and in no release yet.

**Deliverable**: the sources lose their gaps, and the library gains the digital and mixed parts worth having among those of XSPICE,
the code models of ngspice.

The list of XSPICE was compared with the palette by name and description, not by trying each part. Most of its gates, flip-flops, bridges,
limiters and control blocks are here already. What follows is what is not. Each is written anew in MSL: the behaviour is taken, not the
code.

## Sources that start and stop

| Source | What it lacks |
| --- | --- |
| Pulse train | to stop after a time or a number of pulses |
| Sine wave, triangle wave, three-phase sine | a start delay and an end; the triangle also a phase |
| Chirp, random number | a start delay |

One way for all of them, with the same names of params.

## Digital

| Part | In XSPICE | What it is for |
| --- | --- | --- |
| Open drain and open source outputs | `d_open_c`, `d_open_e` | I2C, wired logic; the pull-up is here already |
| RAM | `d_ram` | memory beside a controller; only the ROM is here |
| Frequency divider | `d_fdiv` | a clock divided by N, with its high time |
| Clocked SR flip-flop | `d_srff` | completes the flip-flops; the latch is here |
| Signals from a file | `d_source` | test vectors recorded or written elsewhere |

## Mixed

| Part | In XSPICE | What it is for |
| --- | --- | --- |
| Input and output pin | `bidi_bridge` | the pin of a microcontroller: direction, strength, thresholds, edges |
| Oscillators set by a voltage: sine, triangle, square | `sine`, `triangle`, `square` | VCO, PLL, modulation; today's gives logic only |
| One shot with a pulse width set by a voltage | `oneshot` | timers, controllers with constant on-time |

## Analog

| Part | In XSPICE | What it is for |
| --- | --- | --- |
| Comparator with an analog output | none | goes from one supply to the other, with hysteresis; today's gives logic (user, 2026-12-30) |
| Op-amp with supplies | none | an error amplifier that stops at its rails, with a finite band; today's is ideal |
| Magnetic core with saturation and hysteresis, and its windings | `core`, `lcouple` | real inductors and transformers in converters |
| Transconductance amplifier with noise | `ota` | filters, integrated circuits |
| Output with a current limit | `ilimit` | an amplifier or supply that runs out of current |
| Potentiometer with a logarithmic track | `potentiometer` | volume controls; today's is linear |
| Memristor | `memristor` | study |
| Block from a table of frequency, or a Touchstone file | `xfer` | a measured filter or antenna in an AC run |

## Looked at and left aside

- `d_cosim` and `d_process`, a digital model from a library or a program: this is `device-plugins` of Piperine and the
  microcontroller of release 0.3.
- Microstrip lines (`mlin`, `cpmlin`, `msopen`): RF parts are not planned now, by the roadmap.
- `seegen` (radiation), `table3D`, `spice2poly`, and the two meters of capacitance and inductance.

**To settle**: which of these come first; whether the open outputs and the pin come forward with the microcontroller, which wants
them; what Piperine needs for the core and for a block given in frequency.
