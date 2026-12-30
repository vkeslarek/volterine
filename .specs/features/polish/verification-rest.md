# PASS: the rest of the first-release list (R1 to R10, Q1, X1, X2, X4, X5)

Judged 2026-12-29 at 27780da, with the repairs below. The gate had passed there and was not repeated: this is a reading of
the change against `tasks.md` and `survey.md`, and probes of the page, the core and the program in a browser. X3 is
dropped: the user decided that ways to ground are found by `piperine check`, and Volterine only shows them.

## The doubts of the author

| Doubt | Answer |
|---|---|
| R4: a wire drawn down to a caught ground dangles | A trap, repaired: a wire ended under the symbol of a ground or supply ends on it. Ground first or wire first, there is one connection and nothing loose. A second trap beside it: a ground put on a wire jumped to an open terminal a step away; it now stays on the wire. |
| R5: the places | Right. Counter of 4 bits to a ROM of 3 address bits: the splitter stands before the ROM, leads of two corners, under nothing. The four layouts of the test keep the same places after the repair. |
| R5: the cost | Leads are weighed before the nets are looked at. With 62 parts, the four layouts took 75 to 270 ms and take 67 to 171 ms (medians of five, loaded machine). What is left is the router. It is paid once, at the click. |
| X2: results, plots, probes and measurements of before | They find their nets: a curve is kept by the terminals of its net, a probe by its identity, and `v(…)` takes any terminal of the net. Only the name shown changes. Read in the code, not tried on an old project. |

## Found and repaired

- **R1.** The page refused the ohm sign U+2126, which the core reads. `230 V` was refused for the voltage of a three-phase
  source (`V RMS`), and `2 V` for a gain in `V per unit`. A unit was dropped where the core reads a formula or a pasted
  file: `u + 5A` added 5 V, and a pasted cell `0F` passed as the number 0. 31 753 random texts now read the same in the
  page and in the core, with the same refusals; every value a part starts with is taken by its field.
- **X1.** A meter's signal in W, Hz, % or ° could no longer be added to a signal that says no unit, as it could before.
  One rule in place of a list of units: a signal that says no unit takes the other's in a sum; a digital one does not.
- **R3.** A source with `acmag` 0 counted as a stimulus.
- **R7.** A project that moved was left out without a word when another opened after it. The footer now says it.
- **Q1.** Position 0 is "the wiper at a", and the symbol did not say which end is `a`.

## As they are

- Q1: the ends keep 0.1 Ω, so the track measures 0.1 Ω more at an end; `position` is a plain param. A least resistance
  above half the track wins over it without a word.
- R7: a project that is gone stays in the list of the last ones, and says so when pressed.
- R10, X4, X5, R2, R6, R8, R9: as the tasks say, by reading and their tests.

## Not checked

The native window; V1's table of the speed of long results, which belongs to W1 to W5 (`verification.md`).
