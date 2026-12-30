//! The starter on made-up systems: what it says, and the command of each distribution.

#![cfg(test)]

use volterine_starter::system::System;

#[test]
fn each_system_is_told_what_it_lacks_and_how_to_get_it() {
    let whole = "\tlibwebkit2gtk-4.1.so.0 (libc6,x86-64) => /usr/lib/libwebkit2gtk-4.1.so.0\n";
    let system = |libraries: &str, c_library: &str, release: &str| System {
        libraries: Some(libraries.to_string()),
        c_library: Some(c_library.to_string()),
        release: release.to_string(),
    };
    let said = |libraries, c_library, release| system(libraries, c_library, release).lacking().unwrap_or_default();
    assert_eq!(system(whole, "glibc 2.36\n", "ID=debian").lacking(), None);
    assert_eq!(System::default().lacking(), None);
    for (release, command) in [
        (
            "ID=linuxmint\nID_LIKE=\"ubuntu debian\"",
            "sudo apt install libwebkit2gtk-4.1-0",
        ),
        ("ID=fedora", "sudo dnf install webkit2gtk4.1"),
        (
            "ID=opensuse-leap\nID_LIKE=\"suse opensuse\"",
            "sudo zypper install libwebkit2gtk-4_1-0",
        ),
        ("ID=arch", "sudo pacman -S webkit2gtk-4.1"),
        ("ID=nixos", "holds `libwebkit2gtk-4.1.so.0`"),
    ] {
        let message = said("\tlibc.so.6", "glibc 2.36", release);
        assert!(
            message.contains("needs WebKitGTK 4.1") && message.contains(command),
            "{message}"
        );
    }
    let old = said(whole, "glibc 2.31", "ID=debian");
    assert!(old.contains("2.35 or newer and this system has 2.31"), "{old}");
}
