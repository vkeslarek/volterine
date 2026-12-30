//! How many files the system lets this process hold open.

/// The files this process may hold open.
pub struct OpenFiles;

impl OpenFiles {
    /// Asks for as many as the system lets the process have, up to `most`: a desktop starts its programs with 1024.
    #[cfg(unix)]
    pub fn allow(most: u64) {
        use rustix::process::{Resource, Rlimit, getrlimit, setrlimit};
        let limit = getrlimit(Resource::Nofile);
        let wanted = limit.maximum.map_or(most, |maximum| maximum.min(most));
        if limit.current.is_some_and(|current| current < wanted) {
            // Where it is refused, the limit there is stands.
            let _refused = setrlimit(
                Resource::Nofile,
                Rlimit {
                    current: Some(wanted),
                    ..limit
                },
            );
        }
    }

    /// Windows has no such limit that a process of this kind comes near (it is in the millions), so nothing is asked.
    #[cfg(windows)]
    pub fn allow(_most: u64) {}
}
