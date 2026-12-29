# Microcontroller

**Status**: an idea, written 2026-12-29 for release 0.3. Not refined, not approved, no design.

**Deliverable**: a microcontroller on the sheet that runs a person's own firmware together with the circuit.

- It starts from the generic microcontroller Piperine has: firmware in Rust on `embedded-hal`, run in step with the simulation, with
  digital pins, PWM and analog inputs. No chip of a maker is named.
- The part points at a firmware of the project. Its pins are those the firmware asks for, named on the block.
- The firmware opens in a tab, as a module does. Save, run, and see the pins as logic tracks beside the analog curves.
- What the firmware prints is read in the results. A firmware that does not build says so at its line.
- The example that shows it: a buck converter whose control loop is the firmware.

**To settle**: how the firmware is built and with which compiler, beside the one the program already carries; what of Piperine's
`mcu-toolkit` (serial, SPI, I2C, timers, converters) the first version takes.
