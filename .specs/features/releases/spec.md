# Releases: a program to download

**Status**: APPROVED by the user, 2026-12-29 ("Aceito tudo"), with the answers written at the end. Nothing is built.
Piece 11 of `ROADMAP.md`. Tasks: `tasks.md`; the user's walk: `walk.md`.

**Asked** (the user, 2026-12-28 and 2026-12-29): an archive one unpacks and opens, the icon, an entry in the menu,
checks on every change, no release notes. **0.1.0 is Linux**, right after Piperine 0.5.0. **0.1.1 is the same for
Windows and macOS** soon after; the build is laid out for the three from the start, and only Linux is delivered
now. No account, no secret, no signing in 0.1.0. The page of the project that shows the program (the README's
showcase) is written last, with the final pictures, and is not part of this.

## What a person does, in one paragraph

On the releases page there is one file for Linux. They download it, unpack it anywhere, and open `volterine` in the
folder. Nothing else is installed: no Rust, no Node, no compiler. The window opens; a card asks once whether to put
Volterine in the applications menu. They draw a circuit and run it: the first
run on that machine takes about twenty seconds longer than the ones after, and the window says why. To remove the
program they delete the folder, and the card's answer can be undone in Settings.

## What was measured, and what it decides

All on one machine (Debian 13, x86-64), the simulator held to two processors beside other work, so the times are
upper bounds of an ordinary laptop, not speeds. Sizes are exact.

| Fact | Number |
| --- | --- |
| The window program of today, release build, stripped | 57 MB; 14 MB compressed with xz, 20 MB with gzip |
| What Piperine runs for each circuit | `rustc` alone, never `cargo`: three builds the first time (the ABI library, the runtime, the design), then only the design; each ends in a link of a shared library |
| What Piperine fetches by itself today when no `rustc` is found | Rust 1.98.0, the components `rustc` and `rust-std` of the machine's target (and `rust-mingw` on Windows), from `static.rust-lang.org`, each checked against a SHA-256 written in Piperine's source, unpacked by Piperine itself; one process at a time; whole or not at all |
| Those two archives for Linux x86-64 | 134 MB + 49 MB = 183 MB as `.tar.gz` (what Piperine fetches); 80 MB + 31 MB as `.tar.xz` |
| Unpacked | 537 MB, of which the compiler's two libraries are 372 MB and the standard library 161 MB |
| The same, kept to what a run uses (compiler, its libraries, the target's folder, the licence texts) | 531 MB; **122 MB** as `.tar.xz` |
| First run on a machine with nothing (fetch, unpack, three builds, run), a new RC project | **66 s** on a home line |
| First run with the compiler already there and an empty cache | **21 s** |
| The same run again | 0.3 s |
| After a value is changed | 2.0 s |
| The cache after that | 16 to 22 MB |
| For Windows (0.1.1): `rustc` + `rust-std` + `rust-mingw` | 158 + 43 + 10 MB as `.tar.gz` |
| For macOS on Apple silicon (0.1.1): `rustc` + `rust-std` | 83 + 47 MB as `.tar.gz` |

**The linker is the part that was not solved.** On Linux Piperine refuses to run without `cc` on the machine
(`Linker::require`), because the compiler asks `cc` to link and `cc` brings the C library's link-time files. A
person without a C compiler would have to install one. Tried here, with the compiler of today and with the fetched
1.98.0, with an empty `PATH` (no `cc`, no `ld` anywhere):

- The compiler carries a linker, `rust-lld`, inside the standard library's component. Told to use it
  (`-C linker-flavor=ld.lld -C linker=<its path>`), a shared library that uses `std` fails only with "unable to find
  library" for seven names: `gcc_s`, `util`, `rt`, `pthread`, `m`, `dl`, `c`.
- Given one folder that holds seven links of those names to the run-time libraries **every Linux already has**
  (`libc.so.6`, `libm.so.6`, `libgcc_s.so.1` and their neighbours), it links, and the library loads and computes the
  same number as the one linked by `cc`. Link time is the same (0.4 s either way).

So nothing of a C toolchain has to be carried or installed: no file of the C library is distributed, the links are
made on the person's machine to its own libraries. This needs a small change **in Piperine** (A1 below, planned
there as `link-without-cc` for 0.5.1, where the buck's longest run gave the same bytes linked either way).

**Licences of what is carried.** Rust is MIT or Apache-2.0; LLVM inside it is Apache-2.0 with the LLVM exception;
the compiler's own third parties are listed in its `COPYRIGHT.html` with the twelve licence texts beside it (the
two GPL texts there cover run-time pieces under the GCC run-time exception, which allows this). All allow giving
the files on, unchanged, with their notices: the notices travel in the package. Piperine is MIT; its SPICE models
derive from ngspice under the modified BSD licence, already named in `catalog/NOTICE`. The Rust and JavaScript
libraries built into the program need their notices listed too (RL-22).

## The choice: where the compiler comes from

| | Carried in the package | Fetched at the first run | The machine's own |
| --- | --- | --- | --- |
| Download | about 136 MB (14 + 122) | 14 MB, then 183 MB at the first run | 14 MB |
| On disk | about 590 MB | the same, in the cache | 57 MB |
| First run | 21 s | 66 s and more on a slow line | 21 s |
| Offline, or behind a wall | works | does not, until the files are brought by hand | works |
| Asks the network | never | once, and the person must be asked first | never |
| Which compiler runs a circuit | one, the same for everybody, tried by the release's own test | one | any from 1.85 on: untried ones |
| A new version of Volterine | 136 MB again | 14 MB while the compiler stays | 14 MB |
| What can go wrong | the size | the server, the line, a proxy, a full disk in the middle | it is not there; most people have none |

**Recommended: carried.** "Unpack and open" is then true with no condition, the program never asks the network for
anything it needs, and every person runs the compiler the release was tried with. 136 MB is the size of an ordinary
program. The machine's own compiler stays a choice in Settings for the person who has one. Fetching stays in
Piperine as it is and is what a build from source does. **Accepted (Q1).**

## Behaviours

### The package (0.1.0, Linux x86-64)

| # | Behaviour |
| --- | --- |
| RL-01 | One file, `volterine-<version>-linux-x86_64.tar.xz`, holds one folder `volterine-<version>/` with the program `volterine`, the folder `toolchain/`, the folder `licenses/`, the icon and a `README.txt` of ten lines. Unpacked anywhere a person can write, `volterine` opens the window. |
| RL-02 | Nothing but the package is needed besides what the desktop has: the C library 2.35 or newer and WebKitGTK 4.1 (Ubuntu 22.04, Debian 12, Fedora 36, Mint 21, openSUSE Leap 15.6 and newer). No Rust, Node, compiler or linker. |
| RL-03 | Where WebKitGTK 4.1 is missing, or the C library is older, the program does not die with a loader's line: `volterine` says what is missing and the one command of the distribution that brings it, in a window where it can and on the terminal always. |
| RL-04 | A circuit is built with the carried compiler and linked with its carried linker (A1). A `rustc` or a `cc` on the machine is neither needed nor used, unless Settings says "use the machine's compiler". |
| RL-05 | The first run on a machine says "Preparing the simulator, once (about 20 s)" while the two libraries every circuit shares are built, and never again for that version. |
| RL-06 | The program asks the network for nothing, ever. |

### The menu, the icon

| # | Behaviour |
| --- | --- |
| RL-07 | At the first start a card offers "Add Volterine to the applications menu". Yes writes a desktop entry and the icon under the person's own data folder, no root; the window, the task bar and the menu show the icon. |
| RL-08 | If the folder was moved, the next start from the new place repairs the entry it wrote. Settings has "Remove from the menu". Deleting the folder and that entry removes everything but the person's own files (RL-09). |

### Where things live

| # | Behaviour |
| --- | --- |
| RL-09 | Projects are where the person makes them; a new one is offered in `Documents/Volterine`. Settings (the last projects, the colours, the answer of the card) are one file in the configuration folder; the compile cache is in the cache folder, under Volterine's own name, bounded as Piperine bounds it; crash reports are in the state folder. On Linux these are the XDG folders; on Windows and macOS the system's own (design section 5). One type names them all; nothing else reads `HOME`. |
| RL-10 | Settings shows each folder with its size and "Empty the cache". |

### When it breaks

| # | Behaviour |
| --- | --- |
| RL-11 | A crash of the window or of a run's process leaves a report file (the version, the system, the message, the stack; no drawing, no file names of the person: the home folder is written `~`). The ten latest are kept. The next start says "Volterine stopped unexpectedly last time" with "Show the report" and "Copy"; nothing is sent. A run's process that dies never takes the window with it (as today). A drawing changed and not saved is kept in a recovery copy beside the project at most 30 s old, and offered when the project is opened again. |

### New versions

| # | Behaviour |
| --- | --- |
| RL-12 | 0.1.0 does not look for new versions (Q4). About shows the version, Piperine's commit and the compiler's release, and the link to the releases page, which the person's browser opens. |

### Versions, tags, files

| # | Behaviour |
| --- | --- |
| RL-13 | The version is written once, in the workspace's `Cargo.toml`; the crates, the window's configuration, the front end and About take it from there, and a guard fails when a second place disagrees. |
| RL-14 | A tag `v<version>` pushed to the repository builds the packages. A tag that is not the version of the tree stops the build before anything else. |
| RL-15 | The build puts the package files and one `SHA256SUMS` on a **draft** of the release. A person publishes it after the walk (RL-21). The release has no notes. |
| RL-16 | Before the draft is made the build proves the package by itself: unpacked in a system with no Rust, no compiler and no network, the program runs one small circuit from a drawing to its numbers, in two distributions (the oldest of RL-02 and a current one). A package that fails this is not put anywhere. |
| RL-17 | In 0.1.0 the build delivers Linux, a row of the table of delivered systems; Windows and macOS build as far as they get in a job of their own that no other waits for, and become rows when they are delivered. |

### Checks on every change

| # | Behaviour |
| --- | --- |
| RL-18 | Every push to any branch runs the gate that is run by hand today: format, lint, the tests of the workspace, the front end's lint, tests and build, the browser tests. |
| RL-19 | It answers in about ten minutes with a warm cache (to be measured by its first task, and said in the spec if it is not so), uses only what is free for a public repository, and a newer push to the same branch stops the older run. |
| RL-20 | The checks tell and forbid nothing (Q6): the work goes on as today, a branch, the gate, a merge into `main`, with no pull request made compulsory. The state of the last push to `main` is shown as a mark at the top of the README. |

### The gate of 0.1.0

| # | Behaviour |
| --- | --- |
| RL-21 | Before the draft is published, **the user** does the walk of `walk.md` on a machine that never had Rust, from the draft's own file: check the sum, unpack, open, the card, a new RC and its transient with the time to the first curve written down, close and open from the menu, a start with the network off, the example of the buck, move the folder, remove. About fifteen minutes. The judge (Opus) does before that everything that needs no window: RL-16 again by hand, the contents of the archive against RL-01, the licences, the sums, and that no request leaves the program. |
| RL-22 | `licenses/` holds Volterine's and Piperine's licences, the ngspice notice, the compiler's `COPYRIGHT.html` and licence texts unchanged, and one generated list of the Rust and JavaScript libraries built in, with their licences. The build fails on a licence that is not in the list of allowed ones. |

## 0.1.1: Windows and macOS, what is known now

- **The same package idea**: a `.zip`, the program, `toolchain/`, `licenses/`. Windows carries `rust-mingw` (its own
  linker, nothing to install; about 150 MB). macOS needs Apple's Command Line Tools to link unless the same trick as
  A1 is found for it: to be tried on the user's machine before 0.1.1 is specified.
- **Code that is Unix today**: `results/store.rs` and `results/gathering.rs` (reads at an offset), `simulation.rs`
  and `simulation_worker.rs` (the process group and its ending). Also `HOME` in three places (RL-09 removes them).
- **With no signing, a person sees**: on Windows, "Windows protected your PC" from SmartScreen: "More info", then
  "Run anyway", once. On macOS, "Apple could not verify…": System Settings, Privacy & Security, "Open Anyway", once;
  on Apple silicon the program must at least carry the signature that needs no account (ad hoc), or it does not
  start at all, and the carried compiler inherits the download's quarantine, which the program has to lift from its
  own folder or each tool raises the same dialog. Both are said in the download's `README.txt`.
- Signing with an account is a later choice; nothing here depends on it.

## Asked of Piperine

| # | What | Why | Without it |
| --- | --- | --- | --- |
| A1 | On Linux, link with the compiler's own `rust-lld` and a folder of links to the machine's run-time libraries when no `cc` is there (or when a setting asks), instead of refusing. The folder is made in the cache from the libraries the process itself has loaded; a name with no library of its own gets an empty archive. The flags join the cache's key. | RL-02, RL-04 | 0.1.0 says "install a C compiler" in its first sentence, and RL-03 gets a second case |
| A2 | A setting that names the linker's stand-in folder and the choice, so a host can pass both as it passes `PIPERINE_RUSTC` | RL-04 | Volterine sets the environment of the run's process only |

A1 is Piperine's feature `link-without-cc` (its `spec.md`: `PIPERINE_LINKER`, `cc` or `own`), for **0.5.1**, right
after a 0.5.0 that stays closed (Q2). Volterine 0.1.0 pins the commit that holds it; what here does not need it starts
now (`tasks.md`).

## Out

An installer; a `.deb`, an AppImage, a Flatpak (Q3 says why); ARM Linux; updating itself; signing; telemetry of any
kind; release notes; the README's showcase.

## Questions, answered by the user (2026-12-29)

**Q1 (a)** carried. **Q2 (b)** in a Piperine 0.5.1; 0.5.0 stays closed. **Q3 (a)** the archive alone; a `.deb` may come
later. **Q4 (b)** no search for a new version in 0.1.0. **Q5 (a)** the user walks a clean Ubuntu 24.04. **Q6 (c)** the
checks run on every push and tell; nothing is compulsory, by the user's own rule of work (no pull requests). The
recovery copy and `--self-test` stay.

| # | Question | Options | Recommended then |
| --- | --- | --- | --- |
| Q1 | Where does the compiler come from? | **(a)** carried: 136 MB to download, 590 MB on disk, works offline, first run 21 s. **(b)** fetched once with the person's consent: 14 MB, then 183 MB and a first run of a minute or more, needs the network. **(c)** both files on the page. | **(a)**. One file, no condition. |
| Q2 | A1 changes Piperine (link without `cc`). In 0.5.0, or in a 0.5.1 that 0.1.0 waits for? | **(a)** in 0.5.0. **(b)** 0.5.1 right after. **(c)** not at all: 0.1.0 asks for a C compiler. | **(b)** if 0.5.0 is closing; never (c). |
| Q3 | Which file for Linux? | **(a)** the archive alone, using the desktop's WebKitGTK. **(b)** also a `.deb`, which brings WebKitGTK by itself and the menu entry. **(c)** an AppImage that carries WebKitGTK: about 100 MB more, needs FUSE, which Ubuntu 24.04 no longer has from the start. | **(a)** for 0.1.0; (b) when the walk shows WebKitGTK missing on a desktop people use. |
| Q4 | Looking for a new version: asked once and off until yes (RL-12), or not in 0.1.0 at all? | **(a)** asked once. **(b)** not at all: About has the link. | **(a)**. |
| Q5 | The walk on a clean machine (RL-21) is yours, about fifteen minutes, on which system? | **(a)** Ubuntu 24.04 from a live USB or a virtual machine. **(b)** that and Fedora. | **(a)**; the build already runs the oldest and a current one with no window. |
| Q6 | "Nothing reaches `main` without the checks" needs you to turn on one rule in the repository's settings, and from then on every change goes through a pull request. Yes? | **(a)** yes, when the checks have run green for a week. **(b)** yes at once. **(c)** no: the checks only tell. | **(a)**. |
