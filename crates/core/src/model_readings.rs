//! What a person is shown of a part at an operating point. The currents into its terminals and the voltages between them
//! come from the solved circuit, for every part alike; the small-signal values come from the model, with their sign and
//! multiplier written in `catalog/readings.json`, which also says how the region of each family is told. Nothing here
//! names a model or a part: it is all data.

use serde::{Deserialize, Serialize};

use crate::catalog::Part;
use crate::refusal::Refusal;
use crate::results::operating::{DeviceValue, DeviceValues};

/// The text of the file.
const READINGS: &str = include_str!("../../../catalog/readings.json");

/// The prefixes a model's own names carry, which a person is not shown.
const PREFIXES: [&str; 2] = ["analog.", "device."];

/// The current from which a bipolar transistor carries something: below it at collector and emitter it is cut off.
const CUT_OFF_BELOW: f64 = 1e-9;
/// The current from which a transistor that is off is not told to be cut off.
const CARRIES: f64 = 1e-3;

/// The thermal voltage a diode's current is divided by to give its slope.
const THERMAL: f64 = 0.025;
/// The share of a value, and the siemens, below which a diode's conductance beside it is not told apart.
const NEGLIGIBLE: (f64, f64) = (1e-3, 1e-9);
/// The conductance of the leak of a diode held backwards: a current no greater than it drives is flat.
const LEAK: f64 = 1e-9;

/// Why a value is not shown while a diode beside it conducts.
const DIODE: &str = "A diode beside it conducts, and the model does not report its slope.";
/// Why a region is not told for a model that keeps its resistances in its equations.
const FOLDED: &str = "The model keeps its series resistances inside its equations.";

/// The share of the other junction's current from which the lesser junction of a bipolar transistor conducts too.
const BOTH_CONDUCT: f64 = 0.01;

/// The voltage past which drain and source have changed places.
const EXCHANGED: f64 = 1e-3;

/// The derivative a value is, of the current into one port by the voltage of another; what a finite difference of the
/// solved circuit proves it against. A field-effect transistor whose drain and source changed places reads each as the
/// other.
#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Slope {
    /// The port whose current it is.
    pub current: String,
    /// The port whose voltage moves.
    pub voltage: String,
}

/// A value of the model shown first.
#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct FirstValue {
    /// The name engineers know it by.
    pub name: String,
    /// What the panel calls it.
    pub title: String,
    /// Its unit.
    pub unit: String,
    /// How it is made of the model's values; the value of `name` when not given.
    pub value: Option<String>,
    /// How it is made once drain and source changed places, for a model that goes on reporting them by their names.
    pub exchanged: Option<String>,
    /// How it is made once they changed places and the bulk is tied to the source, so that it moves with that terminal.
    pub tied: Option<String>,
    /// The currents of diodes beside it whose conductance the model does not report: with one carrying, none is shown.
    #[serde(default)]
    pub diode: Vec<String>,
    /// The derivative of the circuit it is, for a small-signal value.
    pub slope: Option<Slope>,
    /// Whether it agrees with the circuit for an N-type device alone, and is not shown of a P-type one.
    #[serde(default)]
    pub n_only: bool,
}

impl FirstValue {
    /// How it is made of the model's values, drain and source being `exchanged` or not, and the bulk `tied` to the
    /// source or not.
    pub fn formula(&self, exchanged: bool, tied: bool) -> &str {
        let moved = self.tied.as_deref().filter(|_| exchanged && tied);
        let other = self.exchanged.as_deref().filter(|_| exchanged);
        moved.or(other).or(self.value.as_deref()).unwrap_or(&self.name)
    }

    /// Every formula it may be made by.
    fn formulas(&self) -> impl Iterator<Item = &str> {
        let others = self.exchanged.as_deref().into_iter().chain(self.tied.as_deref());
        std::iter::once(self.formula(false, false))
            .chain(others)
            .chain(self.diode.iter().map(String::as_str))
    }
}

/// A setting of a model, by the name it reports it under and the value that counts.
#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Folded {
    /// The reported name.
    pub switch: String,
    /// The value.
    pub at: f64,
}

/// How the region of a family is told.
#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "family", rename_all = "lowercase", deny_unknown_fields)]
pub enum RegionRule {
    /// A field-effect channel, between the ports `d` and `s` and worked by `g`.
    Channel {
        /// The threshold, positive for a device that is off with no gate voltage, P as N.
        threshold: String,
        /// The saturation voltage, P as N; the gate voltage above the threshold when the model has none.
        saturation: Option<String>,
        /// The voltage from drain to source inside the series resistances, P as N.
        across: String,
        /// The voltage from gate to source inside them, P as N.
        gate: String,
        /// The voltage from gate to drain inside them, P as N, which counts once the two changed places.
        gate_exchanged: String,
        /// The setting under which the model keeps its resistances inside its equations, where no voltage between them
        /// is to be had.
        #[serde(default)]
        folded: Option<Folded>,
    },
    /// Two junctions, told by the current of each.
    Junctions {
        /// The current of the base-emitter junction, positive forward.
        forward: String,
        /// The current of the base-collector junction, positive forward.
        reverse: String,
    },
}

impl RegionRule {
    /// The formulas the rule reads.
    fn formulas(&self) -> Vec<&str> {
        match self {
            RegionRule::Channel {
                threshold,
                saturation,
                across,
                gate,
                gate_exchanged,
                folded,
            } => [threshold, across, gate, gate_exchanged]
                .into_iter()
                .chain(saturation)
                .chain(folded.as_ref().map(|folded| &folded.switch))
                .map(String::as_str)
                .collect(),
            RegionRule::Junctions { forward, reverse } => vec![forward, reverse],
        }
    }

    /// Whether `model` keeps its resistances in its equations, so that the region cannot be told.
    fn is_folded(&self, model: &ModelValues<'_>) -> bool {
        match self {
            RegionRule::Channel {
                folded: Some(folded), ..
            } => model.formula(&folded.switch) == Some(folded.at),
            RegionRule::Channel { folded: None, .. } | RegionRule::Junctions { .. } => false,
        }
    }

    /// Where the family's limit of being off lies, in words.
    fn limit(&self) -> &'static str {
        match self {
            RegionRule::Channel { .. } => {
                "Cut off: at or under the threshold with under 1 mA of drain current. With more: off, conducting."
            }
            RegionRule::Junctions { .. } => "Cut off: collector and emitter currents under 1 nA.",
        }
    }
}

/// The entry of some models.
#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ModelEntry {
    /// The modules it is for.
    pub modules: Vec<String>,
    /// The model's values shown first, in order.
    pub first: Vec<FirstValue>,
    /// How its region is told, when the model reports what that needs.
    pub region: Option<RegionRule>,
    /// The voltages it reports inside its series resistances.
    #[serde(default)]
    pub inside: Vec<String>,
}

/// One line of the panel with its number.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Line {
    /// The name engineers know it by.
    pub name: String,
    /// What the panel calls it.
    pub title: String,
    /// Its unit.
    pub unit: String,
    /// The number; absent until the model's values are there, or when there is none.
    pub value: Option<f64>,
    /// What its title does not say.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hint: Option<&'static str>,
    /// Why a value the model has is not shown.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub held: Option<&'static str>,
}

/// The region of a part whose model has a rule.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct RegionSaid {
    /// What it is; absent until the model's values are there, or when they do not tell.
    pub say: Option<String>,
    /// The limit under which it is cut off.
    pub limit: &'static str,
    /// Why it cannot be told of this part.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub held: Option<&'static str>,
}

/// Where the values of the models are.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase", tag = "state", content = "said")]
pub enum ValuesState {
    /// Being read from the circuit, or waiting to be: what is being done, in words.
    Fetching(String),
    /// Read.
    Ready,
    /// They could not be read, and why.
    Failed(String),
    /// The person stopped the reading.
    Stopped,
}

/// What a person is shown of one part.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Readout {
    /// The currents into the terminals of a part of more than two, then the voltages between them.
    pub terminals: Vec<Line>,
    /// The model's values shown first: the same lines before and after they are read.
    pub main: Vec<Line>,
    /// The region, for a model that has a rule.
    pub region: Option<RegionSaid>,
    /// Every value the model reports, but those inside its series resistances.
    pub all: Vec<DeviceValue>,
    /// The voltages the model reports inside its series resistances.
    pub inside: Vec<DeviceValue>,
    /// Where the model's values are.
    pub values: ValuesState,
}

/// What a model tells of one value shown first.
enum Told {
    /// The number.
    Value(f64),
    /// It has one that does not tell the circuit's, and why.
    Held(&'static str),
    /// The model has none.
    Lacked,
}

/// The values a model reports of one part, looked up by name.
struct ModelValues<'values>(&'values [DeviceValue]);

impl ModelValues<'_> {
    /// The number of `name`, written with or without the prefix a model gives its names.
    fn number(&self, name: &str) -> Option<f64> {
        let exact = self.0.iter().find(|each| each.name == name);
        let found = exact.or_else(|| {
            self.0.iter().find(|each| {
                PREFIXES
                    .iter()
                    .any(|prefix| each.name.strip_prefix(prefix) == Some(name))
            })
        });
        found?.value
    }

    /// The value `first` of a part whose terminals stand at most `across` volts apart.
    fn first(&self, first: &FirstValue, exchanged: bool, tied: bool, across: f64) -> Told {
        let Some(value) = self.formula(first.formula(exchanged, tied)) else {
            return Told::Lacked;
        };
        let (share, least) = NEGLIGIBLE;
        for name in &first.diode {
            let Some(current) = self.number(name) else {
                return Told::Lacked;
            };
            if ModelValues::conductance(current, across) > value.abs().mul_add(share, least) {
                return Told::Held(DIODE);
            }
        }
        Told::Value(value)
    }

    /// The conductance a diode adds between its terminals, which is its slope at the point: forward, its `current` over
    /// the thermal voltage; backward none while the current is no more than a leak drives, and past that it has broken
    /// down and is as steep as forward.
    fn conductance(current: f64, across: f64) -> f64 {
        if current <= 0.0 && -current <= LEAK * across {
            0.0
        } else {
            current.abs() / THERMAL
        }
    }

    /// The number of the formula `text`: terms joined by ` + ` and ` - `, each a product of names and numbers.
    fn formula(&self, text: &str) -> Option<f64> {
        let mut total = 0.0;
        let mut sign = 1.0;
        for word in text.split(' ') {
            match word {
                "+" => sign = 1.0,
                "-" => sign = -1.0,
                term => total += sign * self.product(term)?,
            }
        }
        Some(total)
    }

    /// The product of the factors of `term`; a factor written `1/name` divides by what `name` reads.
    fn product(&self, term: &str) -> Option<f64> {
        term.split('*').try_fold(1.0, |product, factor| {
            let number = match factor.strip_prefix("1/") {
                Some(name) => self.number(name)?.recip(),
                None => factor.parse().ok().or_else(|| self.number(factor))?,
            };
            Some(product * number)
        })
    }
}

/// The voltages of a channel inside the series resistances, P as N, and what they are judged against.
struct Channel {
    /// From gate to source.
    gate: f64,
    /// From gate to drain.
    gate_exchanged: f64,
    /// From drain to source.
    across: f64,
    /// The threshold.
    threshold: f64,
    /// The saturation voltage, when the model has one.
    saturation: Option<f64>,
}

/// The solved circuit at one part: what enters each port and the voltage of each.
struct Terminals<'part> {
    /// What enters each port and its voltage.
    values: &'part DeviceValues,
    /// The part of the palette it is.
    part: &'part Part,
}

impl Terminals<'_> {
    /// The current into `port`.
    fn current(&self, port: &str) -> Option<f64> {
        self.values.terminals.iter().find(|each| each.port == port)?.current
    }

    /// The voltage of `port` to ground; `gnd` is ground itself.
    fn voltage(&self, port: &str) -> Option<f64> {
        if port == "gnd" {
            return Some(0.0);
        }
        self.values.terminals.iter().find(|each| each.port == port)?.voltage
    }

    /// The sign by which voltages and currents of this part are those of its N or NPN twin.
    fn polarity(&self) -> f64 {
        f64::from(self.part.polarity.unwrap_or(1))
    }

    /// Whether drain and source have changed places: the channel runs from the port called `s` to the one called `d`.
    fn exchanged(&self) -> bool {
        let across = self.voltage("d").zip(self.voltage("s"));
        across.is_some_and(|(drain, source)| self.polarity() * (drain - source) < -EXCHANGED)
    }

    /// Whether the bulk follows the source: the part ties the two, or they stand on one net. Two nets that happen to
    /// stand at one voltage are not tied.
    fn tied(&self) -> bool {
        let fixed = self.part.ties.get("b").is_some_and(|to| to == "s");
        fixed || self.net("b").is_some_and(|bulk| self.net("s") == Some(bulk))
    }

    /// The net on `port`.
    fn net(&self, port: &str) -> Option<&str> {
        let found = self.values.terminals.iter().find(|each| each.port == port)?;
        Some(found.net.as_str()).filter(|net| !net.is_empty())
    }

    /// The most the voltages of two terminals differ by, ground counted.
    fn span(&self) -> f64 {
        let volts = self.values.terminals.iter().filter_map(|each| each.voltage);
        let (low, high) = volts.fold((0.0_f64, 0.0_f64), |(low, high), volts| {
            (low.min(volts), high.max(volts))
        });
        high - low
    }

    /// The currents into the ports and the voltages between them, named by their ports: `ID`, `VDS`, `V(p1, n1)`.
    fn lines(&self) -> Vec<Line> {
        let shown = |port: &str| {
            let upper = port.to_uppercase();
            if port.len() == 1 { upper } else { format!("({port})") }
        };
        let currents = self.values.terminals.iter().map(|each| Line {
            name: format!("I{}", shown(&each.port)),
            title: format!("I{}", shown(&each.port)),
            unit: "A".to_string(),
            value: each.current.map(Terminals::nought),
            hint: None,
            held: None,
        });
        let voltages = self.part.voltages.iter().filter_map(|[from, to]| {
            let name = match (from.len(), to.len()) {
                (1, 1) => format!("V{}{}", from.to_uppercase(), to.to_uppercase()),
                _ if to == "gnd" => format!("V({from})"),
                _ => format!("V({from}, {to})"),
            };
            // A part tied to what it has no terminal for has no such voltage.
            let value = self.voltage(from)? - self.voltage(to)?;
            Some(Line {
                title: name.clone(),
                name,
                unit: "V".to_string(),
                value: Some(Terminals::nought(value)),
                hint: None,
                held: None,
            })
        });
        currents.chain(voltages).collect()
    }

    /// `value` with a negative zero written as zero.
    fn nought(value: f64) -> f64 {
        value + 0.0
    }

    /// The region of a channel between `d` and `s`, told as for an N channel whose source is the lower of the two:
    /// `across` from drain to source and `gate` from the gate to the source, both inside the series resistances.
    fn channel(&self, channel: Channel) -> Option<String> {
        let exchanged = channel.across < -EXCHANGED;
        let gate = if exchanged {
            channel.gate_exchanged
        } else {
            channel.gate
        };
        if gate <= channel.threshold {
            let carried = self.current("d")?.abs();
            let said = if carried < CARRIES {
                "cut off"
            } else {
                "off, conducting"
            };
            return Some(said.to_string());
        }
        let saturation = channel.saturation.unwrap_or(gate - channel.threshold);
        let said = if channel.across.abs() < saturation {
            "linear"
        } else {
            "saturation"
        };
        let turned = if exchanged { ", reversed" } else { "" };
        Some(format!("{said}{turned}"))
    }

    /// The region of two junctions that carry `forward` and `reverse`: off while no terminal carries anything, and then
    /// by which junction carries; none for currents that no junction accounts for.
    fn junctions(&self, forward: f64, reverse: f64) -> Option<String> {
        let carries = ["c", "e"]
            .iter()
            .any(|port| self.current(port).is_none_or(|current| current.abs() >= CUT_OFF_BELOW));
        if !carries {
            return Some("cut off".to_string());
        }
        if forward.max(reverse) <= 0.0 {
            return None;
        }
        let said = if reverse < BOTH_CONDUCT * forward {
            "active"
        } else if forward < BOTH_CONDUCT * reverse {
            "reverse active"
        } else {
            "saturation"
        };
        Some(said.to_string())
    }

    /// The region by `rule`, from the values `model` reports.
    fn region(&self, rule: &RegionRule, model: &ModelValues<'_>) -> Option<String> {
        match rule {
            RegionRule::Channel {
                threshold,
                saturation,
                across,
                gate,
                gate_exchanged,
                folded: _,
            } => {
                if rule.is_folded(model) {
                    return None;
                }
                let saturation = match saturation {
                    Some(text) => Some(model.formula(text)?),
                    None => None,
                };
                self.channel(Channel {
                    gate: model.formula(gate)?,
                    gate_exchanged: model.formula(gate_exchanged)?,
                    across: model.formula(across)?,
                    threshold: model.formula(threshold)?,
                    saturation,
                })
            }
            RegionRule::Junctions { forward, reverse } => {
                self.junctions(model.formula(forward)?, model.formula(reverse)?)
            }
        }
    }
}

/// The entries of the file.
pub struct ModelReadings {
    /// The entries.
    pub entries: Vec<ModelEntry>,
}

impl ModelReadings {
    /// The file as written.
    pub fn written() -> Result<ModelReadings, Refusal> {
        let entries = serde_json::from_str(READINGS)
            .map_err(|error| Refusal::new(format!("`catalog/readings.json`: {error}")))?;
        Ok(ModelReadings { entries })
    }

    /// The entry of the module `model`.
    pub fn entry(&self, model: &str) -> Option<&ModelEntry> {
        self.entries
            .iter()
            .find(|entry| entry.modules.iter().any(|each| each == model))
    }

    /// The names of the model's values that the entry of `model` reads.
    pub fn names(&self, model: &str) -> Vec<String> {
        let Some(entry) = self.entry(model) else {
            return Vec::new();
        };
        let formulas = entry.first.iter().flat_map(FirstValue::formulas);
        let rules = entry.region.iter().flat_map(RegionRule::formulas);
        formulas
            .chain(rules)
            .chain(entry.inside.iter().map(String::as_str))
            .flat_map(|text| text.split([' ', '*']))
            .map(|word| word.strip_prefix("1/").unwrap_or(word))
            .filter(|word| !matches!(*word, "+" | "-") && word.parse::<f64>().is_err())
            .map(str::to_string)
            .collect()
    }

    /// What a person is shown of the part `part` with `values`, the model's values being `read` when they are there and
    /// `state` saying so.
    pub fn readout(
        &self,
        part: &Part,
        values: &DeviceValues,
        read: Option<&[DeviceValue]>,
        state: ValuesState,
    ) -> Readout {
        let model = ModelValues(read.unwrap_or_default());
        let terminals = Terminals { values, part };
        let entry = self.entry(&values.model);
        let main = entry
            .into_iter()
            .flat_map(|entry| &entry.first)
            .filter(|first| !first.n_only || part.polarity != Some(-1))
            .filter_map(|first| {
                // Before the model is read, every line stands empty.
                let told = read.map(|_| model.first(first, terminals.exchanged(), terminals.tied(), terminals.span()));
                let (value, held) = match told {
                    None => (None, None),
                    Some(Told::Value(value)) => (Some(Terminals::nought(value)), None),
                    Some(Told::Held(why)) => (None, Some(why)),
                    Some(Told::Lacked) => return None,
                };
                Some(Line {
                    name: first.name.clone(),
                    title: first.title.clone(),
                    unit: first.unit.clone(),
                    value,
                    hint: first.slope.as_ref().map(|_| "Inside the series resistances."),
                    held,
                })
            })
            .collect();
        let region = entry.and_then(|entry| entry.region.as_ref()).map(|rule| RegionSaid {
            say: read.and_then(|_| terminals.region(rule, &model)),
            limit: rule.limit(),
            held: read.filter(|_| rule.is_folded(&model)).map(|_| FOLDED),
        });
        let inside_names: &[String] = entry.map_or(&[], |entry| &entry.inside);
        let (inside, all) = read
            .unwrap_or_default()
            .iter()
            .map(|value| DeviceValue {
                name: PREFIXES
                    .iter()
                    .find_map(|prefix| value.name.strip_prefix(prefix))
                    .unwrap_or(&value.name)
                    .to_string(),
                ..value.clone()
            })
            .partition(|value| inside_names.contains(&value.name));
        Readout {
            terminals: terminals.lines(),
            main,
            region,
            all,
            inside,
            values: state,
        }
    }
}
