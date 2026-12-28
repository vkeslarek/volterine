//! Why a request was not carried out.

/// A request that was refused, with a message for the person who made it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Refusal {
    /// What was refused and why.
    pub message: String,
}

impl Refusal {
    /// A refusal that says `message`.
    pub fn new(message: impl Into<String>) -> Refusal {
        Refusal {
            message: message.into(),
        }
    }

    /// The refusal of a file that could not be read or written.
    pub fn file(path: &std::path::Path, error: &std::io::Error) -> Refusal {
        Refusal::new(format!("`{}`: {error}", path.display()))
    }
}
