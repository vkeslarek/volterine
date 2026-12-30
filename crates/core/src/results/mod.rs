//! A result on disk: the columns a run writes as it goes, and what reads them.
//!
//! A project keeps the last result of each analysis in `target/results/<analysis>/`: [`manifest::Manifest`] as
//! `result.json` names the signals, [`column_writer::ColumnWriter`] writes one file of 64-bit numbers for each column, and
//! [`store::ResultStore`] answers what of them a plot sees. An operating point has [`operating::OperatingFile`] too, the circuit it ran and,
//! once someone looked, [`operating::ValuesFile`].

pub mod column_writer;
pub mod derived;
pub mod device_plan;
pub mod edge;
pub mod export;
pub(crate) mod gathering;
mod level_changes;
pub mod manifest;
pub mod operating;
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

    /// The folder of the result of `analysis` of the project at `project`, which holds the whole of it.
    pub fn base(project: &Path, analysis: &str) -> PathBuf {
        ResultFolder::root(project).join(analysis)
    }

    /// The folder that holds the files of that result now: the base, or the folder in it that a run that drops its
    /// oldest rows was last written over into.
    pub fn of(project: &Path, analysis: &str) -> PathBuf {
        let base = ResultFolder::base(project, analysis);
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
