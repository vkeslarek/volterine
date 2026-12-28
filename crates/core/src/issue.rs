//! A fault of a drawing, placed on the element that has it.

use serde::{Deserialize, Serialize};

/// One fault: what is wrong, and where on the sheet it is shown.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Issue {
    /// What is wrong.
    pub message: String,
    /// The component, probe or label at fault, by its name; none for a fault of the sheet.
    pub element: Option<String>,
    /// The grid point of the fault, when it has one.
    pub at: Option<[i32; 2]>,
}

impl Issue {
    /// A fault of the whole sheet.
    pub fn sheet(message: impl Into<String>) -> Issue {
        Issue {
            message: message.into(),
            element: None,
            at: None,
        }
    }

    /// A fault of the element named `element`.
    pub fn element(element: &str, message: impl Into<String>) -> Issue {
        Issue {
            message: message.into(),
            element: Some(element.to_string()),
            at: None,
        }
    }

    /// This fault, shown at `at`.
    pub fn placed(mut self, at: [i32; 2]) -> Issue {
        self.at = Some(at);
        self
    }
}
