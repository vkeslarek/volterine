# Releases: design

For `spec.md` (RL-01 to RL-22), with the user's answers of 2026-12-29: the compiler carried, the archive alone, the
link without `cc` from Piperine 0.5.1, no search for new versions, checks that tell. Tasks: `tasks.md`.

## 1. The package, file by file

```
volterine-0.1.0/
  volterine                 the starter (RL-03): a small program, static
  bin/volterine-window      the program (crates/desktop, release, stripped)
  toolchain/                Rust, kept to what a run uses:
    bin/rustc
    lib/librustc_driver-*.so  lib/libLLVM*.so
    lib/rustlib/x86_64-unknown-linux-gnu/   the standard library and bin/rust-lld
  licenses/                 RL-22
  share/volterine.svg       the icon (assets/icon.svg)
  README.txt
```

- **The starter** is a small program (`crates/starter`, the standard library alone): the file manager of GNOME (42 to
  48) opens an executable text in the editor on a double click and starts only a program. It looks for
  `libwebkit2gtk-4.1.so.0` with `ldconfig -p` and compares the C library's version; when one is missing it prints the
  sentence and the command for the distribution it reads in `/etc/os-release` (`apt`, `dnf`, `zypper`, `pacman`;
  otherwise the library's name), shows the same with `zenity`, `kdialog` or `xmessage` when one exists, and ends with a
  failure. Otherwise it becomes `bin/volterine-window` with `VOLTERINE_HOME` set to the folder it stands in. The
  release links it statically and not position independent (musl, whose licence is MIT, and `-C
  relocation-model=static`), so that it runs on any C library and is read as a program by every file manager. Its test
  tells three and more made-up systems what they lack.
- **The program finds its folder** from `VOLTERINE_HOME`, else from its own path; with a `toolchain/` there it is
  "packaged", without one it is "built from source" and behaves as today (Piperine's own search).
- **Windows and macOS** (0.1.1) have the same folders in a `.zip`; the starter is not needed there (the system's
  WebView is part of Windows 10 and 11 and of macOS).

## 2. The carried compiler

- **Which**: the release Piperine pins (`Toolchain::RELEASE`, 1.98.0 today), the same archives with the same
  SHA-256. The build reads the release and the sums from Piperine through `crates/core/src/piperine.rs` (the one
  file that names Piperine), so a move of Piperine's pin moves the package with no second table. If Piperine does
  not offer them publicly, that is a third thing asked of it (one accessor), or the packager holds the table and a
  guard compares it with Piperine's source.
- **Kept**: `bin/rustc`, `lib/*.so`, `lib/rustlib/<target>/`, and `share/doc/rust/COPYRIGHT.html` with `licenses/`
  (moved to `licenses/rust/`). Left out: `rustdoc`, the documentation, the manual pages, `libexec`. 531 MB, 122 MB
  compressed.
- **Used**: the run's process is started with `PIPERINE_RUSTC` naming the carried `rustc` and `PIPERINE_LINKER=own`
  (Piperine's `link-without-cc`), so a `cc` on the machine is not used either and every person links the same way. Settings has one choice, "Compiler: the one that came with Volterine | the one on
  this machine", the second greyed with the reason when `Toolchain::look` finds none.
- **The cache** is Volterine's own folder (section 5), so a circuit built by a `piperine` on the command line with
  another compiler is never mixed with these. Piperine keys every entry by the compiler's version text already.
- **The first run** (RL-05): Piperine builds the ABI library and the runtime once for a compiler. The run's process
  already tells the page what it is doing; one more state, "preparing", is told when the cache has no entry for
  this compiler, with the words of RL-05. No time is promised beyond "about 20 s".
- **Had Q1 been answered "fetched"** (it was not): `toolchain/` is absent, the first run opens a dialog ("Volterine needs the Rust
  compiler: 183 MB to download, 540 MB on disk. Download | I have the files | Cancel"), and Piperine's own
  provisioning does the rest with its sums; "I have the files" sets `PIPERINE_TOOLCHAIN_MIRROR` to a folder. Nothing
  else of this design changes.

## 3. Linking without a C compiler (A1, in Piperine)

What was tried by hand, to be made Piperine's rule:

1. `Linker::require` on Linux accepts either `cc` or the compiler's own `rust-lld`
   (`<sysroot>/lib/rustlib/<target>/bin/rust-lld`).
2. With the second, every build of a shared library gets `-C linker-flavor=ld.lld -C linker=<that file>
   -L native=<stand-ins>`.
3. `<stand-ins>` is a folder in the cache with one entry for each of `gcc_s`, `util`, `rt`, `pthread`, `m`, `dl`,
   `c`: a link named `lib<name>.so` to the library of that name the process itself has loaded or that stands beside
   its C library; where there is none (a C library that has merged it and ships no file), an empty archive
   `lib<name>.a`. It is made once and checked at each start of a process.
4. The choice and the flags are part of the cache key, so a library linked one way is never taken for the other.

The seven names are what `std` asks for on this target; if a later Rust asks for another, the link fails by name
("unable to find library -l…"), never silently. The test of A1 in Piperine: a design built and run with an empty
`PATH`. Volterine's own proof is RL-16.

## 4. The menu entry and the icon (RL-07, RL-08)

`MenuEntry` in `crates/core` writes `applications/dev.volterine.editor.desktop` and
`icons/hicolor/scalable/apps/dev.volterine.editor.svg` under the data folder (`XDG_DATA_HOME`, else
`~/.local/share`), with `Exec` naming the starter by its full path, and remembers in the settings that it did. At
each start, when the settings say an entry was written and its `Exec` is not this folder's starter, it is written
again. The window's own icon and class are set to the same name so the task bar joins them. On Windows (a shortcut
in the Start menu's folder of the person) and macOS (the program is an `.app` folder; nothing to write) the same
type has its own rule in 0.1.1.

## 5. Places (RL-09, RL-10)

One type, `Places`, in `crates/core`; the shells and the worker ask it and nothing else reads the environment.

| What | Linux | Windows (0.1.1) | macOS (0.1.1) |
| --- | --- | --- | --- |
| Settings, `settings.json` | `$XDG_CONFIG_HOME/volterine` (else `~/.config/volterine`) | `%APPDATA%\Volterine` | `~/Library/Application Support/Volterine` |
| Compile cache (`PIPERINE_CACHE_DIR` of the run's process) | `$XDG_CACHE_HOME/volterine/piperine` | `%LOCALAPPDATA%\Volterine\cache` | `~/Library/Caches/Volterine` |
| Crash reports | `$XDG_STATE_HOME/volterine/reports` | `%LOCALAPPDATA%\Volterine\reports` | `~/Library/Logs/Volterine` |
| New projects offered in | `Documents/Volterine` (the folder `xdg-user-dir DOCUMENTS` names, else the home folder) | Documents | Documents |
| Results of a run | the project's `target/`, as today | | |

`settings.json` is versioned as `design.json` is, written whole to a neighbour and renamed. It holds the last ten
projects and those open at the end (the polish's R7 keeps them in the page's own store today; they move here), the
colours, the compiler's choice, the answer of the card. A file that does not read is set aside with a name
that says so, and the program starts with none.

## 6. Crashes and the recovery copy (RL-11)

- **The report**: a panic hook, set first thing in the window's `main` and in the worker's, writes
  `report-<time>.txt` through `CrashReport` (core): version, Piperine's commit, system and its version, the thread,
  the message, the stack; every path under the home folder written with `~`. It keeps ten. The window's start reads
  the folder: a report newer than the last one shown gives the line of RL-11.
- **The worker**: its death is already told as a failed run; the report's place is added to that sentence.
- **The recovery copy**: the page hands the drawing to the core when it has changed and 30 s have passed, and on
  the window's closing; the core writes `design.json.recovery` beside `design.json`; a save removes it. Opening a
  project that has one newer than its `design.json` asks "Take what was not saved (from 14:32)?" once; "Leave it"
  removes it, and "Take it" keeps it until the drawing is saved or the change undone. This is the one behaviour here that touches the editor; it is a task of its own and can be cut from
  0.1.0 without touching the rest.

## 7. About (RL-12)

No request is made by the program in 0.1.0. About shows the three texts of section 8 and the address of the
releases page as a link the system's browser opens. The window's content policy stays as it is.

## 8. One version (RL-13)

`[workspace.package] version` and `version.workspace = true` in the four crates; `tauri.conf.json` loses its
`version` (the window's builder then takes the crate's); `ui/package.json` keeps a version field because the tools
want one, and the guard `crates/guards` fails when it or any second place differs from the workspace's. About gets
the three texts from the core: the version, Piperine's commit (read from `Cargo.lock` at build time by the core's
build step), the compiler's release.

## 9. The two workflows

Both use only GitHub's own runners and its own token; every action is pinned to a commit; no secret exists.

**`ci.yml`** (RL-18 to RL-20), on every push to any branch, older runs of a branch cancelled:

| Job | Runs | On |
| --- | --- | --- |
| `check` | the front end's lint, tests and build; format; lint; `cargo test --workspace` | Linux |
| `browser` | the browser tests, with the runner's own Chrome, `rustc` and `cc` | Linux |
| `other-systems` | `cargo build -p volterine` | Windows, macOS; **allowed to fail until 0.1.1**, where it becomes `check` on each |

The compiled dependencies and Piperine's compile cache are kept between runs (GitHub's cache, 10 GB for a
repository: one entry for each job and system, the oldest dropped). Standard runners cost nothing for a public
repository. Expected: fifteen to twenty minutes cold, about ten warm; **the first task measures it** and, if warm is
over ten, splits `check` in two rather than dropping a check. The proofs (`proofs quick`) are not run here; they are
part of the release.

Nothing is made compulsory (Q6): no ruleset, no pull request. The README carries the mark of `check` on `main`.

**`release.yml`** (RL-14 to RL-17), on a tag `v*`:

1. `version`: the tag is the workspace's version, or stop.
2. `package`, one row for each system of a table in the file (`linux-x86_64` delivered; `windows-x86_64`,
   `macos-arm64` present and marked not delivered: they build and upload nothing). On Linux inside a container of
   the oldest system of RL-02, so the program asks for no newer C library: the front end, `cargo build --release -p
   volterine`, `proofs quick`, then the packager.
3. **The packager** is a program of the workspace (`crates/package`, a type `Package`): it fetches the compiler's
   archives, checks their sums, keeps what section 2 lists, gathers `licenses/` (section 10), writes the folder and
   the archive, and prints its size. It is what a person runs to make a package at home, too.
4. `prove` (RL-16): the archive unpacked in two containers that have WebKitGTK's run-time library and nothing else,
   started with no network; `volterine --self-test` (the program, no window: it makes the RC of the welcome in a
   temporary folder, runs its operating point and a transient through the worker, compares three numbers, and
   prints the time of the first and of the second run).
5. `draft`: `SHA256SUMS` and the archive on a draft release, with no text.

## 10. Licences (RL-22)

`licenses/`: `LICENSE` (Volterine), `piperine/LICENSE`, `piperine/NOTICE` (ngspice, modified BSD), `rust/` (the
compiler's own `COPYRIGHT.html` and licence texts, unchanged), `libraries.html`, generated by the packager from the
lockfiles (`cargo metadata` for the crates, the front end's lockfile for the packages that are built into the page), each with
the texts of its licence files, else the standard text kept in `packaging/licenses/`. Piperine's crates declare no
licence before 0.5.1: the packager takes the `LICENSE` (MIT) of the pinned source for them. The packager fails on a
licence outside a short list (MIT, Apache-2.0, BSD, ISC, Zlib, Unicode, MPL-2.0 unchanged, CC0, and since 2026-12-30,
by the user's word, OFL-1.1 for the three fonts and CDLA-Permissive-2.0 for `webpki-roots`).

## 11. Tests, the fewest

| What | Where |
| --- | --- |
| `Places` on three made-up environments; `MenuEntry` written, moved, removed; `settings.json` read, set aside; `CrashReport` with paths shortened and ten kept | `crates/core`, one target `places` |
| The version in one place | `crates/guards` |
| The starter's three messages | one small test run by `check` |
| The package holds what RL-01 says and no more; a wrong sum stops it | `crates/package`, on a made-up archive of a few bytes |
| The whole | `prove` of the release build; `walk.md` by the user |

No test fetches the real compiler; only the release build does.

## 12. Order, and what waits for what

Checks (`ci.yml`) first and alone: it needs nothing else and guards the rest. Then `Places` and the settings, the
version, the crash report. Then the packager and `--self-test`, which need A1 in the pinned Piperine to pass RL-16;
until then `prove` runs with a `cc` installed in the container and says so. The menu entry and the card can be written beside them. The recovery copy last. Then a rehearsal: a branch whose version is `0.1.0-rc.1` and its tag, which build a draft that is thrown away with
the tag, to see the whole once before the real one.

## Proposal for Piperine: linking on macOS without Apple's tools (unproven)

Piperine links a circuit's library on macOS with Apple's linker and SDK, so a macOS package needs the Command Line Tools.
The SDK may not be handed on. A circuit's library asks little of the system, though: it could be linked with the
`rust-lld` the compiler carries against a `libSystem.tbd` written by Piperine itself, a text that names the symbols used
and the system library they are in, as the Zig toolchain does for its macOS targets. It is Piperine's own-linker path
with a third kind of stand-in. Nothing of this has been tried: whether `ld64.lld` accepts it, whether the signature it
puts on Apple silicon satisfies the system, and which symbols `std` asks for across macOS versions all have to be found
on GitHub's Mac runners first.
