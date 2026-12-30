# Live and Fast Specification

**Status**: APPROVED by the user, 2026-12-29, with the four recommendations of the last section ("Quanto as perguntas,
aceito todas"). Nothing is built. Amended the same day by `amendment-bench.md` (the bench view: values of the moment, a
clock, a pace, a scope on a probe, a run with no stop, touching the circuit), which is a DRAFT with its own questions.

**Asked**: by the user, 2026-12-29: "quero que especifique o modo rápido do volterine para irmos vendo depois da entrega
do piperine". What moved it: a large buck gave 500 thousand points before it settled; "as vezes a gnt não quer precisão,
a gnt quer velocidade para ver o comportamento do circuito"; a "live" mode that shows while it runs; on ringing, "é legal
essa precisão de oscilação... Mas não necessariamente em TODAS as simulações".

**Stands on**: Piperine's feature `live-and-fast` (its repository, `.specs/features/live-and-fast/`, approved
2026-12-29, being built for v0.5.0). This feature starts when Piperine's tasks T4 (the run keys and the report) and T8
(rows of every analysis) are pushed. Design: `design.md`; tasks: `tasks.md`.

## Problem Statement

A person at a drawing wants to see the circuit move. Today a transient is always precise: it follows every edge and
every ringing whether or not anybody looks, and a long run is watched as a bar that fills. A transient already draws
while it runs and can be cancelled with what came kept; it cannot be paused, a sweep shows nothing until it ends, and
there is no way to say "show me the behaviour, quickly".

## What a person does, in one paragraph

In the simulation setup (F5), among the fields of the transient, a person chooses **Precise** or **Fast**. With **Fast**
a transient keeps every switching instant, every duty and delay, the averages and the slow envelopes, and drops what is
shorter than the **smallest detail**: by itself the time of one pixel of the plot, so the picture of the whole run is
the same and what is lost shows only when one zooms in. The curves, the logic tracks, the meters on the sheet and the
measurements move while it runs; **Pause**, **Continue** and **Stop** hold it, go on and end it with what came kept. A
fast result says **Fast** with its detail everywhere it is shown or taken out, tells in plain words what it did not
check, and offers **Run precisely**, for the whole run or for the stretch one is looking at.

## Goals

- [ ] One gesture chooses fast or precise; the choice comes back with the project.
- [ ] On the buck of Piperine's measurement (12 V, 20 kHz, 100 µH, 22 µF) a fast run from Volterine takes at most a
      tenth of the steps of the precise one, with the mean of its output within 1 %.
- [ ] No number or picture of a fast run leaves the program without saying that it is fast.
- [ ] A run of a million rows is watched, paused and gone on with at the frame times of AR-42.

## Out of Scope

| Left out | Why | Where it goes |
| --- | --- | --- |
| Fast for the periodic steady state, and for every analysis that is no transient | Piperine refuses it (`P0010`); shooting through untested steps is not studied | later, with Piperine |
| A precise stretch that starts from the fast run's state | Piperine starts every transient at time 0 and holds no saved state; the fast step is one number for the whole run | asked of Piperine (`design.md` §11, A1); VL-28 says what is done meanwhile |
| Going on past the stop of a finished run ("run longer") | Piperine can (`continue_to`), but the simulating process ends with its run; one that outlives it is a design of its own | after pause has been used |
| Changing a param while the run is paused (live tuning) | In the roadmap under Variations; pause is its base and `Session::set` exists | Variations |
| Pause of a sweep (`dc`, `ac`, `sp`, `noise`) | Piperine ends such a run at its next point and keeps the rows; it does not suspend it | Stop keeps what came (VL-17) |
| Noise and periodic steady state shown point by point | Their curves are made from the whole answer (the share of each part; a failed try made again finer) | shown when they end, as today |
| A warning that knows where fast was wrong | Neither the solver nor Volterine can know; VL-22 to VL-24 give the numbers and the way to look | VL-29 draws a precise stretch over the fast one |
| Comparison of two whole runs (fast beside precise, today beside yesterday) | Out of `analyses-and-results`; one result is kept for each analysis | Variations |
| A first-order method, looser Newton, an averaged converter | Piperine's, and left out there | Piperine |
| Changing `EdgeStep` | It is measured here (VL-33) and decided by the user after | a task of its own, once decided |

## Known limits

- One live run goes at a time: Live in another project stops the live run of the first, and says so.
- A live run reads no stop time. It goes by stretches of five times the slowest time the drawing says, 1 ms at the least,
  and keeps the last ten, with between once and twice that on disk; a stretch whose ten would hold more than 1 000 000
  rows keeps fewer. The slowest time a division is half a stretch, so a change slower than that, as a duty that ramps
  over 150 ms beside a 20 kHz carrier, is not seen whole on the scope: a Run shows it.
- A live run records what a run records: a net it does not record cannot be added while it runs.
- A click on the dot where wires meet starts a wire, in Live as elsewhere: a channel is added by a click on the wire
  away from it.
- The scope says nothing of the smallest detail of a fast run beyond the mark Fast of the area (VL-46).

## Assumptions

| Decision | Chosen | Rationale |
| --- | --- | --- |
| The words | **Precise** and **Fast**; the number is the **smallest detail** | Plain; `fast` and `fast_step` are Piperine's names and stay in files |
| Where the choice is kept | `design.json`, `run.transient.fast` and `run.transient.fast_step`: one for each project, of the transient | The run settings are there; only a transient runs fast |
| A new project and an old file | Precise | Nothing changes for a drawing that did not ask (Q1) |
| The pixel | Of the whole run on the widest plot of the transient, taken when the run starts (Q2) | The whole picture is right; a zoom does not make the run a hundred times longer |
| A fast result and the mark "before the last change" | Changing the choice or the detail does not mark a result | The mark is for a changed circuit; a fast result says Fast by itself |
| A result for each run | A transient run, fast or precise, opens a tab of its own | `analyses-and-results/amendment-run-tabs.md` |

## Behaviours

### P1: Choosing

1. The choice between **Precise** and **Fast** SHALL live in the simulation setup alone, among the fields of the
   transient: neither the main bar nor any shortcut or menu moves it, for a choice not seen would change a run unseen
   (user's decision, 2026-12-29). Each position SHALL say when pointed at what it keeps and loses (VL-01)
2. The choice SHALL be kept with the project's setup, **Run** SHALL use it and, WHILE it is Fast, the setup SHALL show
   the field **Smallest detail** beside it; WHILE the field is empty it SHALL show the detail the run would get and where
   it comes from (VL-02)
3. WHEN the project is saved THEN the choice and the typed detail SHALL be written with the run settings, and SHALL come
   back when it is opened; a file without them SHALL read as Precise (VL-03)
4. WHEN a fast transient starts with no detail typed THEN its detail SHALL be the stop time divided by the columns of
   device pixels across the widest curve plot of the transient laid out on the board at that moment, the columns held
   between 500 and 4000, and the result written up to two digits; WHERE no such plot is laid out, the columns SHALL be
   1000 (VL-04)
5. The detail SHALL never be longer than the largest step of the run (typed, or taken from the fastest thing the
   drawing speaks of, or a hundredth of the run); WHERE that holds it shorter, the dialog SHALL say which part holds it
   and at what time (VL-05)
6. A resize of the window, a zoom, a pan, a plot added or removed, or the results in the whole window SHALL change
   nothing of a run under way nor of a result: the detail is the one its run started with, and the result says it
   (VL-06)
7. IF the typed detail is no positive number, or Piperine refuses the fast step, THEN the fault SHALL be shown on the
   field with Piperine's words and no run SHALL start; a fast run SHALL never be done precisely, or with another
   detail, in silence (VL-07)
8. A run of several analyses SHALL do the transient as the choice says and every other analysis as today (VL-08)

### P1: Seeing it run

9. WHILE a transient runs, its curves, its logic tracks, the table and the bar of the whole run SHALL show what has
   come, drawn again at least four and at most ten times a second (VL-09, which makes AR-09 stricter)
10. WHILE a `dc`, `ac` or `sp` sweep runs, its plots SHALL show each point as it is made, at the same rhythm (VL-10)
11. WHILE a transient runs, the value each meter shows on the sheet SHALL be the one at the last row that came, with
    its time beside it (VL-11)
12. WHILE a run goes, each measurement of its plots SHALL be worked out over what came, marked "so far", no sooner than
    2 s after the last one and never while the last one is still being worked out; WHEN the run pauses, stops or ends
    THEN each SHALL be worked out once more and lose the mark (VL-12)
13. WHILE a run goes and the person chose no range, the horizontal axis SHALL be the whole run asked for, from its
    start to its stop time or the ends of the sweep, and the curve SHALL grow into it (VL-13)
14. WHILE a run goes and the person chose a range, the plot SHALL stay there; the bar of the whole run SHALL show how
    far the run is and offer **Follow**: with it the window keeps its width and its right end goes with the last row;
    any zoom or pan by the person SHALL end it (VL-14)
15. WHILE a transient is in the stage "running", the run strip SHALL offer **Pause**; WHEN it is pressed THEN the run
    SHALL hold at its next accepted step, the strip SHALL say "paused at <time>" and offer **Continue**, and every row
    made SHALL be on show; the sheet, the plots, the cursors and the exports SHALL work as on an ended result (VL-15)
16. WHEN Continue is pressed THEN the run SHALL go on from that instant, and the result at its end SHALL be, number for
    number, that of the same run never paused (VL-16)
17. **Stop** SHALL end a run and keep what came: the result SHALL be whole on the disk (rows, notes, what the meters
    end at) and say "Stopped at <time>"; IF the simulator does not answer within 2 s, or is not yet in the stage
    "running", THEN it SHALL be ended as Cancel ends it today, and what was already written SHALL stay (VL-17)
18. A live draw SHALL read only what its pixels need, whatever the rows: with a result of a million rows growing, the
    frame times of AR-42 SHALL hold, and the simulating process SHALL not grow with the rows (AR-44) (VL-18)
19. WHILE a run of another project goes or is paused, its tab SHALL show it; a paused run SHALL stay paused until the
    person goes on, stops it, starts another run of that project, or closes the project (VL-19)

### P1: Saying what it is

20. A result of a fast run SHALL say **Fast** with its smallest detail: in the head of the results, in a corner of each
    plot of it (also in a PNG or SVG taken of the plot), above its table, and in the title of the time column of a CSV
    taken of it; the mark SHALL come back with the result when the project is opened again (VL-20)
21. A number read from a fast result outside its plots (a meter on the sheet, a measurement, a cursor readout) SHALL be
    written with `~` before it and say Fast with the detail when pointed at; an instant of a digital change SHALL NOT,
    since a fast run lands on it exactly (VL-21)
22. WHEN the mark Fast is pressed THEN a panel SHALL say, in sentences and with the names of the drawing, what Piperine
    reports of the run: how many of its steps and how much of its time went unchecked; how many pulses were shorter
    than the fast step, with the time and the path of the first ("3 pulses shorter than the fast step, first at
    1.25 ms on sw"; none counted does not say that the run is right); how many instants came closer than the detail and
    how close; then what holds (switching instants, duties, delays, averages, slow envelopes) and what does not
    (ringing faster than twenty details a period is damped; edges are one step wide; a pulse shorter than the detail
    delivers the wrong energy). IF Piperine gives no report for a run THEN the panel SHALL say so and show the rest
    (VL-22)
23. The panel SHALL name each recorded digital signal that stayed at one level for less than the detail, with the
    shortest such time: these are the pulses a fast run gets wrong (VL-23)
24. The panel SHALL offer **Show the first short pulse** WHERE one was counted (every plot of the result goes to forty
    details around its time, with a marker), **Run this stretch precisely** and **Run precisely** (VL-24)
25. WHEN a plot of a fast result is magnified until one pixel is shorter than the detail THEN it SHALL say "Fast run:
    nothing shorter than <detail> is drawn here" with **Run this stretch precisely**, and SHALL draw the points of the
    run as marks so that a straight piece between two is seen for what it is (VL-25)
26. Before a fast run, the dialog SHALL name each source whose pulse, or the gap between two pulses, is shorter than
    the detail, as far as the drawing says it (the times the catalog already reads of a waveform); it SHALL NOT refuse
    the run (VL-26)

### P1: From fast to precise

27. **Run precisely** SHALL run the transient once with the same settings and no fast step, replace the fast result
    and leave the choice as it is; it SHALL also be offered on a fast run that failed in the middle, with the words
    that a precise run may get past that point (VL-27)
28. **Run this stretch precisely** SHALL take the range in view, or the range between the cursors A and B when both
    stand, and SHALL say before it starts what it costs: Piperine starts at time 0, so the run is precise from the
    start to the end of the stretch and keeps the rows of the stretch alone (VL-28)
29. WHEN that run gives rows THEN its curves SHALL be drawn over the fast ones in the stretch, live as any run, in the
    curves' own colours, the fast ones paler under them; the legend SHALL say "precise from <t1> to <t2>" and offer to
    take it away; cursors and measurements inside the stretch SHALL read the precise rows and lose the `~` (VL-29)
30. A new run of the transient, fast or precise, SHALL remove the precise stretch; a change of the drawing SHALL mark
    it "before the last change" with the result it lies on (VL-30)

### P1: While things change

31. WHEN the drawing or a setting changes while a run goes or is paused THEN the run SHALL go on with the circuit it
    started with, its result SHALL be marked "before the last change" at once, and nothing SHALL start again by itself;
    Continue SHALL stay offered. Changing the choice or the detail SHALL act on the next run alone (VL-31)
32. WHEN a project or the program is closed, or another run of the project starts, while a run goes or is paused THEN
    that run SHALL be stopped as by Stop (VL-17), and the result SHALL say "Stopped at <time>" and Fast when it is
    opened again; IF the simulator ends without an answer while paused THEN the fault SHALL be told as today and the
    rows written SHALL stay (VL-32)

### P2: The measurement of `EdgeStep`

33. A program run by name, outside every gate, SHALL print for the circuits of `design.md` §9 the steps and the errors
    of a precise run with the edge bound as it is, at 50, 20 and 10 steps an edge, held at one pixel of the run, and
    lifted, and of a fast run; its table SHALL be written into this feature's folder for the user to decide. No part of
    the library changes here (VL-33)

## Questions, answered by the user as recommended (2026-12-29)

| # | Question | Answer |
| --- | --- | --- |
| Q1 | A new project starts Precise or Fast? | **Precise.** Fast is one click away and stays chosen for that project; a drawing that never asked keeps today's numbers. |
| Q2 | "One pixel column": of the whole run, or of what is zoomed into when Run is pressed? | **Of the whole run, on the widest plot.** About a thousand to four thousand steps whatever the zoom; a zoom of a hundred times would otherwise ask for a hundred times the steps and stop being fast. Who wants finer types the smallest detail, or runs the stretch precisely. |
| Q3 | Piperine cannot start a precise run in the middle: a precise stretch costs a precise run from time 0 to its end. Build it now (VL-28 to VL-30, the last phase), or wait until Piperine can go from fast to precise inside one run? | **Build it now, last**, and ask Piperine for the change after v0.5.0 (A1). Its worth today is the two curves one over the other, which is the only way a person sees what fast lost; the same drawing serves A1 when it comes, and only the cost line changes. The phase can be cut without touching the rest. |
| Q4 | `EdgeStep`: which result of the measurement makes you lower it? | **Lower it to the fewest steps an edge at which, on every circuit of the plan, mean, ripple and switching loss stay within 1 % and the curve inside an edge within 2 % of its swing; hold it at one pixel of the run if that alone passes.** The decision is yours once the table exists. |

## Sources

- The user, 2026-12-29, as quoted above; and the approvals given in Piperine's feature: the default fast step is the stop
  over 1000 and, in Volterine, the time of one pixel column of the plot; the names `fast` and `fast_step`; `EdgeStep`'s
  200 steps an edge stay in the precise mode for now, to be measured; fast is not for `pss` in this delivery.
- Piperine, `.specs/features/live-and-fast/`: `spec.md` (LF-F1 to LF-F12, LF-L1 to LF-L8, the measured gains and
  losses), `design.md` §4 (the report), `tasks.md` ("How Volterine takes it"), `amendments.md`.
