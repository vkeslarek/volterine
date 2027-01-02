//! What this program asks of the operating system that the standard library does not give alike everywhere: each need is
//! owned by one type, with its Unix and its Windows side, and no caller asks which system it is on.

pub mod disk_space;
pub mod folder_lock;
pub mod linking;
pub mod open_files;
pub mod positioned_read;
pub mod process_tree;
