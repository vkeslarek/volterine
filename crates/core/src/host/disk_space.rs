//! The room left on a disk.

use std::path::Path;

/// The room of the disk a folder is on.
pub struct DiskSpace;

impl DiskSpace {
    /// The bytes this user may still write on the disk of `folder`.
    pub fn free(folder: &Path) -> std::io::Result<u64> {
        fs4::available_space(folder)
    }
}
