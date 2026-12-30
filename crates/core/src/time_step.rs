//! The largest step of a run in time, when the person sets none: a part of the shortest time the drawing speaks of and
//! the simulator does not land on. Which params of a waveform or a part are such times is data of the catalog; nothing
//! is named here.

use serde::Serialize;

use crate::catalog::{Catalog, TimeRule};
use crate::design::{Component, Design, Params};
use crate::netlist::NaturalOrder;
use crate::quantity::Quantity;

/// Steps to a time a wave turns in: a period or a time constant.
const PARTS: f64 = 50.0;

/// Steps to the delay of a line, whose delayed edges no source tells the simulator of. A half puts the plateaus of the
/// reflections right; a tenth also puts their edges within 2 % of the delay.
const DELAY_PARTS: f64 = 10.0;

/// The index of a frequency modulation when none is written, the library's.
const MODULATION_INDEX: f64 = 90.0;

/// The wavelengths and the frequency of a line that writes neither, the library's.
const WAVELENGTHS: (f64, f64) = (0.25, 1e9);

/// Steps to the whole run when the simulator is given no step: its own largest is the stop over 100.
pub const RUN_PARTS: f64 = 100.0;

/// The most points a run is asked for without the person choosing the step.
pub const MOST_POINTS: f64 = 5e6;

/// A time of a drawing, and the steps it asks for.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Paced {
    /// In seconds.
    pub time: f64,
    /// The steps to it.
    pub parts: f64,
}

/// The time of a drawing that asks for the finest step.
#[derive(Debug, Clone, PartialEq)]
pub struct Fastest {
    /// The time and the steps it asks for.
    pub paced: Paced,
    /// The part that says it.
    pub from: String,
}

impl Fastest {
    /// What asks the finest step of all the waveforms and parts of `design`; none when nothing does.
    pub fn of(design: &Design, catalog: &Catalog) -> Option<Fastest> {
        let mut components: Vec<&Component> = design.components.iter().collect();
        components.sort_by_key(|component| NaturalOrder::key(&component.name));
        let mut fastest: Option<Fastest> = None;
        for component in components {
            for paced in Fastest::times(component, catalog) {
                let shorter = fastest.as_ref().is_none_or(|found| paced.step() < found.paced.step());
                if paced.time > 0.0 && paced.time.is_finite() && shorter {
                    let from = component.name.clone();
                    fastest = Some(Fastest { paced, from });
                }
            }
        }
        fastest
    }

    /// The longest time any waveform or part of `design` says, in seconds; none when nothing says one.
    pub fn slowest(design: &Design, catalog: &Catalog) -> Option<f64> {
        let times = design.components.iter();
        let times = times.flat_map(|component| Fastest::times(component, catalog));
        let times = times.map(|paced| paced.time).filter(|time| time.is_finite());
        times.max_by(f64::total_cmp)
    }

    /// The times of one part: those of its waveform, and those of the part itself.
    fn times(component: &Component, catalog: &Catalog) -> Vec<Paced> {
        let Some(part) = catalog.part(&component.part) else {
            return Vec::new();
        };
        let of_part = part
            .times
            .iter()
            .filter_map(|rule| rule.paced(&component.params, &part.starts));
        let of_waveform = component.waveform.iter().flat_map(|waveform| {
            let rules = catalog.palette.waveforms.times.get(&waveform.model);
            let starts = catalog.palette.waveforms.starts.get(&waveform.model);
            let none = Params::default();
            rules
                .into_iter()
                .flatten()
                .filter_map(|rule| rule.paced(&waveform.params, starts.unwrap_or(&none)))
                .collect::<Vec<Paced>>()
        });
        of_part.chain(of_waveform).collect()
    }
}

impl Paced {
    /// The step it asks for.
    fn step(self) -> f64 {
        self.time / self.parts
    }
}

/// The largest step a run in time gets.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct TimeStep {
    /// The step to give the simulator; none where its own, a hundredth of the run, is as fine.
    pub step: Option<f64>,
    /// The time the run simulates, as it is said; empty without one.
    pub span: String,
    /// What the field shows while it is empty.
    pub shown: String,
    /// What the person has to know before the run.
    pub hint: String,
    /// Why the run is not started until a step is set.
    pub problem: Option<String>,
}

impl TimeStep {
    /// The step of a run of `span` seconds over `design`.
    pub fn of(design: &Design, catalog: &Catalog, span: f64) -> TimeStep {
        let whole = span / RUN_PARTS;
        let Some(fastest) = Fastest::of(design, catalog) else {
            let hint = if TimeStep::is_paced(design, catalog) {
                ""
            } else {
                "Nothing on the sheet says how fast it moves: for an oscillator the largest step matters."
            };
            return TimeStep::plain(whole, hint);
        };
        let step = fastest.paced.step();
        if step >= whole {
            return TimeStep::plain(whole, "");
        }
        let written = Quantity::said(step, "s");
        let points = span / step;
        let problem = (points > MOST_POINTS).then(|| {
            format!(
                "The fastest thing here, {} ({}), asks for a step of {written} and so for {:.0} million points: set \
                 the largest step or a shorter time, or give {} a longer one",
                fastest.from,
                Quantity::said(fastest.paced.time, "s"),
                points / 1e6,
                fastest.from,
            )
        });
        TimeStep {
            step: Some(step),
            span: TimeStep::said(span),
            shown: format!("{written}, from {}", fastest.from),
            hint: String::new(),
            problem,
        }
    }

    /// Why a step written as `step` is not taken for a run written as `stop`: it is not shorter than the run.
    pub fn too_long(step: &str, stop: &str) -> Option<String> {
        let value = |text: &str| Quantity::read(text).map(|quantity| quantity.value());
        let (step, stop) = value(step).zip(value(stop))?;
        (stop > 0.0 && step >= stop).then(|| {
            let [step, stop] = [step, stop].map(TimeStep::said);
            format!("The largest step, {step}, is not shorter than the run, {stop}")
        })
    }

    /// A time of a run as it is said; empty for no time.
    fn said(seconds: f64) -> String {
        if seconds > 0.0 {
            Quantity::said(seconds, "s")
        } else {
            String::new()
        }
    }

    /// Whether a source or a clock paces the run.
    fn is_paced(design: &Design, catalog: &Catalog) -> bool {
        design.components.iter().any(|component| {
            let part = catalog.part(&component.part);
            let clocked = part.is_some_and(|part| part.followed.iter().any(|name| name == "frequency"));
            component.waveform.is_some() || clocked
        })
    }

    /// The simulator's own step, a hundredth of the run.
    fn plain(whole: f64, hint: &str) -> TimeStep {
        let shown = if whole > 0.0 {
            format!("{}, a hundredth of the run", Quantity::said(whole, "s"))
        } else {
            String::new()
        };
        TimeStep {
            step: None,
            span: TimeStep::said(whole * RUN_PARTS),
            shown,
            hint: hint.to_string(),
            problem: None,
        }
    }
}

impl TimeRule {
    /// The time this rule finds in `params`, a param not set there taken from `starts`, and the steps it asks for.
    pub fn paced(&self, params: &Params, starts: &Params) -> Option<Paced> {
        let read = |text: &String| Quantity::read(text).map(|quantity| quantity.value());
        let number = |name: &str| params.get(name).or_else(|| starts.get(name)).and_then(read);
        // A line reads what is written on it: what is left out is the library's to say.
        let written = |name: &str| params.get(name).and_then(read);
        let wave = |time: f64| Paced { time, parts: PARTS };
        let delay = |time: f64| Paced {
            time,
            parts: DELAY_PARTS,
        };
        match self {
            TimeRule::Time(name) => number(name).map(wave),
            TimeRule::Frequency(name) => number(name).map(|frequency| wave(1.0 / frequency.abs())),
            TimeRule::Rate(name) => number(name).map(|rate| wave(1.0 / rate.abs())),
            TimeRule::Modulated([carrier, index, modulation]) => {
                let (carrier, modulation) = (number(carrier)?.abs(), number(modulation)?.abs());
                let index = number(index).unwrap_or(MODULATION_INDEX);
                let swing = index.min(carrier / modulation).max(0.0);
                Some(wave(1.0 / (carrier + swing * modulation)))
            }
            TimeRule::LineDelay([time, length, frequency]) => {
                let (wavelengths, at) = WAVELENGTHS;
                let by_length = written(length).unwrap_or(wavelengths) / written(frequency).unwrap_or(at);
                Some(delay(written(time).unwrap_or(by_length)))
            }
            TimeRule::WaveDelay([inductance, capacitance, length]) => {
                let product = number(inductance)? * number(capacitance)?;
                Some(delay(number(length)? * product.sqrt()))
            }
        }
    }
}
