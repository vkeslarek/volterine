//! What a person does with the results a project keeps: closes them, brings them back, names them, and asks whether a
//! run would make one that is already there.

use crate::results::manifest::SignalEntry;
use crate::results::recording::{PlannedSignal, Recording};
use std::path::{Path, PathBuf};

use crate::piperine::RunOrder;
use crate::refusal::Refusal;
use crate::results::ResultFolder;
use crate::results::manifest::{Manifest, ResultState};
use crate::results::store::ResultStore;

/// The folder, among the results, that holds those just closed, until they are let go.
const CLOSED: &str = "closed";

/// The results a project keeps.
pub struct KeptResults<'project> {
    /// The project.
    project: &'project Path,
}

impl<'project> KeptResults<'project> {
    /// Those of the project at `project`.
    pub fn of(project: &'project Path) -> KeptResults<'project> {
        KeptResults { project }
    }

    /// The folder and the manifest of the result of `analysis` that the run `run` made.
    fn find(&self, analysis: &str, run: &str) -> Option<(PathBuf, Manifest)> {
        ResultFolder::numbers(self.project, analysis)
            .into_iter()
            .find_map(|number| {
                let base = ResultFolder::numbered(self.project, analysis, number);
                let manifest = Manifest::read(&ResultFolder::within(base.clone())).ok()??;
                (manifest.run == run).then_some((base, manifest))
            })
    }

    /// Every result folder, with the name of each.
    fn folders(root: &Path) -> impl Iterator<Item = (PathBuf, std::ffi::OsString)> {
        let entries = std::fs::read_dir(root).into_iter().flatten().flatten();
        entries
            .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_dir()))
            .map(|entry| (entry.path(), entry.file_name()))
    }

    /// The run of the result in `folder`; of one that cannot be read, the name of the folder, so that it can be closed.
    pub(crate) fn run_of(folder: &Path) -> String {
        let manifest = Manifest::read(&ResultFolder::within(folder.to_path_buf()));
        manifest.ok().flatten().map_or_else(
            || folder.file_name().unwrap_or_default().to_string_lossy().into_owned(),
            |manifest| manifest.run,
        )
    }

    /// Sets aside the results of the runs `runs`, after letting go of those set aside before.
    pub fn close(&self, runs: &[String]) -> Result<(), Refusal> {
        self.let_go()?;
        let root = ResultFolder::root(self.project);
        let closed = root.join(CLOSED);
        std::fs::create_dir_all(&closed).map_err(|error| Refusal::file(&closed, &error))?;
        for (folder, name) in KeptResults::folders(&root) {
            if name != CLOSED && name != ResultFolder::LIVE && runs.contains(&KeptResults::run_of(&folder)) {
                ResultFolder::count(&root, &name.to_string_lossy()).map_err(|error| Refusal::file(&root, &error))?;
                std::fs::rename(&folder, closed.join(name)).map_err(|error| Refusal::file(&folder, &error))?;
            }
        }
        Ok(())
    }

    /// Brings back the results set aside last.
    pub fn restore(&self) -> Result<(), Refusal> {
        let root = ResultFolder::root(self.project);
        for (folder, name) in KeptResults::folders(&root.join(CLOSED)) {
            std::fs::rename(&folder, root.join(name)).map_err(|error| Refusal::file(&folder, &error))?;
        }
        Ok(())
    }

    /// Removes the files of the results set aside.
    pub fn let_go(&self) -> Result<(), Refusal> {
        let closed = ResultFolder::root(self.project).join(CLOSED);
        match std::fs::remove_dir_all(&closed) {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(Refusal::file(&closed, &error)),
            _ => Ok(()),
        }
    }

    /// Names the result of `analysis` that the run `run` made; no name takes away the one it has.
    pub fn rename(&self, analysis: &str, run: &str, name: &str) -> Result<(), Refusal> {
        let (base, mut manifest) = self
            .find(analysis, run)
            .ok_or_else(|| Refusal::new("the result is gone"))?;
        let name = name.trim();
        manifest.name = (!name.is_empty()).then(|| name.to_string());
        manifest.write(&ResultFolder::within(base))
    }

    /// The run of a result that already is what `order` with `recording` would make: one that ended whole, of the same
    /// circuit, settings and smallest detail, which holds every curve the run would record, so that a probe laid or
    /// moved since makes a run; the newest such.
    pub fn same(&self, order: &RunOrder, recording: &Recording) -> Option<String> {
        let analysis = order.analysis.as_str();
        let numbers = ResultFolder::numbers(self.project, analysis);
        numbers.into_iter().rev().find_map(|number| {
            let folder = ResultFolder::within(ResultFolder::numbered(self.project, analysis, number));
            let manifest = Manifest::read(&folder).ok()??;
            let whole = manifest.state == ResultState::Done && !manifest.superseded;
            let same = manifest.circuit == recording.circuit
                && manifest.order.same_settings(order)
                && manifest.order.fast_step == order.fast_step
                && KeptResults::holds(&manifest, &recording.signals);
            // One whose files are gone or damaged shows nothing: it stands for no run.
            let opens = whole && same && ResultStore::open(&folder, manifest.clone()).is_ok();
            opens.then_some(manifest.run)
        })
    }

    /// Whether the result of `manifest` has each of `signals`: of the same kind, on the same terminals, of the same probe.
    fn holds(manifest: &Manifest, signals: &[PlannedSignal]) -> bool {
        let read = manifest.readings.iter().map(|reading| &reading.signal);
        let held: Vec<&SignalEntry> = manifest.signals.iter().chain(read).collect();
        signals.iter().all(|asked| {
            held.iter()
                .any(|each| each.kind == asked.kind && each.terminals == asked.terminals && each.probe == asked.probe)
        })
    }

    /// The bytes of the files under `folder`.
    pub fn bytes(folder: &Path) -> u64 {
        let entries = std::fs::read_dir(folder).into_iter().flatten().flatten();
        entries
            .map(|entry| match entry.file_type() {
                Ok(kind) if kind.is_dir() => KeptResults::bytes(&entry.path()),
                _ => entry.metadata().map_or(0, |found| found.len()),
            })
            .sum()
    }
}
