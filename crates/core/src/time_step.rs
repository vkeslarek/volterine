//! The largest step of a run in time, when the person sets none: a fiftieth of the shortest time the drawing speaks of.
//! Which params of a waveform or a part are times is data of the catalog; nothing is named here.

use serde::Serialize;

use crate::catalog::{Catalog, TimeRule};
use crate::design::{Component, Design, Params};
use crate::netlist::NaturalOrder;
use crate::quantity::Quantity;

/// Steps to the shortest time.
const PARTS: f64 = 50.0;

/// Steps to the whole run when the simulator is given no step: its own largest is the stop over 100.
pub const RUN_PARTS: f64 = 100.0;

/// The most points a run is asked for without the person choosing the step.
pub const MOST_POINTS: f64 = 5e6;

/// The shortest time of a drawing.
#[derive(Debug, Clone, PartialEq)]
pub struct Fastest {
    /// In seconds.
    pub time: f64,
    /// The part that says it.
    pub from: String,
}

impl Fastest {
    /// The shortest time any waveform or part of `design` speaks of; none when nothing does.
    pub fn of(design: &Design, catalog: &Catalog) -> Option<Fastest> {
        let mut components: Vec<&Component> = design.components.iter().collect();
        components.sort_by_key(|component| NaturalOrder::key(&component.name));
        let mut fastest: Option<Fastest> = None;
        for component in components {
            for time in Fastest::times(component, catalog) {
                let shorter = fastest.as_ref().is_none_or(|found| time < found.time);
                if time > 0.0 && time.is_finite() && shorter {
                    fastest = Some(Fastest {
                        time,
                        from: component.name.clone(),
                    });
                }
            }
        }
        fastest
    }

    /// The times of one part: those of its waveform, and those of the part itself.
    fn times(component: &Component, catalog: &Catalog) -> Vec<f64> {
        let Some(part) = catalog.part(&component.part) else {
            return Vec::new();
        };
        let of_part = part
            .times
            .iter()
            .flat_map(|rule| rule.times(&component.params, &part.starts));
        let of_waveform = component.waveform.iter().flat_map(|waveform| {
            let rules = catalog.palette.waveforms.times.get(&waveform.model);
            let starts = catalog.palette.waveforms.starts.get(&waveform.model);
            let none = Params::default();
            rules
                .into_iter()
                .flatten()
                .flat_map(|rule| rule.times(&waveform.params, starts.unwrap_or(&none)))
                .collect::<Vec<f64>>()
        });
        of_part.chain(of_waveform).collect()
    }
}

/// The largest step a run in time gets.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct TimeStep {
    /// The step to give the simulator; none where its own, a hundredth of the run, is as fine.
    pub step: Option<f64>,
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
            return TimeStep::plain(
                whole,
                "Nothing on the sheet says how fast it moves: for an oscillator the largest step matters.",
            );
        };
        let step = fastest.time / PARTS;
        if step >= whole {
            return TimeStep::plain(whole, "");
        }
        let written = Quantity::said(step, "s");
        let points = span / step;
        let problem = (points > MOST_POINTS).then(|| {
            format!(
                "The fastest thing here, {} ({}), asks for a step of {written} and so for {:.0} million points: set \
                 the largest step, or a shorter time",
                fastest.from,
                Quantity::said(fastest.time, "s"),
                points / 1e6,
            )
        });
        TimeStep {
            step: Some(step),
            shown: format!("{written}, from {}", fastest.from),
            hint: String::new(),
            problem,
        }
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
            shown,
            hint: hint.to_string(),
            problem: None,
        }
    }
}

impl TimeRule {
    /// The times this rule finds in `params`, a param not set there taken from `starts`.
    pub fn times(&self, params: &Params, starts: &Params) -> Vec<f64> {
        let text = |name: &str| params.get(name).or_else(|| starts.get(name));
        let number = |name: &str| {
            text(name)
                .and_then(|text| Quantity::read(text))
                .map(|quantity| quantity.value())
        };
        match self {
            TimeRule::Time(name) => number(name).into_iter().collect(),
            TimeRule::Between([whole, part]) => match (number(whole), number(part)) {
                (Some(whole), Some(part)) => vec![whole - part],
                _ => Vec::new(),
            },
            TimeRule::Frequency(name) => number(name).map(|frequency| 1.0 / frequency).into_iter().collect(),
            TimeRule::Shares([frequency, share]) => match (number(frequency), number(share)) {
                (Some(frequency), Some(share)) => {
                    let high = share / 100.0 / frequency;
                    vec![high, 1.0 / frequency - high]
                }
                _ => Vec::new(),
            },
            TimeRule::Points(name) => {
                let times: Vec<f64> = text(name)
                    .into_iter()
                    .flat_map(|points| points.split(','))
                    .filter_map(|point| Quantity::read(point.split_whitespace().next()?))
                    .map(|quantity| quantity.value())
                    .collect();
                times
                    .windows(2)
                    .filter_map(|pair| Some(pair.last()? - pair.first()?))
                    .collect()
            }
        }
    }
}
