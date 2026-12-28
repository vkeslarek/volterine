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
        let kind = error.kind();
        let said = if kind == std::io::ErrorKind::NotFound {
            "the file is not there".to_string()
        } else if kind == std::io::ErrorKind::PermissionDenied {
            "you are not allowed to open it".to_string()
        } else {
            error.to_string()
        };
        Refusal::new(format!("`{}`: {said}", path.display()))
    }
}
