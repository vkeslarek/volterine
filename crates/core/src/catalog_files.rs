//! The files of `catalog/`: `groups.json` says the groups and their order, and each group has a file of parts, one of
//! symbols and one of titles, so that a group is added by files of its own. One loader reads them all and names the
//! file at fault.

use std::collections::BTreeMap;

use include_dir::{Dir, include_dir};
use indexmap::IndexMap;
use serde::Deserialize;
use serde::de::DeserializeOwned;

use crate::catalog::{Heading, Meter, Palette, Part, Supply, Symbol, Waveforms};
use crate::design::Params;
use crate::param_title::{ParamTitles, TitleGroup};
use crate::refusal::Refusal;

/// `catalog/`.
static CATALOG: Dir<'_> = include_dir!("$CARGO_MANIFEST_DIR/../../catalog");

/// The file that lists the groups.
const GROUPS: &str = "groups.json";
/// The titles of params every module shares, read after those of the groups.
const EVERY: &str = "titles/every.json";
/// The folders that hold a file for each group.
const FOLDERS: [&str; 3] = ["palette", "symbols", "titles"];

/// One group as `groups.json` lists it.
#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Listed {
    /// The name of its files.
    pub file: String,
    /// What the palette calls it.
    pub title: String,
    /// The fold of the palette it lies in with others, such as the transistors.
    #[serde(default)]
    pub within: Option<String>,
    /// A heading of its own, in place of the type most of its terminals have.
    #[serde(default)]
    pub heading: Option<Heading>,
}

/// What a file of `palette/` holds.
#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
struct GroupFile {
    /// The namespace under `std::spice` of each module its parts name.
    #[serde(default)]
    namespaces: IndexMap<String, String>,
    /// The file of the carried library that holds each module its parts name.
    #[serde(default)]
    carried: IndexMap<String, String>,
    /// Values a model needs that a part does not give.
    #[serde(default)]
    model_starts: IndexMap<String, Params>,
    /// The waveforms of the sources; one group gives them.
    #[serde(default)]
    waveforms: Option<Waveforms>,
    /// The supply symbols.
    #[serde(default)]
    supplies: Vec<Supply>,
    /// The module that says the first point has settled; one group gives it.
    #[serde(default)]
    settled: Option<String>,
    /// The module that stops a run when both switches of a leg are on; one group gives it.
    #[serde(default)]
    leg_guard: Option<String>,
    /// The element that reads the current into a terminal; one group gives it.
    #[serde(default)]
    meter: Option<Meter>,
    /// The module that bounds the step while a source moves; one group gives it.
    #[serde(default)]
    edge_step: Option<String>,
    /// What is said of every part of the file, after its own help.
    #[serde(default)]
    help: Option<String>,
    /// Its parts, in the order shown.
    parts: Vec<Part>,
}

/// What the files of the palette have given so far, each entry with the file that gave it.
#[derive(Default)]
struct Gathered {
    /// Namespace by module.
    namespaces: IndexMap<String, String>,
    /// Carried file by module.
    carried: IndexMap<String, String>,
    /// Starting values by model.
    model_starts: IndexMap<String, Params>,
    /// The waveforms and the file that gave them.
    waveforms: Option<(String, Waveforms)>,
    /// The supply symbols.
    supplies: Vec<Supply>,
    /// The module that says the first point has settled and the file that gave it.
    settled: Option<(String, String)>,
    /// The module that guards a leg and the file that gave it.
    leg_guard: Option<(String, String)>,
    /// The element that reads a current and the file that gave it.
    meter: Option<(String, Meter)>,
    /// The module that bounds the step while a source moves and the file that gave it.
    edge_step: Option<(String, String)>,
    /// The parts.
    parts: Vec<Part>,
    /// The file of each part, by id.
    files: BTreeMap<String, String>,
}

impl Gathered {
    /// Takes the file of `group`.
    fn take(&mut self, path: &str, group: &str, file: GroupFile) -> Result<(), Refusal> {
        Gathered::merge(path, &mut self.namespaces, file.namespaces)?;
        Gathered::merge(path, &mut self.carried, file.carried)?;
        Gathered::merge(path, &mut self.model_starts, file.model_starts)?;
        self.supplies.extend(file.supplies);
        Gathered::once(path, "the waveforms are", &mut self.waveforms, file.waveforms)?;
        Gathered::once(path, "`settled` is", &mut self.settled, file.settled)?;
        Gathered::once(path, "`leg_guard` is", &mut self.leg_guard, file.leg_guard)?;
        Gathered::once(path, "`meter` is", &mut self.meter, file.meter)?;
        Gathered::once(path, "`edge_step` is", &mut self.edge_step, file.edge_step)?;
        for mut part in file.parts {
            if !part.group.is_empty() {
                let message = format!("`catalog/{path}`: `{}` writes `group`, which its file says", part.id);
                return Err(Refusal::new(message));
            }
            if let Some(first) = self.files.insert(part.id.clone(), path.to_string()) {
                let message = format!(
                    "`catalog/{path}`: the part `{}` is in `catalog/{first}` already",
                    part.id
                );
                return Err(Refusal::new(message));
            }
            part.group = group.to_string();
            if let Some(shared) = &file.help {
                let own = part.help.take().into_iter();
                part.help = Some(own.chain([shared.clone()]).collect::<Vec<_>>().join(" "));
            }
            self.parts.push(part);
        }
        Ok(())
    }

    /// Keeps `given`, which only one file of the palette may give.
    fn once<Value>(
        path: &str,
        what: &str,
        into: &mut Option<(String, Value)>,
        given: Option<Value>,
    ) -> Result<(), Refusal> {
        let Some(value) = given else {
            return Ok(());
        };
        if let Some((first, _)) = into {
            let message = format!("`catalog/{path}`: {what} given in `catalog/{first}` already");
            return Err(Refusal::new(message));
        }
        *into = Some((path.to_string(), value));
        Ok(())
    }

    /// Adds `more` to `into`; a name two files give two values is a fault of the later one.
    fn merge<Value: PartialEq>(
        path: &str,
        into: &mut IndexMap<String, Value>,
        more: IndexMap<String, Value>,
    ) -> Result<(), Refusal> {
        for (name, value) in more {
            if into.get(&name).is_some_and(|first| *first != value) {
                let message = format!("`catalog/{path}`: `{name}` is given another value by an earlier file");
                return Err(Refusal::new(message));
            }
            into.insert(name, value);
        }
        Ok(())
    }
}

/// The files of the catalog, each by its path from `catalog/`.
#[derive(Debug, Clone)]
pub struct CatalogFiles {
    /// The text of each file.
    files: BTreeMap<String, String>,
}

impl CatalogFiles {
    /// The files the program carries.
    pub fn embedded() -> CatalogFiles {
        let folders = FOLDERS.iter().filter_map(|folder| CATALOG.get_dir(folder));
        let inside = folders.flat_map(Dir::files);
        let files = CATALOG.files().chain(inside).filter_map(|file| {
            let path = file.path().to_str()?.replace('\\', "/");
            Some((path, file.contents_utf8()?.to_string()))
        });
        CatalogFiles { files: files.collect() }
    }

    /// The files given as their paths and texts.
    pub fn given<Path: Into<String>, Text: Into<String>>(
        files: impl IntoIterator<Item = (Path, Text)>,
    ) -> CatalogFiles {
        let files = files.into_iter().map(|(path, text)| (path.into(), text.into()));
        CatalogFiles { files: files.collect() }
    }

    /// The groups, in the order shown; a file of a group that is not listed is a fault.
    pub fn groups(&self) -> Result<Vec<Listed>, Refusal> {
        let groups: Vec<Listed> = self.required(GROUPS)?;
        for (place, group) in groups.iter().enumerate() {
            let again = |other: &Listed| other.file == group.file || other.title == group.title;
            if groups[..place].iter().any(again) {
                let message = format!("`catalog/{GROUPS}`: the group `{}` is listed twice", group.title);
                return Err(Refusal::new(message));
            }
        }
        for path in self.files.keys().filter(|path| path.as_str() != EVERY) {
            let Some((folder, name)) = path.split_once('/') else {
                continue;
            };
            let known = |group: &Listed| name.strip_suffix(".json") == Some(group.file.as_str());
            if FOLDERS.contains(&folder) && !groups.iter().any(known) {
                let message = format!("`catalog/{path}`: `catalog/{GROUPS}` lists no group of this name");
                return Err(Refusal::new(message));
            }
        }
        Ok(groups)
    }

    /// The parts and what goes with them, group after group.
    pub fn palette(&self) -> Result<Palette, Refusal> {
        let groups = self.groups()?;
        let mut gathered = Gathered::default();
        for group in &groups {
            let path = format!("palette/{}.json", group.file);
            let file = self.required(&path)?;
            gathered.take(&path, &group.title, file)?;
        }
        let waveforms = CatalogFiles::given_by_one(gathered.waveforms, "the waveforms")?;
        let meter = CatalogFiles::given_by_one(gathered.meter, "`meter`")?;
        let edge_step = CatalogFiles::given_by_one(gathered.edge_step, "`edge_step`")?;
        let folds = groups
            .iter()
            .filter_map(|group| Some((group.title.clone(), group.within.clone()?)));
        let headings = groups
            .iter()
            .filter_map(|group| Some((group.title.clone(), group.heading.clone()?)));
        Ok(Palette {
            folds: folds.collect(),
            headings: headings.collect(),
            groups: groups.into_iter().map(|group| group.title).collect(),
            namespaces: gathered.namespaces,
            carried: gathered.carried,
            waveforms,
            meter,
            settled: gathered.settled.map(|(_, module)| module),
            leg_guard: gathered.leg_guard.map(|(_, module)| module),
            model_starts: gathered.model_starts,
            edge_step,
            supplies: gathered.supplies,
            parts: gathered.parts,
        })
    }

    /// What one file of the palette must have given.
    fn given_by_one<Value>(given: Option<(String, Value)>, what: &str) -> Result<Value, Refusal> {
        let missing = || Refusal::new(format!("no file of `catalog/palette/` gives {what}"));
        given.map(|(_, value)| value).ok_or_else(missing)
    }

    /// The symbols of every group, by name; a name belongs to one file.
    pub fn symbols(&self) -> Result<IndexMap<String, Symbol>, Refusal> {
        let mut symbols = IndexMap::new();
        let mut files: BTreeMap<String, String> = BTreeMap::new();
        for group in self.groups()? {
            let path = format!("symbols/{}.json", group.file);
            let found: IndexMap<String, Symbol> = self.required(&path)?;
            for (name, symbol) in found {
                if let Some(first) = files.insert(name.clone(), path.clone()) {
                    let message = format!("`catalog/{path}`: the symbol `{name}` is in `catalog/{first}` already");
                    return Err(Refusal::new(message));
                }
                symbols.insert(name, symbol);
            }
        }
        Ok(symbols)
    }

    /// The titles of params: those of the groups, then those every module shares.
    pub fn titles(&self) -> Result<ParamTitles, Refusal> {
        let paths = self
            .groups()?
            .into_iter()
            .map(|group| format!("titles/{}.json", group.file));
        let mut titles = ParamTitles { groups: Vec::new() };
        let mut files: BTreeMap<(String, String), String> = BTreeMap::new();
        for path in paths {
            let found: Vec<TitleGroup> = self.required(&path)?;
            for group in &found {
                CatalogFiles::alone(&path, group, &mut files)?;
            }
            titles.groups.extend(found);
        }
        titles
            .groups
            .extend(self.optional::<Vec<TitleGroup>>(EVERY)?.unwrap_or_default());
        Ok(titles)
    }

    /// The titles of a group's file name their modules, and no other file titles the same param of one.
    fn alone(path: &str, group: &TitleGroup, files: &mut BTreeMap<(String, String), String>) -> Result<(), Refusal> {
        if group.modules.is_empty() {
            let message = format!("`catalog/{path}`: titles for every module belong in `catalog/{EVERY}`");
            return Err(Refusal::new(message));
        }
        for module in &group.modules {
            for param in group.params.keys() {
                let key = (module.clone(), param.clone());
                let first = files.entry(key).or_insert_with(|| path.to_string());
                if first != path {
                    let message = format!("`catalog/{path}`: `{module}.{param}` has a title in `catalog/{first}`");
                    return Err(Refusal::new(message));
                }
            }
        }
        Ok(())
    }

    /// The file at `path`, which must be there.
    fn required<Value: DeserializeOwned>(&self, path: &str) -> Result<Value, Refusal> {
        self.optional(path)?
            .ok_or_else(|| Refusal::new(format!("`catalog/{path}` is missing")))
    }

    /// The file at `path`, when there is one.
    fn optional<Value: DeserializeOwned>(&self, path: &str) -> Result<Option<Value>, Refusal> {
        let Some(text) = self.files.get(path) else {
            return Ok(None);
        };
        serde_json::from_str(text)
            .map(Some)
            .map_err(|error| Refusal::new(format!("`catalog/{path}`: {error}")))
    }
}
