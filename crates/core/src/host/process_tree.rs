//! A child process and everything it starts, ended as one: a stopped run takes its compiler and its linker with it, and
//! so does one whose application dies.

use std::process::{Child, Command};

#[cfg(unix)]
/// The child's own process group, which everything it starts is born into.
#[derive(Debug)]
pub struct ProcessTree {
    /// The child's process id, the number of its group.
    id: u32,
}

#[cfg(unix)]
impl ProcessTree {
    /// Starts `command` as the head of a tree of its own.
    pub fn spawn(command: &mut Command) -> std::io::Result<(Child, ProcessTree)> {
        std::os::unix::process::CommandExt::process_group(command, 0);
        let child = command.spawn()?;
        let id = child.id();
        Ok((child, ProcessTree { id }))
    }

    /// The process id of its head.
    pub fn id(&self) -> u32 {
        self.id
    }

    /// Ends every process of the tree.
    pub fn kill(&self) {
        let group = i32::try_from(self.id).ok().and_then(rustix::process::Pid::from_raw);
        if let Some(group) = group {
            let _killed = rustix::process::kill_process_group(group, rustix::process::Signal::KILL);
        }
    }

    /// Said by the head itself once whoever started it is gone: ends what it started, and itself. A process that heads no
    /// tree is left to end by itself.
    pub fn end_own() {
        let group = rustix::process::getpgrp();
        if group == rustix::process::getpid() {
            let _killed = rustix::process::kill_process_group(group, rustix::process::Signal::KILL);
        }
    }
}

#[cfg(windows)]
/// A job object, which everything the child starts belongs to, and which the system ends when its last handle closes:
/// this value's, also when this process dies.
pub struct ProcessTree {
    /// The child's process id.
    id: u32,
    /// The job; none once it was ended.
    job: std::sync::Mutex<Option<win32job::Job>>,
}

#[cfg(windows)]
impl ProcessTree {
    /// Windows' `CREATE_NO_WINDOW`: a program with no console would otherwise open one for its child.
    const NO_WINDOW: u32 = 0x0800_0000;

    /// Starts `command` as the head of a tree of its own. The child joins the job just after it starts: one that starts
    /// processes before it is told anything on its input could leave one outside, and the worker waits to be told.
    pub fn spawn(command: &mut Command) -> std::io::Result<(Child, ProcessTree)> {
        let mut limits = win32job::ExtendedLimitInfo::new();
        limits.limit_kill_on_job_close();
        let job = win32job::Job::create_with_limit_info(&limits).map_err(std::io::Error::other)?;
        std::os::windows::process::CommandExt::creation_flags(command, ProcessTree::NO_WINDOW);
        let mut child = command.spawn()?;
        let handle = std::os::windows::io::AsRawHandle::as_raw_handle(&child);
        if let Err(error) = job.assign_process(handle as isize) {
            // A run that could not be stopped whole does not go on.
            let _killed = child.kill();
            let _waited = child.wait();
            return Err(std::io::Error::other(error));
        }
        let tree = ProcessTree {
            id: child.id(),
            job: std::sync::Mutex::new(Some(job)),
        };
        Ok((child, tree))
    }

    /// The process id of its head.
    pub fn id(&self) -> u32 {
        self.id
    }

    /// Ends every process of the tree.
    pub fn kill(&self) {
        let job = self
            .job
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .take();
        drop(job);
    }

    /// Nothing to do for the head itself: the job is ended by the system when whoever started it is gone.
    pub fn end_own() {}
}
