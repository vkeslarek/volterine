//! Writes what Tauri needs from `tauri.conf.json`, and rebuilds when the front end changes.

fn main() {
    println!("cargo::rerun-if-changed=../../ui/dist");
    tauri_build::build();
}
