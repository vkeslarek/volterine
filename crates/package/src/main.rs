//! `volterine-package --window FILE --out FOLDER [--starter FILE]`, run at the root of the repository with the front
//! end's packages installed, on the system the package is for: fetches the compiler Piperine pins, and writes the folder
//! of the package and its archive. Linux's has a starter, Windows' and macOS' none.

use std::path::{Path, PathBuf};
use std::process::{Command, ExitCode};

use volterine_core::piperine::Piperine;
use volterine_package::delivery::Delivery;
use volterine_package::libraries::Libraries;
use volterine_package::package::{Archive, Package, Written};

/// Where the compiler's archives are published.
const DISTRIBUTION: &str = "https://static.rust-lang.org/dist";

/// What the command line asks.
struct Order {
    /// The starter's program; none on Windows.
    starter: PathBuf,
    /// The window's program.
    window: PathBuf,
    /// Where the package is written.
    out: PathBuf,
}

impl Order {
    /// Reads the arguments.
    fn read(arguments: &[String]) -> Result<Order, String> {
        let value = |name: &str| {
            let at = arguments.iter().position(|argument| argument == name);
            at.and_then(|at| arguments.get(at + 1))
                .map(PathBuf::from)
                .ok_or_else(|| format!("usage: volterine-package --window FILE --out FOLDER [--starter FILE] ({name})"))
        };
        Ok(Order {
            starter: match Delivery::here() {
                Delivery::Linux => value("--starter")?,
                Delivery::Windows | Delivery::MacOs => PathBuf::new(),
            },
            window: value("--window")?,
            out: value("--out")?,
        })
    }

    /// The compiler's archives, fetched into `dist` of the output when they are not there with their sums.
    fn compiler(&self) -> Result<Vec<Archive>, String> {
        let dist = self.out.join("dist");
        std::fs::create_dir_all(&dist).map_err(|error| error.to_string())?;
        let pinned = Piperine::compiler_archives().ok_or("Piperine pins no compiler for this system")?;
        pinned
            .into_iter()
            .map(|(file, sha256)| {
                let archive = Archive {
                    path: dist.join(&file),
                    sha256,
                };
                if Package::check_sum(&archive).is_err() {
                    let mut curl = Command::new("curl");
                    curl.args(["--fail", "--silent", "--show-error", "--location", "--output"]);
                    Package::run(curl.arg(&archive.path).arg(format!("{DISTRIBUTION}/{file}")))?;
                }
                Ok(archive)
            })
            .collect()
    }

    /// Makes the package of the repository at `root`.
    fn carry_out(&self, root: &Path) -> Result<Written, String> {
        let delivery = Delivery::here();
        let libraries = Libraries::of(root, delivery);
        let piperine = self.out.join("piperine-LICENSE");
        std::fs::create_dir_all(&self.out).map_err(|error| error.to_string())?;
        std::fs::write(&piperine, libraries.piperine_licence()?).map_err(|error| error.to_string())?;
        let mut notices = vec![
            (root.join("LICENSE"), "LICENSE".to_string()),
            (piperine, "piperine/LICENSE".to_string()),
            (root.join("catalog/NOTICE"), "piperine/NOTICE".to_string()),
        ];
        let readme = match delivery {
            Delivery::Linux => "packaging/README.txt",
            Delivery::MacOs => "packaging/macos/README.txt",
            Delivery::Windows => {
                for file in ["mingw-w64.txt", "LLVM.txt"] {
                    let place = root.join("packaging/windows").join(file);
                    notices.push((place, format!("windows/{file}")));
                }
                "packaging/windows/README.txt"
            }
        };
        let package = Package {
            delivery,
            version: env!("CARGO_PKG_VERSION").to_string(),
            starter: self.starter.clone(),
            window: self.window.clone(),
            icon: root.join(match delivery {
                Delivery::Linux | Delivery::Windows => "assets/icon.svg",
                Delivery::MacOs => "crates/desktop/icons/icon.png",
            }),
            readme: root.join(readme),
            compiler: self.compiler()?,
            notices,
            libraries: libraries.all()?,
        };
        package.write(&self.out)
    }
}

fn main() -> ExitCode {
    let arguments: Vec<String> = std::env::args().skip(1).collect();
    match Order::read(&arguments).and_then(|order| order.carry_out(Path::new("."))) {
        Ok(written) => {
            println!(
                "{}: {:.1} MB",
                written.archive.display(),
                written.bytes as f64 / 1_000_000.0
            );
            ExitCode::SUCCESS
        }
        Err(message) => {
            eprintln!("volterine-package: {message}");
            ExitCode::FAILURE
        }
    }
}
