//! The least and the greatest of every block of samples of a column, and of every block of blocks: what lets a view of any
//! width be drawn by reading about as much as it shows.

use std::fs::File;
use std::io::{BufReader, BufWriter, Read, Write};
use std::path::Path;

use crate::results::ResultFolder;

/// Samples in a block of the finest level, and blocks of a level in one of the next.
pub(crate) const BLOCK: usize = 16;

/// The levels of a pyramid: the coarsest has one extent for every 1 048 576 samples.
pub(crate) const LEVELS: usize = 5;

/// The levels of the pyramid of one column as they are written.
pub(crate) struct Pyramid {
    /// The file of each level, the finest first.
    files: Vec<BufWriter<File>>,
    /// The block of each level being filled.
    blocks: [Extent; LEVELS],
}

impl Pyramid {
    /// The samples of a block of the level `level`.
    pub(crate) fn samples_of(level: usize) -> usize {
        (0..level).fold(BLOCK, |samples, _| samples.saturating_mul(BLOCK))
    }

    /// An empty pyramid of the column `number` in `folder`.
    pub(crate) fn create(folder: &Path, number: usize) -> std::io::Result<Pyramid> {
        let files = (0..LEVELS)
            .map(|level| File::create(ResultFolder::pyramid(folder, number, level)).map(BufWriter::new))
            .collect::<std::io::Result<_>>()?;
        Ok(Pyramid {
            files,
            blocks: [Extent::EMPTY; LEVELS],
        })
    }

    /// Takes the `count`-th sample and writes each block that it fills.
    pub(crate) fn push(&mut self, value: f64, count: usize) -> std::io::Result<()> {
        self.blocks[0].take(value);
        for level in 0..LEVELS {
            if !count.is_multiple_of(Pyramid::samples_of(level)) {
                break;
            }
            let full = std::mem::replace(&mut self.blocks[level], Extent::EMPTY);
            full.write(&mut self.files[level])?;
            if let Some(coarser) = self.blocks.get_mut(level + 1) {
                coarser.join(full);
            }
        }
        Ok(())
    }

    /// Writes out what is buffered.
    pub(crate) fn flush(&mut self) -> std::io::Result<()> {
        self.files.iter_mut().try_for_each(Write::flush)
    }

    /// Makes the coarser levels of the column `number` in `folder` from its finest one, as a result saved without them
    /// or cut to fewer rows needs; each is written whole and then put in its place.
    pub(crate) fn coarsen(folder: &Path, number: usize) -> std::io::Result<()> {
        for level in 1..LEVELS {
            let finer = File::open(ResultFolder::pyramid(folder, number, level - 1))?;
            let mut blocks = finer.metadata()?.len() / 16;
            let mut finer = BufReader::new(finer);
            let target = ResultFolder::pyramid(folder, number, level);
            let part = target.with_extension("part");
            let mut coarser = BufWriter::new(File::create(&part)?);
            while blocks >= BLOCK as u64 {
                let mut block = Extent::EMPTY;
                for _ in 0..BLOCK {
                    block.join(Extent::read(&mut finer)?);
                }
                block.write(&mut coarser)?;
                blocks -= BLOCK as u64;
            }
            coarser.flush()?;
            std::fs::rename(part, target)?;
        }
        Ok(())
    }
}

/// What is read of a sample on disk.
pub(crate) struct Sample;

impl Sample {
    /// The largest size of a number that an axis can still hold with room around it.
    const LARGEST: f64 = 1e300;

    /// `value` as an axis or a text may have it: a number without end is none, and one below the smallest normal number
    /// is zero.
    pub(crate) fn plain(value: f64) -> f64 {
        if value.abs() > Sample::LARGEST {
            f64::NAN
        } else {
            Sample::told(value)
        }
    }

    /// `value` as a table tells it: a number without end stays one, apart from no number at all.
    pub(crate) fn told(value: f64) -> f64 {
        if value.is_subnormal() { 0.0 } else { value }
    }
}

/// The least and the greatest of some samples; `least` above `greatest` means none was a number.
#[derive(Debug, Clone, Copy, PartialEq)]
pub(crate) struct Extent {
    /// The least.
    pub(crate) least: f64,
    /// The greatest.
    pub(crate) greatest: f64,
}

impl Extent {
    /// The extent of no sample.
    pub(crate) const EMPTY: Extent = Extent {
        least: f64::INFINITY,
        greatest: f64::NEG_INFINITY,
    };

    /// Writes it as a level holds it.
    fn write(self, file: &mut impl Write) -> std::io::Result<()> {
        file.write_all(&self.least.to_le_bytes())?;
        file.write_all(&self.greatest.to_le_bytes())
    }

    /// Reads one as a level holds it.
    fn read(file: &mut impl Read) -> std::io::Result<Extent> {
        let (mut least, mut greatest) = ([0; 8], [0; 8]);
        file.read_exact(&mut least)?;
        file.read_exact(&mut greatest)?;
        Ok(Extent {
            least: f64::from_le_bytes(least),
            greatest: f64::from_le_bytes(greatest),
        })
    }

    /// Whether every number of the extent is one an axis can have; a stored one may not be.
    pub(crate) fn is_plain(self) -> bool {
        let held = |value: f64| Sample::plain(value).is_finite();
        self == Extent::EMPTY || (held(self.least) && held(self.greatest))
    }

    /// Takes a sample; one that is not a number is left out.
    pub(crate) fn take(&mut self, value: f64) {
        let value = Sample::plain(value);
        self.least = self.least.min(value);
        self.greatest = self.greatest.max(value);
    }

    /// Takes all samples of `values`.
    pub(crate) fn take_all(&mut self, values: &[f64]) {
        for value in values {
            self.take(*value);
        }
    }

    /// Takes another extent.
    pub(crate) fn join(&mut self, other: Extent) {
        self.least = self.least.min(other.least);
        self.greatest = self.greatest.max(other.greatest);
    }

    /// Whether no sample was a number.
    pub(crate) fn is_empty(self) -> bool {
        self.least > self.greatest
    }
}
