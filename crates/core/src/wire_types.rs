//! The types a wire can have, read from `catalog/types.json`: what joins what, how many drive a net, how it is drawn,
//! probed, declared and recorded. No type is named in the code.

use indexmap::IndexMap;
use serde::{Deserialize, Serialize};

use crate::refusal::Refusal;

/// The text of the types.
const TYPES: &str = include_str!("../../../catalog/types.json");

/// How many of the terminals of a net may drive it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Drivers {
    /// As many as there are: a net of this type has no direction.
    Any,
    /// Exactly one: its terminals are inputs and outputs.
    One,
}

/// The shape of a terminal.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TerminalShape {
    /// A circle.
    Circle,
    /// A square.
    Square,
    /// A triangle that points the way the value goes.
    Triangle,
}

/// How a run keeps the values of a net.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Records {
    /// A value at each step of the solver.
    Steps,
    /// A value at each step and at each change, which may fall between two steps.
    Changes,
}

/// What a probe reads on a net of a type.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ProbeKind {
    /// The letter in the probe's disc.
    pub letter: String,
    /// The colour token of the probe.
    pub token: String,
    /// The unit of what it reads; empty for none.
    pub unit: String,
    /// Whether a current flows into a terminal of this type.
    pub current: bool,
    /// How the source reads the net: `{net}` stands for its name.
    pub read: String,
}

/// The converters between a type and another, by the way the value goes.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Converters {
    /// The parts that take a value of this type and give the other, the first offered first.
    pub from: Vec<String>,
    /// The parts that take a value of the other and give this.
    pub to: Vec<String>,
}

/// One type of wire.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct WireType {
    /// Its id.
    pub id: String,
    /// What a person reads.
    pub title: String,
    /// The types Piperine gives its ports; the first is what a net is declared as.
    pub natures: Vec<String>,
    /// Whether a port of this type is written with neither `in` nor `out`, so that the part says which of its ports
    /// drive: its `outputs` in the palette.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub direction_by_part: bool,
    /// A net takes the highest rank among its terminals.
    pub rank: u8,
    /// The types a net of this type may hold.
    pub joins: Vec<String>,
    /// How many may drive a net.
    pub drivers: Drivers,
    /// Whether a sheet with a net of this type needs a ground.
    pub needs_ground: bool,
    /// The shape of its terminals.
    pub terminal: TerminalShape,
    /// The colour token of its wires in `theme.css`.
    pub line: String,
    /// How thick its wires are drawn, in percent of the plain wire.
    pub line_percent: u32,
    /// The least side of its terminals on the screen, in pixels, so that their shape still reads from far; 0 leaves them
    /// to the zoom.
    pub terminal_pixels: u32,
    /// The colour token of its labels.
    pub label: String,
    /// What a probe reads.
    pub probe: ProbeKind,
    /// How a run keeps its values.
    pub records: Records,
    /// Whether a small-signal analysis gives its nets a curve; else they are held at the operating point.
    pub small_signal: bool,
    /// The part that holds an undriven net of this type at a value, if there is one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub constant: Option<String>,
    /// The part of one input and one output through which a terminal of a list reads a net of another type.
    #[serde(default)]
    pub reader: Option<String>,
    /// The converters between this type and others, by the id of the other.
    #[serde(default, skip_serializing_if = "IndexMap::is_empty")]
    pub converters: IndexMap<String, Converters>,
}

impl WireType {
    /// Whether a net of this type may hold a terminal of the type `id`.
    pub fn holds(&self, id: &str) -> bool {
        self.joins.iter().any(|each| each == id)
    }
}

/// Every type of wire.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct WireTypes {
    /// The type of ground and supply symbols.
    pub grounds_and_supplies: String,
    /// The types.
    pub types: Vec<WireType>,
}

impl WireTypes {
    /// The types written in the catalog.
    pub fn written() -> Result<WireTypes, Refusal> {
        let types: WireTypes =
            serde_json::from_str(TYPES).map_err(|error| Refusal::new(format!("`catalog/types.json`: {error}")))?;
        types.consistent()?;
        Ok(types)
    }

    /// Every id that the file names in passing is a type it describes.
    fn consistent(&self) -> Result<(), Refusal> {
        let named = self
            .types
            .iter()
            .flat_map(|each| each.joins.iter().chain(each.converters.keys()))
            .chain([&self.grounds_and_supplies]);
        for id in named {
            if self.of(id).is_none() {
                return Err(Refusal::new(format!("`catalog/types.json`: no type `{id}`")));
            }
        }
        Ok(())
    }

    /// The type with id `id`.
    pub fn of(&self, id: &str) -> Option<&WireType> {
        self.types.iter().find(|each| each.id == id)
    }

    /// The type a port written as `nature` has.
    pub fn named_by(&self, nature: &str) -> Option<&WireType> {
        self.types
            .iter()
            .find(|each| each.natures.iter().any(|name| name == nature))
    }

    /// The type of a net whose members have the types `members`: the highest rank among them.
    pub fn of_net<'member>(&self, members: impl IntoIterator<Item = &'member str>) -> Option<&WireType> {
        members
            .into_iter()
            .filter_map(|id| self.of(id))
            .max_by_key(|each| each.rank)
    }
}
