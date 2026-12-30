# Interactive components

**Status**: an idea, written 2026-12-29 from a conversation with the user. Not refined, not approved, no design, and in no release yet: well
after the live bench of 0.3.

**Deliverable**: parts one touches and parts that show what happens to them, on the sheet, while the circuit runs.

## One idea for all of them

There is no special kind of part. An interactive component is an ordinary module in MSL, with its physics in it, and a description
of two things:

| | What it does | Examples |
| --- | --- | --- |
| **Control** | a gesture on the symbol changes a param of the running circuit | button, switch, knob, slider |
| **Display** | a signal, or a record, changes something in the symbol | brightness of an LED, angle of a motor, a screen |

The description is made of marks on the module, the same that `custom-modules` uses, so a part written by a user is as interactive as
one of the library, and the program holds no list of them.

## Controls

- The value changes while the run goes. A structural param cannot be a control.
- A knob moves by a short ramp and not by a jump. A switch may bounce, when asked, which is what firmware must live with.
- Each touch is kept with its instant, is marked on the plots, and can be played again: the same run, exactly.

## Simple displays

- A property of the symbol follows a signal: brightness, colour, angle, position, a text or a number.
- What is shown is the mean over the frame, so an LED driven by PWM looks dimmed and does not flicker at random.
- With a cursor on a plot of a run that ended, the symbol shows that instant.

## Screens

The component receives bits as the real one does (SPI, I2C, a parallel bus), decodes them in MSL and keeps the memory of the screen.
No text ever travels on a wire: on a graphic screen the firmware draws the letters, on a character display the letters are in the
display.

At each refresh, and only if something changed, it sends the **whole screen in one message**, never one event for each pixel:

```
emit("volterine.screen", width: 128u16, height: 64u16, pixels: memory);
```

`volterine.screen` is a contract of Volterine, the same for everybody:

| Field | What it says |
| --- | --- |
| `width`, `height` | the size in pixels |
| `format` | the encoding, from a short list: one bit a pixel, greys, RGB565, characters |
| `pixels` | the whole memory |

An encoding that is not in the list is refused in plain words. Each record carries the path of the instance that wrote it, so two
screens in one circuit are told apart. When messages come faster than the window draws, the last one is drawn.

Tried on 2026-12-29 with Piperine 0.5.0, without `format`: a module with a memory of 1024 bytes sent five whole screens in 5.5 ms of simulated time.
Nothing was measured of the time it takes.

## In what order

1. Button, switch, potentiometer; LED, lamp. With the microcontroller this is already a press that lights an LED by firmware.
2. Motor, seven segments, a character display of 16 by 2.
3. A graphic screen of 128 by 64, one bit a pixel.
4. A colour screen of 320 by 240, only after its speed is measured: over a million bits a screen, one by one.

**To settle**: whether controls stand on the symbol, on a panel apart like the front of an instrument, or both; what a run that was
touched is worth as a result; how a refresh is timed; sound.

**Needs**: `live-bench` and `custom-modules` here; `design-attributes` in Piperine; and, for large screens, a field of bytes that Piperine
hands over as one block, where today it is a list of numbers.
