# Volterine: Claude Code Instructions

Volterine is a schematic editor for [Piperine](https://github.com/vkeslarek/piperine), a mixed-signal language (MSL) and its
simulator. A drawing becomes MSL source in an ordinary Piperine project, and Piperine, used as a Rust library, checks and runs it.
React front end, Rust behind it, Tauri for the window. The path goes one way: no design is made from code.

## Pipeline

```
ui/  Interaction ─► Sheet (immutable) ─► History          the pointer edits the drawing
  │  Backend.call(name, JSON)                              the only way out of the front end
  ▼
crates/desktop (Tauri)  or  crates/browser (127.0.0.1)     shells: they carry the call and nothing else
  ▼
crates/core  Application ─► DesignFile ─► Netlist ─► Generator ─► ProjectFolder
             Application ─► Simulation ═ child process ═► SimulationWorker ─► Piperine
```

| Step | Owner type |
| --- | --- |
| `design.json` read, written, versioned | `DesignFile` |
| nets from wires, labels and grounds, and the faults of a drawing | `Netlist` |
| parts, symbols, params | `Catalog` (reflection of `std::spice` + `catalog/*.json`) |
| MSL, and which element wrote each line | `Generator` → `GeneratedSource` |
| the folder on disk | `ProjectFolder` |
| a check or a run, its progress and cancel | `Simulation` in the app, `SimulationWorker` in the child |
| Piperine's host library | `Piperine` |

Dependency arrows are part of the design; breaking one is a regression:
- `crates/core` knows neither Tauri nor HTTP. The shells hold no rule of the application.
- Only `crates/core/src/piperine.rs` names a `piperine_*` crate: an update of Piperine touches one file.
- The front end knows only the commands; only `ui/src/backend` knows which shell it runs in.
- `ui/src/model` does not import React.

## UNBREAKABLE RULE: what differs between parts is data

No part, model or param is named in the generator, the netlist or the canvas. What makes one part differ from another is in
the files of `catalog/`, one of parts, one of symbols and one of titles for each group of `catalog/groups.json`; ports, params, types, defaults and descriptions come from Piperine's reflection
and are never typed by hand.

## Build and test

```sh
cd ui && npm ci && npm run build          # the front end, embedded by both shells
cargo run -p volterine                    # the native window
cargo run -p volterine-browser            # the same app in a browser: open the printed address
cargo fmt --all --check && cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace                    # core, and the guards of crates/guards
cd ui && npm run lint && npm test         # ESLint, Prettier, the model
cargo test --release -p volterine-core --test proofs -- quick   # when models, readings or their rules change, and
                                          # before a release: `catalog/readings.json`, the pin of Piperine (`heavy` too)
cd ui && npm run proofs                   # the random cases in full: at the end of a feature that touches the model
```

- Zero warnings is the bar. `cargo test -p <crate>` while working; the whole once at the end of a feature.
- `Cargo.lock` starts from Piperine's: a git dependency does not bring its lockfile, and newer versions do not compile. To move
  to another Piperine: change `rev` in `crates/core/Cargo.toml`, copy its `Cargo.lock` over ours, build.
- Piperine compiles each design with `rustc` and links with `cc`; both are needed at run time. A heavy model (BSIM, HiSIM, SOI) takes
  up to a minute the first time; no test compiles one.
- The build embeds Piperine: use the profiles of `Cargo.toml`, never fat LTO.

## Code rules (binding)

The rules are Piperine's, for the same reasons: a reader sees at a glance what code does and where each thing is, and the path of
the data is evident.

1. **Code follows the spec** (`.specs/features/<name>/spec.md`). A divergence is a defect, or a change the user approves.
2. **Fail loud.** What is not supported is refused by name, on the element at fault. Never a silent default, no-op or fallback.
3. **No free functions in Rust**, tests included: every function is a method of the type that owns its data. Exceptions: `main`,
   `#[test]`, and what a framework requires (the Tauri command is an associated function where it allows it).
4. **Names say what things do:** full words, no abbreviations; `msl`, `param`, `ac`, `dc`, `id` and the names of ngspice
   (`is`, `vto`, `kp`) are terms and stay. One purpose per type; a file is named for its role, never `utils`, `helpers` or `common`.
5. **No god methods:** small methods, flat control flow; about 40 lines and 5 parameters is the point to stop and think.
   An abstraction needs a second use or a clear simplification.
6. **No suppression:** no `#[allow]`, no `eslint-disable`, nothing file-wide. Only where no design avoids it, an item's
   `#[expect(lint, reason = "…")]`.
7. **Doc comments on every item** of Rust and on every export of TypeScript: what it is for, and why when that is not obvious.
8. **No macros of our own.**
9. **No special cases** for one part or one param (the unbreakable rule above).
10. **No `unwrap`, `expect` or `panic!` outside tests.** Files, params and answers of Piperine are user input.

### React and TypeScript

1. **Strict TypeScript:** no `any`, no type assertion, no `!`. JSON from the backend is read by a reader that checks its shape and
   returns a typed value or an error.
2. **Owners.** Components and hooks are functions because React asks for it: a component file (`ui/src/components/*.tsx`) holds
   components and a hook file (`ui/src/hooks/use*.ts`) holds hooks. Every other function is a method of a class in `ui/src/model` or
   `ui/src/backend`; no free function there.
3. **One component, one purpose,** under 200 lines. It reads state, returns JSX and hands events on.
4. **No logic in JSX:** no arithmetic, no nested conditional, no filtering or sorting. That is a method of the model with a name.
5. **State and geometry are plain classes** in `ui/src/model`, immutable, tested by `vitest` without a browser.
6. **An effect only for the world outside React** (listeners, timers, the plot); what can be computed is computed.
7. **One place of style:** `ui/src/theme.css` holds the tokens; a colour, font or spacing elsewhere is `var(--…)`.

What enforces them: `[workspace.lints]` and `clippy.toml`, `ui/eslint.config.js`, `ui/tsconfig.json`, Prettier and rustfmt, and
`crates/guards` for what those do not see (free functions, short forms, suppressions, empty file names, the arrows, a part
named in the code). A finding is fixed in the code, not in the guard.

## Tests

- Never weaken an assertion to make a test pass. A test asserts what the spec says, not what the code does.
- A test file opens with a line that says its scope. No switched-off test.
- Generated MSL is compared with the whole expected text; results are held to a formula with its tolerance written beside it.

## Documentation and tracking

- `CHANGELOG.md`: the release notes, one section per version, for users. **Every release has notes**: a change a user can see
  adds its line to the section of the coming version in the same branch, in plain words, under New, Changed, Fixed or Known
  limits. The body of the GitHub release is that section; the release workflow refuses a version without one.
- `README.md`: what the user sees. `catalog/NOTICE`: the notice of ngspice, whose words the descriptions are.
- `.specs/STATE.md`: decisions (AD-numbers). `.specs/features/<name>/`: spec, design, tasks, proofs, verification, by the
  skill `tlc-spec-driven`: an author never verifies their own work.
- The repository is public: no path of a machine and no personal detail in any file.

## Git

- Conventional commits (`feat|fix|docs|test|refactor|build|chore`), one task to a commit, with the trailer
  `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>` (the model that wrote it).
- Never `git stash`, never a forced push.
- `main` always builds, passes its tests and is what the user runs. It changes only by the merge of a branch that passed
  the gate (build, lint, every suite), with a merge commit (`git merge --no-ff`). No direct commit on `main`.
- Work lives on `feature/<name>`, `fix/<name>` or `docs/<name>` from `main`, one branch for one feature of
  `.specs/features/`, parallel work in its own worktree; it is deleted after the merge.
