//! A fault of a drawing, placed on the element that has it.

use indexmap::IndexMap;
use serde::{Deserialize, Serialize};

/// A part that would repair a fault.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Offer {
    /// The id of the part.
    pub part: String,
    /// The terminal it would be joined to.
    pub terminal: String,
    /// What it is placed with so that it fits the terminal.
    #[serde(default, skip_serializing_if = "IndexMap::is_empty")]
    pub params: IndexMap<String, String>,
}

/// One fault: what is wrong, and where on the sheet it is shown.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Issue {
    /// What is wrong.
    pub message: String,
    /// The component, probe or label at fault, by its name; none for a fault of the sheet.
    pub element: Option<String>,
    /// The grid point of the fault, when it has one.
    pub at: Option<[i32; 2]>,
    /// The components a fault of the simulator names, to be marked.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub parts: Vec<String>,
    /// The places in the design of the wires it names.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub wires: Vec<usize>,
    /// The part that would repair it, when one would, and the terminal to join it to.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub offer: Option<Offer>,
    /// What the simulator itself said, when the message puts it in other words.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
}

impl Issue {
    /// A fault of the whole sheet.
    pub fn sheet(message: impl Into<String>) -> Issue {
        Issue {
            message: message.into(),
            element: None,
            at: None,
            parts: Vec::new(),
            wires: Vec::new(),
            offer: None,
            detail: None,
        }
    }

    /// A fault of the element named `element`.
    pub fn element(element: &str, message: impl Into<String>) -> Issue {
        Issue {
            element: Some(element.to_string()),
            ..Issue::sheet(message)
        }
    }

    /// This fault, shown at `at`.
    pub fn placed(mut self, at: [i32; 2]) -> Issue {
        self.at = Some(at);
        self
    }
}
