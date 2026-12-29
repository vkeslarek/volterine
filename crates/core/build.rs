//! Builds the core again when a file of the catalog changes: the macro that takes the folder in does not say so.

/// Names the folder of the catalog to Cargo.
fn main() {
    println!("cargo::rerun-if-changed=../../catalog");
}
