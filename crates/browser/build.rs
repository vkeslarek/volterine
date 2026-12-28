//! Rebuilds the server when the built front end changes: its files are embedded.

fn main() {
    println!("cargo::rerun-if-changed=../../ui/dist");
}
