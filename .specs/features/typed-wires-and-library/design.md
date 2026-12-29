# Typed Wires and Library Design

**Spec**: `.specs/features/typed-wires-and-library/spec.md`
**Status**: approved by the user, 2026-12-28, with the five recommendations of section 12.

## 1. What Piperine gives (tried)

Seven small projects were written and run with the `piperine` program, each first with a build of 28 December and then
with the one of the revision Volterine pins (`8b5e8bcb1`). **Everything below runs at the pinned revision**; the one
difference seen is how a shared net is printed. The library was read, not called: `RunSink::record` hands out each record
as it comes, and Volterine already implements it.

| Tried | How | Seen |
| --- | --- | --- |
| A sheet of logic alone | a clock (`every`), an AND, a counter with an output `Bit<UInt<4>>`, one bit taken from the bus; no node, no ground | checks and runs; the counter counts 10 rises in 1 µs |
| What a digital run prints | the same | **the table of a transient has a row only where the analog solver stops**: two rows for a sheet of logic. Asked for at a fixed step it samples, and would miss a short pulse |
| Every change of a digital net | `on clk.changed() \|\| count.changed() { emit("levels", ...) }` in the top module | one record for each change with its exact time and microstep: 31 records for the run above |
| A control loop of boxes | step, sum, PI with limits (`idt`), gain, an RC of `std::spice`, a lag (`laplace_nd`); the boxes have `VSignal` ports | runs: the output settles on the reference, the error falls by e each 0.5 ms as the formula says |
| Signal joined to electrical | the gain's `VSignal` output drives the electrical net of the resistor; the sum's `VSignal` input reads the capacitor's net | **allowed with no converter** (the natures are compatible, §4 rule 13): an output is an ideal source to ground, an input loads nothing |
| AC through boxes | a lag of 159 µs and a PI behind a source with an AC magnitude | −3.01 dB and −45° at 1 kHz; the PI gives 3.759 at 100 Hz, as `\|2 + 2000/jω\|` |
| A signal net with no output, or two | two gains on one net; a net read by one box alone | `E0242`, which names the net and the instances that drive it |
| One-bit converters | comparator with threshold and hysteresis (`above` on two `Tracked` nodes), driver with levels, resistance, delay and edge (`transition`) | high at 2.6 V for 2.5 V and 0.2 V of hysteresis; 3.3 V behind 50 Ω into 1 kΩ gives 3.1429 V |
| ADC and DAC of 8 bits | sampled at the rise of a `Bit` clock, range 0 to 5 V, a delay by `<- ... after delay`; the DAC drives a signal | 3.118 V sampled 25 µs before reads 144, and comes back as 2.8125 V |
| Sample and hold, PWM | a `Bit<f64>` kept at the clock; a ramp against the duty with `above` | holds 4.5 V and 0.5 V at the rises; the filtered PWM follows the duty |
| A net shared by two outputs | a nature of the project with `impl Resolve<Driven>`, two `Tribuf` of the std | runs; the strongest drive wins |
| Wrong joins | two clocks on one `Bit`; a `Bit` on an electrical port and the reverse; a `Bit` nothing drives | `E0220` (names the second drive), `E0250` both ways, `E0187` (the net has no starting value) |
| Fifteen boxes at once | sine, chirp, points from a file (`parse_table(include_str(..))`), random number, saturation, dead zone, rate limiter (`slew`), quantiser, relay, transport delay (`delay`), lookup (`table_model`), unit delay, discrete filter (`zi_nd`), second order, running mean | all run and give the values of their formulas |
| Boxes of any size | a sum of N inputs with an array of signs; a state space with `[[f64; N]; N]` as a param | run; `N` is given at the instance |
| Thermal | a resistor that puts its heat into a `Thermal` node, a thermal resistance to ambient | 1 V on 1 Ω through 10 K/W reads 10 K |
| Power | two switches set by `Bit`, a current sensor, a DC motor with its speed as a signal | half of 12 V on a motor of 0.05 V·s/rad reaches 119.5 rad/s |
| A table filled in | a truth table `[bool; 1 << N]`; a state machine of three states as three arrays | run |

**What Piperine lacks, and what is done instead**

| Lack | Seen | Instead |
| --- | --- | --- |
| A port of `VSignal` takes no `in` or `out` | `E0310` | which terminals of a box drive is one field of the part's data, held true by a test (section 8) |
| No row in the table at a digital change | above | the generator writes an `emit` at each change of a recorded digital net (section 5) |
| A signal is a voltage to Piperine | its unit prints as V | Volterine shows a signal without a unit |
| `table_model` has one dimension | the std's text | a lookup of two inputs is written by hand in the library (not tried; delivery 7) |
| A param cannot be named by a keyword | `after`, `out` are `E0903` | a test holds every param name of the library to the list of keywords |
| No starting value for a `Bit` that nothing drives | `E0187` | the net is flagged on the sheet before the run (TW-08) |
| `pss` fails with `transition` and `every` | gap H15, as in `analyses-and-results` | the same mark in the catalog (TW-30) |
| A shared net prints as one text at the pinned revision | `Driven { v: 0, s: Strength::Strong }`; two columns in the newer build | the shared type waits for the next pin (delivery 9) |

## 2. The types of a wire

| Type | In Piperine | Carries | Outputs on a net | Joins |
| --- | --- | --- | --- | --- |
| **Electrical** | `Electrical` | a voltage and a current, no direction | any | electrical, signal |
| **Digital**, width N | `Bit` for one bit, `Bit<UInt<N>>` for a bus | a level, or a code of N bits, with a direction | exactly one | digital of the same width |
| **Signal** | `VSignal` | one real number over time, with a direction | exactly one | signal, electrical |
| Shared (delivery 9) | a nature of the library with `impl Resolve<Driven>` | a level driven by several, 0, 1, X or Z | any | shared |
| Thermal (delivery 9) | `Thermal` | a temperature and a heat flow | any | thermal |

**Why a signal type, and not boxes with electrical terminals.** Both were weighed.

| | Boxes with electrical terminals (two types) | A signal type (three types) |
| --- | --- | --- |
| Costs | nothing new in the editor | one more row of data, one more terminal shape, the rule of the net's type below |
| A box's output | a source to ground, like an `E` source; nothing says which end drives | an arrow; two outputs on one wire are flagged while drawing |
| A diagram of boxes alone | every wire looks like a circuit wire; the check asks for a ground | reads as a diagram; needs no ground (tried) |
| Reading a node into a box | joins directly | joins directly as well: Piperine lets the two meet |
| In the solver | an unknown and a branch for each output | no unknown for a box whose output does not read itself (§6 rule 19) |

The signal type costs little because nothing is lost at the border: a box dropped on a circuit node needs no sensor. It is
recommended. A net with at least one electrical terminal is electrical; a signal output on it is an ideal voltage source and
counts as one in the check for loops of sources.

**Discrete time** is not a type. A unit delay or a discrete filter has signal terminals and a sample time as a param, as in
Simulink; tried with `zi_nd` and a `Bit<f64>` inside.

**Buses** are the digital type with a width. The width of a terminal is read from its port (`Bit<UInt<N>>`), `N` being a
param of the part ("Bits"). A wire takes the width of its output. Splitter, joiner and bit select change widths. A signal
does not carry a vector.

**Opening and closing a bus** (the user, 2026-12-28). The splitter and the joiner work by groups, so that a bus of 16 opens into 16 wires,
into two buses of 8, or into any widths that add up to it, and closes the same way; the groups are set by small steps on the part (one bit
each, halves, bytes, own), not only by typing. Each terminal says its bits (`0`, `7:4`), low bits first. A group count that does not
add up is told on the part. Both are offered on the spot: a wire of one bit drawn to a bus, or between two widths, brings the right one
with its groups filled in, and a bus dropped on the terminals of several single inputs opens onto them.

**The rule of a net's type**, the same for every type and read from data: each type has a rank; a net takes the highest
rank among its terminals; the terminals of a net must all be in the `joins` of that type, else the join is refused (TW-07).
Electrical ranks above signal, so a mixed net is electrical.

## 3. How it feels

**A mixed sheet.** `═` digital (dark blue), `─` electrical, `→` signal (green, an arrow at each input), `▪` `●` `▸` the
terminals, `≡8` a bus of eight bits.

```
   ●──[ R1 10k ]──●─────────●                       ┌───────┐  ≡8   ┌───────┐
   │              │         │ in               clk ▪│> ADC  │▪═════▪│ ROM   │▪═══ ...
  (V1)           === C1     ●──────────────────────●│  8 b  │       │ 256x8 │
   │              │                                 └───────┘       └───────┘
   ⏚              ⏚              ┌─────┐   ┌──────┐
        ┌──────┐                 │ CLK │▪══════════▪ clk (label)
   ●────┤ 2.5 V├▪══▪╲            │ 1 k │   └──────┘
  vout  │ ⌐ ¬  │    │ AND )▪═════▪[ D   Q ]▪══▪┤ 0→5 V ├●────[ R2 ]───●  led
        └──────┘ ▪══▪╱  enable   ▪[>      ]    └───────┘
       logic input                 flip-flop   logic output

   ▸[ step ]▸───→(+ −)▸───→[ PID ]▸───→[ PWM 20 k ]▪═════▪[ gate driver ]▪══▪ half bridge ●─── motor
                   ↑                                                                          │
                   └──────────────────────[ current sensor ]▸─────────────────────────────────┘
```

- **The type is never asked.** A wire begun at a terminal has that terminal's type; begun on a wire, that net's. It is
  drawn in its colour from the first click.
- **Ending on another type.** Electrical on signal, or the reverse: it joins. Digital on electrical or signal, or the
  reverse: the converter is offered on the spot (**recommended**, TW-07): a ghost of "Logic input" or "Logic output"
  sits at the end of the wire, the hint line says `Enter: place Logic output (0 V, 5 V, 50 Ω)   Tab: other converter
  Esc: back`. Refusing with a word only was weighed: it is honest, but it makes the person leave the wire, find the part,
  place it and draw two wires for what is the commonest act of a mixed sheet. Nothing is hidden by the offer: the
  converter is a part on the sheet with its threshold and levels in Properties.
- **Labels** take the colour of their net. One name on nets of two types is a fault on both. **Ground and supplies** are
  electrical: on a digital net the hint says "tie a digital net low with Constant: low", and offers it.
- **Probes.** One tool. On an electrical net it reads V, on a signal net a number, on a digital net a level or a code
  (the letter `D`); a current probe on a digital or signal terminal is refused: "no current flows in this wire".
- **Moving and junctions** are as today. A junction dot has the net's colour. Two wires of different types that cross
  never join; an end dropped on the other is the case of TW-07.
- **Mixed fan-out.** A digital output goes to any number of digital inputs. A branch to an analog terminal ends in a
  converter of its own; the digital net is not changed by it.
- **Not driven, driven twice.** A digital or signal net with no output is flagged while drawing ("nothing drives this
  net"), with the offer of a constant; with two outputs both are flagged and named. Both are also Piperine's faults
  (`E0187`, `E0220`, `E0242`), shown on the net if they ever come from a run.
- **Tri-state** is the shared type of delivery 9: an output that can let go has a terminal of that type, its wire is the
  digital colour with a double line, and the net shows `Z` when no one drives.
- **Old projects** hold no type in the file and every part of theirs is electrical: they open and look the same, and
  the source generated is the same text (a test compares it).

**Colours**, worked out against the sheet (`#f3f3eb` light, `#22211e` dark) by the WCAG formula. The distance between two
colours is ΔE in CIELAB, the least of normal sight and of the two common colour blindnesses (simulated).

| Type | Light | Contrast | Dark | Contrast | Line | Terminal |
| --- | --- | --- | --- | --- | --- | --- |
| Electrical | `#2e2d29` (as today) | 12.4 | `#f3f3eb` | 14.4 | 1 px | circle |
| Digital | `#1a3a9c` dark blue | 8.8 | `#7f9cf5` | 6.1 | 1.8 px (`line_percent`); a bus 2.5 px with `8` on it | square |
| Signal | `#2f7a34` green | 4.8 | `#86c487` | 7.9 | 1 px, an arrowhead at each input | triangle |
| Ground net | `#64625b` (as today) | 5.5 | `#b2b0a5` | 7.4 | 1 px | circle |

Electrical to digital: ΔE 59 light, 58 dark. Digital to signal: 73 at least. Electrical to signal: 29 at least. The
weak pairs are digital against the blue of voltage probes (ΔE 18 light, 14 dark) and signal against the selection colour
for a colour-blind person (8): so the type is never said by colour alone. The square and the triangle say it at every
terminal, the arrowheads along a signal wire, the thickness on a bus; the Net panel writes the type in words. A dark blue
cannot be dark on a dark sheet: there it is the same hue made light.

## 4. Converters

| Pair | Offered first | Then (Tab) |
| --- | --- | --- |
| digital output to an electrical or signal terminal | Logic output | DAC (for a bus) |
| electrical or signal to a digital input | Logic input | Comparator, ADC (for a bus) |
| digital to digital of another width | Bus splitter or joiner, by which is wider | Bit select |
| shared to digital, digital to shared | Reader, Tri-state output | |

Which converter serves a pair, and in which order, is data of the types (section 8). The parts are rows of group
"Converters" in section 6. Sensible from the start: logic levels 0 V and 5 V, threshold 2.5 V, hysteresis 0.1 V, output
resistance 50 Ω, edge 1 ns, no delay; ADC and DAC of 8 bits over 0 to 5 V, the ADC sampled at the rise of its clock and
held to its range (a voltage outside reads the first or last code). An ADC and a DAC that take their range from a
reference terminal are parts of their own, so that the common one has no terminal to leave open.

## 4a. Time, edges and first values

The rule of every part of the library, those to come included:

1. **The state at time 0 is the operating point.** Nothing that happens while the circuit settles is an event. A source
   of events, such as a clock, makes each one a picosecond late, so that the level before an edge at time 0 is that of
   the operating point and the edge is seen, and two sources set to meet do meet.
2. **A part that keeps a value holds its first value until it takes an edge after the start**: in a transient, an edge at
   a time above 0; in a DC sweep, an edge after the first point. It learns this from the module `Started` of
   `logic.msl`, which every such part places. What acts on a level (a reset at once) acts at any time.
3. **A delay acts in a transient only.** An operating point and a DC sweep show the settled output, so a gate's delay is
   written `after timed(delay, looped)`, and a memory part's `after kept(delay)`.
4. **Everything starts settled, and what has a resting state starts in one.** At time 0 a gate gives the output its
   inputs call for, and its delay counts from then on, as ngspice begins a digital part: so a start makes no edge, and
   what a latch or a flip-flop made of gates clocks counts nothing. It is so in every analysis.
   - The simulator changes all gates at once, so some loops that can rest go round at the start. A start that ends in
     `E0501` or `E0506` before a row is written is looked for (`rest_search.rs`): of each loop that the fault names, as
     many gates are held as leave no loop in it (`loop_start.rs`). Then, in each loop, **one gate at a time**, in a
     fixed order, takes the level its inputs call for. When all of them hold what is called for, the loop rests: the run
     starts there, nothing moves and nothing is told.
   - A loop that comes back to a state it had left has no rest on that way: it is a ring. One gate of it alone is then
     held, at its declared level until its delay has passed, and a note names it: each gate held sends a change of its
     own round, and more would turn the ring faster than its delays allow. It is held only when no other loop at fault
     feeds the ring, which may settle once that one turns. The other analyses fail with a fault that asks for a
     transient.
   - A gate that holds a level acts in an operating point or a sweep once the first point has settled. One `Settled`
     module tells all gates of the sheet so (`settled` of the palette, joined to the `settled_port` of each), and it is
     placed only when the drawing has a closed loop with a gate on it: that depends on the wires alone, not on any
     value. An event of its own in each gate doubled the time of a transient of 200 gates or more.
   - Every level comes from Piperine's own start (the first row of the transient, or the operating point), so a loop
     through the analog circuit is searched like any other and no table of the parts is kept. What is held is a param of
     the run: `loop_param`, `level_param` and `level_signal` of the palette, `looped`, `starts` and `value` of the
     modules. Nothing is compiled again.
   - **Which gate, and the order:** the one with a delay without which the fewest parts are left going round, so that
     loops that share gates are started by a gate they share; then by the kind of part, its delay, and those before and
     after it along the loop. Neither names nor the order of drawing count; only gates alike in all of that are told
     apart by name. So of the two states of a latch of two equal gates, the names choose one.
   - `loops.rs` follows each output to the inputs on its net, and from a logic output through the analog circuit to the
     logic inputs that read it. The ground, the supplies and what an ideal source holds against them (`holds_voltage`)
     join nothing. A part the palette marks `memory` ends a way.
   - **Cost:** one flip-flop of six NAND gates took 4 starts, 24 of them one after another (336 parts) 27, 40 rings
     apart from one another 4, and random sheets of 20 to 200 gates 1 to 13; a start took 0.3 s with 16 parts and 1.5 s
     with 336, in a build that is not optimized. Only rings that each let the next one turn ask for one start each (45
     for 40 of them). At most 50 starts settle the loops (`MOST_STARTS`), or the fault says so and names what was held;
     50 more look for the rest, and a sheet not done by then is started as one of rings. The stage says which try it is.
   - The source holds no gate. Run by `piperine` alone, a latch with one side pressed starts right, and a ring, a latch
     with nothing pressed or a flip-flop of gates may end in `E0501`; the flags of its gates start it:
     `--param U1.looped=true`, and `--param U1.starts=false` for the other level.
5. **A logic input sees a level at the steps of the solver**: a signal that goes over and back within one step is not
   seen. The transient's largest step is there for that.
6. **A part that keeps a value has a delay of its own**, from an edge or a reset to its outputs: 1 ns as it is placed,
   and a typed 0 acts as 1 ps (`kept(delay)` of `logic.msl`). So what takes an edge reads what its data was before that
   instant, however many gates with no delay stand in either clock. In a DC sweep, where no delay acts, it does not
   hold. Every memory part to come declares `delay` with the default 1 ns in its module and its palette entry.
7. **A loop with no delay has no answer**: such a run fails, and the fault names the parts and asks for a delay in one of
   them, which may be the logic output. A fault away from every loop does not speak of one: a long chain through the
   circuit can use up the rounds the simulator gives one instant (20 between the circuit and the logic).
8. **What a result cannot show is said beside it.** A DC sweep of parts that keep a value says that no delay acts there,
   so that one may take a value a step early when a gate stands in its clock. A transient says which of them have a delay
   (`delay_param`) not below half the period of the fastest clock (`rate_param`) that gets to their clock input
   (`clock_port`) through gates; a clock that is a voltage has no period the sheet knows, and nothing is said.
9. **Names the simulator keeps** are refused as they are typed, and by the check of a drawing that has one: from all that
   is drawn, the words of MSL and what a source may import; from parts and nets, those the source itself writes (`v`,
   `i`, `emit`, `settle` and the natures); from parts alone, the constants and bare values of the standard library, such
   as `PI`, which reflection lists.

## 5. Results

```
| Signals          |  1V|   ╱‾‾╲      ╱‾‾╲                    vout        A 2.180 ms   B 2.430 ms
| ● vout        V  |   0|__╱    ╲____╱    ╲__                             692.8 mV     12.1 mV
| ● clk         D  | clk  ▁▁▁▁████▁▁▁▁████▁▁▁▁████▁▁▁▁████                0            1
| ● enable      D  | en   ▁▁▁▁▁▁▁▁▁▁████████████████████▁▁                0            1
| ● count [7:0] D  | cnt  ╳ 00 ╳ 01 ╳ 02 ╳ 03 ╳ 04 ╳ 05 ╳ 06 ╳             02           05       Δx 250 µs
| ○ pwm         D  |      0        1        2        3        4 ms                              1/Δx 4 kHz
```

- **A logic plot** is one more kind of plot (data of `plots`, as the other kinds): tracks of fixed height under each other.
  When a run has both, the first plot of a transient is the analog curves with the logic tracks under them, one time axis
  (AR-12 already shares the range and the cursors). A bit is a line at two heights; a bus is a band with its value
  written where there is room, hexadecimal first; the track's menu gives decimal, signed, binary.
- **Where the changes come from.** For each recorded digital net the generator writes, in the top module,
  `on a.changed() { emit("level_a", value: a); }`. Each record is a time and a value. They are kept beside the columns of a
  result as two files for each net, times and values, and a pyramid over the times as for the samples.
- **A window** of a track answers, for each column of pixels: one value, or "changes here" with the first and last value.
  A column with changes is drawn as a full block, so a pulse of one tick shows at every zoom (TW-18), as a peak of one
  sample does (AR-13). Changes at one time (microsteps) are one thin mark; the readout lists them.
- **Cursors** snap to an edge within eight pixels. Measurements of a track: period, frequency, duty, edges between A and B,
  time from an edge of one track to the next edge of another.
- **On the sheet** after an operating point: `1` or `0` beside a digital net, `0x2A` beside a bus, in the digital colour;
  the value of a signal as a plain number.
- **What each analysis gives of a digital net.** A DC sweep gives its settled level at each point. An AC run holds it at
  the operating point, so it has no curve (`small_signal` of the type in `types.json`): a probe on it is answered by one
  line with the result, and when only such probes are recorded the other nets are shown in their place.
- **A probe on a digital wire** is the same probe: its curve is a track. Ctrl+click on a digital net adds its track.

## 6. The library

154 new parts in 12 groups. Today's 46 parts stay as they are, and the 3 of `analyses-and-results` (two transformers,
the port) come beside them: 203 in the palette. Terminals: `E` electrical,
`D` digital (`D8` a bus, `Dn` of the part's width), `S` signal, `X` shared, `T` thermal; `>` marks a clock. "Made of":
`std` is Piperine's library used as it is; else the file of `catalog/library/` that carries the module. "Tried": **run**
means the module was written and run for this design; *form* means the same form as one that ran; *to try* means neither.
The last column is the delivery of section 9.

### Signal sources (11): `sources.msl`

| Part | Drawn as | Terminals | Params (starting value) | Tried | D |
| --- | --- | --- | --- | --- | --- |
| Constant | box with its value | y S | Value (1) | run | 5 |
| Step | box, a step | y S | Step time (1 ms), Initial value (0), Final value (1), Rise time (1 µs) | run | 5 |
| Ramp | box, a slope | y S | Slope (1 /s), Start time (0 s), Initial value (0) | form | 5 |
| Sine wave | box, a sine | y S | Amplitude (1), Frequency (1 kHz), Phase (0°), Offset (0) | run | 5 |
| Pulse train | box, pulses | y S | Low value (0), High value (1), Period (1 ms), Duty (50 %), Delay (0 s) | form | 5 |
| Triangle wave | box, a triangle | y S | Amplitude (1), Frequency (1 kHz), Symmetry (50 %; 100 % is a sawtooth) | form | 5 |
| Chirp | box, a widening sine | y S | Amplitude (1), Start frequency (100 Hz), End frequency (10 kHz), Sweep time (10 ms) | run | 5 |
| Random number | box, noise | y S | Standard deviation (1), Mean (0), Sample time (100 µs), Seed (1) | run | 5 |
| Time | box, a clock face | y S | none | form | 5 |
| From table | box, joined points | y S | Points: a grid or a file of time and value; Between points (linear, hold, smooth); After the end (hold, repeat) | run (a file) | 7 |
| Three-phase sine | box, three sines | a, b, c S | Amplitude (1), Frequency (50 Hz), Phase (0°) | form | 8 |

The electrical sources of today stay (DC, AC, pulse, sine, exponential, PWL, FM, AM); the PWL source gains "Points from a
file" with From table (delivery 7).

### Maths (16): `maths.msl`

| Part | Drawn as | Terminals | Params | Tried | D |
| --- | --- | --- | --- | --- | --- |
| Sum | circle with a sign at each input | u1..uN, y S | Signs (`+−`; their count is the number of inputs, 2 to 6) | run (N inputs) | 5 |
| Gain | triangle with its value | u, y S | Gain (1) | run | 5 |
| Product | box `×` | u1..uN, y S | Inputs (2) | form | 5 |
| Divide | box `÷` | u1, u2, y S | none; a divisor of 0 stops the run with the part's name | form | 5 |
| Absolute value | box `\|u\|` | u, y S | none | form | 5 |
| Sign | box | u, y S | none | form | 5 |
| Minimum, Maximum (2 parts) | box `min`, `max` | u1..uN, y S | Inputs (2) | form | 5 |
| Square root | box `√` | u, y S | none; a negative input stops the run with the part's name | form | 5 |
| Power | box `uⁿ` | u, y S | Exponent (2) | form | 5 |
| Exponential, Logarithm (2 parts) | box `eᵘ`, `ln` | u, y S | Base (e, 10) | form | 5 |
| Trigonometric function | box with the function's name | u, y S | Function (sin, cos, tan, asin, acos, atan, sinh, cosh, tanh) | form | 5 |
| Angle of two (`atan2`) | box | y, x, out S | none | form | 5 |
| Rounding | box | u, y S | To (nearest, down, up, toward zero) | form | 5 |
| Bias | box `+c` | u, y S | Bias (0) | form | 5 |

### Continuous (11): `continuous.msl`

| Part | Drawn as | Terminals | Params | Tried | D |
| --- | --- | --- | --- | --- | --- |
| Integrator | box `1/s` | u, y S | Initial value (0), Gain (1), Lower and Upper limit (none) | run (`idt`) | 5 |
| Integrator with reset | box `1/s` and a reset pin | u S, reset D, y S | as above, Value at reset (0) | form | 5 |
| Derivative | box `s` | u, y S | Gain (1), Filter time constant (0 s) | run (`ddt`) | 5 |
| First-order lag | box `1/(1+sT)` | u, y S | Time constant (1 ms), Gain (1) | run | 5 |
| Second order | box with its curve | u, y S | Natural frequency (1 kHz), Damping (0.7), Gain (1) | run | 5 |
| Lead-lag | box | u, y S | Lead time (1 ms), Lag time (0.1 ms), Gain (1) | form | 5 |
| Transfer function | box with the fraction written | u, y S | Numerator, Denominator: coefficients from the highest power, as in MATLAB (`1`, `1e-3 1`) | run (`laplace_nd`) | 5 |
| Zeros and poles | box | u, y S | Zeros, Poles (rad/s, real and imaginary), Gain | form (`laplace_zp`) | 5 |
| State space | box `ẋ = Ax + Bu` | u, y S | A, B, C, D as grids; Initial state | run (order N) | 7 |
| PID controller | box `PID` | error, y S | Proportional (1), Integral (0 /s), Derivative (0 s), Derivative filter (100), Lower and Upper limit, Anti-windup (off, clamp, back-calculation) | run (PI, D, limits, back-calculation) | 5 |
| Transport delay | box `e^(−sT)` | u, y S | Delay (1 ms) | run (`delay`) | 5 |

### Discontinuities (7): `discontinuities.msl`

| Part | Drawn as | Terminals | Params | Tried | D |
| --- | --- | --- | --- | --- | --- |
| Saturation | box, its curve | u, y S | Lower limit (−1), Upper limit (1) | run | 5 |
| Dead zone | box, its curve | u, y S | Start (−0.1), End (0.1) | run | 5 |
| Relay (hysteresis) | box, its loop | u, y S | Switch-on level (0.5), Switch-off level (−0.5), Output when on (1), when off (0) | run | 5 |
| Rate limiter | box, a slope | u, y S | Rising rate (1000 /s), Falling rate (1000 /s) | run (`slew`) | 5 |
| Quantiser | box, stairs | u, y S | Step (0.1) | run | 5 |
| Backlash | box, its loop | u, y S | Width (0.1), Initial output (0) | to try | 5 |
| Coulomb and viscous friction | box, its curve | u, y S | Offset (1), Gain (1) | form | 5 |

### Discrete (7): `discrete.msl`

| Part | Drawn as | Terminals | Params | Tried | D |
| --- | --- | --- | --- | --- | --- |
| Zero-order hold | box, stairs | u, y S | Sample time (100 µs) | form | 5 |
| Unit delay | box `z⁻¹` | u, y S | Sample time (100 µs), Initial value (0) | run | 5 |
| Discrete integrator | box `T/(z−1)` | u, y S | Sample time, Method (forward, backward, trapezoid), Initial value | form | 5 |
| Discrete transfer function | box with the fraction in z | u, y S | Numerator, Denominator, Sample time | run (`zi_nd`) | 5 |
| Moving average | box | u, y S | Samples (8), Sample time | form | 5 |
| Discrete PID | box `PID(z)` | error, y S | as the PID, and Sample time | form | 5 |
| Discrete derivative | box `(z−1)/Tz` | u, y S | Sample time, Gain | form | 5 |

### Logic (45): `logic.msl`; symbols in the IEEE shapes for gates, else a box with named pins

| Part | Terminals | Params | Tried | D |
| --- | --- | --- | --- | --- |
| Buffer, Inverter (2) | a, y D | Delay (0 s) | form | 1 |
| AND, OR (2) | a1..aN, y D | Inputs (2, up to 8), Delay | run (AND) | 1 |
| NAND, NOR, XOR, XNOR (4) | a1..aN, y D | Inputs (2), Delay | form | 3 |
| D flip-flop | d, clk >, reset D; q, q̄ D | Reset (at once, at the clock), Edge (rising, falling), Delay | run | 1 |
| D flip-flop with enable and set | d, clk >, enable, set, reset; q, q̄ D | as above | form | 3 |
| JK flip-flop, T flip-flop (2) | j, k or t, clk >, reset; q, q̄ D | as above | form | 3 |
| SR latch, D latch (2) | s, r or d, enable; q, q̄ D | Delay | form | 3 |
| Counter | clk >, reset, enable, up D; q Dn, carry D | Bits (4), Counts to (2ⁿ−1), Start value | run (plain) | 3 |
| Counter with load | and load D, data Dn | as above | form | 3 |
| Register | d Dn, clk >, enable, reset; q Dn | Bits (8) | form | 3 |
| Shift register | in, clk >, reset D; q Dn, out D | Bits (8), Direction | form | 3 |
| Multiplexer | a, b (or 4, 8) Dn; select D or D2, D3; y Dn | Inputs (2, 4, 8), Bits (1) | form | 3 |
| Demultiplexer | a Dn, select; y1..yN Dn | Outputs (2, 4, 8), Bits | form | 3 |
| Decoder | a Dn; y1..y2ⁿ D | Bits (2), Active (high, low) | form | 3 |
| Priority encoder | a1..aN D; y Dn, valid D | Inputs (4) | form | 3 |
| Adder, Subtractor (2) | a, b Dn, carry in D; sum Dn, carry out D | Bits (4) | form | 3 |
| Magnitude comparator | a, b Dn; equal, less, greater D | Bits (4), Signed (no) | form | 3 |
| Bus splitter | bus Dn; one output for each group | Bits, Groups (one bit each; `8, 8` or `4, 1, 3`, low bits first) | run (one bit) | 3 |
| Bus joiner | one input for each group; bus Dn | Bits, Groups (as the splitter) | form | 3 |
| Bit select | bus Dn; y Dm | From bit, To bit | run | 3 |
| Clock | q D | Frequency (1 kHz), Duty (50 %), Delay (0 s), Starts (low) | run | 1 |
| Logic constant | q D | Level (low, high) | form | 1 |
| Bus constant | q Dn | Value (`0x00`), Bits (8) | form | 3 |
| Pulse (one shot) | q D | Starts at (1 ms), Width (1 ms) | form | 3 |
| Bit pattern | q D | Pattern (`0110`), Bit time (1 ms), Repeat (yes) | form | 3 |
| Pseudo-random bits | clk >; q D | Length (7), Seed | form | 3 |
| Delay | a, y D | Delay (10 ns), Kind (carries every pulse, drops shorter pulses) | form (`inertial` of the std) | 3 |
| Edge detector | a; y D | Edge (rising, falling, both), Pulse width (one tick) | form | 3 |
| Monostable | trigger; q D | Pulse width (1 ms), Starts again while high (no) | form | 3 |
| ROM | address Dn; data Dm | Contents: a grid or a file in hexadecimal; Address bits, Data bits | form (`parse_hex`) | 7 |
| Truth table | a1..aN; y D | Inputs (2, up to 6); Output for each row, filled in a grid | run | 7 |
| State machine | clk >, reset, x D; y D, state Dn | States; for each state: next when low, next when high, output; filled in a grid | run | 7 |
| Tri-state output | a, enable D; y X | Delay | run (`Tribuf` of the std) | 9 |
| Pull-up, Pull-down, Keeper (3) | w X | none | std, read | 9 |
| Reader | w X; y D | Reads Z and X as (low, high) | run | 9 |

### Converters (17): `converters.msl`

| Part | Drawn as | Terminals | Params | Tried | D |
| --- | --- | --- | --- | --- | --- |
| Logic input | box, a threshold mark | a E; d D | Threshold (2.5 V), Hysteresis (0.1 V); it loads its net with nothing | run | 1 |
| Logic output | box, `0→5 V` | d D; y E | Low level (0 V), High level (5 V), Output resistance (50 Ω), Delay (0 s), Rise and fall time (1 ns) | run | 1 |
| Comparator | op-amp shape, a square output | plus, minus S; d D | Hysteresis (0 V), Delay (0 s) | form | 6 |
| Level shifter | box, two levels | a E; y E | Threshold, Hysteresis, Low and High level out, Output resistance, Delay, Rise and fall time | form (the buffer of the earlier work, read) | 6 |
| ADC | box `ADC` | a E, clk > D; code Dn | Bits (8), Lowest input (0 V), Highest input (5 V), Conversion delay (0 s), Code (plain, two's complement) | run | 6 |
| ADC with reference | and ref E | Bits, Conversion delay, Code | form | 6 |
| DAC | box `DAC` | code Dn; y S | Bits (8), Lowest output (0), Highest output (5), Settling time (1 µs), Code | run | 6 |
| DAC with reference | and ref E | Bits, Settling time, Code | form | 6 |
| Sample and hold | box, a switch and a capacitor | u S, clk > D; y S | Samples at (rising edge, while high) | run | 6 |
| PWM | box, a ramp and pulses | duty S; q D | Frequency (20 kHz), Carrier (sawtooth, triangle), Duty of 1 is (1) | run (sawtooth) | 6 |
| Oscillator set by a signal | box `VCO` | u S; q D | Centre frequency (1 kHz), Gain (1 kHz per unit) | form (`idtmod`) | 6 |
| Voltage sensor | circle `V` with an arrow out | p, n E; y S | Gain (1) | form | 6 |
| Current sensor | circle `A` with an arrow out | p, n E; y S | Gain (1) | run | 6 |
| Voltage from a signal | source with an arrow in | u S; p, n E | Gain (1 V per unit) | form | 6 |
| Current from a signal | source with an arrow in | u S; p, n E | Gain (1 A per unit) | form | 6 |
| Number from a bus, Bus from a number (2) | box | bus Dn; y S (and the reverse) | Bits, Signed (no) | form | 6 |

### Lookup tables (3): `tables.msl`

| Part | Terminals | Params | Tried | D |
| --- | --- | --- | --- | --- |
| Lookup table | u, y S | Points: a grid or a file; Between points (linear, smooth, nearest); Outside (hold, extend, stop the run) | run | 7 |
| Lookup table of two inputs | u1, u2, y S | Rows, Columns, Values: a grid or a file | to try | 7 |
| Nonlinear resistor | p, n E | Points of voltage and current, as above | form | 7 |

### Switches (7): `switches.msl`

| Part | Terminals | Params | Tried | D |
| --- | --- | --- | --- | --- |
| Switch | p, n E | State (open, closed), Resistance closed (10 mΩ), open (1 GΩ) | form | 8 |
| Switch set by logic | p, n E; control D | Closed when (high, low), Resistances | run | 8 |
| Changeover switch set by logic | common, a, b E; control D | Resistances | form | 8 |
| Timed switch | p, n E | Closes at (1 ms), Opens at (none), Resistances | form | 8 |
| Signal switch | a, b S; select D; y S | none | form | 8 |
| Signal selector | u1..uN S; select Dn; y S | Inputs (4) | form | 8 |
| Threshold switch | a, b, control S; y S | Threshold (0.5) | form | 8 |

The voltage- and current-controlled switches of SPICE stay in "Controlled".

### Measuring (10): `measuring.msl`

| Part | Terminals | Params | Tried | D |
| --- | --- | --- | --- | --- |
| Mean over a window | u, y S | Window (1 ms) | run | 6 |
| RMS over a window | u, y S | Window (20 ms) | form | 6 |
| Peak hold, Minimum hold (2) | u S, reset D; y S | none | form | 6 |
| Power sensor | p, n E (in series), sense E; y S | none: voltage times current | form | 6 |
| Frequency meter | u S; y S | Level crossed (0), Hysteresis | form (`last_crossing`) | 6 |
| Phase between two signals | a, b S; y S (degrees) | Level crossed (0) | form | 6 |
| Duty meter | d D; y S | none | form | 6 |
| Edge counter | d D, reset D; count Dn | Bits (16), Edge | form | 6 |
| Stop the run | d D | Message; the run ends when the input goes high | form (`finish` of the std) | 6 |

### Power electronics (13): `power.msl`

| Part | Terminals | Params | Tried | D |
| --- | --- | --- | --- | --- |
| Ideal diode | a, k E | Forward voltage (0.7 V), On resistance (10 mΩ), Off resistance (1 GΩ) | form | 8 |
| Ideal switch with diode | c, e E; gate D | On resistance, Forward voltage of the diode | form | 8 |
| Half bridge | plus, minus, out E; high, low D | as the switch | run (two switches) | 8 |
| Full bridge | plus, minus, a, b E; four gates D | as the switch | form | 8 |
| Three-phase bridge | plus, minus, a, b, c E; gates D6 | as the switch | form | 8 |
| Gate driver | pwm D; high, low D | Dead time (100 ns) | form | 8 |
| Three-phase PWM | a, b, c S; gates D6 | Frequency (10 kHz), Dead time | form | 8 |
| Three-phase source | a, b, c, neutral E | Voltage (230 V RMS, phase to neutral), Frequency (50 Hz), Phase, Series resistance and inductance | form | 8 |
| Ideal transformer | p1, n1, p2, n2 E | Turns ratio (1); passes DC, has no inductance | form | 8 |
| DC motor | plus, minus E; speed S (rad/s); load S (N·m) | Armature resistance (1 Ω), inductance (1 mH), Torque constant (0.05 N·m/A), Inertia (10 µkg·m²), Friction | run | 8 |
| Permanent-magnet motor | a, b, c E; speed, angle S; load S | Phase resistance, inductance, Flux, Pole pairs, Inertia, Friction | to try | 8 |
| Induction motor | a, b, c E; speed S; load S | Stator and rotor resistance and leakage, Magnetising inductance, Pole pairs, Inertia | to try | 8 |
| Constant-power load | p, n E | Power (10 W), Lowest voltage (1 V) | form | 8 |

The transformer with inductances and the one with a centre tap are parts of `analyses-and-results` and stay there.

### Thermal (7): `thermal.msl`, delivery 9

| Part | Terminals | Params | Tried |
| --- | --- | --- | --- |
| Thermal resistance | a, b T | Resistance (10 K/W) | run |
| Thermal mass | a T | Heat capacity (1 J/K), Starts at (27 °C) | form |
| Ambient | a T | Temperature (27 °C) | form |
| Heat source | a T; u S | Watts for each unit (1) | form |
| Temperature sensor | a T; y S (°C) | none | form |
| Heating resistor | p, n E; heat T | Resistance (100 Ω), Temperature coefficient (0 /K) | run |
| Thermal switch | p, n E; sense T | Opens above (80 °C), Closes below (60 °C) | form |

### Passive, Sources and the other groups of today (46, unchanged) and Magnetic and ports (3, of `analyses-and-results`)

**Judged not to belong**: parts by number and their datasheet models; RF blocks; subsystems, "Goto" and "From" (a label
does it); scopes and displays; boxes that take a typed equation or code (the next feature brings sources by equation);
signals that carry vectors; fixed-point types; batteries, solar cells and fuel cells with chemistry (they need data of a
real part); mechanical and hydraulic networks; RAM and processors; a state chart beyond the table.

## 7. The palette

```
┌ Palette ───────────────────────┐      while a digital wire is in hand:
│ 🔍 search          [★] [recent]│      ┌ Palette: joins this wire ▪ digital ──┐
│ ★ Resistor  ★ Clock  ★ Sum     │      │ Logic                               │
│ ● ELECTRICAL                   │      │   AND   OR   Inverter   D flip-flop │
│   Passive  Sources  Diodes     │      │   Counter   Register   ...          │
│   Transistors ▸  Amplifiers    │      │ Converters                          │
│   Controlled  Switches  Lines  │      │   Logic output   DAC   Duty meter   │
│   Power electronics            │      │ Switches                            │
│ ▪ DIGITAL                      │      │   Switch set by logic               │
│   Logic ▸ gates, memory,       │      └─────────────────────────────────────┘
│     counters, buses, sources   │
│ ▸ SIGNAL                       │
│   Sources  Maths  Continuous   │
│   Discontinuities  Discrete    │
│   Lookup tables  Measuring     │
│ ⇄ CONVERTERS                   │
│ ♨ THERMAL                      │
└────────────────────────────────┘
```

- A group stands under the type most of its terminals have; "Converters" is its own heading. A heading shows the
  type's colour and terminal shape, so the palette teaches the legend. Bipolar, MOSFET, JFET, power and SOI MOSFET fold
  under "Transistors". A group opens in place; one stays open.
- Search runs over every group at once: title, other names from data ("flip-flop" finds "D flip-flop", "limit" finds
  Saturation, "inverter" finds NOT), param titles and the simulator's names. Enter places the first. A hit by the name of a param ranks below every hit by
  a part's own names, stands apart ("Has a parameter named ...") and is never what Enter takes while a hit by name
  exists: a part found by a param alone is taken only when the arrows chose it. A title and another name answer
  equally well, and of two that do, the part the wire in hand joins directly comes first, then the order of the
  catalog, which has the plain part of a family first. When only params match, a line says to choose with the arrows. Two letters are not looked
  for inside a word, and a search of blanks alone is no search.
- A star on a part makes it a favourite; favourites and the eight last placed are a strip at the top. They belong to
  the person, not the project, and are kept with the app's settings.
- While a wire is in hand the palette lists only parts with a terminal that the wire can join, directly first, through
  a converter never. A part taken from it is placed with that terminal on the wire's end: draw, pick, done. A search is
  wider than the list: a part the wire reaches through a converter counts as joining there, marked with the converters'
  sign, so that `resis` and Enter take the Resistor for a digital wire. Where it is put down the part lies and the
  converter is offered, as when the wire is drawn to its terminal; one Undo takes part, converter and wires. The groups,
  the favourites and the last placed stay with the parts that join directly, which keeps them short.
- What a wire in hand has laid is kept with it (`Laid`): the pieces, as the steps of the grid they cover, and the
  drawing and history of before the first one. A part that cannot join the wire takes it back only when nothing was
  edited since that first piece: the drawing and its history are then those of before, exactly, cuts and junctions and
  all, with the settings of the runs as they are now. When anything else was done among or after the pieces, a part
  laid included, the wire is not taken back and nothing is removed from the drawing: it stays, and the notice says so.
  Every way of letting the wire go passes through `Editing.release`; what is said is read off the drawing.

## 8. Code

**A type is data.** `catalog/types.json`, one entry for each type:

```json
{"id": "digital", "title": "Digital", "natures": ["Bit", "Bit<UInt<{width}>>"], "rank": 0, "joins": ["digital"],
 "directed": true, "drivers": "one", "terminal": "square", "line": {"token": "wire-digital", "wide_from": 2},
 "probe": {"letter": "D", "unit": "", "current": false}, "value": "level", "plot": "logic", "records": "changes",
 "converters": {"electrical": {"from": ["logic-output", "dac"], "to": ["logic-input", "comparator", "adc"]}}}
```

- `natures` ties a port's type, as reflection gives its text, to a type of the editor, and is what the generator writes
  for a net. A port whose nature no entry names is refused by name when the catalog is built (fail loud).
- `Netlist` gains the type of each net by the rule of section 2 and the faults of TW-08 to TW-10, all read from this
  data: it knows ranks, joins and the number of drivers, and no type by name.
- The canvas reads the shape and the line of a type; `theme.css` holds one pair of colours for each token.
- `ModuleSpec.ports` becomes a list of a name, a nature, a direction and a length, from the POM. Which ports of a
  signal box drive (Piperine has no `out` on them) is `"drives": ["y"]` in the part's entry. A test elaborates every
  part with each output on a net of its own and each input on a constant: Piperine's `E0242` then fails the test where
  the list is wrong.
- A part's terminals may depend on a param: `"repeats": {"port": "a", "count": "inputs"}` in the part and a rule in its
  symbol for where repeated pins go. The generator writes an array port from its pins in order and gives the module its
  length (`AndGate::<3>([a, b, c], y)`), for any part.
- A param's editor is data: `number`, `choice`, `list`, `grid`, `file`. A file is copied to `src/` and read by
  `include_str`.
  As built (delivery 7): the file is copied to `tables/`, and Volterine reads it and writes its numbers into the
  source instead of `include_str` and `parse_table`, which take no header: the units of a column (`time [ms]`) would be
  lost or the file would have to be rewritten. The project still runs without Volterine, and the circuit a result is
  told against holds the numbers, so a file edited by hand marks the result as old.

**What is general for a later type**: the type of a terminal from reflection; the net's type and its faults; the wire's
look; the join rule and the converters offered; the probe's letter and unit; the value shown on the sheet; the plot a
recorded net gets; how it is recorded. A mechanical type would be one entry of `types.json`, a library file and its
parts. A guard holds that no id of a type, a part or a group is written in `crates/core/src` or `ui/src`, as it holds
today for parts.

**So that two people can add parts at once**: `palette.json` and `symbols.json` become folders, one file for each group
(`catalog/palette/logic.json`, `catalog/symbols/logic.json`), read in the order of `catalog/groups.json`. The library is
one MSL file for each group, and one test file for each.

| New or changed | Where | Owner of |
| --- | --- | --- |
| `WireTypes`, `WireType` | `crates/core/src/wire_types.rs`, `ui/src/model/WireTypes.ts` | `types.json`: ranks, joins, looks |
| `PortSpec` in `ModuleSpec` | `crates/core/src/piperine.rs` | a port's nature, direction and length |
| net types, drivers | `crates/core/src/netlist.rs`, `ui/src/model/Connectivity.ts` | the type of a net and its faults |
| `Library` | `crates/core/src/library.rs` (named by `analyses-and-results`) | the carried MSL and what a design uses of it |
| `Joining` | `ui/src/model/Joining.ts` | what a wire in hand may end on, and the converter offered |
| `ChangeWriter`, tracks in `ResultStore` | `crates/core/src/results/` | the changes of a digital net and their windows |
| `LogicTrack` painter | `ui/src/plot/` | a track, a bus band |
| `PaletteView`, `Favourites` | `ui/src/model/` | groups by type, the filter of a wire in hand, the strip |

`design.json` stays at its version: it gains no field. A part of a newer catalog in an older Volterine is refused by
its name, as today.

## 9. Order of delivery

Each is merged alone and leaves the app better. Sizes are against delivery 1 of `analyses-and-results` (large).

| | Piece | Size | What the user can do after it |
| --- | --- | --- | --- |
| 1 | Types on the sheet: `types.json`, reflection of ports, the net's type, colours and shapes, joins refused with a word, faults of drive, labels, probes, generation by type; nine parts (clock, constant, buffer, inverter, AND, OR, D flip-flop, logic input, logic output) | medium | Draw and run a sheet of logic and a mixed sheet; see digital as steps in today's plot |
| 2 | The converter offered on the spot; the palette by type, search over all, favourites, the filter of a wire in hand; catalog split by group | medium | Draw a mixed sheet without leaving the wire; find a part in two steps |
| 3 | The logic library (but for tables and shared nets), buses with a width, splitter and joiner | medium | Counters, registers, adders, multiplexers on buses |
| 4 | Logic tracks under the curves, buses in hexadecimal, cursors on edges, logic measurements, values of digital nets on the sheet | medium | Read a timing diagram against the analog curves |
| 5 | The signal type; sources, maths, continuous, discontinuities, discrete | medium | Draw a control loop of boxes around a circuit |
| 6 | Converters of N bits, sample and hold, PWM, sensors, measuring | medium | ADC and DAC chains; measure RMS, frequency, duty on the sheet |
| 7 | Tables: the grid and file editors of Properties; lookup tables, from table, state space, ROM, truth table, state machine | medium | Fill in a table or point at a file |
| 8 | Switches and power electronics | medium | A half bridge with a motor and a controller |
| 9 | Shared and thermal types, by data alone | small | Tri-state buses; heat of a part |
| 10 | Polish (the user, 2026-12-28; `ROADMAP.md`, piece 10): a Fable surveys the whole program for its use and its speed, as a newcomer and as a daily user, with measures; the user approves the list; Sonnets repair | medium | Work without reading a manual or waiting |
| 11 | Releases (the user, 2026-12-28; `ROADMAP.md`, piece 11): the gate on every change, packages from a version tag, a zip that stands alone, the icon. To be specified when its turn comes | medium | Download it and start |

**At the same time, without treading on each other.** Delivery 1 goes alone: it changes `netlist.rs`, the generator and
the canvas. After it:

- 2 (the front end's palette and wiring) with 3 (library, symbols, tests: no code of the editor).
- 4 (the results path and the plot) with 5 (one entry of `types.json`, library files, symbols).
- 6 with 8 (each its own library, palette and symbol files, once 2 has split the catalog).
- 7 after 5; 9 after 4 and the next pin of Piperine.

**Where the deliveries of `analyses-and-results` fit.** Its delivery 2 (operating point on the sheet) goes on as it is;
delivery 4 here adds the values of digital and signal nets to it. Its delivery 3 becomes the transformer and the port
alone and goes on. Its deliveries 4, 5 and 6 keep their content and are a second lane beside this feature, since they
touch the run dialog, the expressions and the board, not the catalog or the canvas:

```
lane A (sheet, catalog):   TW 1 ──► TW 2 ──► TW 5 ──► TW 7 ──► TW 9 ──► TW 10 ──► TW 11
lane B (results):          AR 4 ──► TW 4 ──► AR 5 ──► AR 6
parts alone, when free:    TW 3, TW 6, TW 8   (after TW 1; TW 6 and TW 8 after TW 2)
```

What types change in them: AR 4 names the parts an analysis cannot treat from the new library too, and says that logic
is held still in AC, noise and the other small-signal runs; AR 5 adds the logic measurements of section 5 and writes a
track to CSV as its changes; AR 6 has the logic plot as one more kind on the board.

## 10. What is reused of the logic parts with electrical terminals

That work is on `feature/transformer-and-logic` and not yet merged: 25 modules written, each with electrical ends.

| Of it | Becomes |
| --- | --- |
| Transformer, transformer with a centre tap, port | unchanged; they are delivery 3 of `analyses-and-results` |
| `LogicInput`, `LogicOutput`, `LogicSwitchedOutput` | the converters Logic input, Logic output and (delivery 9) Tri-state output, their levels in volts and no longer a part of a supply |
| The `digital` block and the inner `Bit` signals of each of the 20 logic parts | kept as written; the ports become `in` and `out` of `Bit`, the instances of the two ends and the seven electrical params go (the counter falls from 41 lines to about 15) |
| The buffer with electrical ends | the Level shifter, whole |
| The truth table and the sequence held for each part (AR-40) | the same expected tables; the stimulus is digital sources, so the tests run with no analog solve |
| The IEEE shapes drawn in `symbols.json` | the same strokes; the pins take the square from their type |
| The generator's rule for an array port | the same rule (`repeats`, section 8) |
| Supply, threshold, hysteresis and resistances as params of every gate; the caption of the supply | gone |

## 11. Tests

- Core: the type of a net for every pair of types of `types.json`; each fault of TW-08 to TW-10 by its text and place;
  the source of a logic sheet, a box sheet and a mixed sheet as whole texts; every sample project of before this feature
  generates the same text.
- Library: every module checked; each part run against its table, sequence or formula (the numbers of section 1 among
  them); the list of drives of every part; no param named by a keyword.
- Model (`vitest`): what a wire in hand may end on; the converter offered for each pair; the palette's filter; a track's
  window with one pulse in a million changes at every zoom.
- Browser: draw digital on analog, Enter, one Undo; a project of before opens the same; light and dark.
- Speed: TW-32, in the program of the speed figures, at the end and not in the gate.

## 12. Questions for the user

1. **Three types, or two?** Recommended: three, with a signal type for the boxes. Example: `[step]→(+−)→[PID]→` reads as
   a diagram with arrows, and a second output on a wire is flagged as you draw. With two types the same boxes have
   electrical pins and look like circuit parts.
2. **Digital on analog: offer the converter, or only refuse?** Recommended: offer it on the spot. Example: you drag the
   flip-flop's `q` to a resistor; "Logic output (0 V, 5 V, 50 Ω)" appears as a ghost, Enter places it.
3. **Signal on electrical with no converter?** Recommended: yes, as Piperine allows. Example: the PID's error input sits
   straight on `vout`. The other way: a "voltage sensor" is asked for each time.
4. **Logic levels: on each converter, or one for the sheet?** Recommended: on each converter, starting at 0 V and 5 V.
   Example: a 3.3 V output is set on that part. One setting for the sheet waits for the variables of the next feature.
5. **The order: types and logic first (lane A) with the analyses beside (lane B)?** Recommended: yes. Example: after
   delivery 1 you draw a counter into a transistor; noise and S parameters arrive from the other lane meanwhile.
