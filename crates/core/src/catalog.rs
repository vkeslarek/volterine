//! The parts: what `catalog/*.json` says of each, joined with what Piperine's reflection says of its models.

use std::collections::BTreeMap;

use indexmap::IndexMap;
use serde::{Deserialize, Serialize};

use crate::design::Params;
use crate::param_title::{ParamTitle, ParamTitles};
use crate::piperine::{EnumSpec, ModuleSpec, ParamKind, Piperine, Reflection};
use crate::refusal::Refusal;

/// The text of the palette.
const PALETTE: &str = include_str!("../../../catalog/palette.json");
/// The text of the symbols.
const SYMBOLS: &str = include_str!("../../../catalog/symbols.json");

/// One part of the palette.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Part {
    /// Its id, kept in `design.json`.
    pub id: String,
    /// Its group.
    pub group: String,
    /// What the palette calls it.
    pub title: String,
    /// The letter of SPICE, which also starts the names of its instances.
    pub letter: String,
    /// The id of its symbol.
    pub symbol: String,
    /// The modules that can model it, the first being the one placed.
    pub models: Vec<String>,
    /// The port of the module each pin of the symbol stands for, in the order of the pins.
    pub ports: Vec<String>,
    /// -1 for the part whose voltages and currents conduct the other way, such as a P-type transistor.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub polarity: Option<i8>,
    /// The voltages the panel shows of a part of more than two terminals, each from a port to a port or to `gnd`.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub voltages: Vec<[String; 2]>,
    /// Ports that may be left with nothing on them, such as an output nobody reads.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub may_be_open: Vec<String>,
    /// A param that numbers the parts that share it: a placed one takes the lowest number free.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub numbered: Option<String>,
    /// Ports without a pin, each joined to another port or to `gnd`.
    #[serde(default)]
    pub ties: IndexMap<String, String>,
    /// Params the part fixes, each with the values it may take: the first the model knows is written.
    #[serde(default)]
    pub sets: IndexMap<String, Vec<String>>,
    /// The values a placed part starts with.
    #[serde(default)]
    pub starts: Params,
    /// What is written under the symbol: phrases with `{param:unit}`, each left out when its param is not set.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub caption: Vec<String>,
    /// Whether each phrase of the caption has its own line.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub stacked: bool,
    /// What a person should know of the part that its title does not say.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub help: Option<String>,
    /// Params shown first.
    #[serde(default)]
    pub common: Vec<String>,
    /// The waveform a placed source starts with; only for a part that has a waveform.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub waveform: Option<String>,
    /// Values of that waveform that differ from the common ones.
    #[serde(default, skip_serializing_if = "IndexMap::is_empty")]
    pub waveform_starts: Params,
    /// Whether the part takes a waveform.
    #[serde(default)]
    pub has_waveform: bool,
    /// Whether the part is constant, so that the panel offers it no waveform.
    #[serde(default)]
    pub constant: bool,
    /// The quarter turns a part is placed with, so that a source stands upright.
    #[serde(default)]
    pub turn: u8,
    /// The unit of what a source gives, for its waveform: `V` or `A`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub signal: Option<String>,
}

impl Part {
    /// Whether the part has two terminals and no tie, so that one current tells of both.
    pub fn has_two_terminals(&self) -> bool {
        self.ports.len() == 2 && self.ties.is_empty()
    }
}

/// The waveforms of the sources.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Waveforms {
    /// The param of a source that takes one.
    pub param: String,
    /// The modules.
    pub models: Vec<String>,
    /// The values each starts with.
    pub starts: IndexMap<String, Params>,
    /// What is written under a source that has each, as a part's caption; the unit `*` is the source's.
    pub captions: IndexMap<String, Vec<String>>,
}

/// A supply symbol: a net label drawn as a bar.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Supply {
    /// What the palette calls it.
    pub title: String,
    /// The name its labels carry.
    pub label: String,
    /// The id of its symbol.
    pub symbol: String,
}

/// The element of 0 V that an operating point puts in series with a terminal, to read what enters it.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Meter {
    /// The module, of two ports: a voltage source.
    pub model: String,
    /// Its params, which make it 0 V.
    pub params: Params,
}

/// `palette.json`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Palette {
    /// The groups, in the order shown.
    pub groups: Vec<String>,
    /// The namespace under `std::spice` of every module named.
    pub namespaces: IndexMap<String, String>,
    /// The file of the carried library that holds each module Piperine's standard library lacks.
    pub carried: IndexMap<String, String>,
    /// The waveforms.
    pub waveforms: Waveforms,
    /// Values a model needs that a part does not give, set when the model is chosen.
    pub model_starts: IndexMap<String, Params>,
    /// The element that reads the current into a terminal.
    pub meter: Meter,
    /// The supply symbols.
    pub supplies: Vec<Supply>,
    /// The parts.
    pub parts: Vec<Part>,
}

/// The drawing of a part.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Symbol {
    /// The places of its terminals from its centre.
    pub pins: Vec<[i32; 2]>,
    /// Its bounds: left, top, width, height.
    #[serde(rename = "box")]
    pub bounds: [f64; 4],
    /// Where its name is written.
    pub name_at: [f64; 2],
    /// Its strokes.
    pub draw: Vec<serde_json::Value>,
}

/// The parts and their models.
#[derive(Debug, Clone, Serialize)]
pub struct Catalog {
    /// The palette.
    #[serde(flatten)]
    pub palette: Palette,
    /// The symbols.
    pub symbols: IndexMap<String, Symbol>,
    /// The modules, by name.
    pub modules: BTreeMap<String, ModuleSpec>,
    /// The enums, by name.
    pub enums: BTreeMap<String, EnumSpec>,
}

impl Catalog {
    /// The palette and symbols written by hand.
    pub fn written() -> Result<(Palette, IndexMap<String, Symbol>), Refusal> {
        let broken = |file: &str, error: serde_json::Error| Refusal::new(format!("`catalog/{file}`: {error}"));
        let palette = serde_json::from_str(PALETTE).map_err(|error| broken("palette.json", error))?;
        let symbols = serde_json::from_str(SYMBOLS).map_err(|error| broken("symbols.json", error))?;
        Ok((palette, symbols))
    }

    /// Reads the catalog, reflecting every module the palette names; this takes some seconds.
    pub fn load() -> Result<Catalog, Refusal> {
        let (palette, symbols) = Catalog::written()?;
        let wanted: Vec<(String, String)> = palette
            .namespaces
            .iter()
            .map(|(name, namespace)| (namespace.clone(), name.clone()))
            .collect();
        let Reflection { mut modules, enums } = Piperine::reflect(&wanted)?;
        let carried: Vec<(String, String)> = palette
            .carried
            .iter()
            .map(|(name, file)| (file.clone(), name.clone()))
            .collect();
        modules.extend(Piperine::reflect_carried(&carried)?);
        let mut modules: BTreeMap<String, ModuleSpec> = modules
            .into_iter()
            .map(|module| (module.name.clone(), module))
            .collect();
        let titles = ParamTitles::written()?;
        for module in modules.values_mut() {
            for param in &mut module.params {
                let ParamTitle { title, unit } = titles.title(&module.name, &param.name, &param.description);
                (param.title, param.unit) = (title, unit);
                if param.name == palette.waveforms.param && param.kind == ParamKind::Unsupported {
                    param.kind = ParamKind::Waveform;
                }
            }
        }
        let enums = enums.into_iter().map(|choice| (choice.name.clone(), choice)).collect();
        Ok(Catalog {
            palette,
            symbols,
            modules,
            enums,
        })
    }

    /// The part with id `id`.
    pub fn part(&self, id: &str) -> Option<&Part> {
        self.palette.parts.iter().find(|part| part.id == id)
    }

    /// The module named `name`.
    pub fn module(&self, name: &str) -> Option<&ModuleSpec> {
        self.modules.get(name)
    }

    /// Whether `name` is taken by something the generated source may import. A carried module is never imported.
    pub fn is_taken(&self, name: &str) -> bool {
        let imported = self.modules.contains_key(name) && !self.palette.carried.contains_key(name);
        imported || self.enums.contains_key(name)
    }

    /// Puts `params` in the order `model` declares them.
    pub fn order_params(&self, model: &str, params: &mut Params) {
        let Some(module) = self.module(model) else {
            params.sort_keys();
            return;
        };
        let place = |name: &String| module.params.iter().position(|param| &param.name == name);
        params.sort_by(|left, _, right, _| {
            let rank = |name: &String| (place(name).unwrap_or(usize::MAX), name.clone());
            rank(left).cmp(&rank(right))
        });
    }
}
