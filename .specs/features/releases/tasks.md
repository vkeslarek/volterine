# Releases: tasks

**Spec**: `spec.md` (RL-01 to RL-22). **Design**: `design.md`. **Status**: APPROVED (user, 2026-12-29). Branch
`feature/releases` from `main`.

**Sonnet writes each task; Opus judges; an author never judges their own.** One task is one commit. Sizes: **S** up to
about 150 lines changed, **M** up to about 500. The fewest tests for the most behaviours, none slow: no test fetches
the compiler, none opens the native window, none needs the network. A thing that cannot be done is refused in words.
No machine path and nothing personal in a file. Nothing is tagged or published by a task: the tag is the user's word.

## Part 1: starts now (needs nothing of Piperine 0.5.1)

| # | Size | Task | Behaviours | Files (shared with) | Test |
| --- | --- | --- | --- | --- | --- |
| C1 | S | `ci.yml` on every push: the jobs `check` and `browser` on Linux and `other-systems` (Windows, macOS, allowed to fail), every action pinned to a commit, the caches, older runs of a branch cancelled; the mark of `check` on `main` at the top of the README. **It measures**: the cold and the warm time of each job, written into `verification.md`; if warm `check` is over ten minutes it is split in two, never thinned. | RL-17 (the rows), RL-18, RL-19, RL-20 | `.github/workflows/ci.yml`, `README.md` (C9) | The run itself, on its own branch, twice. |
| C2 | S | The version in one place: `[workspace.package] version`, the four crates take it, `tauri.conf.json` loses its own, the guard compares `ui/package.json` and any second place. | RL-13 | `Cargo.toml`, `crates/*/Cargo.toml`, `crates/desktop/tauri.conf.json`, `crates/guards` (P1) | The guard: a made-up tree with a second version fails by name. |
| C3 | M | `Places`: the folders of design section 5 for Linux (the rows of Windows and macOS written and tested, used in 0.1.1); nothing else reads `HOME` (three places today); the run's process gets Volterine's own `PIPERINE_CACHE_DIR`. `settings.json`: versioned, written whole and renamed, set aside when it does not read; the last projects and those open at the end move into it. | RL-09 | `crates/core/src/places.rs` (new), `application.rs`, `toolchain.rs`, `simulation.rs` (C4, C5, C6, P2) | `core` target `places`: three made-up environments for each system; a settings file read, written, broken. |
| C4 | S | Settings in the window: each folder with its size, "Empty the cache"; About with the version, Piperine's commit (from `Cargo.lock` by the core's build step), the compiler's release, the link to the releases page. | RL-10, RL-12 | `ui/src/components` (a Settings and an About dialog), `crates/core/src/application.rs` (C3) | `model`: the lines of About and of the folders from a made-up answer. |
| C5 | S | `CrashReport`: the hook in the window's `main` and in the worker's, the file (home written `~`), ten kept, the line at the next start with Show and Copy, the report's place in the sentence of a run whose process died. | RL-11 (reports) | `crates/core/src/crash_report.rs` (new), `crates/desktop/src/main.rs`, `simulation_worker.rs`, `simulation.rs` (C3, W2) | In `places`: a report written from a made-up panic text has no home path; the eleventh drops the first. |
| C6 | S to M | The recovery copy: the page hands the changed drawing after 30 s and at closing, `design.json.recovery`, removed by a save, offered once when the project opens. Can be cut from 0.1.0 without touching another task. | RL-11 (the drawing) | `crates/core/src/project_folder.rs`, `application.rs`, `ui/src/model/Store.ts`, `Projects.ts` (C3) | `core`: written, removed by a save, offered when newer, not when older. `model`: asked after a change and 30 s of a made-up clock. |
| C7 | S to M | `volterine --self-test`: no window; the RC of the welcome made in a temporary folder, its operating point and a transient through the worker, three numbers compared, the times of the first and the second run printed, the linker that linked said; ends with a failure and its reason otherwise. | RL-16 (the program's half) | `crates/desktop/src/main.rs`, `crates/core/src/self_test.rs` (new) (C5, P2) | `core`: the self-test on the build's own compiler passes; with a compiler path that does not exist it fails saying so. |
| C8 | S | The starter (design section 1): the shell text, its three messages, `VOLTERINE_HOME`; the program finds its folder and knows "packaged" from "built from source". | RL-03, RL-01 (the folder) | `packaging/volterine` (new), `crates/core/src/places.rs` (C3) | One test run by `check`: the starter with a stand-in `ldconfig` on three made-up systems prints the sentence and the command of each. |
| C9 | S | `MenuEntry` and the card of the first start; "Remove from the menu" in Settings; the entry repaired when the folder moved; the window's icon and class. | RL-07, RL-08 | `crates/core/src/menu_entry.rs` (new), `ui/src/components/Welcome.tsx`, the Settings dialog (C4) | In `places`: written, moved, repaired, removed, in a made-up data folder. |
| C10 | M | `crates/package`, the type `Package`: the compiler's archives fetched and checked against Piperine's sums (read through `piperine.rs`; if Piperine does not give them, a table here and a guard against Piperine's source), kept to what a run uses, `licenses/` gathered and the list of libraries generated, the allowed licences checked, the folder and the `.tar.xz` written, the size printed. **First**: it reads the licences of what is built in today and reports any outside the list before anything else is written. | RL-01, RL-22 | `crates/package` (new), `crates/core/src/piperine.rs` (P1) | On a made-up archive of a few bytes: the package holds what RL-01 says and no more; a wrong sum stops it; a licence outside the list stops it by name. |
| C11 | M | `release.yml`: the tag against the version, the table of three systems (Linux delivered, two not), the build in the oldest system's container, `proofs quick`, the packager, `prove` in two containers with no network, the draft with `SHA256SUMS` and no text. Until P2, `prove` installs a `cc` in its containers and prints that it did. | RL-14 to RL-17 | `.github/workflows/release.yml` (P3) | The rehearsal of P4; before it, the workflow's own dry step on a branch (everything but the draft). |

Order and lanes: C1 first and alone. Then two lanes: **core** C2, C3, C5, C7, C8, C10; **window** C4, C6, C9 (each
after C3). C11 after C7, C8 and C10.

## Part 2: waits for Piperine 0.5.1 (`link-without-cc`, its T3 on a commit that can be pinned)

| # | Size | Task | Behaviours | Files | Test |
| --- | --- | --- | --- | --- | --- |
| P1 | M to S | The pin moves to that commit: `rev` in `crates/core/Cargo.toml`, Piperine's `Cargo.lock` copied, `piperine.rs` alone repaired; `proofs quick`. (If `live-and-fast` T1 moved the pin to 0.5.0 already, this is small.) | | `crates/core/Cargo.toml`, `Cargo.lock`, `piperine.rs` | The suite as it is. |
| P2 | S | A packaged program starts the run's process with `PIPERINE_RUSTC` at the carried `rustc` and `PIPERINE_LINKER=own`; Settings' choice "the one that came with Volterine / the one on this machine"; the state "Preparing the simulator, once (about 20 s)"; `Toolchain`'s advice no longer asks for `cc` when packaged. | RL-02, RL-04, RL-05 | `crates/core/src/simulation.rs`, `toolchain.rs`, `places.rs`, `ui/src/model/RunWords.ts` | `core`: the environment of the run's process, packaged and from source. `model`: the words of the state. |
| P3 | S | `prove` loses its `cc`: two containers with WebKitGTK's run-time library and nothing else, no network; the self-test's line must say the compiler's own linker. | RL-16 | `.github/workflows/release.yml` | The rehearsal. |
| P4 | S | The rehearsal: a branch whose version is `0.1.0-rc.1`, its tag, the draft read (the archive against RL-01, the sums), then the draft and the tag removed. The first-run and second-run times of `prove` go into `verification.md`. | RL-14 to RL-17 | none | The run itself. |
| P5 | S | `README.txt` of the package; in the repository's README only the lines of "Build and start" that are no longer true (the showcase is later and not this); `ROADMAP.md`; `CLAUDE.md` ("links with `cc`"); the decisions in `.specs/STATE.md`. | | the texts | read by the judge |
| V1 | the Verifier (Opus) | One check for each behaviour against its test. By hand, with no window: the archive of the rehearsal unpacked in a container with no compiler and no network, `--self-test`; the contents against RL-01; `licenses/` against RL-22; the sums; that the program opens no connection (the self-test under a system-call trace). Then once: format, lint, `cargo test --workspace`, `npm test`, the browser tests. It hands the user `walk.md` and the address of the draft. | all | | |
| U1 | **the user** | `walk.md`, on a clean Ubuntu 24.04, about fifteen minutes; then the word to tag `v0.1.0` and, after the build, to publish its draft. | RL-21 | | |

## What 0.1.1 will take from here

`other-systems` of C1 becomes `check` on each system once the Unix calls are gone from `results/store.rs`,
`results/gathering.rs`, `simulation.rs` and `simulation_worker.rs`; the two rows of C11 are switched to delivered;
`Places` and `MenuEntry` already hold their rows. What a person sees with no signing, and the linker on macOS, are in
`spec.md` and are specified then.
