//! The loader of the catalog's files: a group is added by files of its own, and a fault names the file at fault.

use volterine_core::catalog_files::CatalogFiles;

/// A catalog of two made-up groups, to which a test adds or changes a file.
struct Made {
    /// Each file as its path and text.
    files: Vec<(&'static str, String)>,
}

impl Made {
    /// Two groups that load without a fault.
    fn sound() -> Made {
        let waveforms = r#""waveforms": {"param": "w", "models": [], "starts": {}, "captions": {}}"#;
        let once = r#""meter": {"model": "A", "params": {}}, "edge_step": "A""#;
        Made { files: Vec::new() }
            .with(
                "groups.json",
                r#"[{"file": "one", "title": "One"}, {"file": "two", "title": "Two"}]"#,
            )
            .with(
                "palette/one.json",
                &format!(
                    r#"{{{waveforms}, {once}, "namespaces": {{"A": "x"}}, "parts": [{}]}}"#,
                    Made::part("a")
                ),
            )
            .with("palette/two.json", &format!(r#"{{"parts": [{}]}}"#, Made::part("b")))
            .with("symbols/one.json", &Made::symbol("round"))
            .with("titles/one.json", &Made::title(r#""A""#))
            .with("symbols/two.json", "{}")
            .with("titles/two.json", "[]")
    }

    /// A part with id `id`.
    fn part(id: &str) -> String {
        format!(r#"{{"id": "{id}", "title": "{id}", "letter": "U", "symbol": "s", "models": ["A"], "ports": []}}"#)
    }

    /// A file of symbols with one called `name`.
    fn symbol(name: &str) -> String {
        format!(r#"{{"{name}": {{"pins": [], "box": [0, 0, 1, 1], "name_at": [0, 0], "draw": []}}}}"#)
    }

    /// A file of titles for param `p` of `modules`.
    fn title(modules: &str) -> String {
        format!(r#"[{{"modules": [{modules}], "params": {{"p": "Title"}}}}]"#)
    }

    /// The same with the file at `path` holding `text`.
    fn with(mut self, path: &'static str, text: &str) -> Made {
        self.files.retain(|(each, _)| *each != path);
        self.files.push((path, text.to_string()));
        self
    }

    /// The same without the file at `path`.
    fn without(mut self, path: &str) -> Made {
        self.files.retain(|(each, _)| *each != path);
        self
    }

    /// What the loader says of it: everything read, or the first fault.
    fn fault(&self) -> Option<String> {
        let files = CatalogFiles::given(self.files.clone());
        let read = files
            .palette()
            .and_then(|_| files.symbols())
            .and_then(|_| files.titles());
        read.err().map(|refusal| refusal.message)
    }

    /// Asserts that the fault names `file` and says `words`.
    fn refused(self, file: &str, words: &str) {
        let message = self.fault().expect("a fault");
        assert!(message.contains(&format!("`catalog/{file}`")), "{message}");
        assert!(message.contains(words), "{message}");
    }
}

#[test]
fn a_group_is_added_by_its_own_files_and_one_line_of_the_list() {
    assert_eq!(Made::sound().fault(), None);
    let three = Made::sound()
        .with(
            "groups.json",
            r#"[{"file": "one", "title": "One"}, {"file": "new", "title": "New"}, {"file": "two", "title": "Two"}]"#,
        )
        .with("palette/new.json", &format!(r#"{{"parts": [{}]}}"#, Made::part("c")));
    let palette = CatalogFiles::given(three.files).palette().expect("it loads");
    assert_eq!(palette.groups, ["One", "New", "Two"]);
    let parts: Vec<(&str, &str)> = palette
        .parts
        .iter()
        .map(|part| (part.id.as_str(), part.group.as_str()))
        .collect();
    assert_eq!(parts, [("a", "One"), ("c", "New"), ("b", "Two")]);
}

#[test]
fn a_fault_of_a_file_names_the_file() {
    Made::sound()
        .without("palette/two.json")
        .refused("palette/two.json", "is missing");
    Made::sound()
        .without("symbols/two.json")
        .refused("symbols/two.json", "is missing");
    Made::sound()
        .without("titles/two.json")
        .refused("titles/two.json", "is missing");
    Made::sound()
        .with("palette/three.json", r#"{"parts": []}"#)
        .refused("palette/three.json", "lists no group");
    Made::sound()
        .with("symbols/three.json", "{}")
        .refused("symbols/three.json", "lists no group");
    Made::sound()
        .with("palette/two.json", "{")
        .refused("palette/two.json", "line 1");
    Made::sound()
        .with("palette/two.json", r#"{"part": []}"#)
        .refused("palette/two.json", "unknown field `part`");
    Made::sound()
        .with("palette/two.json", &format!(r#"{{"parts": [{}]}}"#, Made::part("a")))
        .refused("palette/two.json", "is in `catalog/palette/one.json` already");
    let grouped = Made::part("b").replace(r#""id""#, r#""group": "Two", "id""#);
    Made::sound()
        .with("palette/two.json", &format!(r#"{{"parts": [{grouped}]}}"#))
        .refused("palette/two.json", "writes `group`");
    Made::sound()
        .with("palette/two.json", r#"{"namespaces": {"A": "y"}, "parts": []}"#)
        .refused("palette/two.json", "`A` is given another value");
    Made::sound()
        .with("symbols/two.json", &Made::symbol("round"))
        .refused("symbols/two.json", "is in `catalog/symbols/one.json` already");
    Made::sound()
        .with("titles/two.json", &Made::title(r#""A""#))
        .refused("titles/two.json", "`A.p` has a title in `catalog/titles/one.json`");
    Made::sound()
        .with("titles/two.json", &Made::title(""))
        .refused("titles/two.json", "belong in `catalog/titles/every.json`");
    Made::sound()
        .with(
            "groups.json",
            r#"[{"file": "one", "title": "One"}, {"file": "two", "title": "One"}]"#,
        )
        .refused("groups.json", "listed twice");
}

#[test]
fn the_waveforms_are_given_by_one_file() {
    let waveforms = r#"{"waveforms": {"param": "w", "models": [], "starts": {}, "captions": {}}, "parts": []}"#;
    Made::sound()
        .with("palette/two.json", waveforms)
        .refused("palette/two.json", "the waveforms are given");
    let none = Made::sound().with("palette/one.json", r#"{"parts": []}"#).fault();
    assert!(none.is_some_and(|message| message.contains("gives the waveforms")));
    Made::sound()
        .with("palette/two.json", r#"{"edge_step": "A", "parts": []}"#)
        .refused("palette/two.json", "`edge_step` is given");
}

#[test]
fn every_group_of_the_catalog_has_its_parts_in_its_own_files() {
    let files = CatalogFiles::embedded();
    let palette = files.palette().expect("the palette is read");
    let groups = files.groups().expect("the groups are read");
    assert_eq!(palette.groups.len(), groups.len());
    for group in &palette.groups {
        assert!(
            palette.parts.iter().any(|part| &part.group == group),
            "{group} is empty"
        );
    }
    let symbols = files.symbols().expect("the symbols are read");
    for part in &palette.parts {
        assert!(symbols.contains_key(&part.symbol), "{} has no symbol", part.id);
    }
}
