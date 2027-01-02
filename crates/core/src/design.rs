//! The drawing as data: what `design.json` holds and the front end edits.

use std::collections::BTreeMap;

use indexmap::IndexMap;
use serde::{Deserialize, Serialize};

/// Nets up to which a run records every one, when the person does not say.
const MOST_NETS: usize = 32;
/// One-bit nets up to which a live run records every one for the sheet: each adds a row at each of its changes.
const MOST_LEVELS: usize = 64;
/// Nets up to which a live run records every voltage for the sheet: each is a number in every row.
const MOST_VOLTAGES: usize = 256;
/// Parts of one current up to which a live run records every current for the sheet.
const MOST_CURRENTS: usize = 128;

/// Params by name, each with its value as typed.
pub type Params = IndexMap<String, String>;

/// A drawing and the settings of its runs.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Design {
    /// Always `volterine-design`.
    pub format: String,
    /// The version of the file format.
    pub version: u32,
    /// The parts on the sheet.
    pub components: Vec<Component>,
    /// Straight wires, each `x1, y1, x2, y2`.
    pub wires: Vec<[i32; 4]>,
    /// The places of the ground symbols.
    pub grounds: Vec<[i32; 2]>,
    /// Names of nets.
    pub labels: Vec<Label>,
    /// Quantities to read.
    pub probes: Vec<Probe>,
    /// The settings of the run dialog.
    pub run: RunSettings,
}

impl Design {
    /// The text of [`Design::format`].
    pub const FORMAT: &'static str = "volterine-design";
    /// The version this program writes and reads.
    pub const VERSION: u32 = 2;

    /// An empty drawing.
    pub fn empty() -> Design {
        Design {
            format: Design::FORMAT.to_string(),
            version: Design::VERSION,
            components: Vec::new(),
            wires: Vec::new(),
            grounds: Vec::new(),
            labels: Vec::new(),
            probes: Vec::new(),
            run: RunSettings::standard(),
        }
    }

    /// Whether a run of a design with `nets` nets records them all.
    pub fn records_every_net(&self, nets: usize) -> bool {
        match self.run.record {
            Some(RecordChoice::All) => true,
            Some(RecordChoice::Probes) => false,
            None => nets <= MOST_NETS,
        }
    }

    /// Whether this run, of a design with `levels` nets of one bit, records them all to show their levels.
    pub fn follows_levels(&self, levels: usize) -> bool {
        self.run.transient.live && levels <= MOST_LEVELS
    }

    /// Whether this run, of a design with `nets` nets, records all their voltages to show them on the sheet.
    pub fn follows_voltages(&self, nets: usize) -> bool {
        self.run.transient.live && nets <= MOST_VOLTAGES
    }

    /// Whether this run, of a design with `parts` parts of one current, records them to show them on the sheet.
    pub fn follows_currents(&self, parts: usize) -> bool {
        self.run.transient.live && parts <= MOST_CURRENTS
    }

    /// The component named `name`.
    pub fn component(&self, name: &str) -> Option<&Component> {
        self.components.iter().find(|component| component.name == name)
    }

    /// The terminal `component.port` told by the identity of its component, which a rename does not change.
    pub fn lasting_terminal(&self, terminal: &str) -> String {
        match terminal.split_once('.') {
            Some((name, port)) => {
                let identity = self.component(name).map_or(name, Component::identity);
                format!("{identity}.{port}")
            }
            None => terminal.to_string(),
        }
    }
}

/// One part on the sheet.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Component {
    /// What tells this part from every other for as long as it lives, whatever it is renamed to; empty in a file
    /// written before parts had one, where the name stands for it.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub id: String,
    /// The name of the instance, such as `R1`.
    pub name: String,
    /// The part of the palette.
    pub part: String,
    /// The module of Piperine that models it.
    pub model: String,
    /// Its place in grid steps.
    pub at: [i32; 2],
    /// Quarter turns clockwise, 0 to 3.
    pub turn: u8,
    /// Whether it is mirrored left to right, before the turn.
    pub mirror: bool,
    /// The params the user or the part set.
    #[serde(default)]
    pub params: Params,
    /// The waveform of a source.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub waveform: Option<Waveform>,
}

impl Component {
    /// What tells this part from every other.
    pub fn identity(&self) -> &str {
        if self.id.is_empty() { &self.name } else { &self.id }
    }
}

/// The waveform of a source.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Waveform {
    /// The waveform module.
    pub model: String,
    /// Its params.
    #[serde(default)]
    pub params: Params,
}

/// A name given to the net at a point.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Label {
    /// The name of the net.
    pub name: String,
    /// The point labelled.
    pub at: [i32; 2],
}

/// What a probe reads.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Measures {
    /// The voltage of a net against ground.
    Voltage,
    /// The current into a terminal.
    Current,
}

/// A quantity to read, with its name.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Probe {
    /// What tells this probe from every other for as long as it lives; empty as in [`Component::id`].
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub id: String,
    /// The name the result shows.
    pub name: String,
    /// What it reads.
    pub measures: Measures,
    /// The terminal of a current probe, such as `R1.p`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub terminal: Option<String>,
    /// The point of a voltage probe.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub at: Option<[i32; 2]>,
}

impl Probe {
    /// What tells this probe from every other.
    pub fn identity(&self) -> &str {
        if self.id.is_empty() { &self.name } else { &self.id }
    }
}

/// What a run records, when the person says.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum RecordChoice {
    /// Every net and probe.
    All,
    /// The probes alone.
    Probes,
}

/// The analysis the run dialog is on.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Analysis {
    /// Operating point.
    Op,
    /// DC sweep.
    Dc,
    /// Small-signal sweep over frequency.
    Ac,
    /// Over time.
    Transient,
    /// Noise at an output.
    Noise,
    /// S parameters between the ports.
    Sp,
    /// Poles and zeros.
    Pz,
    /// DC gain and resistances.
    Tf,
    /// What each param does to an output.
    Sens,
    /// The periodic steady state.
    Pss,
}

impl Analysis {
    /// The name the simulator knows the analysis by.
    pub fn simulator_name(self) -> &'static str {
        match self {
            Analysis::Op => "op",
            Analysis::Dc => "dc",
            Analysis::Ac => "ac",
            Analysis::Transient => "transient",
            Analysis::Noise => "noise",
            Analysis::Sp => "sp",
            Analysis::Pz => "pz",
            Analysis::Tf => "tf",
            Analysis::Sens => "sens",
            Analysis::Pss => "pss",
        }
    }
}

/// The settings of the run dialog, every value as typed.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RunSettings {
    /// The analysis chosen.
    pub analysis: Analysis,
    /// Temperature in degrees Celsius.
    pub temperature: String,
    /// Settings of the transient.
    pub transient: TransientSettings,
    /// Settings of the AC sweep.
    pub ac: AcSettings,
    /// Settings of the DC sweep.
    pub dc: DcSettings,
    /// The analyses a run does, in order; none ticked is the chosen one.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub ticked: Vec<Analysis>,
    /// What was typed or chosen in the form of each analysis that has a form of the catalog, by field.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub fields: BTreeMap<Analysis, BTreeMap<String, String>>,
    /// What a run records, when the person says: else every net up to 32, and the probes alone above.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub record: Option<RecordChoice>,
}

impl RunSettings {
    /// The settings of a new project.
    pub fn standard() -> RunSettings {
        let text = str::to_string;
        RunSettings {
            analysis: Analysis::Op,
            temperature: text("27"),
            transient: TransientSettings {
                stop: text("1m"),
                max_step: String::new(),
                fast: false,
                live: false,
                screen_pixel: None,
                endless: serde::de::IgnoredAny,
                keep: serde::de::IgnoredAny,
                fast_step: String::new(),
            },
            ac: AcSettings {
                from: text("10"),
                to: text("10M"),
                per_decade: text("10"),
            },
            dc: DcSettings {
                sweep: String::new(),
                from: text("0"),
                to: text("5"),
                step: text("0.1"),
            },
            record: None,
            ticked: Vec::new(),
            fields: BTreeMap::new(),
        }
    }
}

/// Settings of a transient.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct TransientSettings {
    /// The end time in seconds.
    pub stop: String,
    /// The largest step in seconds; empty leaves it to the simulator.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub max_step: String,
    /// Whether the run keeps only what is longer than the smallest detail.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub fast: bool,
    /// The smallest detail typed, in seconds; empty takes it from the plot.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub fast_step: String,
    /// Whether this run goes until the person stops it, the stop time being the stretch it goes at a time: set by the
    /// command that asks for a live run, never written.
    #[serde(skip)]
    pub live: bool,
    /// The seconds of one pixel of the screen of a live run, as its command says them; never written.
    #[serde(skip)]
    pub screen_pixel: Option<f64>,
    /// What an earlier build wrote of such a run: read and forgotten.
    #[serde(default, skip_serializing)]
    pub endless: serde::de::IgnoredAny,
    /// As `endless`.
    #[serde(default, skip_serializing)]
    pub keep: serde::de::IgnoredAny,
}

/// Settings of an AC sweep.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AcSettings {
    /// First frequency in hertz.
    pub from: String,
    /// Last frequency in hertz.
    pub to: String,
    /// Points per decade.
    pub per_decade: String,
}

/// Settings of a DC sweep.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct DcSettings {
    /// The param swept, such as `V1.dc`; empty for the `dc` of the first source.
    pub sweep: String,
    /// First value.
    pub from: String,
    /// Last value.
    pub to: String,
    /// Increment.
    pub step: String,
}
