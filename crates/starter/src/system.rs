//! What this system has of what the window needs, and the command that brings what it lacks.

use std::process::Command;

/// What a system says of itself. Each text is none when the system did not answer: the window is then started, and the
/// loader says what it has to say.
#[derive(Debug, Clone, Default)]
pub struct System {
    /// What `ldconfig -p` prints.
    pub libraries: Option<String>,
    /// What `getconf GNU_LIBC_VERSION` prints.
    pub c_library: Option<String>,
    /// The text of `/etc/os-release`.
    pub release: String,
}

impl System {
    /// The library the window draws with.
    const WEBKIT: &'static str = "libwebkit2gtk-4.1.so.0";
    /// The oldest C library the window runs on, as major and minor.
    const OLDEST: (u32, u32) = (2, 35);

    /// This machine.
    pub fn here() -> System {
        let libraries = System::printed("ldconfig", &["-p"]).or_else(|| System::printed("/sbin/ldconfig", &["-p"]));
        System {
            libraries,
            c_library: System::printed("getconf", &["GNU_LIBC_VERSION"]),
            release: std::fs::read_to_string("/etc/os-release").unwrap_or_default(),
        }
    }

    /// What `program` prints, when it runs and ends well.
    fn printed(program: &str, arguments: &[&str]) -> Option<String> {
        let answer = Command::new(program).args(arguments).output().ok()?;
        answer
            .status
            .success()
            .then(|| String::from_utf8_lossy(&answer.stdout).into_owned())
    }

    /// What to tell the person when something is lacking; none when nothing is.
    pub fn lacking(&self) -> Option<String> {
        if let Some(found) = self.c_library.as_deref().and_then(System::version)
            && found < System::OLDEST
        {
            let ((major, minor), (oldest, least)) = (found, System::OLDEST);
            return Some(format!(
                "Volterine needs the C library (glibc) {oldest}.{least} or newer and this system has {major}.{minor}: \
                 a newer release of your distribution brings it."
            ));
        }
        let libraries = self.libraries.as_deref()?;
        (!libraries.contains(System::WEBKIT)).then(|| {
            format!(
                "Volterine needs WebKitGTK 4.1, which this system does not have. {}",
                self.how_to_get_it()
            )
        })
    }

    /// The command of this distribution that brings WebKitGTK.
    fn how_to_get_it(&self) -> String {
        let families = [
            (["debian", "ubuntu"], "sudo apt install libwebkit2gtk-4.1-0"),
            (["fedora", "rhel"], "sudo dnf install webkit2gtk4.1"),
            (["suse", "opensuse"], "sudo zypper install libwebkit2gtk-4_1-0"),
            (["arch", "manjaro"], "sudo pacman -S webkit2gtk-4.1"),
        ];
        let named: Vec<&str> = self
            .release
            .lines()
            .filter_map(|line| line.strip_prefix("ID=").or_else(|| line.strip_prefix("ID_LIKE=")))
            .flat_map(|value| value.trim_matches('"').split_whitespace())
            .collect();
        match families
            .iter()
            .find(|(names, _)| names.iter().any(|name| named.contains(name)))
        {
            Some((_, command)) => format!("Install it with: {command}"),
            None => format!(
                "Install the package of your distribution that holds `{}`.",
                System::WEBKIT
            ),
        }
    }

    /// The major and minor number of a text such as `glibc 2.36`.
    fn version(text: &str) -> Option<(u32, u32)> {
        let mut numbers = text.split_whitespace().last()?.split('.');
        Some((numbers.next()?.parse().ok()?, numbers.next()?.parse().ok()?))
    }
}
