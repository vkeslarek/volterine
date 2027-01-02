//! What links a circuit a package builds. On Linux and Windows the compiler of the package carries its linker. On macOS
//! only Apple's links, with the libraries of Apple's SDK, which may not be handed on: the person installs Apple's Command
//! Line Tools, once.

/// The linker of the circuits of a package.
pub struct Linking;

impl Linking {
    /// What `PIPERINE_LINKER` is set to for a package; none where the system's linker is the only one.
    pub const PACKAGED_SETTING: Option<&'static str> = if cfg!(target_os = "macos") { None } else { Some("own") };

    /// Who links a package's circuits, as a person is told.
    pub const PACKAGED_NAME: &'static str = if cfg!(target_os = "macos") {
        "Apple's, of the Command Line Tools"
    } else {
        "the compiler's own (rust-lld)"
    };

    /// What a person is told where `message`, Piperine's, says that Apple's tools are not there; none for any other.
    pub fn missing_tools(message: &str) -> Option<String> {
        message.contains("xcode-select").then(|| {
            "Volterine needs Apple's Command Line Tools to build a circuit, and this Mac does not have them. Open \
             Terminal, run `xcode-select --install`, and run again when it ends. They are a free download from Apple, \
             needed only once. Drawing and opening projects work without them."
                .to_string()
        })
    }
}
