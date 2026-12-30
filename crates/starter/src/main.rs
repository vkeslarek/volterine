//! `volterine` of the package: says what the system lacks, in words, and starts `bin/volterine-window`.
//!
//! A program and not a shell text, because the file manager of GNOME opens an executable text in the editor on a double
//! click and starts a program. The release links it statically and not position independent, so that it starts on any
//! C library and is read as a program by the file manager of every desktop: `x86_64-unknown-linux-musl` with
//! `-C relocation-model=static`. It uses the standard library alone.

use std::path::{Path, PathBuf};
use std::process::{Command, ExitCode};

use volterine_starter::system::System;

/// The starter, in the folder of the package.
struct Starter {
    /// The folder it stands in.
    folder: PathBuf,
}

impl Starter {
    /// The window's program in the package.
    const WINDOW: &'static str = "bin/volterine-window";

    /// The starter of the folder this program is in.
    fn here() -> Result<Starter, String> {
        let program = std::env::current_exe().map_err(|error| error.to_string())?;
        let folder = program.parent().map(Path::to_path_buf);
        let folder = folder.ok_or_else(|| "the program has no folder".to_string())?;
        Ok(Starter { folder })
    }

    /// Becomes the window when nothing is lacking; answers only with what went wrong.
    fn start(&self) -> Result<ExitCode, String> {
        let window = self.folder.join(Starter::WINDOW);
        if !window.is_file() {
            return Err(format!(
                "The folder of Volterine is not whole: `{}` is not there. Unpack the archive again.",
                window.display()
            ));
        }
        if let Some(lack) = System::here().lacking() {
            return Err(lack);
        }
        let mut command = Command::new(&window);
        command
            .args(std::env::args_os().skip(1))
            .env("VOLTERINE_HOME", &self.folder);
        Starter::become_it(command).map_err(|error| format!("`{}`: {error}", window.display()))
    }

    /// Runs `command` in this process's place.
    #[cfg(unix)]
    fn become_it(mut command: Command) -> std::io::Result<ExitCode> {
        Err(std::os::unix::process::CommandExt::exec(&mut command))
    }

    /// Runs `command` and ends as it did.
    #[cfg(not(unix))]
    fn become_it(mut command: Command) -> std::io::Result<ExitCode> {
        let status = command.status()?;
        Ok(if status.success() {
            ExitCode::SUCCESS
        } else {
            ExitCode::FAILURE
        })
    }

    /// Says `message` on the terminal, and in a window where the desktop has a program for that.
    fn say(message: &str) {
        eprintln!("volterine: {message}");
        let dialogs: [(&str, &[&str]); 3] = [
            ("zenity", &["--error", "--no-markup", "--text"]),
            ("kdialog", &["--error"]),
            ("xmessage", &["-center"]),
        ];
        // The first that is there shows it.
        let _shown = dialogs
            .iter()
            .find(|(program, before)| Command::new(program).args(*before).arg(message).status().is_ok());
    }
}

fn main() -> ExitCode {
    Starter::here()
        .and_then(|starter| starter.start())
        .unwrap_or_else(|message| {
            Starter::say(&message);
            ExitCode::FAILURE
        })
}
