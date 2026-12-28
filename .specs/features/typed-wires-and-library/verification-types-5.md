# Typed wires and library, delivery 1 (TW1): verification 5

Verdict: **FAIL**, on one point (F13). Rings, latches, clocks and everything with no loop are right, to the picosecond, against an
event simulator written for this verification. What is wrong is the start of a flip-flop built of gates: in some of its usual
forms it moves by itself before any clock, and what it clocks counts one.

Judged: `feature/wire-types` at 93abb14, by an agent that wrote and judged none of it before, through the commands of the browser
shell and in headless Chrome.

## The fault

**F13. A flip-flop built of gates makes an edge at the start, and what it clocks counts it.** The class of F10, one step larger.
1. A push button that rests at 5 V and is down from 1 ms for 0.5 ms each 2 ms, into a Logic input.
2. The edge-triggered flip-flop of six NAND gates (the 7474), clocked by it, its `q_bar` back to its data. Each NAND is an AND with a
   delay of 5 ns and an Inverter with none, for the palette has no NAND.
3. Its `q_bar` clocks a D flip-flop of the palette, with an Inverter from `q` to `d`. Run a transient of 8 ms.
- Seen: `q` starts at 1 and falls at 0.015 µs; `q_bar` rises at 0.010 µs; the counter goes to 1 at **0.011 µs**, a millisecond before
  the button is touched. At the first release (1.5 ms) it does not count, for `q_bar` falls there.
- Expected: at rest until 1.5 ms. Design 4a.4: everything starts settled, a start makes no edge, what has a resting state starts in it
  and what it clocks counts nothing. **ngspice 47** (six `d_nand` of 5 ns, a clock that rests high, a `d_dff` on `q_bar`): at rest from
  time 0, `q` 0 and `q_bar` 1, and the counter's first change is at the first edge of `q_bar` that a clock edge causes.
- Three of them one after another (a ripple counter), clock high at rest, first edge at 3 µs: the count goes **7 to 0** within 0.035 µs.
- Told only as "...: on a loop that does not settle by itself, so each holds its starting level". Nothing says that a value moved,
  and the sentence is not true of this circuit, which has two resting states.

Which forms, with the clock's first edge at 3 µs, `q` clocking one flip-flop and `q_bar` another:

| Flip-flop | Clock at rest | Delay on the AND or OR | On the Inverter | On both |
| --- | --- | --- | --- | --- |
| six NAND | low | right | right | right |
| six NAND | high | **false edge** | right | **false edge** |
| six NOR | low | right | **false edge** | **false edge** |
| six NOR | high | right | right | right |
| JK master and slave, of NAND | either | right | right | right |
| D master and slave, of NAND | low | right | right | right |
| D master and slave, of NAND | high | `q_bar` falls at 5 to 10 ns, no count | the same | the same |

- Cause: there are several loops in one, so three gates are held (`Bg, Cg, Qg`), each at the level a gate is declared with and not at one
  the circuit rests at. When they let go together the state moves to where it rests.
- With a clear input that is active at the start nothing is held and all of the forms tried are right.
- **The simulator does not find the rest because it changes all gates at once.** Changed one at a time, in the order they are
  drawn, all 24 forms of the table come to rest within 3 passes. So the smallest repair seems to be: look for a resting state that
  way first, start from it, and hold a gate only where there is none. Tried in the event simulator only, not in the program; the
  flag as it is holds only the declared level.

A counter that is off by one from the start is a small harm, and the flip-flop of the palette is right. It fails because the design
says in words that this does not happen, ngspice does not do it, and a flip-flop of gates is what one draws to learn what one is.

## What holds

**Loops.** Each run was compared, edge for edge, with the event simulator, given the gate that the note names.

| Tried | Measured | By hand |
| --- | --- | --- |
| Ring of 1, 1, 1 µs | 6.000000 µs | 6 |
| 1, 0 and 2.5; 0.3, 0.7, 1.1, 0.45 and 0; one of 2; 10, 20 and 30 ns: all on one sheet | 7; 5.1; 4; 0.12 µs | the same |
| Ring enabled by a clock; by a constant | gated at 6 µs a turn; 5 µs | the same |
| Ring in a ring | 8 µs: 3 high, 5 low | the same |
| Two rings joined by an AND; two crossed, which can rest | 6.4 µs and gated; rests | the same |
| Ring started at 5 µs by a voltage | first change 5.0005 µs, then 3 µs | 3 µs |
| Ring that clocks two dividers; ring of a chosen length; XOR on its own output | 6, 12, 24 µs; 6 then 2 µs; 4 µs | the same |
| NOR and NAND latches at rest, delays equal, unequal, one of 0 | rest until pressed, count nothing | the same |
| Both sides pressed and let go at once, delays equal, and 10 and 7 ns | both go on oscillating | ngspice too |
| Counter to 5 by an AND on the resets, of 0 and of 2 ns | 1 2 3 4 0 ... | the same |
| Divider by 3; shift register with feedback of 15 states | period 3; all 15, in order | the same |
| Relaxation oscillator, 10.05 kΩ and 1 nF, hysteresis 1 V, 1 ns | 8.1536 µs | 8.1538 µs |
| The timer of two thresholds with a latch | 14.881 µs | 14.838 µs and its delays |
| Eight flip-flops of six NANDs in a row, both delays | counts 0 to 18, one a clock | the same |

**No loop.** 28 random sheets (43 to 85 parts: gates, flip-flops on both edges, both resets, three clocks), 14 of them with no
loop but through a flip-flop and 14 where a gate may read any other; none had a gate held. 12 389 changes on some 2000 nets over 15 µs: every one
the same as the event simulator's. 24 more of gates that read one another at random: 14 with gates held, all the same.

**The project by `piperine` alone.** A divider and a mixed sheet (pulse, logic input, buffer, flip-flop, logic output, RC) give the same
changes as the app. A ring ends with `E0501` and runs with `--param I0.looped=true`, as the README says.

**The bound.** 10 rings that each let the next one turn: 3.6 s; 60: 23 s. 130 reach the 50 starts after 126 s of "running", and the
fault says so and names what is held. A stop during the starts took under 0.3 s and left no process.

**Clocks.** From 0.5 Hz (for 100 s) to 10 MHz, duty 1 to 99 %, both levels: period to 1 fs, duty exact, the level before an edge at 0
right. A divider with a typed delay of 0 counts right up to 400 GHz. Clocks set to
meet do, in 104 of 104 edges, and a flip-flop between them takes the value from before. Resets at once and at the clock, on both edges, meeting
an edge or not: as the event simulator. A clock as `d` of its own flip-flop: always the value before. The numbers of the README's fourth circuit hold: 1.391 V and 3.608 V.

**The note of the slow flip-flop** is there at half a period, also through a gate. It is silent for a clock that is a voltage and for a
flip-flop clocked by another: at 50 MHz neither lost an edge with delays of 15 and 25 ns. Pulses of 1 ns and of 0.1 ns through a
logic input were all taken.

**Analyses.** The operating point and the DC sweep up and down of a mixed sheet with flip-flops are right, with the note on the sweep; AC runs.

**As a person, with the pointer in Chrome.** The fourth circuit of the README and a ring of three were drawn, probed, run in the
analyses they have, saved and opened again, light and dark. Three wrong joins were refused, each with the converter that is missing; one label on
two types is flagged on both. Turn, copy, paste, undo and redo give back the drawing. No error in the page's console.

**Names.** More than 60 names, each as a part and as a net, those accepted run after: `if`, `let`, `module`, `gnd`, `é`, `PI`, `settle` are refused in plain words.
Names of parts and modules (`Clock`, `AndGate`, `logic`), of functions, and one of 300 letters run.

**Rules of the repository.** Trailers and headers of the 41 commits, no path of a machine or personal detail in the diff, no
suppression, no unchecked `expect` outside tests. README and ROADMAP say what is true once merged, apart from friction 2.

**The gate, once.** `cargo fmt`, `clippy` with no warning, `cargo test --workspace` 132 passed, ESLint and Prettier, `npm test` 110 of 111,
browser 76 of 76. The one that failed is a random test of `wires.test.ts` past its 5 s on this loaded machine (5.8 s); with
`--testTimeout=120000` the file passes whole, 15 of 15.

## Frictions

1. **A latch of gates at rest has no operating point, no DC sweep and no AC.** Two NOR gates of 10 ns with nothing pressed: all three are refused with
   "A loop needs a delay in one of its parts; with one, run it as a transient, which can start a loop that has no resting state".
   It has the delays and it has resting states; ngspice gives 1 and 0. So a circuit with such a latch in it cannot be given an AC run at all.
   Loud, and likely to be met. The repair of F13 would repair this.
2. `piperine` alone ends with `E0501` for that same latch, too. Design 4a.4 says that "run by `piperine` alone a latch rests", and the README
   speaks only of loops with no resting state. Loud, likely.
3. **A relaxation oscillator whose only delay is that of the Logic output is refused**, and told that "a loop needs a delay in one of its
   parts". It has one. With no delay at all, which is how the parts are placed, it is refused too: a few nanoseconds in the
   inverter make it run. Loud, likely; the words send one the wrong way.
4. Names of the language such as `if`, `let`, and `out` for a probe, are taken by the field and flagged on the sheet; `PI` and `é` are refused in the field. Parts named
   `bool` or `_` pass and fail at the run with the simulator's own message (`E0180`). Unlikely.
5. While the starts are tried the stage is "running" with no share and no word of the starts. It matters only for sheets of dozens of
   rings in a row. Unlikely.

## Not judged

The native window. The pictures of the README against the program. The values of an AC run of a mixed sheet. Clocks of more than 100 s. Buses, tracks and the converter offered on the spot, which are later deliveries.
