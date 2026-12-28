//! The MSL Volterine carries: parts that Piperine's standard library lacks. A design that places one gets the files it
//! needs written beside its `lib.msl`, so that the project runs without Volterine.

use std::collections::BTreeSet;

use include_dir::{Dir, include_dir};

/// The first line of every carried file in a project; only a file that starts with it is Volterine's to remove.
pub const CARRIED_HEADER: &str =
    "// Carried by Volterine for the parts of `design.json`. A change made here is lost at the next save.\n";

/// `catalog/library`, one file for each module, named as the module is in MSL.
static FILES: Dir<'_> = include_dir!("$CARGO_MANIFEST_DIR/../../catalog/library");

/// One file of the library as a project holds it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CarriedFile {
    /// The name of its module in MSL; the file is `src/<name>.msl`.
    pub name: &'static str,
    /// Its whole text, the header first.
    pub text: String,
}

/// The carried MSL.
pub struct Library;

impl Library {
    /// Every file as its name and text, in the order of the names.
    fn all() -> Vec<(&'static str, &'static str)> {
        let mut files: Vec<(&str, &str)> = FILES
            .files()
            .filter_map(|file| Some((file.path().file_stem()?.to_str()?, file.contents_utf8()?)))
            .collect();
        files.sort_unstable();
        files
    }

    /// The names of every file.
    pub fn names() -> impl Iterator<Item = &'static str> {
        Library::all().into_iter().map(|(name, _)| name)
    }

    /// The files named by `wanted`, in the order of their names.
    pub fn files<'name>(wanted: impl IntoIterator<Item = &'name str>) -> Vec<CarriedFile> {
        let wanted: BTreeSet<&str> = wanted.into_iter().collect();
        Library::all()
            .into_iter()
            .filter(|(name, _)| wanted.contains(name))
            .map(|(name, text)| CarriedFile {
                name,
                text: format!("{CARRIED_HEADER}\n{text}"),
            })
            .collect()
    }
}
