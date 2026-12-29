//! The MSL Volterine carries: parts that Piperine's standard library lacks. A design that places one gets the files it
//! needs written beside its `lib.msl`, so that the project runs without Volterine.

use std::collections::BTreeSet;

use include_dir::{Dir, include_dir};

/// How the first line of every carried file begins; the digest of all that follows the line ends it.
const HEADER_START: &str =
    "// Carried by Volterine for the parts of `design.json`; a file changed by hand is kept. Digest: ";

/// The first line of the files of the earliest builds, which held no digest.
const EARLIEST_HEADER: &str =
    "// Carried by Volterine for the parts of `design.json`. A change made here is lost at the next save.";

/// The digests of all that followed that line in every file those builds wrote.
const EARLIEST: &[u64] = &[
    0x2f2a_f811_b710_bf95, // port.msl
    0xfa10_680a_76f7_0b79, // transformer.msl
    0xe2d3_9e25_4661_a88a, // centre_tapped_transformer.msl
    0x6fdf_d38f_e209_3882, // logic.msl
    0x250b_44b8_8f59_e9bb, // converters.msl
];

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

    /// The files named by `wanted` and those they use, in the order of their names.
    pub fn files<'name>(wanted: impl IntoIterator<Item = &'name str>) -> Vec<CarriedFile> {
        let all = Library::all();
        let mut wanted: BTreeSet<&str> = wanted.into_iter().collect();
        while let Some(more) = Library::used(&all, &wanted) {
            wanted.insert(more);
        }
        all.into_iter()
            .filter(|(name, _)| wanted.contains(name))
            .map(|(name, text)| CarriedFile {
                name,
                text: Library::signed(&format!("\n{text}")),
            })
            .collect()
    }

    /// A file that one of `wanted` uses and that is not among them.
    fn used(all: &[(&'static str, &'static str)], wanted: &BTreeSet<&str>) -> Option<&'static str> {
        let texts = || {
            all.iter()
                .filter(|(name, _)| wanted.contains(name))
                .map(|(_, text)| text)
        };
        let used = |name: &str| texts().any(|text| text.contains(&format!("use crate::{name}::")));
        let mut names = all.iter().map(|(name, _)| *name);
        names.find(|name| !wanted.contains(name) && used(name))
    }

    /// `body` under the header that says what it is.
    fn signed(body: &str) -> String {
        format!("{HEADER_START}{:016x}\n{body}", Library::digest(body))
    }

    /// Whether `text` is a file as Volterine wrote it, in this version or an earlier one, whatever its line ends became.
    pub fn wrote(text: &str) -> bool {
        let text = text.replace("\r\n", "\n");
        text.split_once('\n').is_some_and(|(header, body)| {
            let earliest = header == EARLIEST_HEADER && EARLIEST.contains(&Library::digest(body));
            earliest || Library::signed(body) == text
        })
    }

    /// FNV-1a of `text`: enough to tell a changed file, with no promise against one made to pass.
    pub(crate) fn digest(text: &str) -> u64 {
        text.bytes().fold(0xcbf2_9ce4_8422_2325, |digest, byte| {
            (digest ^ u64::from(byte)).wrapping_mul(0x0100_0000_01b3)
        })
    }
}
