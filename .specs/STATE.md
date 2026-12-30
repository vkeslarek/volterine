# STATE

## Decisions

The user's first.

### AD-001
- **Decision**: Volterine draws a circuit of SPICE components, writes its MSL and runs it, in the manner of QUCS-S with a better interface; nothing beyond the request, in one pass the user tests whole.
- **Reason**: The user: "É bem simples o que quero agora"; "se ele funcionar tá ótimo"; "gerar tudo de uma só vez para eu testar".
- **Trade-off**: No designs from code, no subcircuits, no own symbols yet.
- **Scope**: `schematic-editor`
- **Date**: 2026-12-27
- **Status**: active

### AD-002
- **Decision**: React in front, Rust and Tauri behind.
- **Reason**: The user's choice.
- **Trade-off**: The window is drawn by the system's web view, slower than Chrome on Linux.
- **Scope**: all
- **Date**: 2026-12-27
- **Status**: active

### AD-003
- **Decision**: A project has `design.json` and `Piperine.toml` in its root and the generated MSL in `src/`.
- **Reason**: The user's choice: the project is an ordinary Piperine project.
- **Trade-off**: none
- **Scope**: `ProjectFolder`
- **Date**: 2026-12-27
- **Status**: active

### AD-004
- **Decision**: The look is Piperine's, from its Book.
- **Reason**: The user's choice.
- **Trade-off**: none
- **Scope**: `ui/src/theme.css`
- **Date**: 2026-12-27
- **Status**: active

### AD-005
- **Decision**: Piperine is used as a Rust library, not as a program.
- **Reason**: The user: "pode incluir o código do piperine como lib [...] provavelmente ele vai usar o piperine via RUST". Diagnostics, results and the catalog come typed.
- **Trade-off**: A longer build, a larger program, and one revision of Piperine for each Volterine.
- **Scope**: `crates/core/src/piperine.rs`, the one file that names it
- **Date**: 2026-12-27
- **Status**: active

### AD-006
- **Decision**: Piperine is pinned to `8b5e8bcb1b020942d56017ab962b1c237520deb1`, of its branch `sc-join-final`.
- **Reason**: Its main has no resistor, MOSFET, JFET or switch in `std::spice`; this branch has the whole library, and the host API that is coming. Pushed history of Piperine is not rewritten, so the commit stays.
- **Trade-off**: A revision that is not released. When the branch is on main, change the one `rev` and copy Piperine's `Cargo.lock` again.
- **Scope**: `crates/core/Cargo.toml`, `Cargo.lock`
- **Date**: 2026-12-27
- **Status**: active

### AD-007
- **Decision**: The clean-code rules are Piperine's, with a React and TypeScript part, enforced from the first commit.
- **Reason**: The user: "as boas práticas de código limpo devem ser as mesmas no volterine".
- **Trade-off**: none
- **Scope**: `CLAUDE.md`, `crates/guards`, the linter files
- **Date**: 2026-12-27
- **Status**: active

### AD-008
- **Decision**: One project holds one design; the tabs are projects.
- **Reason**: One `design.json` in the root and several designs open are both the user's words.
- **Trade-off**: Two circuits that share a folder are two projects.
- **Scope**: `design.json`, `Workspace`
- **Date**: 2026-12-27
- **Status**: active

### AD-009
- **Decision**: Checks and runs happen in a child process, the app's own executable, and cancel ends its process group.
- **Reason**: Piperine's `CancelToken` stops a transient or an AC sweep, but not the elaboration nor `rustc`, where the long waits are; and a crash of generated native code would take unsaved work down.
- **Trade-off**: Results cross a pipe as JSON.
- **Scope**: `Simulation`, `SimulationWorker`
- **Date**: 2026-12-27
- **Status**: active

### AD-010
- **Decision**: A current probe is a 0 V branch of `Top` in series with the terminal; the app reads results from the run's table, and the probes are also emitted `on settle()`.
- **Reason**: Reading an instance's branch from its placer gives 0 without an error, and `on settle()` does not run at the points of an AC sweep.
- **Trade-off**: One net and one unknown for each current probe.
- **Scope**: `Generator`
- **Date**: 2026-12-27
- **Status**: active

### AD-011
- **Decision**: The palette holds the usual symbols, beyond the design's first table: named diodes, sources by their mark, an ideal amplifier, supply bars, depletion types; no transformer.
- **Reason**: The user: the usual symbols must all be there; own symbols not yet. A transformer needs a part of three instances.
- **Trade-off**: none
- **Scope**: `catalog/`
- **Date**: 2026-12-27
- **Status**: active

### AD-012
- **Decision**: The browser shell has a command `list_folders`, for choosing a folder where the system has no chooser.
- **Reason**: A page cannot open the system's folder dialog.
- **Trade-off**: none
- **Scope**: `Application`
- **Date**: 2026-12-27
- **Status**: active

### AD-013
- **Decision**: The desktop shell answers `call` through `invoke_handler`, not through `#[tauri::command]`.
- **Reason**: That attribute asks for a free function, which the repository's rules refuse.
- **Trade-off**: none
- **Scope**: `crates/desktop`
- **Date**: 2026-12-27
- **Status**: active

### AD-014
- **Decision**: The ESLint rule `no-extraneous-class` is off.
- **Reason**: It contradicts the rule of owners, which asks for classes of static methods.
- **Trade-off**: none
- **Scope**: `ui/eslint.config.js`
- **Date**: 2026-12-27
- **Status**: active

### AD-015
- **Decision**: A level wire that crosses an upright one without joining it hops over it.
- **Reason**: A crossing without a dot must be evident.
- **Trade-off**: none
- **Scope**: `WireSet.stroke`
- **Date**: 2026-12-27
- **Status**: active

### AD-016
- **Decision**: A wire is the connection of what it joins and has no life of its own; a drag of it only tidies, and only
  deleting disconnects. `design.json` stays at version 1: connections are derived from the stored segments, and an edit that
  would join or part a net is refused.
- **Reason**: The user, after the first try: "já tem bug... Falta o virar e ele não tem uma usabilidade boa, trata o wire
  como elemento e não é"; "Clicar no fio ele deveria continuar ligado aos terminais e mover o fio é para tidy up. Isso é mais
  natural".
- **Trade-off**: A second click on a selected net starts a wire, since the first one selects.
- **Scope**: `ui/src/model` (`Moving`, `Sliding`, `Router`, `Connectivity`)
- **Date**: 2026-12-27
- **Status**: active

### AD-017
- **Decision**: Turn and flip are on a bar fixed above Properties, on the keys R, X and Y and in the right-click menu.
- **Reason**: The user: "Precisa ter o logo de virar e espelhar. Recomendo colocar uma barra rápida de placement em cima do
  properties".
- **Trade-off**: The Rotate, Mirror and delete buttons inside Properties are gone.
- **Scope**: `Menu`, `QuickBar`
- **Date**: 2026-12-27
- **Status**: active

### AD-018
- **Decision**: Params are shown by title and unit, the simulator's name small beside; titles from `catalog/titles.json` and
  else from the doc comment.
- **Reason**: The user: "o nome dos params está igual ao spice e deveriam ser mais descritivos".
- **Trade-off**: Some titles are written by hand and held to the reflection by a test.
- **Scope**: `catalog/titles.json`, `crates/core/src/param_title.rs`
- **Date**: 2026-12-27
- **Status**: active

### AD-019
- **Decision**: A move, turn or flip changes only the wire pieces next to what moved: they stretch or slide, and an anchor on
  something that stays leaves a lead. Grounds, labels and voltage probes move like terminals. A drag may join only by an anchor
  laid on a terminal, mark or wire that stayed, shown by a filled dot; a dragged piece of wire never joins or parts. A turn or
  flip whose terminals change sides searches a path for those pieces alone. Replaces the routing of AD-016.
- **Reason**: The user, 2026-12-28: "Quando arrasto um componente cujo wires eu já fiz tidying, ele volta para a mesma posição
  anterior"; "arrastar um ground que já está conectado teria que estender o fio junto com ele, assim como os probes".
- **Trade-off**: A voltage probe dragged onto another net joins the two nets; a stretched piece may run under a part.
- **Scope**: `ui/src/model` (`Moving`, `Stretching`, `Sliding`, `Sheet`)
- **Date**: 2026-12-28
- **Status**: active

### AD-020
- **Decision**: A current probe never comes off: dragged, it goes to the nearest terminal. The probe tool rings every terminal
  and previews what it would read.
- **Reason**: The user: "O A probe fica difícil de fazer placement pois quando clica no probe ele não faz o highlight dos
  terminais"; "Arrastar um V/A probe [...] faz com que ele desconecte".
- **Trade-off**: A current probe far from every terminal stays where it was.
- **Scope**: `Pointing`, `Aim`
- **Date**: 2026-12-28
- **Status**: active

### AD-021
- **Decision**: Stored wires are cut at terminals only, no longer at labels; `design.json` stays version 1.
- **Reason**: A label is a mark that rides on its wire; old files read as before.
- **Trade-off**: A wire split at a label is united at the next edit.
- **Scope**: `Sheet.normal`
- **Date**: 2026-12-28
- **Status**: active

### AD-022
- **Decision**: A voltage probe never joins two nets: it moves its measurement, and the lead that hung from it alone goes.
- **Reason**: A probe only looks; a drag must not change the circuit (narrows the second round's rule for marks).
- **Trade-off**: Joining two nets takes a wire, a label, a ground or a supply.
- **Scope**: `Moving`
- **Date**: 2026-12-28
- **Status**: active

### AD-023
- **Decision**: A move keeps the person's pieces unless they end up through a part or back along a lead; then those next to
  what moved are drawn again.
- **Reason**: After a turn or flip wires crossed the symbol or looped around it.
- **Trade-off**: A turn or flip may redraw a path with corners, up to its first junction or mark.
- **Scope**: `Moving`, `Router`, `Intrusions`
- **Date**: 2026-12-28
- **Status**: active

### AD-024
- **Decision**: Electrical validation is Piperine's; Volterine shows on the sheet what Piperine names, and checks the drawing
  only.
- **Reason**: Piperine knows from the models which branches fix a voltage; a second rule with its own data would drift.
- **Trade-off**: A loop of sources or a floating circuit shows only after a failed run until Piperine finds it at `check`.
- **Scope**: `Diagnosis`, `Flags`
- **Date**: 2026-12-28
- **Status**: active

### AD-025
- **Decision**: The feature after the editor is analyses and results: noise, S parameters, poles and zeros, transfer function,
  sensitivity and periodic steady state; plots of several kinds with cursors, zoom, arithmetic, export, Smith, polar and table;
  operating point on the sheet; transformer and logic parts. Kinds of plot for Monte Carlo and sweeps are made ready here.
- **Reason**: The user, 2026-12-27: "all of it goes in the first"; "I would leave several types of plots ready so that Monte Carlo
  and optimisation can be viewed, but Monte Carlo goes in the other feature" (translated).
- **Trade-off**: A large feature; it is delivered in pieces that can be used.
- **Scope**: `analyses-and-results`
- **Date**: 2026-12-27
- **Status**: active

### AD-026
- **Decision**: Logic parts are MSL modules carried by Volterine and written into the generated project, with ordinary electrical
  terminals, digital inside; supply, threshold and delay are params.
- **Reason**: Piperine's std has no gates; the user accepted this form.
- **Trade-off**: Volterine holds MSL of its own to test.
- **Scope**: `catalog/`, `Generator`
- **Date**: 2026-12-27
- **Status**: active

### AD-027
- **Decision**: No library of real parts (1N4148, 2N2222), no RF or microstrip parts, no Verilog-A, no subcircuits now.
- **Reason**: The user plans one unified library later, with the symbols tied to the models.
- **Trade-off**: The person types a model's params.
- **Scope**: all
- **Date**: 2026-12-27
- **Status**: active

### AD-028
- **Decision**: The plot is drawn by Volterine on two canvases behind one `Renderer` interface (`ui/src/plot/Picture.ts`).
- **Reason**: uPlot needs every sample in the page; the native web view's speed is not yet measured, so the drawing must be
  replaceable.
- **Trade-off**: Volterine holds its own ticks, zoom and cursors.
- **Scope**: `ui/src/plot`
- **Date**: 2026-12-28
- **Status**: active

### AD-029
- **Decision**: Parts and probes have an `id` in `design.json`, apart from their names; a file written before takes the name as the id. Curves, recorded signals and current probes' matching use it.
- **Reason**: A curve found by a name or a terminal's text followed the wrong signal after a rename or a move.
- **Trade-off**: `design.json` has one more field per element.
- **Scope**: `design.rs`, `results/`, `ui/src/model`
- **Date**: 2026-12-28
- **Status**: active

### AD-030
- **Decision**: The project, analysis and curves on show are changed only by the person, and once by the start of a run of that project; a poll changes none of them.
- **Reason**: A run going moved the view away from what the person had chosen.
- **Trade-off**: A run that ends does not bring itself into view.
- **Scope**: `ui/src/model/Results.ts`, `Runner.ts`
- **Date**: 2026-12-28
- **Status**: active

### AD-031
- **Decision**: A transient runs with `max_steps` of 100 million; the free-disk rule (AR-46) and Cancel are the real limits.
- **Reason**: The simulator's default of 2 million failed a transient of the size this feature is for.
- **Trade-off**: A step size that never advances runs until cancelled or the disk rule stops it.
- **Scope**: `piperine.rs`
- **Date**: 2026-12-28
- **Status**: active

### AD-032
- **Decision**: One place, the reading of `design.json`, makes identities whole. One that is missing takes the name; every element of an identity that the file says twice takes a new one, made of it and the element's name, the first included.
- **Reason**: Whose a recorded current of a repeated identity was cannot be told; keeping it for the first showed one part's current under the other when the copy came first in the file.
- **Trade-off**: The part that was copied from loses its recorded curves until the next run.
- **Scope**: `identities.rs`, `design_file.rs`
- **Date**: 2026-12-28
- **Status**: active

### AD-033
- **Decision**: The browser shell reads HTTP itself, a thread for each connection; `tiny_http` goes.
- **Reason**: Its pool of connection threads queued a connection behind a thread that another kept, and the request was never answered.
- **Trade-off**: Volterine holds a small reader of HTTP/1.1; it serves 127.0.0.1 only.
- **Scope**: `crates/browser`
- **Date**: 2026-12-28
- **Status**: active

### AD-034
- **Decision**: What an operating point says of the parts is in `operating.json` beside the result, by the identities of
  the parts; a voltage is matched to a net of the drawing by the identities of its terminals, and a net that was joined or
  cut has none.
- **Reason**: A value shown on another net or part than it was worked out for misleads; a name says nothing of that.
- **Trade-off**: A net drawn again as it was, of parts laid anew, shows nothing until the next run.
- **Scope**: `results/operating.rs`, `ui/src/model/Operating.ts`
- **Date**: 2026-12-28
- **Status**: active

### AD-035
- **Decision**: The currents and voltages of a part in Properties come from the solved circuit, through a 0 V source in
  series with each terminal; the small-signal values and the rule of the region are data in `catalog/readings.json`, each
  value held to a finite difference of the terminal current.
- **Reason**: Models report by their own conventions; a sign or factor worked out from a report was wrong in several.
- **Trade-off**: The operating point runs a circuit of its own, and a new model needs an entry and a proof.
- **Scope**: `catalog/readings.json`, `model_readings.rs`
- **Date**: 2026-12-28
- **Status**: active

### AD-036
- **Decision**: Each wire has a type, so that a sheet can be purely analog or purely digital; ADC and DAC parts join the two; the digital wire has a slightly different colour, a dark blue; new parts and boxes take their inspiration from MATLAB, and the library is to be very complete. The logic parts with electrical terminals, accepted on 2026-12-27, are withdrawn. (AD-034 and AD-035 are on `feature/operating-point`.)
- **Reason**: The user, 2026-12-28: "cada wire tenha tipos para podermos fazer circuitos puramente analógicos ou puramente digitais, tendo componentes ADC e DAC para intercâmbio, sendo que o wire digital deveria ter uma cor um pouquinho diferente (tipo um azul escuro??). Eu gostaria que pegasse inspiração no matlab para criar novos componentes e caixinhas [...] uma biblioteca bem completa".
- **Trade-off**: The logic modules half written with electrical ends are rewritten with digital ports; a gate no longer loads or drives a circuit without a converter.
- **Scope**: `typed-wires-and-library`; `analyses-and-results` (AR-37 withdrawn, delivery 3 is the transformer and the port)
- **Date**: 2026-12-28
- **Status**: active; how it is done (`.specs/features/typed-wires-and-library/`) is **approved by the user, 2026-12-28, with the five recommendations**

### AD-037
- **Decision**: A part that `std::spice` lacks is a module of `catalog/library/`, in a file of its own or of its group (`logic.msl`, `converters.msl`); a project gets the files its design uses and no other, and loses those it stops using. A file is Volterine's only by its content: its first line holds the digest of the rest; any other is left and is a fault of the save. A carried module is written by its whole path, never imported, so that it takes no name from a drawing. What a part may leave open and which param numbers it are data of the palette.
- **Reason**: AR-38 asks for the files used only, and each module path names its file, with no list to keep.
- **Trade-off**: A project that places one part of a group gets the whole file; a carried file cannot yet use another.
- **Scope**: `catalog/library/`, `library.rs`, `project_folder.rs`
- **Date**: 2026-12-28
- **Status**: active

### AD-038
- **Decision**: A packaged program names the carried `rustc` and `PIPERINE_LINKER=own` to every run, whichever compiler Settings chooses; the machine's can be chosen only when it carries `rust-lld`. A program built from source leaves both to Piperine. The painted layer of the sheet is off in 0.1.0.
- **Reason**: A package never fetches a compiler and never asks a person to install one (RL-02, RL-04, RL-06); with `own` set, a machine's compiler with no linker would be refused at the run, so it is refused in Settings. The layer: the user, 2026-12-30.
- **Trade-off**: A distribution's `rustc` without `rust-lld` cannot be chosen.
- **Scope**: `compiler.rs`, `toolchain.rs`, `release.yml`, `ui/src/model/SheetLayer.ts`
- **Date**: 2026-12-30
- **Status**: active

## Handoff

- **Feature**: `.specs/features/schematic-editor`
- **Phase / Task**: T1 to T16 implemented, and the second round of usability (`usability-round-2.md`, AD-019 to AD-024)
- **Completed**: T1 to T16; the round's points 1 to 6, D1 to D12, F1 to F10
- **In-progress**: none
- **Next step**: the independent verification; the user's own test of the application
- **Blockers**: none
- **Uncommitted files**: none
- **Branch**: `main`

### Next feature, approved

- **Feature**: `.specs/features/analyses-and-results`, approved by the user on 2026-12-28 with the five recommendations of its design, section 11
- **Delivery 1**: implemented on `feature/results-area`; awaits an independent verification and the person's native measure
  (`tasks.md`, "The native measure")
- **Delivery 2**: implemented on `feature/operating-point`; awaits an independent verification
- **Next step**: the deliveries of its design, section 10, in order; each on its own branch, verified by someone who did not write it, then merged

### Feature specified and approved (2026-12-28)

- **Feature**: `.specs/features/typed-wires-and-library` (spec and design), written on 2026-12-28 after AD-036
- **Awaits**: the user's reading and the five questions of its design, section 12; nothing of it is built before
- **Meanwhile**: the logic parts of `feature/transformer-and-logic` stop; its transformer and port go on (design section 10 there
  says what of the logic modules is reused)
