//! A result on disk: the columns a run writes as it goes, and what reads them.
//!
//! A project keeps the last result of each analysis in `target/results/<analysis>/`: [`manifest::Manifest`] as
//! `result.json` names the signals, [`column_writer::ColumnWriter`] writes one file of 64-bit numbers for each column, and
//! [`store::ResultStore`] answers what of them a plot sees. An operating point has [`operating::OperatingFile`] too.

pub mod column_writer;
pub mod device_plan;
pub mod manifest;
pub mod operating;
mod pyramid;
pub mod reader;
pub mod recording;
pub mod store;

use std::path::{Path, PathBuf};

/// The folder of the results of a project.
pub struct ResultFolder;

impl ResultFolder {
    /// The folder of all results of the project at `project`.
    pub fn root(project: &Path) -> PathBuf {
        project.join("target").join("results")
    }

    /// The folder of the result of `analysis` of the project at `project`.
    pub fn of(project: &Path, analysis: &str) -> PathBuf {
        ResultFolder::root(project).join(analysis)
    }

    /// The path of the manifest in `folder`.
    pub fn manifest(folder: &Path) -> PathBuf {
        folder.join("result.json")
    }

    /// The path of what an operating point gives of the parts, in `folder`.
    pub fn operating(folder: &Path) -> PathBuf {
        folder.join("operating.json")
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

    /// The path of the pyramid of the column `number` in `folder`.
    pub fn pyramid(folder: &Path, number: usize) -> PathBuf {
        folder.join(format!("s{number}.pyramid.f64"))
    }
}
