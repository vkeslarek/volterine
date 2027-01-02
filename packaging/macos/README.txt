Volterine for macOS

Before the first run: Apple's Command Line Tools must be installed, to build your circuits. Open Terminal and run

    xcode-select --install

It is a free download from Apple, needs no account, and is needed once.

Volterine is not signed with an Apple account, so macOS refuses to open it until you say so. After unpacking, put
`Volterine.app` where you want it (Applications, say), open Terminal and run, with the place you chose:

    xattr -dr com.apple.quarantine /Applications/Volterine.app

Then open it as any application. This takes away the mark that macOS puts on downloads, for this application and the
compiler inside it; do it only if you trust where you downloaded it from (check the sum on the releases page).
This package was built and tested on GitHub's Mac machines; nobody has yet tried it by hand on a Mac.

To remove it, delete `Volterine.app`. Settings names what is left: the folders of the settings, the cache and the crash
reports.
