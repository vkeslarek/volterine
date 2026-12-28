# Schematic Editor Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/schematic-editor/design.md`
**Status**: Draft
**Approved**: implementation ordered by the user on 2026-12-27, before this text existed ("lança um agent Opus para refinar + Sonnet para implementar", "gerar tudo de uma só vez para eu testar"); the user has not reviewed the text itself
**Build**: `cd ui && npm ci && npm run build && npm run lint`; `cargo fmt --all --check`; `cargo clippy --workspace --all-targets -- -D warnings`
**Run core**: `cargo test -p volterine-core`
**Run server**: `cargo test -p volterine-browser`
**Run guards**: `cargo test -p volterine-guards`
**Run model**: `cd ui && npm test`
**Run browser**: `cd ui && npm run test:browser`

The user wants one pass: the tasks run to the end without a stop between them. Until T9 has a front end, the build line is its Rust part.

## Test Coverage Matrix

| Layer | Test | Where |
| --- | --- | --- |
| `crates/core`, `crates/browser` | integration, Piperine inside | `crates/*/tests/` |
| `ui/src/model`, `ui/src/backend` | unit, no browser | `ui/src/**/*.test.ts` |
| `ui/src/components`, `ui/src/hooks` | browser | `ui/tests/browser/` |
| `crates/desktop` | none: opened by hand | |

## Gate Check Commands

| Gate | Command |
| --- | --- |
| quick | the `Run` line of the layer, and `Run guards` |
| full | every `Run` line |
| build | the Build line |

## Execution Plan

### Phase 1: The core

```
T1 -> T2
T2 -> T3
T2 -> T4
T3 -> T5
T4 -> T5
T5 -> T6
T6 -> T7
```

### Phase 2: The front end

```
T7 -> T8
T8 -> T9
T9 -> T10
T10 -> T11
T11 -> T12
T12 -> T13
```

### Phase 3: The whole

```
T13 -> T14
T13 -> T15
T14 -> T16
T15 -> T16
```

## Task Breakdown

### T1: The core crate with Piperine inside

**What**: The core crate with Piperine inside, as design.md says
**Where**: `crates/core/Cargo.toml`, `crates/core/src/piperine.rs`, `Cargo.lock`
**Depends on**: None
**Requirement**: SE-20, SE-30

**Done when**:

- [x] `Cargo.lock` starts as a copy of Piperine's at the pinned revision; the build is green
- [x] `Piperine` checks a project, runs it for the four analyses and gives typed columns, issues with file and line, and progress; nothing of `piperine_*` is in its public signatures
- [x] The low-pass source of design.md, as a fixture, meets SE-30

**Tests**: integration
**Gate**: build
**Commit**: `build(core): use Piperine as a library`

### T2: The catalog

**What**: The catalog, as design.md says
**Where**: `crates/core/src/catalog.rs`, `catalog/palette.json`, `catalog/symbols.json`, `catalog/NOTICE`
**Depends on**: T1
**Requirement**: SE-23

**Done when**:

- [x] Every part of the table in design.md section 5 is there, with its symbol
- [ ] Every name in the two files exists in the reflection; every module has a description for each param
- [x] The catalog is read in the background and `catalog` waits for it

**Tests**: integration
**Gate**: quick
**Commit**: `feat(core): the catalog of parts from Piperine's reflection`

### T3: The design file and the project folder

**What**: The design file and the project folder, as design.md says
**Where**: `crates/core/src/design_file.rs`, `crates/core/src/project_folder.rs`
**Depends on**: T2
**Requirement**: SE-01, SE-02, SE-03

**Done when**:

- [x] The example of design.md section 3 reads and writes back byte for byte
- [x] A file of version 2, an unknown field and a broken JSON are refused by name
- [x] An existing folder is never written into by create

**Tests**: integration
**Gate**: quick
**Commit**: `feat(core): design.json and the project folder`

### T4: The netlist

**What**: The netlist, as design.md says
**Where**: `crates/core/src/netlist.rs`
**Depends on**: T2
**Requirement**: SE-15, SE-16, SE-21

**Done when**:

- [x] One test for each row of the table of cases in design.md section 2

**Tests**: integration
**Gate**: quick
**Commit**: `feat(core): nets from wires, labels and grounds`

### T5: The generator

**What**: The generator, as design.md says
**Where**: `crates/core/src/generator.rs`
**Depends on**: T3, T4
**Requirement**: SE-20, SE-21, SE-22, SE-25

**Done when**:

- [x] The three designs give the three sources of design.md
- [x] Every part of the palette, with each of its models, is generated and accepted by Piperine's check
- [x] A design with problems gives the stub; each line of a source knows its element

**Tests**: integration
**Gate**: quick
**Commit**: `feat(core): MSL from a design`

### T6: Checks and runs in a child process

**What**: Checks and runs in a child process, as design.md says
**Where**: `crates/core/src/simulation.rs`, `crates/core/src/simulation_worker.rs`
**Depends on**: T5
**Requirement**: SE-22, SE-25, SE-27, SE-28, SE-31

**Done when**:

- [x] Stage, elapsed time and share are reported
- [x] Cancel during a compile leaves no process of the group after one second
- [x] A killed worker is a failure with a message, and the next run works
- [x] The emitted probes equal the shown ones

**Tests**: integration
**Gate**: quick
**Commit**: `feat(core): run the simulator in a process of its own`

### T7: The commands and the browser shell

**What**: The commands and the browser shell, as design.md says
**Where**: `crates/core/src/application.rs`, `crates/browser/src/main.rs`
**Depends on**: T6
**Requirement**: SE-35

**Done when**:

- [x] Every command of design.md section 1 answers through `POST /call`
- [x] No token, a wrong token and another `Host` are each a 403

**Tests**: integration
**Gate**: quick
**Commit**: `feat(browser): the commands behind a local server`

### T8: The model of the sheet

**What**: The model of the sheet, as design.md says
**Where**: `ui/src/model/`
**Depends on**: T7
**Requirement**: SE-06, SE-07, SE-10, SE-11, SE-12, SE-14, SE-15

**Done when**:

- [x] `Sheet`, `WireSet`, `Transform`, `History`, `Viewport`, `WireRoute`, each with its tests, without React
- [x] The example of design.md goes through the reader and comes back equal

**Tests**: unit
**Gate**: quick
**Commit**: `feat(ui): the sheet, its wires and its history`

### T9: The window: look, tabs, projects, palette

**What**: The window: look, tabs, projects, palette, as design.md says
**Where**: `ui/src/theme.css`, `ui/src/backend/`, `ui/src/components/`
**Depends on**: T8
**Requirement**: SE-01, SE-02, SE-03, SE-04, SE-32

**Done when**:

- [x] The layout of design.md section 7, light and dark
- [x] New, Open and Save work against the browser shell, with the dot and the question before closing
- [x] The browser test creates a project and finds a part by its letter

**Tests**: browser
**Gate**: quick
**Commit**: `feat(ui): the window, projects and the palette`

### T10: The sheet: place, select, move, zoom

**What**: The sheet: place, select, move, zoom, as design.md says
**Where**: `ui/src/components/Sheet.tsx`, `ui/src/model/Interaction.ts`
**Depends on**: T9
**Requirement**: SE-05, SE-06, SE-08, SE-09, SE-10, SE-11, SE-12

**Done when**:

- [x] The keys are R M F, Delete, Ctrl+A C X V Z, Ctrl+Shift+Z, Escape, and do nothing while a field has the focus
- [x] The browser test places by click and by drag, turns, moves and undoes

**Tests**: browser
**Gate**: quick
**Commit**: `feat(ui): place, select, move and zoom`

### T11: Wires, grounds, labels and probes on the sheet

**What**: Wires, grounds, labels and probes on the sheet, as design.md says
**Where**: `ui/src/components/`, `ui/src/model/Interaction.ts`
**Depends on**: T10
**Requirement**: SE-13, SE-14, SE-16, SE-24

**Done when**:

- [x] The keys are W wire, G ground, L label, P probe
- [x] The faults of `analyze` are drawn on their elements and listed in the status bar

**Tests**: browser
**Gate**: quick
**Commit**: `feat(ui): wires, labels and probes`

### T12: The Properties panel

**What**: The Properties panel, as design.md says
**Where**: `ui/src/components/Properties.tsx`, `ui/src/model/ParamList.ts`
**Depends on**: T11
**Requirement**: SE-17, SE-18, SE-19, SE-24

**Done when**:

- [x] BSIM4 with its 921 params opens and searches without a visible wait
- [x] One entry in a field is one change to undo

**Tests**: browser
**Gate**: quick
**Commit**: `feat(ui): the properties panel`

### T13: The run dialog

**What**: The run dialog, as design.md says
**Where**: `ui/src/components/RunDialog.tsx`, `ui/src/components/ResultPlot.tsx`
**Depends on**: T12
**Requirement**: SE-26, SE-27, SE-28, SE-29, SE-31

**Done when**:

- [x] The browser test runs all four analyses of the low-pass and reads a value of each
- [x] A failure is shown in the dialog and on its element

**Tests**: browser
**Gate**: quick
**Commit**: `feat(ui): the run dialog and its results`

### T14: The main path and the size

**What**: The main path and the size, as design.md says
**Where**: `ui/tests/`
**Depends on**: T13
**Requirement**: SE-03, SE-34

**Done when**:

- [x] New project, place, wire, set a param, probe, save, reopen, run, read the result, by pointer and keys alone
- [x] A sheet of 500 parts pans and zooms at 30 frames per second or more

**Tests**: browser
**Gate**: full
**Commit**: `test(ui): the main path in Chrome`

### T15: The native window

**What**: The native window, as design.md says
**Where**: `crates/desktop/`
**Depends on**: T13
**Requirement**: SE-03, SE-33

**Done when**:

- [ ] `cargo run -p volterine` opens the window; folders are chosen in the system's dialog; closing with unsaved work asks
- [ ] The low-pass is drawn and run in it by hand, and SE-34 is looked at there
- [x] The CI workflow installs the Tauri libraries

**Tests**: none
**Gate**: build
**Commit**: `feat(desktop): the native window`

### T16: The README

**What**: The README, as design.md says
**Where**: `README.md`, `assets/`
**Depends on**: T14, T15
**Requirement**: SE-33

**Done when**:

- [x] A screenshot of the real app, and the commands to build and start it, in place of the note that there is no version yet
- [x] What must be installed: Rust, a C compiler, Node, the Tauri libraries, by the name of the packages

**Tests**: none
**Gate**: build
**Commit**: `docs: show the app and how to start it`

## Checks

The name after the bar is the name of the test.

**C1** - New project writes the four files; an existing folder and a bad name are refused (SE-01)
Proof: run core | test a_new_project_holds_four_files ... ok

**C2** - Open refuses a broken and a newer file and leaves it as it is (SE-02)
Proof: run core | test a_file_that_is_not_ours_is_refused_and_kept ... ok

**C3** - Two saves give the same bytes; `Piperine.toml` is not rewritten (SE-03)
Proof: run core | test a_second_save_changes_no_byte ... ok

**C4** - A search for `R` and for `resistor` shows the resistor (SE-04)
Proof: run browser | ✓ the palette finds a part by letter and by name

**C5** - Clicks place one part each until Escape; a drag places one (SE-05)
Proof: run browser | ✓ a part is placed by click and by drag

**C6** - A quarter turn takes `(3,0)` to `(0,3)`; the third resistor is `R3`, or the free `R2` (SE-06)
Proof: run model | ✓ a quarter turn is clockwise and names take the lowest free number

**C7** - Points come out whole at zooms 0.2, 1 and 5 (SE-07)
Proof: run model | ✓ every point snaps to the grid at any zoom

**C8** - The grid point under the cursor is the same before and after the wheel (SE-08)
Proof: run model | ✓ zoom keeps the point under the cursor

**C9** - A rectangle selects what it encloses; Shift adds (SE-09)
Proof: run browser | ✓ a drag on empty sheet selects

**C10** - After a move every terminal has its net, and every wire is straight (SE-10)
Proof: run model | ✓ wires follow a moved part and stay straight

**C11** - A pasted `R1` is `R2`, in the same tab and in another (SE-11)
Proof: run browser | ✓ copy and paste between two tabs

**C12** - 100 changes are undone and redone to equal sheets (SE-12)
Proof: run model | ✓ a hundred changes are undone and redone

**C13** - The cursor is a crosshair at a terminal and not one step away (SE-13)
Proof: run browser | ✓ a terminal shows a crosshair

**C14** - A route has two legs, turns at a click and ends on a wire (SE-14)
Proof: run model | ✓ a route turns at a click and ends on a wire

**C15** - A crossing does not join; a wire end on a wire does; a part splits its wire (SE-15)
Proof: run core | test a_crossing_joins_only_where_an_end_lies ... ok

**C16** - A ground names its net `gnd`; two equal labels make one net (SE-16)
Proof: run core | test labels_and_grounds_name_their_nets ... ok

**C17** - BSIM4 shows its common params first and finds `vth0` in the others (SE-17)
Proof: run browser | ✓ properties show common params and find the others

**C18** - `4.7k`, `1µ` and `-3e-3` are values; `1meg`, `k1` and empty are not (SE-18)
Proof: run model | ✓ values are numbers with a suffix of MSL

**C19** - A pulse has its eight params; NMOS level 1 to BSIM4 keeps `l` and `w` (SE-19)
Proof: run browser | ✓ a source takes a waveform and a transistor another model

**C20** - The three designs give the three sources, and Piperine accepts them and every part (SE-20)
Proof: run core | test the_three_designs_give_their_sources ... ok

**C21** - Each fault of a drawing is on its element, and the source is the stub (SE-21)
Proof: run core | test each_fault_is_on_its_element ... ok

**C22** - A param refused by Piperine and a floating node are shown on their parts (SE-22)
Proof: run core | test a_fault_found_by_piperine_is_on_its_element ... ok

**C23** - Every name of the palette and the symbols is in the reflection (SE-23)
Proof: run core | test the_palette_names_what_piperine_has ... ok

**C24** - The probe tool gives a voltage on a wire, a current at a terminal, and Properties names it (SE-24)
Proof: run browser | ✓ a probe is placed and named

**C25** - The emitted fields equal the shown columns in a transient (SE-25)
Proof: run core | test the_emitted_probes_equal_the_shown_ones ... ok

**C26** - The settings of the dialog are in `design.json` after a run (SE-26)
Proof: run browser | ✓ the run settings are kept

**C27** - Cancel during a compile leaves no process after one second (SE-27)
Proof: run core | test cancel_ends_the_compiler_too ... ok

**C28** - A killed worker is a failure, and the next run works (SE-28)
Proof: run core | test a_killed_worker_is_a_failure_and_no_more ... ok

**C29** - An operating point is a table; the others are plots, AC in decibels and degrees (SE-29)
Proof: run browser | ✓ each analysis shows its result

**C30** - The transient is within 1 % of `1 - exp(-t/RC)`; AC at the corner is -3.01 dB within 0.01 (SE-30)
Proof: run core | test the_low_pass_meets_its_formula ... ok

**C31** - Without `rustc` or `cc` on PATH the answer names what is missing (SE-31)
Proof: run core | test a_missing_compiler_is_named ... ok

**C32** - The theme follows the system and the button changes it (SE-32)
Proof: run browser | ✓ the theme follows the system and the button

**C34** - 500 parts pan and zoom at 30 frames per second or more (SE-34)
Proof: run browser | ✓ five hundred parts pan and zoom fluently

**C35** - A call without the token, or for another host, is a 403 (SE-35)
Proof: run server | test a_call_without_the_token_is_refused ... ok

**C33** - The native window opens, and the low-pass drawn in it runs (SE-33)
Proof: browser captures/native-window.running.png

**C36** - The sources keep the rules of `CLAUDE.md`
Proof: run guards | test the_repository_keeps_its_rules ... ok

## Handoff

**Settled mid-build:** none
**Dispatched:** none
**Walked:** none

Left open: T2, the description of every param is not asserted by a test; T15, the native window was opened and its start screen seen,
but nothing was clicked in it, so the folder dialog, the question on close and the low-pass run there are for the user.
