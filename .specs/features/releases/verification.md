# Releases: verification

## C1: the times of `ci.yml` (RL-19)

GitHub's standard runners, 2026-12-29. Cold: no cache. Warm: the same commit again, every cache found.

| Job | Cold | Warm |
| --- | --- | --- |
| `check` (Linux) | 19 min 08 s (clippy 4 min 41 s, `cargo test --workspace` 12 min 35 s) | 4 min 10 s (tests 2 min 13 s) |
| `browser` (Linux) | 11 min 34 s | 4 min 22 s |
| `other-systems`, Windows | 13 min 48 s, fails | 16 min 08 s, fails: a failed job kept no cache (it keeps one now) |
| `other-systems`, macOS arm64 | 10 min 59 s, builds | not measured: GitHub gave the job no runner in 15 min (its notice of capacity) |

- Warm `check` is under ten minutes: it is not split.
- Windows stops at `crates/desktop/icons/icon.ico` not found (the window's build script), before any of Volterine's
  Unix calls. It is 0.1.1's.
- A cache is written when `Cargo.lock` or a `Cargo.toml` changes. Circuits that a newer test compiles are built again
  on each run until then.
- The mark at the top of the README is the workflow's on `main`: GitHub draws one for a workflow, not for a job, so it
  covers `browser` too. `other-systems` does not turn it red.
- The other proof of RL-20 (no rule in the repository's settings) is by reading: nothing was set.

## C11: `release.yml`, its steps run by hand (2026-12-30)

The workflow starts from a version tag only, and no tag was pushed: it has not run on GitHub. Run on the developer's
machine (Debian 13), with the compiler's two archives of Piperine's pin:

- The tag's check reads `0.1.0` from the workspace.
- The release build of the window and the static starter, then the packager: `volterine-0.1.0-linux-x86_64.tar.xz`,
  136.4 MB, 583 MB unpacked, holding what RL-01 names; `licenses/libraries.html` lists 427 libraries.
- The archive unpacked and `volterine --self-test` run with no network (`unshare -rn`), the carried compiler named and
  the machine's `cc`: passed, first run 12.6 s, second 0.8 s.

Not run: the two containers of `prove` (no Docker here), the build inside `ubuntu:22.04`, `proofs quick`, the draft.
The rehearsal of P4 is what proves them.
