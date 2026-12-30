//! A crash leaves a report: the version, the system, the message and the stack, with the home folder written `~` and
//! what the message quotes left out: a message quotes the text it failed on, which may be a name or a value of the
//! drawing. Nothing is sent.

use std::backtrace::Backtrace;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::Serialize;

use crate::places::Places;

/// What a panic says of itself.
#[derive(Debug, Clone, Copy)]
pub struct Crash<'a> {
    /// The name of the thread.
    pub thread: &'a str,
    /// The message and where it was raised.
    pub message: &'a str,
    /// The stack.
    pub stack: &'a str,
}

/// A report on disk, as the window shows it.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Report {
    /// The file.
    pub path: PathBuf,
    /// Its text.
    pub text: String,
}

/// The reports of one folder.
#[derive(Debug, Clone)]
pub struct CrashReports {
    /// Where they are; none when this machine gives no place for them.
    folder: Option<PathBuf>,
    /// The home folder, which no report names.
    home: Option<PathBuf>,
}

impl CrashReports {
    /// How many are kept.
    const KEPT: usize = 10;
    /// The file that names the newest report the person was told of.
    const TOLD: &'static str = "told";

    /// The reports of the folders `places`.
    pub fn of(places: &Places) -> CrashReports {
        CrashReports {
            folder: places.reports.clone(),
            home: places.home.clone(),
        }
    }

    /// Has every panic of this process leave a report, besides what it printed before.
    pub fn install() {
        let reports = CrashReports::of(&Places::here());
        let printed = std::panic::take_hook();
        std::panic::set_hook(Box::new(move |panic| {
            printed(panic);
            let thread = std::thread::current();
            let crash = Crash {
                thread: thread.name().unwrap_or("unnamed"),
                message: &panic.to_string(),
                stack: &Backtrace::force_capture().to_string(),
            };
            // A report that cannot be written has nobody to be told: the panic is printed already.
            let _written = reports.write(&crash);
        }));
    }

    /// Writes the report of `crash`, and drops all but the latest.
    pub fn write(&self, crash: &Crash) -> std::io::Result<PathBuf> {
        let folder = self.folder.as_ref().ok_or(std::io::ErrorKind::NotFound)?;
        std::fs::create_dir_all(folder)?;
        let text = format!(
            "Volterine {}\nPiperine {}\nSystem: {}\nThread: {}\n\n{}\n\n{}",
            env!("CARGO_PKG_VERSION"),
            env!("VOLTERINE_PIPERINE_COMMIT"),
            CrashReports::system(),
            crash.thread,
            CrashReports::without_quoted(crash.message),
            crash.stack,
        );
        let path = folder.join(format!("report-{:015}-{}.txt", CrashReports::now(), std::process::id()));
        std::fs::write(&path, self.without_home(text))?;
        let kept = self.all();
        for old in kept.iter().take(kept.len().saturating_sub(CrashReports::KEPT)) {
            std::fs::remove_file(old)?;
        }
        Ok(path)
    }

    /// The newest report, when it was written at `since` or later.
    pub fn written_since(&self, since: SystemTime) -> Option<PathBuf> {
        let since = since.duration_since(UNIX_EPOCH).ok()?.as_millis();
        let newest = self.all().pop()?;
        let written = newest.file_name()?.to_str()?.split('-').nth(1)?.parse::<u128>().ok()?;
        (written >= since).then_some(newest)
    }

    /// The newest report the person was not yet told of; from now on they were.
    pub fn untold(&self) -> Option<Report> {
        let newest = self.all().pop()?;
        let name = newest.file_name()?.to_str()?;
        let told = self.folder.as_ref()?.join(CrashReports::TOLD);
        if std::fs::read_to_string(&told).is_ok_and(|last| last.as_str() >= name) {
            return None;
        }
        let text = std::fs::read_to_string(&newest).ok()?;
        // A mark that cannot be written only brings the line back at the next start.
        let _marked = std::fs::write(&told, name);
        Some(Report { path: newest, text })
    }

    /// The reports, the oldest first.
    fn all(&self) -> Vec<PathBuf> {
        let entries = self.folder.as_ref().and_then(|folder| std::fs::read_dir(folder).ok());
        let mut reports: Vec<PathBuf> = entries
            .into_iter()
            .flatten()
            .filter_map(Result::ok)
            .map(|entry| entry.path())
            .filter(|path| CrashReports::is_report(path))
            .collect();
        reports.sort();
        reports
    }

    /// Whether `path` is named as a report is.
    fn is_report(path: &Path) -> bool {
        let name = path.file_name().and_then(|name| name.to_str());
        name.is_some_and(|name| name.starts_with("report-") && name.ends_with(".txt"))
    }

    /// `message` with `…` for all that is between backquotes or double quotes, or after one that is not closed.
    fn without_quoted(message: &str) -> String {
        let mut kept = String::new();
        let mut characters = message.chars();
        while let Some(character) = characters.next() {
            kept.push(character);
            if !matches!(character, '`' | '"') {
                continue;
            }
            kept.push('…');
            while let Some(inside) = characters.next() {
                match inside {
                    '\\' => {
                        characters.next();
                    }
                    _ if inside == character => {
                        kept.push(character);
                        break;
                    }
                    _ => {}
                }
            }
        }
        kept
    }

    /// `text` with the home folder written `~`.
    fn without_home(&self, text: String) -> String {
        let home = self.home.as_deref().and_then(Path::to_str);
        match home
            .map(|home| home.trim_end_matches('/'))
            .filter(|home| !home.is_empty())
        {
            Some(home) => text.replace(home, "~"),
            None => text,
        }
    }

    /// The system and, where it says it, the name of its release.
    fn system() -> String {
        let release = std::fs::read_to_string("/etc/os-release").unwrap_or_default();
        let named = release.lines().find_map(|line| line.strip_prefix("PRETTY_NAME="));
        format!(
            "{} {} {}",
            std::env::consts::OS,
            std::env::consts::ARCH,
            named.unwrap_or_default().trim_matches('"')
        )
    }

    /// Milliseconds since 1970.
    fn now() -> u128 {
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_or(0, |since| since.as_millis())
    }
}
