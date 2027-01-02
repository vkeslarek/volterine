//! What makes a folder an application of macOS: its property list and its icon. It is not signed with an Apple account.

use std::path::Path;

/// The parts of `Contents` that name the application.
pub struct Bundle;

impl Bundle {
    /// The type of a 512 by 512 picture in an icon file, which is a PNG as it is.
    const LARGE_ICON: &'static [u8; 4] = b"ic09";

    /// Writes `Info.plist` and `Resources/volterine.icns` into `contents`, of the version `version`, with the 512 by 512
    /// PNG `icon`.
    pub fn write(contents: &Path, version: &str, icon: &Path) -> Result<(), String> {
        let resources = contents.join("Resources");
        let failed = |path: &Path, error: std::io::Error| format!("`{}`: {error}", path.display());
        std::fs::create_dir_all(&resources).map_err(|error| failed(&resources, error))?;
        let picture = std::fs::read(icon).map_err(|error| failed(icon, error))?;
        let path = resources.join("volterine.icns");
        std::fs::write(&path, Bundle::icon_file(&picture)?).map_err(|error| failed(&path, error))?;
        let path = contents.join("Info.plist");
        std::fs::write(&path, Bundle::property_list(version)).map_err(|error| failed(&path, error))
    }

    /// An icon file that holds `picture`: the file's name and length, then the picture's type and length.
    fn icon_file(picture: &[u8]) -> Result<Vec<u8>, String> {
        let entry = u32::try_from(picture.len() + 8).map_err(|error| error.to_string())?;
        let mut file = b"icns".to_vec();
        file.extend((entry + 8).to_be_bytes());
        file.extend(Bundle::LARGE_ICON);
        file.extend(entry.to_be_bytes());
        file.extend(picture);
        Ok(file)
    }

    /// The property list of the application.
    fn property_list(version: &str) -> String {
        let entries = [
            ("CFBundleName", "Volterine"),
            ("CFBundleIdentifier", "dev.volterine.editor"),
            ("CFBundleExecutable", "volterine"),
            ("CFBundleIconFile", "volterine"),
            ("CFBundlePackageType", "APPL"),
            ("CFBundleVersion", version),
            ("CFBundleShortVersionString", version),
            ("LSMinimumSystemVersion", "11.0"),
        ];
        let mut list = String::from(
            "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n\
             <!DOCTYPE plist PUBLIC \"-//Apple//DTD PLIST 1.0//EN\" \"http://www.apple.com/DTDs/PropertyList-1.0.dtd\">\n\
             <plist version=\"1.0\">\n<dict>\n",
        );
        for (key, value) in entries {
            list.push_str(&format!("<key>{key}</key>\n<string>{value}</string>\n"));
        }
        list.push_str("<key>NSHighResolutionCapable</key>\n<true/>\n</dict>\n</plist>\n");
        list
    }
}
