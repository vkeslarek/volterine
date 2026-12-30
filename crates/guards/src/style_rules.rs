//! The scale of the stylesheet: letters, corners and spacing come from its tokens.

use crate::source_tree::SourceFile;

/// The stylesheet, which is the one place of a size.
const STYLESHEET: &str = "ui/src/theme.css";

/// The rules read from the stylesheet.
pub struct StyleRules;

impl StyleRules {
    /// The findings of `file`: nothing but of the stylesheet.
    pub fn findings(file: &SourceFile) -> Vec<String> {
        if file.path != STYLESHEET {
            return Vec::new();
        }
        let mut selector = "";
        let mut findings = Vec::new();
        for (place, line) in file.text.lines().enumerate() {
            let line = line.trim();
            if let Some(opened) = line.strip_suffix('{') {
                selector = opened.trim();
            }
            let Some((property, value)) = line.strip_suffix(';').and_then(|line| line.split_once(": ")) else {
                continue;
            };
            if !StyleRules::keeps(selector, property, value) {
                findings.push(format!(
                    "{}:{}: `{property}: {value}` is off the scale",
                    file.path,
                    place + 1
                ));
            }
        }
        findings
    }

    /// Whether the declaration under `selector` keeps the scale.
    fn keeps(selector: &str, property: &str, value: &str) -> bool {
        let spacing = ["padding", "margin", "gap", "row-gap", "column-gap"]
            .iter()
            .any(|name| property == *name || property.starts_with(&format!("{name}-")));
        if spacing {
            return StyleRules::words(value).all(|word| !StyleRules::measures(word));
        }
        if property == "border-radius" {
            let tokens = ["var(--radius)", "var(--radius-surface)", "var(--radius-tick)"];
            return value
                .split_whitespace()
                .all(|word| word == "0" || word == "50%" || tokens.contains(&word));
        }
        // The welcome's title has a size of its own, and what is lettered on the sheet is in its units, under one.
        if property == "font-size" || property == "font" {
            return selector == ".welcome h1"
                || StyleRules::words(value)
                    .filter(|word| StyleRules::measures(word))
                    .all(|word| word.starts_with("0."));
        }
        true
    }

    /// The words of a value, the brackets of its functions aside.
    fn words(value: &str) -> impl Iterator<Item = &str> {
        value.split([' ', '(', ')', ',', '/']).filter(|word| !word.is_empty())
    }

    /// Whether `word` is a size written out, other than nought.
    fn measures(word: &str) -> bool {
        let number = word.trim_start_matches('-');
        ["px", "rem", "em", "%"]
            .iter()
            .filter_map(|unit| number.strip_suffix(unit))
            .any(|number| number.parse::<f64>().is_ok_and(|number| number != 0.0))
    }
}
