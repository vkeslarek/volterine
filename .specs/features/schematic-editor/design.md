# Schematic Editor Design

**Spec**: `.specs/features/schematic-editor/spec.md`
**Status**: Draft

## 1. Architecture

```
React front end (ui/)  --one call: name, JSON-->  desktop crate (Tauri window)   \
                                                  browser crate (127.0.0.1)      --> core crate: Application::call
core:  DesignFile -> Netlist -> Generator -> ProjectFolder            (the drawing becomes code)
       Application -> Simulation -> child process -> SimulationWorker -> Piperine   (the code is checked and run)
```

| Folder | Holds | May know |
| --- | --- | --- |
| `crates/core` (`volterine-core`) | everything but the window: file, netlist, catalog, generator, project, jobs | no Tauri, no HTTP |
| `crates/core/src/piperine.rs` | type `Piperine`, the only code that names a `piperine_*` crate | Piperine |
| `crates/desktop` (`volterine`) | the window, the folder dialog, one Tauri command `call` | core, Tauri |
| `crates/browser` (`volterine-browser`) | the same `call` as `POST /call`, and the built front end | core, `tiny_http` |
| `crates/guards` (tests only) | the rules a linter does not see | the sources as text |
| `catalog/` | `palette.json`, `symbols.json`, written by hand | data |
| `ui/` | `src/model` (no React), `src/components`, `src/hooks`, `src/backend`, `src/theme.css` | the commands only |

Commands (JSON in, JSON out, the same in both shells; `Application::call(name, arguments)`):

| Command | Arguments | Answer |
| --- | --- | --- |
| `catalog` | | palette, symbols, and per module its ports and params |
| `create_project` / `open_project` | `parent`, `name` / `directory` | `directory`, `design` |
| `save_project` | `directory`, `design` | `issues` |
| `analyze` | `design` | `issues`, `nets`: name, and the terminals and wires of each |
| `start_check` / `start_run` | `directory` | `job` (a run reads its settings from `design.run`) |
| `poll_job` / `cancel_job` | `job` | `state`, `stage`, `elapsed`, `share`, then `result` or `issues` |
| `toolchain` | | what of `rustc` and `cc` is on PATH |

The front end polls a job every 250 ms: no events, so both shells behave alike. `analyze` runs 150 ms after the last
change; connectivity exists once, in Rust. What the pointer needs at once (snap, dots, normal wires) is geometry, in
`ui/src/model`.

**The local server** binds 127.0.0.1 on a free port and prints `http://127.0.0.1:<port>/#<token>`, the token random at each
start. Every call carries it in the header `X-Volterine-Token`; a missing token or another `Host` is a 403, because a page
open in the same browser could otherwise write files and start programs.

### Piperine as a library

`piperine-api` and `piperine-language`, by git, at `8b5e8bcb1b020942d56017ab962b1c237520deb1` (AD-006). Calls seen to work:

- Catalog: `Design::builder().source("lib.msl", "use std::spice::passive::Resistor; …").build()`, then
  `std_crate().modules()`, and on each `ports()`, `params()`, `docs()`; on a param `value_type().text()`, `default()`,
  `where_clause()`. A `std::spice` file is read only when a path names it, so the source names every module of the palette.
- Check: `Project::at(directory)?.check()`. `Failure::Diagnostics { design, found, .. }` gives each diagnostic with its file and
  byte span; the generator knows which element wrote each line. One fault is reported once per crate and once per run: keep one.
- Run: `project.request(Some("main"), &RequestOverrides { analysis, print, … })`, `Session::open_announced(…)`, whose callback
  says when the compiler starts, `session.run(&mut sink)`, a `Table`. The sink's `progress` gives time and stop.
- A solver failure is text that names paths (`node Top.b (Top.R2.p)`, `flow of Top.V1`): the names after `Top.` give the elements.

A git dependency does not bring Piperine's lockfile, and with newer transitive versions (`logos-codegen`) its sources do not
compile. `Cargo.lock` therefore starts as a copy of Piperine's and is committed; moving the revision copies it again.

Building a small program with it, three jobs on a busy laptop (287 packages):

| Profile (`Cargo.toml`) | Time, from nothing | Peak memory | Program | Build folder | Reflect the catalog |
| --- | --- | --- | --- | --- | --- |
| dev: own code unoptimised, dependencies at level 1 | 10 min 14 s | 3.3 GB | 80 MB | 1.4 GB | 5.3 s |
| release: no LTO, 16 units | 8 min 11 s | 3.4 GB | 61 MB | 1.1 GB | 3.4 s |

After a change of our code alone, the dev build takes 1 s. Tauri comes on top and was not measured.

**At run time** Piperine compiles each design with `rustc` (1.85 or later): `PIPERINE_RUSTC`, else PATH, else it downloads a pinned
Rust 1.98.0 by itself on first use. It needs `cc` to link, and refuses without it. The dialog says so before a run (SE-31). A
program started from the desktop often lacks `~/.cargo/bin` on PATH: the app adds it when it exists.

**Cancel, and why a child process.** At this revision Piperine has a `CancelToken`. It stops a transient between two steps and AC
between two points. Nothing reads it while a design is elaborated or while `rustc` runs, which is where the long waits are:
43 s for a first BSIM4. A design is also native code loaded into the process, so a crash or a lack of memory there would take the
drawing down. So checks and runs happen in a child: the app's own executable with the hidden argument `simulation-worker`, in its
own process group. It reads one job as a JSON line, answers JSON lines (`stage`, `progress`, `result`, `failure`), and exits when
its input closes. Cancel kills the group, so `rustc` ends too. If Piperine one day cancels the compile, the token can serve
the cancel; the child stays for the crash. The token is not used now: one mechanism.

### Front end

React with strict TypeScript and Vite. Libraries, and no others at run time: `zustand` (one store with selectors, so that a
change draws one component and not 500), `uplot` (100 000 points, logarithmic axis), `@tauri-apps/api` and its dialog plugin,
`lucide-react` (tool icons), `@fontsource/*` (the Book's fonts, no network). TypeScript stays at 6.0: `typescript-eslint` does
not accept 7 yet.

State: `Workspace` holds the tabs; a tab is `{ directory, sheet, savedSheet, history, selection, viewport }`. `Sheet` is
immutable and every edit returns a new one that shares what did not change; `History` keeps up to 200 sheets, so undo is
one assignment. Dirty is `sheet !== savedSheet`. The pointer is the state machine `Interaction`, one class per tool: select,
place, wire, probe, label, pan.

The sheet is SVG: hit tests, crisp zoom and theme colours come free, and 500 parts are about 4 000 shapes. Pan and zoom set one
`transform` on one group through a ref, without React; parts are memoised; the grid is one `<pattern>`. Measure it in the
native window too, whose engine is slower.

Traps: the web view takes HTML drag and drop for itself, so the palette uses pointer events; the middle button pastes or scrolls on
Linux, so its default is prevented on press and on `auxclick`; a wheel listener that prevents scrolling must not be passive.

## 2. The drawing

One grid step is 10 px at zoom 1; dots show every step, stronger every 5. Terminals are at whole steps. A part has a place, a turn
(0 to 3 quarters clockwise) and a mirror (applied first, `x` to `-x`).

**Wires** are single straight segments. After each edit `WireSet` puts them in normal form: overlaps on one line are united;
a segment is split where a terminal, a label or another segment's end lies on it; two segments in line are united when nothing
else meets their common point. So a crossing that joins is four ends, one that does not is two whole wires, and no junction is
stored. Drawing through a point where a wire already ends joins it, and the dot shows it.

**A wire is a connection.** `design.json` stays at version 1: the stored segments already say what is joined, and the editor
derives the rest. `Connectivity` finds the nets; `WireGraph` cuts the wiring into branches between terminals, junctions and
marks. All of it is in `ui/src/model`, on the integer grid, without React.

**Moving, turning, flipping** (`Moving`). The path of a wire is the person's. A *mark* is a ground, a label (a supply is
one) or a voltage probe; an *anchor* is a terminal or mark of what moves; for the time of a move the wires are cut at every
terminal, mark, junction, corner and free end into straight *pieces*. Each place of the pointer is worked out from the drawing
as it was at the press.

1. Cut at the anchors, a group of joined pieces that touches an anchor and no terminal or mark that stays goes with the
   selection; a group that touches none goes only when selected. Every other piece keeps its place but for 2.
2. **Stretch.** At an anchor where exactly one staying piece ends and nothing else that stays is, the piece follows: along it,
   it grows or shrinks; across it, it slides whole, and at its far end the one wire that meets it at a corner grows or shrinks,
   a free end slides, and anything else there (terminal, mark, junction, wire in line) is kept by a new piece (`Stretching`).
3. **Lead.** An anchor that sits on something that stays in any other way leaves it where it is and grows a new wire, straight
   or with one corner, the leg at the moved end along the terminal's axis (upright for a mark) when that corner is clean.
4. **Turn and flip** are the same with the turn in place of the shift, about the origin of the selected part nearest the middle
   of the selection, so four turns give the first drawing.
   **Keeping out of the parts** (`Intrusions`). A move made as in 2 is kept unless it runs more wire through a part, or back
   along a lead, than there was. Then the pieces at the anchors are drawn again with a searched path (`Router`), from their far
   ends, or for a turn or flip also from the first junction or mark past their corners; the fewest faults wins, then the
   shortest path with the fewest bends. A shift takes a drawn path only when it has fewer faults.
   **A voltage probe only looks.** One that lands on a terminal, mark or wire is placed there and joins nothing; the wire that
   hung from it alone goes. Where two wires merely cross it reads neither, and no cut is made under it (`Sheet.cuts`).
5. `Contacts` compares the nets of every terminal, mark and untouched piece: the only difference allowed is a join where an
   anchor now lies on a terminal, mark or wire that stayed. Else the place is refused. A two-terminal part that moved with both
   terminals open and lands with both on one wire is put in series.

A current probe is read at a terminal: it goes with its part, and dragged alone it goes to the nearest terminal. Delete cuts
there, and takes the ends that hang from what went up to the next terminal, mark or junction.

**Sliding** a piece of wire (`Sliding`) is rule 2 at both of its ends, and the grounds, labels and probes on it ride. It never
joins or parts anything; the drag stays at the last place that was allowed. Stored wires are cut at terminals only, so a label
does not split a wire; `design.json` stays version 1, and an old file's split wires are united at the next edit.

**Hit and joined.** `Sheet.extent` of a mark is what is drawn; reaches have a least size on the screen (`Reach`).
`Sheet.connections` gives the filled dot or open ring of every terminal, mark and free end.

**Keys and menus.** R and Shift+R turn, X and Y flip (M as Y), Ctrl+D duplicates, Del deletes; the bar above Properties and
the right-click menu are the same actions (`Menu`), and `Readout.hint` says them at the foot of the sheet.

**Netlist** (Rust): points are joined when they share a place, when an end, terminal or label lies on a segment, or when two labels
have one name. A net with a ground is `gnd`; else its label names it; else it is `n1`, `n2`… in the order of its first terminal
(component name in natural order, then port), skipping names in use.

| Case | Result |
| --- | --- |
| a terminal alone in its net, no tie | "R1: terminal `n` is not connected", on the part |
| no ground in the design | "The design has no ground", on the sheet |
| two labels of different names, or a label on a grounded net | on the later label |
| one name for two elements; a net and a component of one name | on the later element |
| a name that is no identifier, is an MSL keyword, or is a module or waveform of the catalog | on the element |
| a ground, label or probe on nothing | on it |
| a wire end that is free | a small open square; no fault |
| both terminals of a part on one net | allowed |
| a net that ground cannot reach, two voltage sources in parallel | Piperine finds it in the run (`E0503`); placed by name |

## 3. `design.json`

One project holds one design, so the file is the circuit and `src/` has one `Top`. UTF-8, one element to a line, components, labels
and probes sorted by name, wires and grounds by coordinate, params in catalog order: a change of one part is a change of one line.
Unknown fields and later versions are refused. Values are kept as typed. The low-pass, whole:

```json
{
  "format": "volterine-design",
  "version": 1,
  "components": [
    {"name": "C1", "part": "capacitor", "model": "Capacitor", "at": [12, 0], "turn": 1, "mirror": false, "params": {"c": "1n"}},
    {"name": "R1", "part": "resistor", "model": "Resistor", "at": [6, -3], "turn": 0, "mirror": false, "params": {"r": "1k"}},
    {"name": "V1", "part": "voltage-pulse", "model": "VoltageSource", "at": [0, 0], "turn": 1, "mirror": false, "params": {"acmag": "1"}, "waveform": {"model": "pulse", "params": {"v1": "0", "v2": "1", "td": "1u", "tr": "1n", "tf": "1n", "pw": "5u", "per": "10u"}}}
  ],
  "wires": [
    [0, -3, 3, -3],
    [9, -3, 12, -3]
  ],
  "grounds": [
    [0, 3],
    [12, 3]
  ],
  "labels": [
    {"name": "vin", "at": [0, -3]},
    {"name": "vout", "at": [12, -3]}
  ],
  "probes": [
    {"name": "charging", "measures": "current", "terminal": "R1.p"},
    {"name": "filtered", "measures": "voltage", "at": [12, -3]}
  ],
  "run": {"analysis": "transient", "temperature": "27", "transient": {"stop": "20u"}, "ac": {"from": "1k", "to": "10M", "per_decade": "10"}, "dc": {"sweep": "V1.dc", "from": "0", "to": "1", "step": "0.1"}}
}
```

`Piperine.toml` is written once: `[package]` with `name` and `version = "0.1.0"`, and `[run.main]` with `top = "Top"`,
`analysis = "op"`. The package name must be an MSL identifier (`E0171` for `low-pass`). `.gitignore` holds `target`.

## 4. The code

Rules: the header, sorted `use` lines, `Top` with its nets by name, then the sense nets, then the components by name, each on one
line, and the probes by name. Numbers: a value with a suffix or exponent as it is, a whole number with `.0`, because MSL reads no integer as `f64`
(`E0180`). `µ` becomes `u`. Integers, booleans and variants (`BjtPolarity::Npn`) as the param's type says. Only params the user or the
part sets are written. The piecewise waveform's points are `[(0.0, 0.0), (1u, 5.0)]`.

**A current probe** splits the net at its terminal: the part gets the net `<component>_<port>_sense`, and `Top` itself holds a branch
of 0 V from the net to it, whose current is the current into the terminal. Two shorter forms do not work: `i(R1.p, R1.n)` reads
a branch of `Top` that does not exist and is **0 without an error**, and `R1.p.inflow()` is an internal error (`P0004`).

The app reads its results from the run's table, by asking to print `v`/`i` of each probe and net, and not from the records:
`on settle()` does not run at the points of an AC sweep, and one reader for four analyses is enough. The `emit` is still
written, for the command line and other hosts; a test holds the two equal.

`low_pass`:

```rust
//! Generated by Volterine from `design.json`. A change made here is lost at the next save.

use std::spice::passive::{Capacitor, Resistor};
use std::spice::source::{VoltageSource, pulse};

/// The design `low_pass`.
pub module Top() {
    signal vin: Electrical;
    signal vout: Electrical;
    signal R1_p_sense: Electrical;
    let C1 = Capacitor(vout, gnd) { c: 1n };
    let R1 = Resistor(R1_p_sense, vout) { r: 1k };
    let V1 = VoltageSource(vin, gnd) { waveform: pulse { v1: 0.0, v2: 1.0, td: 1u, tr: 1n, tf: 1n, pw: 5u, per: 10u }, acmag: 1.0 };
}

analog for Top {
    v(vin, R1_p_sense) +> 0.0;
}

digital for Top {
    on settle() {
        emit("probe", charging: i(vin, R1_p_sense), filtered: v(vout));
    }
}
```

```
$ piperine check
ok: low_pass (2 crates, 1 runs)
$ piperine run main --analysis transient --stop 2e-5 --print vout --print 'i(vin, R1_p_sense)' --csv t.csv --records t.jsonl
$ cat t.csv        (152 rows; at 2.180717 us the formula gives 0.6928)
time,Top.vout,"i(Top.vin,Top.R1_p_sense)"
2.180717e-6,6.932772e-1,3.067228e-4
$ tail -1 t.jsonl
{"time":2e-5,"microstep":0,"instance":"Top","stream":"probe","analysis":"transient","fields":{"charging":-1.8108362265250384e-5,"filtered":0.018108362265250384}}
$ piperine run main --analysis ac --from 159154.943 --to 1591549.43 --per-decade 1 --print vout --csv a.csv
freq,mag(Top.vout),phase(Top.vout)
1.591549e5,7.071068e-1,-4.500000e1
1.591549e6,9.950372e-2,-8.428941e1
```

`amplifier` (the same header):

```rust
use std::spice::bipolar::{Bjt, BjtPolarity};
use std::spice::passive::{Capacitor, Resistor};
use std::spice::source::{VoltageSource, sine};

/// The design `amplifier`.
pub module Top() {
    signal base: Electrical;
    signal collector: Electrical;
    signal n1: Electrical;
    signal vcc: Electrical;
    signal vin: Electrical;
    signal Q1_c_sense: Electrical;
    let C1 = Capacitor(vin, base) { c: 10u };
    let Q1 = Bjt(Q1_c_sense, base, n1, gnd) { polarity: BjtPolarity::Npn, is: 1e-15, bf: 200.0, vaf: 100.0 };
    let R1 = Resistor(vcc, base) { r: 47k };
    let R2 = Resistor(base, gnd) { r: 10k };
    let R3 = Resistor(vcc, collector) { r: 2.2k };
    let R4 = Resistor(n1, gnd) { r: 470.0 };
    let V1 = VoltageSource(vcc, gnd) { dc: 12.0 };
    let V2 = VoltageSource(vin, gnd) { waveform: sine { vo: 0.0, va: 10m, freq: 1k }, acmag: 1.0 };
}

analog for Top {
    v(collector, Q1_c_sense) +> 0.0;
}

digital for Top {
    on settle() {
        emit("probe", amplified: v(collector), collector_current: i(collector, Q1_c_sense));
    }
}
```

```
$ piperine run main --analysis op --print collector --print 'i(collector, Q1_c_sense)' --print base --print n1 --csv o.csv
signal,value
Top.collector,6.127715e0
"i(Top.collector,Top.Q1_c_sense)",2.669220e-3
Top.base,1.999579e0
Top.n1,1.260558e0
```

`inverter`:

```rust
use std::spice::mosfet::{Mos1, MosfetPolarity};
use std::spice::source::VoltageSource;

/// The design `inverter`.
pub module Top() {
    signal n1: Electrical;
    signal n2: Electrical;
    signal vdd: Electrical;
    signal M1_d_sense: Electrical;
    let M1 = Mos1(M1_d_sense, n2, gnd, gnd) { polarity: MosfetPolarity::Nmos, l: 1u, w: 10u, vto: 0.7, kp: 110u, lambda: 0.04 };
    let M2 = Mos1(n1, n2, vdd, vdd) { polarity: MosfetPolarity::Pmos, l: 1u, w: 20u, vto: -0.7, kp: 50u, lambda: 0.05 };
    let V1 = VoltageSource(vdd, gnd) { dc: 3.3 };
    let V2 = VoltageSource(n2, gnd) { dc: 0.0 };
}

analog for Top {
    v(n1, M1_d_sense) +> 0.0;
}

digital for Top {
    on settle() {
        emit("probe", pull_down: i(n1, M1_d_sense), switched: v(n1));
    }
}
```

```
$ piperine run main --analysis dc --sweep V2.dc --from 0 --to 3.3 --step 0.3 --print n1 --print 'i(n1, M1_d_sense)' --csv d.csv
Top.V2.dc,Top.n1,"i(Top.n1,Top.M1_d_sense)"        (12 rows, five shown)
9.000000e-1,3.285305e0,2.489107e-5
1.200000e0,3.185198e0,1.550186e-4
1.500000e0,2.864857e0,3.923372e-4
1.800000e0,3.570552e-1,3.670871e-4
2.100000e0,9.717520e-2,1.450177e-4
```

These were run with the `piperine` program near the pinned revision. The same calls through the library, in a small probe:

```
check     low_pass    Checked { package: "low_pass", crates: 2, runs: 1, typed: true, warnings: [] }    0.4 s
transient low_pass    columns time, Top.vout, i(Top.vin,Top.R1_p_sense)   348 rows, 348 records, 347 steps
                      last row 2e-5, 0.018206601354789163, -1.8206601354789164e-5; the last record holds the same values
ac        low_pass    mag and phase of each print; at 1591549.43 Hz 0.0995037 and -84.289; the one record is the operating point's
dc        inverter    12 rows, 12 records, each with the swept point
op        amplifier   rows of Text and Real: Top.collector 6.127715396483383
fault     q: 3.0      E0320 at bytes 371..372 of lib.msl, "no param `q` in `Capacitor`"
fault     floating R9 E0503 ... node Top.n8 (Top.R9.p), node Top.n9 (Top.R9.n)
no rustc / no cc      "Piperine needs `rustc` and none was found ..." / "Piperine needs the system linker ..."
first open 9 to 15 s (rustc), later opens from the cache 0.6 s; the run itself 10 to 20 ms
```

The stub of a design with problems is the header and `// Not generated: 2 problems in the design.`; a run of it fails with
`P0003`, "`Top` is not a module of the root crate".

## 5. The catalog

What a param is comes from Piperine; what a person reads for it comes from `catalog/titles.json` (title and unit by module
group) and else from the first phrase and the `[unit]` of its doc comment (`param_title.rs`); a test requires every param
shown first to have a title. In `palette.json`, `turn` places sources upright, `constant` offers a battery no waveform and
`signal` is the unit of a source's waveform. `caption` (of a part) and
`waveforms.captions` say what is written under a symbol: phrases with `{param:unit}`, each left out when its param is unset;
the model is named only when it is not the part's first.

**A failed run** (`Diagnosis`). What Piperine names in a fault (read from each entry of its list; each entry is text) becomes
the issue's parts and wires, marked on the sheet until the drawing changes (`Flags`). One table gives a plain sentence per
code (`E0503`), with Piperine's text folded below; an unknown code shows Piperine's own text. Net names made by the app are
not shown. Electrical checks are Piperine's own. At start, in the background, `Catalog` reflects every module the palette names (3.4 s)
and joins it with two files. The palette is drawn at once from them; until the reflection is there, Properties says "Reading the
models" and a save waits:

- `palette.json`: per part its id, group, title, SPICE letter, symbol, models in order, the ports each symbol pin stands for,
  `ties` (a port joined to another or to `gnd`), `sets` (params the part fixes, hidden in the panel), `starts` (first values) and
  `common` (params shown first; one without default is always common). An array param is left out of the panel.
- `symbols.json`: per symbol `pins` (whole steps), `box`, `name_at`, and `draw`, a list of `["line",x1,y1,x2,y2]`, `["path","M…"]`,
  `["circle",x,y,r]`, `["text",x,y,"+"]` in steps, fractions allowed.

A test requires every name in both files to exist in the reflection, so a new Piperine cannot drift from them.

| Group | Parts (part id, letter) | Models | Symbol pins |
| --- | --- | --- | --- |
| Passive | resistor, resistor-iec (the box), capacitor, capacitor-polarised, inductor | Resistor, SemiconductorResistor; Capacitor, SemiconductorCapacitor; Inductor, GeometricInductor | `(-3,0)`, `(3,0)` |
| Sources | voltage-dc, battery, voltage-ac (small signal), voltage-pulse, voltage-sine; current-dc, current-pulse, current-sine | VoltageSource, CurrentSource | `(-3,0)`, `(3,0)` |
| Diodes | diode, diode-zener (`bv 5.1`), diode-schottky (`is 100n`), diode-led (`is 1e-18, n 2`), diode-varactor (`cjo 100p, mj 0.8`) | Diode, GeometricDiode | `(-3,0)`, `(3,0)` |
| Bipolar | npn, pnp (Q); port `s` tied to `gnd` | Bjt, Vbic, Hicum2 | c `(2,-3)`, b `(-2,0)`, e `(2,3)`; PNP upside down |
| MOSFET | nmos, pmos, bulk tied to source; with four terminals; depletion (negative `vto` for N) in both | Mos1, Mos2, Mos3, Mos6, Mos9, BSIM and HiSIM (depletion: Mos1 to 3) | d `(2,-3)`, g `(-2,0)`, s `(2,3)`, b `(4,0)`; P types upside down |
| JFET and MESFET | N, P JFET (J); N, P MESFET (Z) | Jfet, Jfet2; Mesfet, Mesa, Hfet1, Hfet2 | as the MOSFET with three |
| Amplifiers | opamp, ideal: a voltage-controlled source of gain 100k, output return tied to `gnd` | VoltageControlledVoltageSource | out `(3,0)`, `+` `(-3,1)`, `-` `(-3,-1)` |
| Controlled | E, G, F, H; switches S, W | Voltage/CurrentControlled...Source; Voltage/CurrentControlledSwitch | out `(3,-2)`, `(3,2)`; control `(-3,-2)`, `(-3,2)` |
| Power MOSFET | N, P, with the body diode | Vdmos | as the MOSFET with three |
| SOI MOSFET | N, P | Bsim3SoiPd, Bsim3SoiFd, Bsim3SoiDd, Bsim4Soi | as the MOSFET with four, `e` for `b` |
| Lines | lossless T, lossy O; uniform RC U | LosslessTransmissionLine, LossyTransmissionLine; UniformRcLine | `(-4,-1)`, `(-4,1)`, `(4,-1)`, `(4,1)`; `(-3,0)`, `(3,0)`, `(0,2)` |

The palette also has ground and the supplies VCC, VDD, VEE and VSS, which are net labels drawn as bars.

`model_starts` in `palette.json` gives the values a model cannot run without (Bsim1 `tox`, the semiconductor resistor's `rsh l w`,
HiSIM HV `l`). A transformer is missing: `std::spice::passive::MutualInductor` takes the `link` of two inductor instances, and a part
of the palette is one instance, so it needs a part that expands into three.

All 51 models were placed in one module and accepted by `piperine check`. That took 72 s, nearly all in the largest ones: a check
is a job, never a wait. `starts`: 1k, 1n, 1u, 5 V, gain 1, and for a level-1 MOS `l 1u, w 10u, vto ±0.7, kp 110u / 50u`.
`common` by family: MOS level 1 to 9 `l w m vto kp gamma phi lambda tox`; BSIM and HiSIM `l w m nf`; bipolar `area m is bf nf vaf
ikf rb rc re cje cjc tf`; diode `area m is n rs cjo vj tt bv`; JFET and MESFET `area m vto beta lambda`; those a model lacks are
passed over. Ground and net label are tools at the top of the palette, not parts. `catalog/NOTICE` holds the ngspice notice, since
the descriptions come from its models.

## 6. The run dialog

Left the four analyses and their fields; right the result. DC sweeps a param of a component, by default the `dc` of the first source.
AC warns when no source has `acmag`. A run prints the probes; without probes, every net; an operating point, both. While it
runs: stage ("Checking", "Compiling the models: the first time takes up to a minute", "Running"), clock, bar in a transient,
Cancel. The worker sends at most 100 000 rows, else every k-th, and the dialog says so. In the plot, volts on the left axis and
amperes on the right; the legend switches traces.

## 7. The look

`ui/src/theme.css` is the one place of tokens, copied from Piperine's `docs/book/template.html`:

| | bg | surface | fg | muted | line | accent | accent-soft | code-bg | ana | dig | warn | error |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| light | `#f3f3eb` | `#fbfbf7` | `#2e2d29` | `#64625b` | `#dbdacf` | `#b04f1c` | `#f6e4d8` | `#ebeae0` | `#1f62a8` | `#3d7a3f` | `#8a5a00` | `#b3261e` |
| dark | `#22211e` | `#2b2a26` | `#f3f3eb` | `#b2b0a5` | `#45443f` | `#e8834f` | `#3d2a1f` | `#292824` | `#7cb4ee` | `#86c487` | `#e8b46f` | `#ff8a80` |

Titles in Space Grotesk 600, interface in IBM Plex Sans 13 px, names and values in IBM Plex Mono 12 px. Spacing in steps of 4 px,
corners 8 px, lines of 1 px, no shadows but on the dialog. Wires `fg`, selection `accent`, voltage probes `ana`, current probes `dig`,
faults `error`. Traces in the order accent, ana, dig, warn, `#7a3fb8` (dark `#c49bf0`), `#0d6b6e` (dark `#62c9c2`).

```
+------------------------------------------------------------------------------------------+
| Volterine   New  Open  Save  | Undo Redo | Wire Label Ground Probe | Run        [theme]   |
+----------------+--[ low_pass * ]--[ amplifier ]--------------------+----------------------+
| Search         | . . . . . . . . . . . . . . . . . . . . . . . . .  | Properties           |
| v Passive      | . . vin  .---[ R1 1k ]---.  vout (V) filtered . .  | R1        Resistor   |
|   R   C   L    | . . . . (V1) . . . . . . === C1 . . . . . . . . .  | Resistance (Ω)     r |
| v Sources      | . . . . .|. . . . . . . . | . . . . . . . . . . .  | [ 1k               ] |
| > Bipolar      | . . . . GND . . . . . .  GND  . . . . . . . . . .  | > All parameters     |
+----------------+----------------------------------------------------+----------------------+
| 2 problems: C2: terminal `n` is not connected                              x 12  y -3  100 % |
+------------------------------------------------------------------------------------------+
```

## 8. Tests

- Core (`cargo test`): netlist cases of section 2, normal text of the file, generator against the three sources above, every palette part
  generated and checked by Piperine, the low-pass run against its formula, cancel during a compile, a worker that is killed.
- `ui/src/model` (`vitest`, no browser): wires, moves, routing, history, zoom; random moves and random drags of pieces of
  wire that must leave the netlist equal.
- The browser test (`playwright-core` driving the installed Chrome, no browser download) against `volterine-browser`: new project,
  place, wire, set a param, probe, save, reopen, run, read the table and the plot.
- The heavy models (BSIM, HiSIM, SOI) are checked by the palette test one by one, never compiled by a test.
