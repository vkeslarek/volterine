//! The reads a window will need, found before it is made: neighbouring ones are one read, all are told to the system at
//! once, and they are made while the stores are free for others.

use std::fs::File;
use std::path::PathBuf;
use std::sync::Arc;
use std::sync::atomic::Ordering;

use crate::host::positioned_read::PositionedRead;
use crate::refusal::Refusal;
use crate::results::store::Counts;

/// Numbers between two ranges under which they are one read: 2 kB, less than the system reads at once anyway, so that
/// joining them reads nothing more of the disk. Ranges farther apart are still fetched together, being told at once.
const GAP: usize = 1 << 8;

/// The most numbers one read asks for: 4 MB.
const MOST: usize = 1 << 19;

/// Which file of a result.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Which {
    /// The scale of the rows.
    Scale,
    /// Every sixteenth value of the scale.
    Index,
    /// The samples of a column.
    Values(usize),
    /// A level of the pyramid of a column.
    Level(usize, usize),
}

/// One read to make, from a file that stays open without its store.
pub(crate) struct Run {
    /// The file it is of.
    pub(crate) which: Which,
    /// The file.
    pub(crate) file: Arc<File>,
    /// Its path, for faults.
    pub(crate) path: PathBuf,
    /// The first number.
    pub(crate) first: usize,
    /// The one after the last.
    pub(crate) end: usize,
}

/// The numbers of a run, read.
pub(crate) struct Chunk {
    /// The file they are of.
    pub(crate) which: Which,
    /// The first number.
    pub(crate) first: usize,
    /// The numbers.
    pub(crate) numbers: Vec<f64>,
}

impl Run {
    /// `ranges`, each a first number and the one after the last, as the fewest runs.
    pub(crate) fn joined(mut ranges: Vec<[usize; 2]>) -> Vec<[usize; 2]> {
        ranges.sort_unstable();
        let mut runs: Vec<[usize; 2]> = Vec::new();
        for [first, end] in ranges {
            match runs.last_mut() {
                Some(run) if first <= run[1] + GAP && end.max(run[1]) - run[0] <= MOST => run[1] = end.max(run[1]),
                _ => runs.push([first, end]),
            }
        }
        runs
    }

    /// Tells the system of every run, so that it fetches them together, and reads them in turn.
    pub(crate) fn read_all(runs: &[Run], counts: &Counts) -> Result<Vec<Chunk>, Refusal> {
        runs.iter().for_each(Run::tell);
        runs.iter().map(|run| run.read(counts)).collect()
    }

    /// Tells the system of it. Only a hint: where it is not taken the run is read as it would have been.
    #[cfg(target_os = "linux")]
    fn tell(&self) {
        let length = std::num::NonZeroU64::new((self.end - self.first) as u64 * 8);
        let _unheeded = rustix::fs::fadvise(&self.file, self.first as u64 * 8, length, rustix::fs::Advice::WillNeed);
    }

    /// Other systems lack the call: the run is read without it.
    #[cfg(not(target_os = "linux"))]
    fn tell(&self) {}

    /// Reads it.
    fn read(&self, counts: &Counts) -> Result<Chunk, Refusal> {
        let mut bytes = vec![0; (self.end - self.first) * 8];
        self.file
            .read_exact_from(&mut bytes, self.first as u64 * 8)
            .map_err(|error| Refusal::file(&self.path, &error))?;
        let (chunks, _) = bytes.as_chunks::<8>();
        counts.numbers.fetch_add(chunks.len() as u64, Ordering::Relaxed);
        counts.reads.fetch_add(1, Ordering::Relaxed);
        Ok(Chunk {
            which: self.which,
            first: self.first,
            numbers: chunks.iter().map(|chunk| f64::from_le_bytes(*chunk)).collect(),
        })
    }
}
