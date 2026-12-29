# Typed wires and library, delivery 3 (the logic library): verification 1

Verdict: **FAIL**. The tables and sequences of the 30 parts are right wherever the inputs are ordinary, and buses, splitter and joiner
carry every bit in order. Two parts give a wrong value without a word (F1, F2), a bus has no value in an operating point (F3), and two
ways the sheet offers do nothing or cannot work (F4, F5).

Judged: `1aa55bd`, `593a85a`, `157db0c`, `d5d2392` at `d5d2392`, by an agent that wrote none of it, on sheets of its own run through
the application's commands and with a real pointer in headless Chrome. The expected values come from a model of each part written apart
from its source.

## Findings, by weight

| # | Smallest case | Expected | Found |
| --- | --- | --- | --- |
| F1 | Counter (or Counter with load), 4 bits, Counts to 20, up, on a clock | Refused, as Start value 16 is (`E0317`) | Runs with no word and counts 0 to 4: 20 is cut to 4 bits (`value as UInt<N>`; `start` has a `where`, `counts_to` has none) |
| F2 | Edge detector as placed but for Edge = both; `a` high from 1.5 ns to 3 ns | Pulses at 2.5 to 3.5 ns and 4 to 5 ns | One pulse from 2.5 to 5 ns. On a clock of 400 MHz the output rises once and never falls |
| F2 | Edge detector, rising, Delay 2.5 ms, Pulse width 0.2 ms; rising edges at 1 and 3 ms | 3.5 to 3.7 and 5.5 to 5.7 ms | 3.5 to 5.7 ms |
| F2 | Monostable, Pulse width 0.5 ms, Delay 2.5 ms; edges at 1 and 3 ms | High for 0.5 ms at a time, from 3.5 ms | High from 3.5 to 6 ms. In both parts `until` is one time: an edge before the last pulse has ended moves the end of that one |
| F3 | Bus constant `0x2A` of 8 bits with a probe on its wire; operating point | 42 | "—" for the probe and the net, and "No problems". One bit has its value, and so has a bus of 2 bits or more in a transient and a DC sweep. `RunOutput::reading` takes only a cell that is a number, while a bus comes as text, which `Piperine::value` reads |
| F4 | Bus splitter of 8 bits, one bit each, a wire on `y[3]`; press "Halves" | Refused, naming the terminal (TW-40) | Nothing happens and nothing is said: `GroupsField` drops the answer of `commit` for its buttons. Typing the same groups does say it |
| F5 | A Register alone; "Place Logic constant on U1.d" in the list of problems | A constant that fits (TW-08): the Bus constant with the bits of the net | The click is refused: "`U2.q` is 1 bit wide and `U1.d` is 8 bits wide". So for every bus input left open: the one way out offered never works |
| F6 | Multiplexer with `y` on `a[0]`; Adder with `sum` on `a`; Counter with `carry` on `enable` | Refused naming the parts, asking for a delay in the loop (design 4a, 7) | Refused on the part, but in the simulator's words: "`E0339` undelayed definitions of `Top.M.a`, `Top.M.y` depend on each other across instances [...] (§8.2.3)". These parts have no delay, so the person is not told that a buffer with one is what helps |
| F7 | Decoder, All parameters, `at` = 2; Bus splitter, `from` = 1 (also Demultiplexer) | A param that is offered acts, or is not offered | The value is kept and does nothing: the generator writes its own over it. (light) |
| F8 | Bus splitter with Groups `4294967295,9` | "the groups add up to..." | The sum overflows: `analyze` panics and gives no answer; by the code, a release build wraps to 8 and accepts it. (light) |

F1 to F5 are to be repaired before the merge; F6 is a sentence; F7 and F8 are light.

## Requirements

| Requirement | Verdict | Why |
| --- | --- | --- |
| TW-03 a bus thicker, its width once | PASS | Light and dark; gone and back with its wire, Undo, save and reopen |
| TW-08 no output, two outputs, open inputs | FAIL | All are refused by name, but the offer on a bus is F5 |
| TW-09 two widths refused, the part offered | PASS | 8 to 4 offers splitter `4,4`, Tab bit select 0 to 3; 1 to 8 the joiner; one Undo takes it back. A group of 3 fed by 2 bits, a bus on a logic output and on a resistor are refused |
| TW-14, TW-13 earlier sheets | PASS | The expected sources of `tests/designs` are unchanged by the delivery and pass; the old modules of `logic.msl` have no line changed |
| TW-15 faults in plain words | FAIL | F6 |
| TW-25 the parts, their terminals and params | PASS | But for F7 |
| TW-26 titles | PASS | The titles' tests |
| TW-27, TW-40 terminals not taken in silence | FAIL | Typed: right. By the buttons: F4 |
| TW-29 what each part does | FAIL | F1, F2, F3 |

## What was seen right

- **No memory** (one sheet, 300 random patterns): adder, subtractor and comparator, signed or not, at 2, 8 and 32 bits, equal inputs
  included; the six gates at 2 and 8 inputs; multiplexer of 8 by 32 bits and of 4 by 1; demultiplexer of 8 by 8 and 2 by 1; decoder of
  4 bits and of 1, low active; priority encoder of 2, 3, 5 and 8; bit select of 0, 31, 0 to 31, 5 to 20, 24 to 31; splitter and joiner by
  `1,31`, `8,16,7,1` and back, and `32`. No difference.
- **Memory** (one sheet, 32 ms of random levels, edges on the clock's at nine rising and ten falling ones): all four flip-flops at both
  edges and both resets, set with reset, enable, counters of 2, 4, 8 and 32 bits up and down with Counts to and Start value, load,
  register, shift registers both ways to 32 bits, both latches, every `q̄`, `carry` and `serial_out`. No difference. Cascade, ripple,
  accumulator, decade by reset and a Johnson counter over a splitter and a joiner count right.
- **Start**: a set or a latch held by constants shows its level at time 0 and in the operating point; levels held high from
  the start make no edge.
- **Time parts**: delay of every pulse and of long ones, a pulse of just the delay, a delay of 0; monostable with and without a new
  start; pseudo-random bits: every length from 3 to 31 goes through all its numbers (worked out over the table of taps).
- **Loops**: a latch of NAND gates with a delay through a multiplexer, a decoder or a bus starts at rest; a ring through a multiplexer
  turns and is told.
- **On the sheet**: groups by buttons, by typing, sums that fail, more bits after groups; copy, turn, Undo, redo, save and reopen (the
  file is equal).

One thing to write down, not a fault: a bit pattern or a pulse that changes at the very instant of a clock edge is taken with its **new**
level, always (some 600 such edges at 1 kHz to 12.5 MHz, also behind a buffer), while the output of a part with a memory is taken with
its old one. Design 4a speaks only of the second.

The bits of a counter already wired to a part of the same width cannot be changed until the wire is removed: refused, and said.

## Tests

- New: the two sheets of `logic_library` take 7 s and 10 s, the joins 7 s, the browser file 8 s with its two tests. None is over 20 s
  and none repeats another in the main; only the ladder of the second sheet says again what `logic` says of the logic output.
- `generator::every_part_with_each_model_passes_the_check` takes 67 s alone. It was slow before this delivery (108 s at `e355611`, on
  a busier machine), but it is over the bound: one check of a sheet with every model, the heaviest ones too. To shorten it, leave the
  models of `heavy_models` to that target. Where its time goes was not measured.
- The repairs need no new test: F1 and F8 are rows of the test of joins and shapes; F2 a second edge detector and monostable on the
  second sheet; F3 one operating point of a bus beside those of `logic`; F4 and F5 one click each in `buses`; F6 a case of
  `a_loop_with_no_delay_is_told_in_plain_words_with_its_parts`.

Run: `core` for `logic_library`, `generator`, `titles`, `types`, `catalog_files`, `logic`, `netlist` (52 pass), `guards` (3), the
model of the front end (347), `buses` in the browser (2), and the build of the front end.

## Not checked

- The whole gate, lint, clippy and the other browser files; the native window.
- The branch joined with `main`, which has since taken the operating point: the merge touches the generator, the readings and F3.
- The speed of large sheets of logic; every symbol turned and mirrored one by one (the splitter alone was turned).
- A bus dropped on several single inputs does not open onto them, as design section 2 asks: `tasks.md` leaves it out and says so.
