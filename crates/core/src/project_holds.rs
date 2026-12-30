//! Which projects this window has open, told to the other windows by a lock on the folder of each: the system lets go of
//! it when the window ends, whatever ends it, so what no window holds is nobody's.

use std::collections::HashMap;
use std::fs::File;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};

use rustix::fs::{FlockOperation, flock};

/// The projects a window holds.
#[derive(Debug, Default)]
pub struct ProjectHolds {
    /// The open folder of each, which carries its lock.
    folders: Mutex<HashMap<PathBuf, File>>,
}

impl ProjectHolds {
    /// Holds the project at `directory` from now, as other windows may too; `alone` is answered when no other did, and
    /// none begins to before it ends. A folder that takes no lock is told as held by another.
    pub fn take<Answer>(&self, directory: &Path, alone: impl FnOnce() -> Answer) -> Option<Answer> {
        let mut folders = self.folders();
        let folder = folders.remove(directory).or_else(|| File::open(directory).ok())?;
        let answer = ProjectHolds::is_alone(&folder).then(alone);
        // One that is refused leaves the project without a hold, as a folder that takes no lock is.
        let _held = flock(&folder, FlockOperation::LockShared);
        folders.insert(directory.to_path_buf(), folder);
        answer
    }

    /// Lets go of the project at `directory`; `alone` is answered first when no other window holds it.
    pub fn leave<Answer>(&self, directory: &Path, alone: impl FnOnce() -> Answer) -> Option<Answer> {
        let folder = self
            .folders()
            .remove(directory)
            .or_else(|| File::open(directory).ok())?;
        ProjectHolds::is_alone(&folder).then(alone)
    }

    /// Whether `folder` is held by nobody else; it is then held alone.
    pub fn is_alone(folder: &File) -> bool {
        flock(folder, FlockOperation::NonBlockingLockExclusive).is_ok()
    }

    /// The folders held.
    fn folders(&self) -> MutexGuard<'_, HashMap<PathBuf, File>> {
        self.folders.lock().unwrap_or_else(PoisonError::into_inner)
    }
}
