//! What a person reads for a param: a title and a unit, from `catalog/titles.json` and else from its doc comment.

use std::collections::BTreeMap;

use serde::Deserialize;

use crate::refusal::Refusal;

/// The text of the titles.
const TITLES: &str = include_str!("../../../catalog/titles.json");
/// The longest title taken from a doc comment.
const LONGEST: usize = 60;

/// The titles of the params some modules share.
#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct TitleGroup {
    /// The modules; none for every module.
    pub modules: Vec<String>,
    /// Title by param name, each with its unit in parentheses at the end.
    pub params: BTreeMap<String, String>,
}

/// A title and its unit.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParamTitle {
    /// What the panel calls the param.
    pub title: String,
    /// Its unit, empty when it has none.
    pub unit: String,
}

/// The titles written by hand.
#[derive(Debug, Clone)]
pub struct ParamTitles {
    /// The groups, the first that names a module and a param winning.
    pub groups: Vec<TitleGroup>,
}

impl ParamTitles {
    /// The titles of `catalog/titles.json`.
    pub fn written() -> Result<ParamTitles, Refusal> {
        serde_json::from_str(TITLES)
            .map(|groups| ParamTitles { groups })
            .map_err(|error| Refusal::new(format!("`catalog/titles.json`: {error}")))
    }

    /// The title of param `name` of `module`, whose doc comment is `doc`; the name itself when neither gives one.
    pub fn title(&self, module: &str, name: &str, doc: &str) -> ParamTitle {
        let written = self
            .groups
            .iter()
            .filter(|group| group.modules.is_empty() || group.modules.iter().any(|each| each == module))
            .find_map(|group| group.params.get(name));
        let documented = ParamTitles::unit(doc);
        match written {
            Some(entry) => {
                let (title, unit) = ParamTitles::split(entry);
                ParamTitle {
                    title,
                    unit: unit.unwrap_or(documented),
                }
            }
            None => ParamTitle {
                title: ParamTitles::phrase(doc).unwrap_or_else(|| name.to_string()),
                unit: documented,
            },
        }
    }

    /// The units a title may end with, in parentheses.
    fn split(entry: &str) -> (String, Option<String>) {
        let parted = entry.strip_suffix(')').and_then(|rest| rest.rsplit_once(" ("));
        match parted {
            Some((title, unit)) if ParamTitles::is_unit(unit) => (title.to_string(), Some(unit.to_string())),
            _ => (entry.to_string(), None),
        }
    }

    /// Whether the text in parentheses is a unit and not a part of the title, such as `beta`.
    fn is_unit(text: &str) -> bool {
        !matches!(text, "beta" | "NPN or PNP")
    }

    /// The unit a doc comment gives in its first brackets, in the signs a person writes.
    fn unit(doc: &str) -> String {
        let bracketed = doc.split_once('[').and_then(|(_, rest)| rest.split_once(']'));
        let unit = bracketed.map_or("", |(unit, _)| unit.trim());
        match unit {
            "-" | "" => String::new(),
            "ohm" => "Ω".to_string(),
            "ohm m" => "Ω·m".to_string(),
            "degrees" => "°".to_string(),
            other => other.replace("ohm", "Ω").replace("^2", "²"),
        }
    }

    /// The first phrase of a doc comment, when it is short enough to be a title.
    fn phrase(doc: &str) -> Option<String> {
        // A leading "(Emitter)" or "ACM Parameter:" says which of the models it is, not what it is.
        let after_note = doc
            .strip_prefix('(')
            .and_then(|rest| rest.split_once(") "))
            .map_or(doc, |(_, rest)| rest);
        let body = after_note.strip_prefix("ACM Parameter: ").unwrap_or(after_note);
        let end = body.char_indices().find(|(place, character)| {
            let sentence = *character == '.' && body[place + 1..].chars().next().is_none_or(char::is_whitespace);
            sentence || matches!(character, ';' | '(' | '[' | ':' | ',')
        });
        let phrase = body[..end.map_or(body.len(), |(place, _)| place)]
            .trim()
            .trim_end_matches(['.', '=']);
        if phrase.len() < 3 || phrase.chars().count() > LONGEST || phrase.contains('`') {
            return None;
        }
        let mut letters = phrase.chars();
        letters
            .next()
            .map(|first| first.to_uppercase().chain(letters).collect())
    }
}
