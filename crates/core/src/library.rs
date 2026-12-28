//! The MSL Volterine carries: parts that Piperine's standard library lacks. A design that places one gets the files it
//! needs written beside its `lib.msl`, so that the project runs without Volterine.

use std::collections::BTreeSet;

use include_dir::{Dir, include_dir};

/// How the first line of every carried file begins; the digest of all that follows the line ends it.
const HEADER_START: &str =
    "// Carried by Volterine for the parts of `design.json`; a file changed by hand is kept. Digest: ";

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
                text: Library::signed(&format!("\n{text}")),
            })
            .collect()
    }

    /// `body` under the header that says what it is.
    fn signed(body: &str) -> String {
        format!("{HEADER_START}{:016x}\n{body}", Library::digest(body))
    }

    /// Whether `text` is a file as Volterine wrote it, in this version or an earlier one, whatever its line ends became.
    pub fn wrote(text: &str) -> bool {
        let text = text.replace("\r\n", "\n");
        let body = text.split_once('\n').map(|(_, body)| body);
        body.is_some_and(|body| Library::signed(body) == text)
    }

    /// FNV-1a of `text`: enough to tell a changed file, with no promise against one made to pass.
    fn digest(text: &str) -> u64 {
        text.bytes().fold(0xcbf2_9ce4_8422_2325, |digest, byte| {
            (digest ^ u64::from(byte)).wrapping_mul(0x0100_0000_01b3)
        })
    }
}
