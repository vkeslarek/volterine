//! The parts: what `catalog/*.json` says of each, joined with what Piperine's reflection says of its models.

use std::collections::BTreeMap;
use std::sync::OnceLock;

use indexmap::IndexMap;
use serde::{Deserialize, Serialize};

use crate::catalog_files::CatalogFiles;
use crate::design::{Component, Params};
use crate::kept_names::KeptNames;
use crate::param_title::ParamTitle;
use crate::piperine::{EnumSpec, ModuleSpec, ParamKind, Piperine, PortDirection, Reflection};
use crate::refusal::Refusal;
use crate::sizing::Sizing;
use crate::table_file::Shape;
use crate::table_grid::Grid;
use crate::wire_types::{Drivers, WireTypes};

/// The thermal terminals of a part whose device counts their temperature from its own ambient, and not from the 0 °C
/// of a thermal wire.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Rise {
    /// The ports.
    pub ports: Vec<String>,
    /// The param of the part that is the ambient of its device.
    pub param: String,
    /// The module put between each port and its wire, which takes the ambient as `given`.
    pub module: String,
}

/// A module that watches what one terminal of a part is at, with one param of it offered as a param of the part.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Watch {
    /// The terminal watched.
    pub port: String,
    /// The module put on its wire.
    pub module: String,
    /// What the part calls the param.
    pub param: String,
    /// The param of the module that it is.
    pub of: String,
}

/// One part of the palette.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Part {
    /// Its id, kept in `design.json`.
    pub id: String,
    /// Its group, which its file of `catalog/palette/` says.
    #[serde(default)]
    pub group: String,
    /// What the palette calls it.
    pub title: String,
    /// Other names a person may look for it by.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub names: Vec<String>,
    /// The letter of SPICE, which also starts the names of its instances.
    pub letter: String,
    /// The id of its symbol.
    pub symbol: String,
    /// The modules that can model it, the first being the one placed.
    pub models: Vec<String>,
    /// The port of the module each pin of the symbol stands for, in the order of the pins.
    pub ports: Vec<String>,
    /// The ports that drive their nets, among those whose type cannot say it in the module (`direction_by_part`);
    /// the others of such a type read theirs. Among the electrical ones, the port a net nobody named is called by.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub outputs: Vec<String>,
    /// The list params that may be left empty: `[]` is then written, as MSL takes no length from a default.
    #[serde(default)]
    pub empty: Vec<String>,
    /// -1 for the part whose voltages and currents conduct the other way, such as a P-type transistor.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub polarity: Option<i8>,
    /// The voltages the panel shows of a part of more than two terminals, each from a port to a port or to `gnd`.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub voltages: Vec<[String; 2]>,
    /// The array port whose length a param of the part sets, one terminal for each element.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub repeats: Option<Repeats>,
    /// The const and type generics of its modules, in the order they declare them, and what each is for a component.
    #[serde(default, skip_serializing_if = "IndexMap::is_empty")]
    pub sizes: IndexMap<String, Size>,
    /// Whole numbers that shape the part and that its modules take as generics, not as params: a width in bits.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub settings: Vec<Setting>,
    /// The params that hold a number of some bits, each with the setting or param that says how many.
    #[serde(default, skip_serializing_if = "IndexMap::is_empty")]
    pub below_two_to: IndexMap<String, String>,
    /// The params that are tables, each with what it must be.
    #[serde(default, skip_serializing_if = "IndexMap::is_empty")]
    pub grids: IndexMap<String, Grid>,
    /// An array of outputs that is written one instance of the module to each element.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub each: Option<Each>,
    /// The module in place of the first when a size is 1, which a bus of one bit is not.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub one_bit: Option<OneBit>,
    /// The module that takes one bit of a bus, for a port of single bits that a wider wire reaches.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bit_model: Option<String>,
    /// The times its params speak of, which the largest step of a run in time is taken from.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub times: Vec<TimeRule>,
    /// Its params in seconds or hertz that bound no step: the simulator lands on their edges, or its own control of
    /// the step follows the charge they store.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub followed: Vec<String>,
    /// Ports that may be left with nothing on them, such as an output nobody reads.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub may_be_open: Vec<String>,
    /// Thermal ports whose device counts from its own ambient.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rise: Option<Rise>,
    /// The array ports that are one terminal each, a wire of as many bits as the generic `N`.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub wires: Vec<String>,
    /// A module that watches one of its terminals.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub watch: Option<Watch>,
    /// A param that numbers the parts that share it: a placed one takes the lowest number free.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub numbered: Option<String>,
    /// Whether what the part gives waits for an edge and not only for what is on its inputs: no loop goes through it.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub memory: bool,
    /// Whether a part that keeps a value gives its input at every point of a DC sweep, as a sample and hold does.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub follows_at_rest: bool,
    /// The unit of what each signal output gives, by port, where the part has one.
    #[serde(default, skip_serializing_if = "IndexMap::is_empty")]
    pub units: IndexMap<String, String>,
    /// The output whose value the sheet shows beside the part after a transient or a DC sweep: a meter's.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub shows: Option<Shows>,
    /// Whether the part holds the voltage between its terminals whatever is on them, as an ideal source does: a net
    /// it holds against a ground or a supply joins nothing that is on it.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub holds_voltage: bool,
    /// The param of its modules that makes a part with a delay hold a level through the start, for a loop that does not
    /// settle at once. A run sets it, so no person sees it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub loop_param: Option<String>,
    /// The param that is the level held; a run sets it, too.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub level_param: Option<String>,
    /// The signal of its modules that is the level its inputs call for, whatever it holds.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub level_signal: Option<String>,
    /// The terminals of a switch that two of, in series across a supply, short it when both are on.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub leg: Option<Leg>,
    /// The input of its modules that says the first point has settled, which a gate that holds a level waits for. The
    /// drawing joins it, so it is no terminal.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub settled_port: Option<String>,
    /// The param that is its delay from input to output, for a part that acts on levels or edges.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub delay_param: Option<String>,
    /// The port whose edges a part that keeps a value acts on.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub clock_port: Option<String>,
    /// The param that is the frequency of the edges a part gives by itself.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rate_param: Option<String>,
    /// For a part that repeats at a set period, the param that says it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub set_period: Option<TimeRule>,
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
    /// Whether `param` shapes the part, being a setting or the param of its repeated port.
    pub fn shapes(&self, param: &str) -> bool {
        let repeated = self.repeats.as_ref().is_some_and(|repeats| repeats.param == param);
        repeated || self.settings.iter().any(|setting| setting.param == param)
    }

    /// Whether the part has two terminals and no tie, so that one current tells of both.
    pub fn has_two_terminals(&self) -> bool {
        self.ports.len() == 2 && self.ties.is_empty()
    }
}

impl Repeats {
    /// The number of elements `written` asks for: a number, or one for each sign of a text such as `+-`.
    pub fn counted(written: &str) -> Option<u32> {
        let written = written.trim();
        if !written.is_empty() && written.chars().all(|each| matches!(each, '+' | '-')) {
            return u32::try_from(written.len()).ok();
        }
        written.parse().ok()
    }
}

/// The ports of a switch that may be one of a leg.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Leg {
    /// The end toward the supply's higher side.
    pub upper: String,
    /// The end toward its lower side.
    pub lower: String,
    /// The level that turns it on.
    pub gate: String,
}

/// A port that a param of the part makes longer or shorter.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Repeats {
    /// The array port.
    pub array: String,
    /// The param that says how many elements, kept in the component's params.
    pub param: String,
    /// What the panel calls that param.
    pub title: String,
    /// The fewest elements, or with `of_two` the least value of the param.
    pub least: u32,
    /// The most elements, or with `of_two` the greatest value of the param.
    pub most: u32,
    /// The only counts allowed, when not every one between the two is.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub among: Vec<u32>,
    /// Whether the elements are two to the power of the param.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub of_two: bool,
    /// The setting whose bits the elements share: the param then lists the width of each, low bits first.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub groups_of: Option<String>,
}

/// The output whose last value a part shows beside itself after a run.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Shows {
    /// The port that gives it.
    pub output: String,
    /// The unit written after the number, empty for a number of the sheet's own.
    pub unit: String,
}

/// A whole number of a part that no module takes as a param.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Setting {
    /// Its name in the component's params.
    pub param: String,
    /// What the panel calls it.
    pub title: String,
    /// The least it may be.
    pub least: u32,
    /// The most it may be.
    pub most: u32,
    /// Why it may be no more, for a limit that a person may not expect.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub why: Option<String>,
}

/// An array of outputs written one instance to each element.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Each {
    /// The array port, which each instance has as a single one.
    pub array: String,
    /// The param of the module that says where the element begins: the widths of those before it.
    pub at: String,
}

/// The module used when a size is 1.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct OneBit {
    /// The generic that is 1, which the module in place does not declare.
    pub size: String,
    /// The module.
    pub model: String,
}

/// What a generic of a module is for a component.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum Size {
    /// The value of a setting, or the elements of the repeated port.
    Param(String),
    /// The bits that number the values of a param: 1 for 2, 2 for 3 and 4.
    Log2 {
        /// The param.
        log2: String,
    },
    /// The bits from one setting to another, both included.
    Span {
        /// The settings of the lowest and the highest.
        span: [String; 2],
        /// The setting whose bits both are.
        of: String,
    },
    /// The characters of a param.
    Length {
        /// The param.
        length: String,
    },
    /// The pairs of a table of points.
    Pairs {
        /// The param.
        pairs: String,
    },
    /// The rows of a matrix.
    Rows {
        /// The param.
        rows: String,
    },
    /// The numbers of a list.
    Count {
        /// The param.
        count: String,
    },
    /// The bits that number the rows of a matrix, two at least: a bus of one bit is a single level.
    RowBits {
        /// The param.
        row_bits: String,
    },
    /// Two to the power of a setting.
    TwoTo {
        /// The setting.
        two_to: String,
    },
    /// The width of the element of the repeated port that an instance is for.
    Element {
        /// The array port.
        element: String,
    },
}

/// How the pins of a repeated port are laid out on a symbol. Without `down`, two apart, alternately above and below the
/// first two, so that no pin moves when more are asked for, each with a lead to the body. With `down`, two apart from
/// the first one downwards, in order, inside a frame that grows with them.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PinRepeat {
    /// Where each pin's lead ends on the body.
    pub to: f64,
    /// Whether the pins run downwards in order.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub down: bool,
    /// The body of a `down` layout: left, top, right and the least bottom.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub frame: Option<[f64; 4]>,
    /// Where the name of each element is written: across, and above its lead.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub label_at: Option<[f64; 2]>,
    /// The param whose characters are written one beside each pin, such as the signs of a sum.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub marks: Option<String>,
}

impl PinRepeat {
    /// The height of pin `place` from the height of the symbol's one.
    pub fn height(&self, place: u32) -> i32 {
        let place = i32::try_from(place).unwrap_or_default();
        if self.down {
            return 2 * place;
        }
        let out = 2 * (place / 2) + 1;
        if place % 2 == 0 { -out } else { out }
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
    /// The times the params of each speak of.
    #[serde(default)]
    pub times: IndexMap<String, Vec<TimeRule>>,
    /// The params in seconds or hertz of each that bound no step: the simulator lands on the corners they make.
    #[serde(default)]
    pub followed: IndexMap<String, Vec<String>>,
    /// The edges the params of each make, on which a run in time is stepped finer.
    #[serde(default)]
    pub edges: IndexMap<String, EdgeRule>,
    /// What is written under a source that has each, as a part's caption; the unit `*` is the source's.
    pub captions: IndexMap<String, Vec<String>>,
}

/// How params say a time that the simulator does not land on by itself.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TimeRule {
    /// A param that is a time.
    Time(String),
    /// A param that is a frequency: its period.
    Frequency(String),
    /// A param that is a rate, per second: the time it takes.
    Rate(String),
    /// A carrier frequency, an index and the frequency that modulates it: the period at the fastest of the swing,
    /// `carrier + min(index, carrier / modulation) * modulation`, as the library clamps it.
    Modulated([String; 3]),
    /// The delay of a line: its first param, else the second, wavelengths, over the third, a frequency.
    LineDelay([String; 3]),
    /// The delay of a line by inductance and capacitance per length, and its length: `length * sqrt(l * c)`.
    WaveDelay([String; 3]),
}

impl TimeRule {
    /// The params the rule reads.
    pub fn params(&self) -> impl Iterator<Item = &str> {
        let found: &[String] = match self {
            TimeRule::Time(name) | TimeRule::Frequency(name) | TimeRule::Rate(name) => std::slice::from_ref(name),
            TimeRule::Modulated(names) | TimeRule::LineDelay(names) | TimeRule::WaveDelay(names) => names,
        };
        found.iter().map(String::as_str)
    }
}

/// How params say the edges of a waveform.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum EdgeRule {
    /// A pulse train: its delay, rise time, width, fall time, period and number of pulses.
    Train([String; 6]),
    /// Points, each a time and a value; their delay, and the time of one of them that they repeat from.
    Points([String; 3]),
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

/// A heading of the palette that no type of wire names.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Heading {
    /// What it says.
    pub title: String,
    /// The character before it.
    pub sign: String,
}

/// The files of `catalog/palette/` together.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Palette {
    /// The groups, in the order shown.
    pub groups: Vec<String>,
    /// The fold of each group that lies in one.
    pub folds: IndexMap<String, String>,
    /// The heading of each group that has one of its own.
    pub headings: IndexMap<String, Heading>,
    /// The namespace under `std::spice` of every module named.
    pub namespaces: IndexMap<String, String>,
    /// The file of the carried library that holds each module Piperine's standard library lacks.
    pub carried: IndexMap<String, String>,
    /// The module that drives the `settled_port` of every part that has one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub settled: Option<String>,
    /// The module that stops a run when both switches of a leg are on.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub leg_guard: Option<String>,
    /// The waveforms.
    pub waveforms: Waveforms,
    /// Values a model needs that a part does not give, set when the model is chosen.
    pub model_starts: IndexMap<String, Params>,
    /// The element that reads the current into a terminal.
    pub meter: Meter,
    /// The module placed beside a source for each edge of its waveform, which bounds the step while it lasts.
    pub edge_step: String,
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
    /// The layout of the pins of a repeated port, whose one pin in `pins` gives their place across.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub repeat: Option<PinRepeat>,
    /// The value it draws in its body, for a part that is one value.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub holds: Option<HeldValue>,
}

/// How far from its terminal a word still names it.
const REACH: f64 = 2.8;

impl Symbol {
    /// The words of the drawing that name the terminal at `pin`: those in line with it, a short way into the body and
    /// off its middle, where signs of the whole part stand.
    pub fn said(&self, pin: [i32; 2]) -> Option<&str> {
        let [left, top, width, height] = self.bounds;
        let [x, y] = pin.map(f64::from);
        let sides = [
            (x - left, [-1.0, 0.0]),
            (left + width - x, [1.0, 0.0]),
            (y - top, [0.0, -1.0]),
            (top + height - y, [0.0, 1.0]),
        ];
        let [out_x, out_y] = sides
            .into_iter()
            .reduce(|one, other| if other.0 < one.0 { other } else { one })?
            .1;
        let middle = if out_x == 0.0 {
            top + height / 2.0
        } else {
            left + width / 2.0
        };
        let words = self.draw.iter().filter_map(|stroke| {
            if stroke.get(0)?.as_str()? != "text" {
                return None;
            }
            let at = [stroke.get(1)?.as_f64()?, stroke.get(2)?.as_f64()?];
            let [along, across] = [at[0] - x, at[1] - y];
            let inward = -(along * out_x + across * out_y);
            let aside = (along * out_y).abs() + (across * out_x).abs();
            let centred = (at[usize::from(out_x == 0.0)] - middle).abs() < 1.0;
            let names = (0.0..=REACH).contains(&inward) && aside <= 0.5 && !centred;
            names.then_some((inward, stroke.get(3)?.as_str()?))
        });
        words
            .min_by(|one, other| one.0.total_cmp(&other.0))
            .map(|(_, text)| text)
    }
}

/// A value written in the body of a symbol, which is as wide as the text needs.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct HeldValue {
    /// The param that holds it.
    pub param: String,
    /// The body with a short value: left, top, right and bottom. It grows to the left.
    pub frame: [f64; 4],
    /// What is written for a value that is not written as it is.
    #[serde(default)]
    pub written: IndexMap<String, String>,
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
    /// The types a wire can have.
    pub wire_types: WireTypes,
    /// The defaults of the params that a run sets and no person sees, by `Module.param`.
    #[serde(skip)]
    pub run_params: BTreeMap<String, String>,
    /// The names that no part, or no net, may take.
    pub kept_names: KeptNames,
}

impl Catalog {
    /// The catalog of the process, read once: it is made of what the program carries, so that every application of a
    /// process has the same.
    pub fn shared() -> Result<&'static Catalog, Refusal> {
        static SHARED: OnceLock<Result<Catalog, Refusal>> = OnceLock::new();
        SHARED.get_or_init(Catalog::load).as_ref().map_err(Clone::clone)
    }

    /// The palette and symbols written by hand.
    pub fn written() -> Result<(Palette, IndexMap<String, Symbol>), Refusal> {
        let files = CatalogFiles::embedded();
        Ok((files.palette()?, files.symbols()?))
    }

    /// Reads the catalog, reflecting every module the palette names; this takes some seconds.
    pub fn load() -> Result<Catalog, Refusal> {
        let (palette, symbols) = Catalog::written()?;
        let wanted: Vec<(String, String)> = palette
            .namespaces
            .iter()
            .map(|(name, namespace)| (namespace.clone(), name.clone()))
            .collect();
        let Reflection {
            mut modules,
            mut enums,
            values,
        } = Piperine::reflect(&wanted)?;
        let carried: Vec<(String, String)> = palette
            .carried
            .iter()
            .map(|(name, file)| (file.clone(), name.clone()))
            .collect();
        let library = Piperine::reflect_carried(&carried)?;
        modules.extend(library.modules);
        enums.extend(library.enums);
        let mut modules: BTreeMap<String, ModuleSpec> = modules
            .into_iter()
            .map(|module| (module.name.clone(), module))
            .collect();
        let run_params = Catalog::take_run_params(&palette, &mut modules)?;
        Catalog::give_watch_params(&palette, &mut modules)?;
        let titles = CatalogFiles::embedded().titles()?;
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
        let wire_types = WireTypes::written()?;
        Catalog::direct(&palette, &wire_types, &mut modules);
        let mut catalog = Catalog {
            palette,
            symbols,
            modules,
            enums,
            run_params,
            kept_names: KeptNames::default(),
            wire_types,
        };
        catalog.typed()?;
        let names = catalog.modules.keys().chain(catalog.enums.keys());
        let imported = names.filter(|name| catalog.is_taken(name)).cloned().collect();
        catalog.kept_names = KeptNames::of(values, &catalog.wire_types, imported);
        Ok(catalog)
    }

    /// Gives each port whose type says no direction in MSL the one its part says.
    fn direct(palette: &Palette, types: &WireTypes, modules: &mut BTreeMap<String, ModuleSpec>) {
        for part in &palette.parts {
            for model in &part.models {
                let Some(module) = modules.get_mut(model) else {
                    continue;
                };
                for port in &mut module.ports {
                    if types
                        .named_by(&port.nature)
                        .is_some_and(|found| found.direction_by_part)
                    {
                        let drives = part.outputs.contains(&port.name);
                        port.direction = Some(if drives { PortDirection::Out } else { PortDirection::In });
                    }
                }
            }
        }
    }

    /// Gives the models of each part with a watch the param that the watch is set by.
    fn give_watch_params(palette: &Palette, modules: &mut BTreeMap<String, ModuleSpec>) -> Result<(), Refusal> {
        for part in &palette.parts {
            let Some(watch) = &part.watch else {
                continue;
            };
            let found = modules.get(&watch.module).and_then(|module| module.param(&watch.of));
            let mut param = found
                .cloned()
                .ok_or_else(|| Refusal::new(format!("`{}` has no param `{}`", watch.module, watch.of)))?;
            param.name.clone_from(&watch.param);
            for model in &part.models {
                if let Some(module) = modules.get_mut(model) {
                    module.params.push(param.clone());
                }
            }
        }
        Ok(())
    }

    /// Takes from `modules` the params that a run sets, with the defaults they have.
    fn take_run_params(
        palette: &Palette,
        modules: &mut BTreeMap<String, ModuleSpec>,
    ) -> Result<BTreeMap<String, String>, Refusal> {
        let mut taken = BTreeMap::new();
        for part in &palette.parts {
            for name in part.loop_param.iter().chain(&part.level_param) {
                for model in &part.models {
                    let found = modules.get_mut(model).and_then(|module| {
                        let place = module.params.iter().position(|param| param.name == *name)?;
                        module.params.remove(place).default
                    });
                    let default = found.ok_or_else(|| Refusal::new(format!("`{model}` has no param `{name}`")))?;
                    taken.insert(format!("{model}.{name}"), default);
                }
            }
        }
        Ok(taken)
    }

    /// Every port of every model of a part has a type, and a port that a type drives says its direction.
    fn typed(&self) -> Result<(), Refusal> {
        let models = self.palette.parts.iter().flat_map(|part| &part.models);
        for module in models.filter_map(|model| self.module(model)) {
            for port in &module.ports {
                let found = self.wire_types.named_by(&port.nature).ok_or_else(|| {
                    Refusal::new(format!(
                        "no wire type names `{}`, the type of port `{}` of `{}`",
                        port.nature, port.name, module.name
                    ))
                })?;
                if found.drivers == Drivers::One && port.direction.is_none() {
                    return Err(Refusal::new(format!(
                        "port `{}` of `{}` is {} and says neither `in` nor `out`",
                        port.name, module.name, found.title
                    )));
                }
            }
        }
        Ok(())
    }

    /// The names of the terminals of `component`, in the order of their pins, each with its place from the centre of
    /// the symbol; none for an unknown part.
    pub fn pins(&self, component: &Component) -> Vec<(String, [i32; 2])> {
        let Some(part) = self.part(&component.part) else {
            return Vec::new();
        };
        let Some(symbol) = self.symbols.get(&part.symbol) else {
            return Vec::new();
        };
        let mut pins = Vec::new();
        for (pin, port) in symbol.pins.iter().zip(&part.ports) {
            match &part.repeats {
                Some(repeats) if repeats.array == *port => {
                    let count = Sizing::of(part, &component.params).count();
                    let layout = symbol.repeat.as_ref();
                    let each = (0..count).map(|place| {
                        let down = layout.map_or(0, |layout| layout.height(place));
                        let at = [pin[0], pin[1] + down];
                        (format!("{port}[{place}]"), at)
                    });
                    pins.extend(each);
                }
                _ => pins.push((port.clone(), *pin)),
            }
        }
        pins
    }

    /// The part with id `id`.
    pub fn part(&self, id: &str) -> Option<&Part> {
        self.palette.parts.iter().find(|part| part.id == id)
    }

    /// What a file of the table `param` of `model` must hold; a list of points with no titles is one of times.
    pub fn shape(&self, model: &str, param: &str) -> Option<Shape<'_>> {
        let kind = self.module(model)?.param(param)?.kind;
        let part = self
            .palette
            .parts
            .iter()
            .find(|part| part.models.iter().any(|each| each == model));
        let columns = part
            .and_then(|part| part.grids.get(param))
            .map(|grid| grid.columns.as_slice());
        Some(Shape {
            kind,
            columns: columns.unwrap_or_default(),
        })
    }

    /// The module named `name`.
    pub fn module(&self, name: &str) -> Option<&ModuleSpec> {
        self.modules.get(name)
    }

    /// Whether `name` is taken by something the generated source may import. What is carried is never imported.
    pub fn is_taken(&self, name: &str) -> bool {
        let imported = self.modules.contains_key(name) && !self.palette.carried.contains_key(name);
        let choice = self.enums.get(name);
        imported || choice.is_some_and(|found| !found.namespace.starts_with("crate::"))
    }

    /// What the param `name` of `component` is: as typed, else the default of its model.
    pub fn written_value(&self, component: &Component, name: &str) -> Option<String> {
        let typed = component.params.get(name).cloned();
        typed.or_else(|| self.module(&component.model)?.param(name)?.default.clone())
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
