//! Builds the core again when a carried module changes: the macro that takes the folder in does not say so.

/// Names the folder of the carried modules to Cargo.
fn main() {
    println!("cargo::rerun-if-changed=../../catalog/library");
}
