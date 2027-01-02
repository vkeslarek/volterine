//! The systems a package is made for, and what differs between their folders.

/// A system Volterine is delivered to.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum Delivery {
    /// A starter that says what the system lacks, the window in `bin`, a `.tar.xz`.
    #[default]
    Linux,
    /// The window alone at the top of the folder, which says itself what it lacks, and a `.zip`.
    Windows,
    /// An application, `Volterine.app`, with the compiler inside it, and a `.tar.gz`.
    MacOs,
}

impl Delivery {
    /// The one of the system this program runs on: a package is made where it is to run.
    pub fn here() -> Delivery {
        if cfg!(windows) {
            Delivery::Windows
        } else if cfg!(target_os = "macos") {
            Delivery::MacOs
        } else {
            Delivery::Linux
        }
    }

    /// The target the programs are built for.
    pub fn target(self) -> &'static str {
        match self {
            Delivery::Linux => "x86_64-unknown-linux-gnu",
            Delivery::Windows => "x86_64-pc-windows-msvc",
            Delivery::MacOs if cfg!(target_arch = "aarch64") => "aarch64-apple-darwin",
            Delivery::MacOs => "x86_64-apple-darwin",
        }
    }

    /// What the archive of the folder `name` is called.
    pub fn archive(self, name: &str) -> String {
        match self {
            Delivery::Linux => format!("{name}-linux-x86_64.tar.xz"),
            Delivery::Windows => format!("{name}-windows-x86_64.zip"),
            Delivery::MacOs if cfg!(target_arch = "aarch64") => format!("{name}-macos-arm64.tar.gz"),
            Delivery::MacOs => format!("{name}-macos-x86_64.tar.gz"),
        }
    }

    /// Where the window's program stands in the folder.
    pub fn window(self) -> &'static str {
        match self {
            Delivery::Linux => "bin/volterine-window",
            Delivery::Windows => "volterine.exe",
            Delivery::MacOs => "Volterine.app/Contents/MacOS/volterine",
        }
    }

    /// Where `toolchain/` stands in the folder: the program looks for it beside itself or one above.
    pub fn content(self) -> &'static str {
        match self {
            Delivery::Linux | Delivery::Windows => "",
            Delivery::MacOs => "Volterine.app/Contents",
        }
    }

    /// Where the licences stand: inside the application on macOS, so that they go where it is taken.
    pub fn licences(self) -> &'static str {
        match self {
            Delivery::Linux | Delivery::Windows => "licenses",
            Delivery::MacOs => "Volterine.app/Contents/Resources/licenses",
        }
    }

    /// The files of the compiler's components that a run uses, told from the component's folder. On Windows the
    /// compiler's libraries stand beside it in `bin`.
    pub fn kept(self) -> [&'static str; 2] {
        match self {
            Delivery::Linux | Delivery::MacOs => ["bin/rustc", "lib"],
            Delivery::Windows => ["bin", "lib"],
        }
    }

    /// What of those is left out again: programs no run starts. On macOS the compiler's own linker is among them, as
    /// Apple's links.
    pub fn dropped(self) -> &'static [&'static str] {
        match self {
            Delivery::Linux => &[],
            Delivery::MacOs if cfg!(target_arch = "aarch64") => &[
                "lib/rustlib/aarch64-apple-darwin/bin/rust-lld",
                "lib/rustlib/aarch64-apple-darwin/bin/gcc-ld",
            ],
            Delivery::MacOs => &[
                "lib/rustlib/x86_64-apple-darwin/bin/rust-lld",
                "lib/rustlib/x86_64-apple-darwin/bin/gcc-ld",
            ],
            Delivery::Windows => &["bin/rustdoc.exe", "bin/rust-gdb", "bin/rust-gdbgui", "bin/rust-lldb"],
        }
    }
}
