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
    /// A square stood on a corner.
    Diamond,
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

/// The part that holds a bus at a number.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct WideConstant {
    /// The id of the part.
    pub part: String,
    /// The setting of it that takes the number of bits.
    pub bits: String,
}

/// The parts between two widths of one type, the first offered first.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Resize {
    /// When the value goes from the wider wire to the narrower.
    pub wider: Vec<String>,
    /// When it goes from the narrower to the wider.
    pub narrower: Vec<String>,
}

/// The module that gives what a net holds as a number a run can record, for a type whose value is no number.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ReadThrough {
    /// The module: its first port takes the net and its second gives the number.
    pub module: String,
    /// What the number is declared as.
    pub nature: String,
    /// The one for a wire of several bits, when it is another; `{width}` in its nature stands for twice the bits, so
    /// that each has two.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wide: Option<Box<ReadThrough>>,
}

/// One of the things a wire of a type can hold, when it holds one of a few.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct State {
    /// How it is written; its place in the list is the number that says it.
    pub text: String,
    /// What it means, for one a person is to be told of.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub means: Option<String>,
}

impl State {
    /// The number of the state of each of `bits` wires that `value` holds among `count` states, the lowest wire first:
    /// a value is those numbers as the digits of one number. None when it is not such a value.
    pub fn digits(count: usize, bits: u32, value: f64) -> Option<Vec<usize>> {
        let radix = u64::try_from(count).ok().filter(|radix| *radix > 1)?;
        let top = radix.checked_pow(bits.max(1))?;
        // At most 2^52, which a value holds exactly.
        let whole = value.round();
        if !(0.0..top as f64).contains(&whole) {
            return None;
        }
        let mut left = whole as u64;
        let digits = (0..bits.max(1)).map(|_| {
            let digit = left % radix;
            left /= radix;
            usize::try_from(digit).ok()
        });
        digits.collect()
    }

    /// The number of a wire of `bits` whose states `value` holds among `count`, the first two of which are 0 and 1; none
    /// when a wire holds another.
    pub fn number(count: usize, bits: u32, value: f64) -> Option<u64> {
        let digits = State::digits(count, bits, value)?;
        digits.iter().rev().try_fold(0_u64, |number, digit| {
            (*digit < 2).then(|| number * 2 + u64::from(*digit == 1))
        })
    }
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
    /// Whether its wires are drawn as two lines side by side.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub double: bool,
    /// How much thicker a wire of several bits is, in percent of its own thickness.
    pub wide_percent: u32,
    /// Whether what a wire of it carries is a whole number of its bits, written in full.
    #[serde(default)]
    pub whole: bool,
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
    /// How a run reads a net of this type, when not as it is.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub read_through: Option<ReadThrough>,
    /// The module that stands on every net of the type and stops a run that leaves what it can hold.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub guard: Option<String>,
    /// What is said, with `{nets}` for their names, when a run finds no value for nets of the type.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub unsolved: Option<String>,
    /// What a net of this type holds, when it is one of a few things.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub states: Vec<State>,
    /// The part that holds an undriven net of this type at a value, if there is one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub constant: Option<String>,
    /// The constant of a wire of several bits, and the setting of it that takes their number.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wide_constant: Option<WideConstant>,
    /// The parts that join wires of this type of two widths.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resize: Option<Resize>,
    /// The part of one input and one output through which a terminal of a list reads a net of another type.
    #[serde(default)]
    pub reader: Option<String>,
    /// The converters between this type and others, by the id of the other.
    #[serde(default, skip_serializing_if = "IndexMap::is_empty")]
    pub converters: IndexMap<String, Converters>,
}

impl WireType {
    /// Whether a port written as `nature` has this type: a `{width}` in a written nature stands for any.
    pub fn names(&self, nature: &str) -> bool {
        self.natures.iter().any(|name| match name.split_once("{width}") {
            Some((before, after)) => nature.starts_with(before) && nature.ends_with(after),
            None => name == nature,
        })
    }

    /// What a net of this type and of `width` bits is declared as.
    pub fn declared(&self, width: u32) -> String {
        let wide = (width > 1).then(|| self.natures.iter().find(|name| name.contains("{width}")));
        let nature = wide.flatten().or_else(|| self.natures.first());
        nature.map_or_else(String::new, |nature| nature.replace("{width}", &width.to_string()))
    }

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
        self.types.iter().find(|each| each.names(nature))
    }

    /// The type of a net whose members have the types `members`: the highest rank among them.
    pub fn of_net<'member>(&self, members: impl IntoIterator<Item = &'member str>) -> Option<&WireType> {
        members
            .into_iter()
            .filter_map(|id| self.of(id))
            .max_by_key(|each| each.rank)
    }
}
