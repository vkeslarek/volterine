# Verification: a voltage probe on a crossing

**Verdict: PASS.** Branch `fix/probe-on-crossing` at 3f25c6f, against SE-15 criterion 4. The verifier is not the author.

The repair does what it says and brings no wrong net and no drawing that lies. One fault was found beside it. It is on
`main` too, in a file this branch does not touch (`ui/src/model/Moving.ts`), so it does not fail the branch; it breaks SE-10
and needs its own repair.

## Fault, on `main` as well

**F1. A voltage probe moved together with a ground joins two nets.** SE-10: a voltage probe "dropped on another net [...] reads
that one, its own lead goes and nothing is joined". Reproduced on the model (`Moving`), with the same result on `main` and
on the branch; not repeated with the pointer.

1. Lay an NMOS `M1` at (1,6) turned three quarters: `d` (-2,4), `g` (1,8), `s` (4,4). Lay a resistor `R1` at (1,11), turned once and
   mirrored: `n` (1,8).
2. Wire (1,6) to (1,8), a ground at (1,6), a voltage probe at (1,8).
3. Select the ground alone and move it by (3,-4): refused, because its lead would run over `M1.s`. This is right.
4. Select the ground and the probe and make the same move: accepted. `M1.s` is now on the ground net with `M1.g` and `R1.n`.

The probe lands on `M1.s`. `looked()` moves the rest without the probe, is refused, and gives way to `chosen()`, where the probe is an
anchor like any other and its landing counts as a contact. The wires drawn do show the joint, and the core reads the same nets:
it is the edit that is wrong. Rare: one in about 4,900 random moves that should have joined nothing.

## What was judged

**1. Nets.** A generator and a reading of the rule of the verifier's own (a graph walked, sharing no code with either half),
with the real catalog: resistors, sources, NMOS and NPN, turned and mirrored; wires that overlap, cross, turn and end on one another;
labels, grounds, probes and terminals on crossings, ends and middles.

| Check | Drawings or edits | Differences |
| --- | --- | --- |
| Front end against the verifier's reading, nets and what each probe reads | 129,696 | 0 |
| Core against front end, the same | 56,831 of them | 0 |
| Nets with the probes against nets without | 129,696 in the front end, 56,831 in the core | 0 |
| Edits made while a probe is on a bare crossing | 2,445 | 0 nets changed |
| Of these, a delete compared with the same delete without that probe | 559 | 0 |
| Of these, a move or turn compared with the same without that probe | 575 | 0 |
| Undo and redo give back the same drawing | 9,748 | 0 |

The edits were delete, move, turn, flip, slide, wire, label, ground, probe and paste, in chains of up to seven.
Two batches were drawn; the rows on edits count the second alone, the first having compared moves by a measure too strict to use.
Over all its edits, with a probe on a crossing or not, the second found F1 and the slide told under the frictions.

**2. The drawing.** At about 40,000 points where wires cross apart and 299,000 where they are joined: a hop at each of the first and
at none of the second, a dot at each joint where three or more ends meet or a crossing is joined, no dot on a crossing apart. Read
from what the component draws (`crossings`, `joints`, `stroke`), not from pixels.

**3. Circuits through the core.** 5 V and 12 V through two dividers whose middles cross; operating point.

| On the crossing | Level wire | Upright wire | Probe on the crossing | Expected |
| --- | --- | --- | --- | --- |
| a probe | 2.5 V | 9 V | 9 V | 2.5 V and 9 V |
| two probes | | | 9 V, 9 V | 9 V |
| a label | 5.1 V | 5.1 V | 5.1 V | 17 / (10/3) = 5.1 V |
| a ground | 0 V | 0 V | 0 V | 0 V |
| wire ends | 5.1 V | 5.1 V | 5.1 V | 5.1 V |

**5. Merging.** `git merge-tree` is clean with `origin/main` and with `origin/feature/wire-types`. The tree merged with the latter, in a
scratch folder: `tsc` clean, the netlist tests of the core pass (6), the model tests pass but for the two time-outs below, which pass
with a longer limit.

**6. The gate.** fmt, clippy and `cargo test --workspace` pass; lint passes; the browser files of the sheet (`app`, `usability`) pass, 34 of
34, at the first run. Model tests: 104 of 106 at the first run. The two random tests of `wires.test.ts` went over the 5 s limit of
vitest on a loaded and capped machine (5.6 s and 7.2 s); with a limit of 60 s all 106 pass. `main` takes 6.6 s and 5.9 s for the
same two under the same load, so the branch is not the cause.

## The author's remaining limits

All are frictions, none a fault of this branch.

- **A drawing welded before stays joined.** Right: its wires end at the crossing, and it is drawn with a dot.
- **A diagonal wire written by hand.** The core joins what lies on it, the front end does not, and nobody refuses it. The editor cannot
  draw one. It is against "the same in the editor and in the simulation" and rule 2 (fail loud), but older than the branch: the file
  should be refused when it is opened.
- **Deleting the upright wire leaves the probe on the level one.** It follows the letter of criterion 4, but the probe changes the
  net it reads and nothing says so.

## Other frictions

- A crossing joined by a label is still welded by deleting something else: label on a crossing, delete a part apart, delete the
  label, and the wires stay joined; without the middle step they come apart. The dot tells the truth both times.
- A level wire written by hand from right to left is read rightly but crosses with no hop. Older than the branch.
- A slide may part a wire that reaches no terminal from its ground, when it meets another such wire in the same step: the count of
  nets in `Sliding.keepsNets` balances. No terminal changes net. Older than the branch.
- The comment of `Connectivity.netAt` names its twin `Netlist::looked_at`; the method is `Netlist::wire_read`.

## Not judged

The native window; the pixels of the hop and the dot; F1 with the pointer; transient and AC runs with a probe on a crossing; the
browser files of the results, curves, identities and transformer; the whole suite of the core on the tree merged with
`feature/wire-types`.
