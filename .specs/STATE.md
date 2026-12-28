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

## Handoff

- **Feature**: `.specs/features/schematic-editor`
- **Phase / Task**: not started
- **Completed**: none
- **In-progress**: none
- **Next step**: the user reads `spec.md` and `tasks.md`; then T1
- **Blockers**: the approvals of `spec.md` and `tasks.md` are the user's
- **Uncommitted files**: none
- **Branch**: main
