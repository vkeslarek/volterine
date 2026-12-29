//! The names a generated source has of the simulator, which no element of a drawing may take.

use std::collections::BTreeSet;

use serde::{Deserialize, Serialize};

use crate::wire_types::WireTypes;

/// The functions and events of the simulator that a source uses.
const USED: &[&str] = &["emit", "i", "settle", "v"];

/// The value of MSL for what is not given.
const NOTHING: &str = "None";

/// The words MSL reserves.
const KEYWORDS: &[&str] = &[
    "as",
    "break",
    "const",
    "continue",
    "crate",
    "else",
    "enum",
    "extern",
    "false",
    "fn",
    "for",
    "if",
    "impl",
    "in",
    "let",
    "loop",
    "match",
    "mod",
    "move",
    "mut",
    "pub",
    "ref",
    "return",
    "self",
    "Self",
    "static",
    "struct",
    "super",
    "trait",
    "true",
    "type",
    "unsafe",
    "use",
    "where",
    "while",
    "async",
    "await",
    "dyn",
    "abstract",
    "become",
    "box",
    "do",
    "final",
    "macro",
    "override",
    "priv",
    "typeof",
    "unsized",
    "virtual",
    "yield",
    "try",
    "gen",
    "module",
    "nature",
    "signal",
    "on",
    "out",
    "flip",
    "after",
    "gnd",
    "analog",
    "digital",
    "bundle",
    "discipline",
    "branch",
    "alias",
    "param",
    "Top",
    "_",
];

/// The names kept.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct KeptNames {
    /// The words of MSL and the names a source may import: nothing drawn has them.
    pub words: BTreeSet<String>,
    /// Those the source itself writes, such as `v`: neither a part nor a net has them.
    pub everywhere: BTreeSet<String>,
    /// Those that stand for a value of the simulator wherever they are written, such as `PI`. A net hides them, a part
    /// cannot.
    pub parts: BTreeSet<String>,
}

impl KeptNames {
    /// The names kept where `values` stand for something, nets are declared as `types` say and a source may import
    /// `imported`.
    pub(crate) fn of(values: Vec<String>, types: &WireTypes, imported: Vec<String>) -> KeptNames {
        let natures = types.types.iter().flat_map(|each| each.natures.iter().cloned());
        KeptNames {
            words: KEYWORDS.iter().map(ToString::to_string).chain(imported).collect(),
            everywhere: USED.iter().map(ToString::to_string).chain(natures).collect(),
            parts: values.into_iter().chain([NOTHING.to_string()]).collect(),
        }
    }

    /// Whether `name` is a word of MSL.
    pub(crate) fn is_word(name: &str) -> bool {
        KEYWORDS.contains(&name)
    }

    /// Why no part, or no net, may be called `name`, when it may not.
    pub(crate) fn refusal(&self, name: &str, is_part: bool) -> Option<String> {
        let kept = self.everywhere.contains(name) || (is_part && self.parts.contains(name));
        kept.then(|| format!("`{name}` is a name the simulator keeps for itself: choose another, such as `{name}1`"))
    }
}
