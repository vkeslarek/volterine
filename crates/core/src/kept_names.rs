//! The names a generated source has of the simulator, which no element of a drawing may take.

use std::collections::BTreeSet;

use serde::{Deserialize, Serialize};

use crate::wire_types::WireTypes;

/// The functions and events of the simulator that a source uses.
const USED: &[&str] = &["emit", "i", "settle", "v"];

/// The value of MSL for what is not given.
const NOTHING: &str = "None";

/// The names kept.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct KeptNames {
    /// Those the source itself writes, such as `v`: neither a part nor a net has them.
    pub everywhere: BTreeSet<String>,
    /// Those that stand for a value of the simulator wherever they are written, such as `PI`. A net hides them, a part
    /// cannot.
    pub parts: BTreeSet<String>,
}

impl KeptNames {
    /// The names kept where `values` stand for something and nets are declared as `types` say.
    pub(crate) fn of(values: Vec<String>, types: &WireTypes) -> KeptNames {
        let natures = types.types.iter().flat_map(|each| each.natures.iter().cloned());
        KeptNames {
            everywhere: USED.iter().map(ToString::to_string).chain(natures).collect(),
            parts: values.into_iter().chain([NOTHING.to_string()]).collect(),
        }
    }

    /// Why no part, or no net, may be called `name`, when it may not.
    pub(crate) fn refusal(&self, name: &str, is_part: bool) -> Option<String> {
        let kept = self.everywhere.contains(name) || (is_part && self.parts.contains(name));
        kept.then(|| format!("`{name}` is a name the simulator keeps for itself: choose another, such as `{name}1`"))
    }
}
