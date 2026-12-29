//! Columns of a result read row by row from their start, a piece of each file at a time, so that the memory it takes
//! does not grow with the rows.

use std::fs::File;
use std::io::Read;
use std::ops::ControlFlow;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};

use crate::refusal::Refusal;

/// The rows read at a time.
const CHUNK: usize = 8192;

/// The columns of one reading.
pub(crate) struct Rows;

impl Rows {
    /// Gives `seen` each of the `rows` rows of `files`, a number of each file, until it breaks. The numbers read are
    /// added to `counted`.
    pub(crate) fn each(
        files: &[PathBuf],
        rows: usize,
        counted: &AtomicU64,
        mut seen: impl FnMut(&[f64]) -> ControlFlow<()>,
    ) -> Result<(), Refusal> {
        let damaged = || Refusal::new("the result is damaged: run again.");
        let mut open = Vec::with_capacity(files.len());
        for path in files {
            let file = File::open(path).map_err(|error| Refusal::file(path, &error))?;
            let length = file.metadata().map_err(|error| Refusal::file(path, &error))?.len();
            if length != 8 * rows as u64 {
                return Err(damaged());
            }
            open.push(file);
        }
        let mut buffers = vec![vec![0_u8; 8 * CHUNK]; open.len()];
        let mut row = vec![0.0; open.len()];
        let mut left = rows;
        while left > 0 {
            let count = left.min(CHUNK);
            for (file, buffer) in open.iter_mut().zip(&mut buffers) {
                file.read_exact(&mut buffer[..8 * count]).map_err(|_| damaged())?;
            }
            counted.fetch_add((count * open.len()) as u64, Ordering::Relaxed);
            for place in 0..count {
                for (value, buffer) in row.iter_mut().zip(&buffers) {
                    let mut bytes = [0; 8];
                    bytes.copy_from_slice(&buffer[8 * place..8 * place + 8]);
                    *value = f64::from_le_bytes(bytes);
                }
                if seen(&row).is_break() {
                    return Ok(());
                }
            }
            left -= count;
        }
        Ok(())
    }
}
