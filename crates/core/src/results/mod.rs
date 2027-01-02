//! A result on disk: the columns a run writes as it goes, and what reads them.
//!
//! A project keeps each result of an analysis in `target/results/<analysis>-<number>/`: [`manifest::Manifest`] as
//! `result.json` names the signals, [`column_writer::ColumnWriter`] writes one file of 64-bit numbers for each column, and
//! [`store::ResultStore`] answers what of them a plot sees. An operating point has [`operating::OperatingFile`] too, the circuit it ran and,
//! once someone looked, [`operating::ValuesFile`].

pub mod column_writer;
pub mod derived;
pub mod device_plan;
pub mod edge;
pub mod export;
pub(crate) mod framing;
pub(crate) mod gathering;
pub mod kept;
mod level_changes;
pub mod manifest;
pub mod operating;
pub mod peaks;
mod pyramid;
pub mod reader;
pub mod recording;
mod rows;
pub mod scope;
mod short_levels;
mod spread;
mod state_notes;
pub mod statistics;
pub mod store;
pub mod table;

use std::path::{Path, PathBuf};

use crate::piperine::RunOrder;
use crate::results::manifest::{Manifest, ResultState};

/// The folder of the results of a project.
pub struct ResultFolder;

impl ResultFolder {
    /// The folder of a live run, which stands beside the results and is none of them.
    pub const LIVE: &'static str = "live";

    /// The name of the folder that the run `order` writes its result in.
    pub fn name_of(order: &RunOrder) -> &str {
        match order.endless {
            Some(_) => ResultFolder::LIVE,
            None => &order.analysis,
        }
    }

    /// Removes the files of rows that are in `folder` itself.
    pub fn drop_columns(folder: &Path) -> std::io::Result<()> {
        for entry in std::fs::read_dir(folder)? {
            let path = entry?.path();
            if path.extension().is_some_and(|extension| extension == "f64") {
                std::fs::remove_file(path)?;
            }
        }
        Ok(())
    }

    /// The folder of all results of the project at `project`.
    pub fn root(project: &Path) -> PathBuf {
        project.join("target").join("results")
    }

    /// The numbers of the results of `analysis` that the project at `project` holds, the oldest first. A result of a
    /// version that kept one for each analysis, in a folder of its name alone, is number 1.
    pub fn numbers(project: &Path, analysis: &str) -> Vec<u32> {
        let prefix = format!("{analysis}-");
        let entries = std::fs::read_dir(ResultFolder::root(project))
            .into_iter()
            .flatten()
            .flatten();
        let mut numbers: Vec<u32> = entries
            .filter_map(|entry| {
                let name = entry.file_name();
                let name = name.to_str()?;
                if name == analysis {
                    Some(1)
                } else {
                    name.strip_prefix(&prefix)?.parse().ok()
                }
            })
            .collect();
        numbers.sort_unstable();
        numbers.dedup();
        numbers
    }

    /// The folder of the result `number` of `analysis`, which holds the whole of it.
    pub fn numbered(project: &Path, analysis: &str, number: u32) -> PathBuf {
        let old = ResultFolder::root(project).join(analysis);
        if number == 1 && old.is_dir() {
            old
        } else {
            ResultFolder::root(project).join(format!("{analysis}-{number}"))
        }
    }

    /// The folder of the newest result of `analysis` of the project at `project`, or of its live run.
    pub fn base(project: &Path, analysis: &str) -> PathBuf {
        let newest = (analysis != ResultFolder::LIVE).then(|| ResultFolder::numbers(project, analysis).pop());
        match newest.flatten() {
            Some(number) => ResultFolder::numbered(project, analysis, number),
            None => ResultFolder::root(project).join(analysis),
        }
    }

    /// The number and the folder of a result of `analysis` that is about to be made. One that failed before its
    /// first row holds nothing to keep, and the new one takes its place. Else a number is never used twice, also when its result is gone: the last
    /// one given is written beside the results.
    pub fn next(project: &Path, analysis: &str) -> std::io::Result<(u32, PathBuf)> {
        let root = ResultFolder::root(project);
        let given = root.join(format!("{analysis}.last"));
        let last = std::fs::read_to_string(&given)
            .ok()
            .and_then(|text| text.trim().parse().ok());
        let held = ResultFolder::numbers(project, analysis).pop();
        if let Some(newest) = held {
            let base = ResultFolder::numbered(project, analysis, newest);
            let manifest = Manifest::read(&ResultFolder::within(base.clone()));
            let empty = |found: Manifest| found.state == ResultState::Failed && found.rows == 0;
            if manifest.is_ok_and(|found| found.is_some_and(empty)) {
                std::fs::remove_dir_all(&base)?;
                return Ok((newest, base));
            }
        }
        let number = held.max(last).unwrap_or(0) + 1;
        std::fs::create_dir_all(&root)?;
        std::fs::write(given, number.to_string())?;
        Ok((number, root.join(format!("{analysis}-{number}"))))
    }

    /// Remembers, in the folder `root` of results, that number 1 was given to `name`: a version that kept one result for
    /// each analysis, in a folder of its name alone, did not write it.
    pub fn count(root: &Path, name: &str) -> std::io::Result<()> {
        let given = root.join(format!("{name}.last"));
        if name.contains('-') || given.exists() {
            return Ok(());
        }
        std::fs::write(given, "1")
    }

    /// The folder that holds the files of the newest result of `analysis` now, as [`ResultFolder::within`] tells it.
    pub fn of(project: &Path, analysis: &str) -> PathBuf {
        ResultFolder::within(ResultFolder::base(project, analysis))
    }

    /// The folder that holds the files of the result of `base` now: the base, or the folder in it that a run that drops
    /// its oldest rows was last written over into.
    pub fn within(base: PathBuf) -> PathBuf {
        match std::fs::read_to_string(ResultFolder::current(&base)) {
            Ok(number) => base.join(number.trim()),
            Err(_) => base,
        }
    }

    /// The path of the file in the base folder `base` that names the folder the result is in.
    pub fn current(base: &Path) -> PathBuf {
        base.join("current")
    }

    /// The path of the manifest in `folder`.
    pub fn manifest(folder: &Path) -> PathBuf {
        folder.join("result.json")
    }

    /// The path of what an operating point gives of the parts, in `folder`.
    pub fn operating(folder: &Path) -> PathBuf {
        folder.join("operating.json")
    }

    /// The path of the models' values of an operating point, in `folder`.
    pub fn values(folder: &Path) -> PathBuf {
        folder.join("values.json")
    }

    /// The project of the circuit that ran, kept in `folder` so that its values can be asked for later.
    pub fn circuit(folder: &Path) -> PathBuf {
        folder.join("circuit")
    }

    /// The path of the scale of the rows in `folder`.
    pub fn scale(folder: &Path) -> PathBuf {
        folder.join("x.f64")
    }

    /// The path of every sixteenth value of the scale in `folder`.
    pub fn index(folder: &Path) -> PathBuf {
        folder.join("x.index.f64")
    }

    /// The path of the column `number` in `folder`.
    pub fn column(folder: &Path, number: usize) -> PathBuf {
        folder.join(format!("s{number}.f64"))
    }

    /// The path of the empty file that says that every sample of the column `number` in `folder` is a finite number.
    pub fn finite(folder: &Path, number: usize) -> PathBuf {
        folder.join(format!("s{number}.finite"))
    }

    /// The path of what was measured of where the column `number` in `folder` spends the scale.
    pub fn spread(folder: &Path, number: usize, logarithmic: bool) -> PathBuf {
        let across = if logarithmic { "decades" } else { "linear" };
        folder.join(format!("s{number}.spread.{across}.f64"))
    }

    /// The path of the level `level` of the pyramid of the column `number` in `folder`; the finest is level 0.
    pub fn pyramid(folder: &Path, number: usize, level: usize) -> PathBuf {
        if level == 0 {
            folder.join(format!("s{number}.pyramid.f64"))
        } else {
            folder.join(format!("s{number}.pyramid{level}.f64"))
        }
    }
}
