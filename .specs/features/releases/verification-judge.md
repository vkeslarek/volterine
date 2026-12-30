# Releases, C1 to C11: the judge's verdict (2026-12-30)

**0.1.0 as a whole: PASS** (`delivery/0.1.0`, below). C1 to C11 were judged first, and what that part says of
the package "until Part 2" was true then and is not now.

# 0.1.0: the joins, Part 2 and its rehearsal

**Repaired**

| Smallest case | Found | Repair |
| --- | --- | --- |
| Live runs in one window; a second window opens the project, or closes it | The files of the run are removed under it, with what was closed there and could still be brought back | Each window holds the folder of an open project by a lock, which the system frees however the window ends; what is left is cleaned only when nobody holds it |
| The second window starts Live too | It wrote over the run of the first | Refused in words: stop it in the other window first |
| A live run stopped just before a look at its length | The test asked for less than the run may hold: failed once on GitHub | Held to twice the stretch and the rows between two looks |
| `Phasor` in the proofs | Two warnings of dead code | It is with the tests that use it |
| "To remove Volterine, delete the folder" | The menu entry, settings, cache and reports stay | Said, in both READMEs |

**The rehearsal** (one, `0.1.0-rc.1`, 17 min; its draft and tag deleted): both `prove` pass with no compiler in the
image, first result 7.6 and 6.2 s, second 0.5 and 0.4 s. The archive is 136.8 MB, 617 MB unpacked, the sum right; it
asks for glibc 2.35 at most. GitHub gave macOS no runner: the run is marked as cancelled though the draft is whole.

**The archive tried here** in Ubuntu 22.04, Ubuntu 24.04 and Fedora 45: their own files under `bwrap`, with WebKitGTK's
libraries, no Rust, no `cc`, no network, read-only, under `José da Silva/Área de trabalho`.

- The self-test passes in the three: first result 5.4 to 5.5 s, then 0.3 s. After a move it passes.
- A false `rustc`, `cc`, `ld` and `curl` first on `PATH`, and named in `PIPERINE_RUSTC` and `PIPERINE_LINKER`, are never
  called.
- With the carried `rustc` or linker taken away the run fails in words and nobody is told to install a compiler.
- Without WebKitGTK the starter names it and Fedora's command.

Not seen: the window itself.

# C1 to C11

**PASS after repairs** for C1 to C11, on `judge/releases`. **0.1.0 must not be tagged yet**: Part 2 (P1 to P5) is still
owed, and without it a package opened by a stranger does not run a circuit (see "What the package does today").

## Defects found and repaired, a commit each

| # | Smallest case | Expected | Found | Repair |
| --- | --- | --- | --- | --- |
| 1 | Start Volterine twice in one session | Two windows | `enableGTKAppId` makes GTK allow one program: the second start wakes the first, Tauri sets it up again, "main" exists already and the first window ends by a panic, with its drawing. By reading Tauri 2.12.7 and tao 0.37.3; not run, as no window was opened | The option is gone; the menu entry already names the window's class |
| 2 | Add to the menu with a project open, move the folder, start from it | RL-08: the entry is repaired | It was repaired only when the welcome page or Settings was shown, and a start that opens the last projects shows neither: step 14 of the walk would fail | Repaired at every start |
| 3 | Take the recovery copy, then a crash within 30 s | The drawing is still there | The copy was deleted as it was taken | It stays until the drawing is saved or the change undone |
| 4 | Copy made of A; change to B, save, undo to A, crash | A is offered | A counted as copied already, and the save had removed the copy | The copy is forgotten when the drawing is again as on disk |
| 5 | `design.json.recovery` in a project under git | Not committed | Committed and offered to whoever clones it | In a new project's `.gitignore` |
| 6 | A panic on a text cut inside a letter | RL-11: no drawing | The message quotes the whole text | What a message quotes is written `…` |
| 7 | `libgit2`, `pcre`, `llhttp`, built in through crates | RL-22: their notices | In no page of `licenses/` | The list holds the notices of the sources a crate carries |
| 8 | The static starter | Only allowed licences | It held the GNU C library (LGPL-2.1), said nowhere | Built with musl (MIT, told in Rust's `COPYRIGHT.html`) |
| 9 | Rehearsal 1: the quick proofs | Pass | `DcMotor` "is no model of the palette": motors were left out of the proof, on `main` too | Motors are proved |
| 10 | Rehearsal 1: GitHub gives macOS no runner | RL-17: stops nothing | `prove` waited 15 min for it | A job of its own, which nothing waits for |
| 11 | The `draft` job run again, or a tag moved | One draft | A second draft of the same tag beside the older one | Refused in words; a moved tag stops the older build |
| 12 | A push when GitHub gives macOS no runner | The README's mark is of `check` and `browser` | That job is cancelled, which `continue-on-error` does not cover: the run, and the mark, are red with both green | `other-systems.yml`, a workflow of its own |

## The rehearsals

| | From | Result |
| --- | --- | --- |
| 1 | `f5a213e` | Stopped in `package` at the quick proofs, 16 min (defects 9 and 10) |
| 2 | `judge/releases` with repairs 1 to 6 and 9 to 11 | Whole, 24 min: `package`, both `prove` (first result 8.3 and 7.2 s, second 0.5 and 0.4 s), a draft with the archive and `SHA256SUMS`. Its last job run again: refused |
| 3 | with repairs 7 and 8 too | Whole, 17 min: first result 6.9 and 6.6 s; 136.5 MB, the sum right, the musl starter runs the self-test here |

Windows stops at the missing icon, macOS builds: neither held anything.

The draft, the tag and the commit of each were deleted; no release and no tag is left. A tag that is not the version
stops first (the step's script, run on three tags).

## The package of rehearsal 2, by hand

- 136.7 MB to download, 583 MB unpacked; the sum is right; it holds what RL-01 names; the window asks for glibc 2.35
  at most, and for no library outside WebKitGTK's own needs. No home path of a person in the program.
- Unpacked under `Área de trabalho (cópia)`, read-only, with no network, the carried compiler named: passes. First
  result 13.4 s here (7.2 and 8.3 s on GitHub), then 0.5 to 0.8 s. Moved to another folder: passes, and the cache serves.
- The menu entry: spaces, accents, brackets, quotes, `$`, a backslash and an apostrophe start the program (`gio launch`,
  `desktop-file-validate`). A read-only data folder is told in words.
- The starter: the three messages, on the terminal and by the first dialog program found.
- `settings.json` cut short is set aside and told; a recovery copy cut short is told and the project opens; a copy that
  cannot be written is told.
- 427 libraries, each under an allowed licence; the three fonts (OFL-1.1) and `webpki-roots` (CDLA-Permissive-2.0) are
  there with their texts.

## What the package does today, until Part 2

- Without `PIPERINE_RUSTC` the carried compiler is **not** used: Piperine asks `static.rust-lang.org` for its own
  (RL-04, RL-06). Without network the run fails and says so. `prove` names the compiler by hand and so does not see
  this: P2 must take that out of `prove`, with the `cc`.
- Without `cc`: "Piperine needs the system linker and none was found (looked for `cc` on PATH); install it with …".
  `README.txt` does not name `cc`; right once Part 2 is in, wrong before.

## Told, not repaired

- **For the user**: `libgit2` is under GPL-2.0 with an exception that lets programs that link it be given on without
  restriction. Its crate declares MIT OR Apache-2.0, so the list of allowed licences did not stop it.
- A folder with `%` in its path: the entry is right by the specification, but GLib does not start it.
- Two windows on one project share one recovery copy: "Leave it", or a save, in one removes the other's until the other
  changes again. The settings are those of the window that wrote last.
- `release.yml` needs no commit to be on `main`, nor its checks green: whoever tags looks. `rustup` and the two Ubuntu
  images are taken by name over HTTPS, not by sum. No secret but the run's own token, which writes only in `draft`; a
  fork's pull request starts neither workflow.
- Not seen, as no window was opened: the icon in the task bar, the card, the dialogs. The walk covers them.

## Checks

Format, clippy with every target, `cargo test --workspace` (282 tests, before repairs 7 and 8, then the package's own), the front end's 363, its lint and build: pass. The
browser tests pass on GitHub.
