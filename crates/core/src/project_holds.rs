//! Which projects this window has open, told to the other windows by a lock on the folder of each: the system lets go of
//! it when the window ends, whatever ends it, so what no window holds is nobody's.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};

use crate::host::folder_lock::FolderLock;

/// The projects a window holds.
#[derive(Debug, Default)]
pub struct ProjectHolds {
    /// The open folder of each, which carries its lock.
    folders: Mutex<HashMap<PathBuf, FolderLock>>,
}

impl ProjectHolds {
    /// Holds the project at `directory` from now, as other windows may too; `alone` is answered when no other did, and
    /// none begins to before it ends. A folder that takes no lock is told as held by another.
    pub fn take<Answer>(&self, directory: &Path, alone: impl FnOnce() -> Answer) -> Option<Answer> {
        let mut folders = self.folders();
        let folder = folders.remove(directory).or_else(|| FolderLock::of(directory).ok())?;
        let answer = folder.is_alone().then(alone);
        // One that is refused leaves the project without a hold, as a folder that takes no lock is.
        let _held = folder.share();
        folders.insert(directory.to_path_buf(), folder);
        answer
    }

    /// Lets go of the project at `directory`; `alone` is answered first when no other window holds it.
    pub fn leave<Answer>(&self, directory: &Path, alone: impl FnOnce() -> Answer) -> Option<Answer> {
        let folder = self
            .folders()
            .remove(directory)
            .or_else(|| FolderLock::of(directory).ok())?;
        folder.is_alone().then(alone)
    }

    /// The folders held.
    fn folders(&self) -> MutexGuard<'_, HashMap<PathBuf, FolderLock>> {
        self.folders.lock().unwrap_or_else(PoisonError::into_inner)
    }
}
