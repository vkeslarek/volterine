//! Reading a file at a place, without moving a cursor that readers would share.

use std::fs::File;

/// Reads of a file at a place.
pub trait PositionedRead {
    /// Fills `bytes` from the file, from the byte `at`; an end of the file before they are full is a fault.
    fn read_exact_from(&self, bytes: &mut [u8], at: u64) -> std::io::Result<()>;
}

#[cfg(unix)]
impl PositionedRead for File {
    fn read_exact_from(&self, bytes: &mut [u8], at: u64) -> std::io::Result<()> {
        std::os::unix::fs::FileExt::read_exact_at(self, bytes, at)
    }
}

/// Windows reads at a place in one call that may give less than asked, and moves the file's own cursor, which nothing
/// here reads from.
#[cfg(windows)]
impl PositionedRead for File {
    fn read_exact_from(&self, mut bytes: &mut [u8], mut at: u64) -> std::io::Result<()> {
        while !bytes.is_empty() {
            match std::os::windows::fs::FileExt::seek_read(self, bytes, at) {
                Ok(0) => return Err(std::io::ErrorKind::UnexpectedEof.into()),
                Ok(read) => {
                    bytes = &mut bytes[read..];
                    at += read as u64;
                }
                Err(error) if error.kind() == std::io::ErrorKind::Interrupted => {}
                Err(error) => return Err(error),
            }
        }
        Ok(())
    }
}
