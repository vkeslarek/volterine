//! The systems a package is made for, and what differs between their folders.

/// A system Volterine is delivered to.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum Delivery {
    /// A starter that says what the system lacks, the window in `bin`, a `.tar.xz`.
    #[default]
    Linux,
    /// The window alone at the top of the folder, which says itself what it lacks, and a `.zip`.
    Windows,
}

impl Delivery {
    /// The one of the system this program runs on: a package is made where it is to run.
    pub fn here() -> Delivery {
        if cfg!(windows) {
            Delivery::Windows
        } else {
            Delivery::Linux
        }
    }

    /// The target the programs are built for.
    pub fn target(self) -> &'static str {
        match self {
            Delivery::Linux => "x86_64-unknown-linux-gnu",
            Delivery::Windows => "x86_64-pc-windows-msvc",
        }
    }

    /// What the archive of the folder `name` is called.
    pub fn archive(self, name: &str) -> String {
        match self {
            Delivery::Linux => format!("{name}-linux-x86_64.tar.xz"),
            Delivery::Windows => format!("{name}-windows-x86_64.zip"),
        }
    }

    /// Where the window's program stands in the folder.
    pub fn window(self) -> &'static str {
        match self {
            Delivery::Linux => "bin/volterine-window",
            Delivery::Windows => "volterine.exe",
        }
    }

    /// The files of the compiler's components that a run uses, told from the component's folder. On Windows the
    /// compiler's libraries stand beside it in `bin`.
    pub fn kept(self) -> [&'static str; 2] {
        match self {
            Delivery::Linux => ["bin/rustc", "lib"],
            Delivery::Windows => ["bin", "lib"],
        }
    }

    /// What of those is left out again: programs no run starts.
    pub fn dropped(self) -> &'static [&'static str] {
        match self {
            Delivery::Linux => &[],
            Delivery::Windows => &["bin/rustdoc.exe", "bin/rust-gdb", "bin/rust-gdbgui", "bin/rust-lldb"],
        }
    }
}
