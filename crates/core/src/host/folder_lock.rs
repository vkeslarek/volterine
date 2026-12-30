//! A lock that stands for a folder, shared by those who use it and taken alone by one who changes it. The system lets go
//! of it when the process ends, whatever ends it.

use std::fs::File;
use std::path::Path;

/// The open file that carries the lock of one folder.
#[derive(Debug)]
pub struct FolderLock(File);

impl FolderLock {
    /// The lock of `folder`, not yet held. Unix locks the folder itself.
    #[cfg(unix)]
    pub fn of(folder: &Path) -> std::io::Result<FolderLock> {
        File::open(folder).map(FolderLock)
    }

    /// The lock of `folder`, not yet held. Windows opens no folder as a file, so a file in it carries the lock; it stays
    /// there, empty.
    #[cfg(windows)]
    pub fn of(folder: &Path) -> std::io::Result<FolderLock> {
        let options = File::options().create(true).truncate(false).write(true).clone();
        options.open(folder.join(".volterine-lock")).map(FolderLock)
    }

    /// Takes it alone when nobody else holds it, and says whether it did; one that did not is left holding nothing.
    pub fn is_alone(&self) -> bool {
        // Windows refuses a lock to the very file that holds one already.
        let _released = self.0.unlock();
        self.0.try_lock().is_ok()
    }

    /// Holds it as others may too, once nobody holds it alone.
    pub fn share(&self) -> std::io::Result<()> {
        let _released = self.0.unlock();
        self.0.lock_shared()
    }
}
