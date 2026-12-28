//! What the run of a design asks of Piperine, and what is to be made of its rows.

use crate::catalog::Catalog;
use crate::design::{Analysis, Design, RecordChoice};
use crate::generator::{GeneratedSource, Generator, PrintSignal};
use crate::issue::Issue;
use crate::netlist::{GROUND, NaturalOrder, Netlist};
use crate::piperine::RunOrder;
use crate::quantity::Quantity;
use crate::results::device_plan::{DevicePlan, PlannedDevice};
use crate::results::manifest::{ScaleEntry, SignalKind};
use crate::results::recording::{DISK_FLOOR, PlannedSignal, Recording};

/// Nets up to which a run records every one.
const MOST_NETS: usize = 32;

/// The settings of one analysis read as numbers, with the faults met.
struct Settings<'design> {
    /// The design.
    design: &'design Design,
    /// The faults.
    issues: Vec<Issue>,
}

impl Settings<'_> {
    /// The number of the setting `name` typed as `text`.
    fn number(&mut self, text: &str, name: &str) -> Option<f64> {
        let value = Quantity::read(text).map(|quantity| quantity.value());
        if value.is_none() {
            let message = format!("Run setting `{name}`: `{text}` is not a number");
            self.issues.push(Issue::sheet(message));
        }
        value
    }

    /// The order of `analysis`, its signals left out.
    fn order(&mut self, analysis: Analysis, catalog: &Catalog) -> RunOrder {
        let settings = &self.design.run;
        let mut order = RunOrder {
            analysis: analysis.simulator_name().to_string(),
            temperature: self.number(&settings.temperature, "temperature"),
            ..RunOrder::default()
        };
        match analysis {
            Analysis::Op => {}
            Analysis::Transient => order.stop = self.number(&settings.transient.stop, "stop"),
            Analysis::Ac => {
                order.from = self.number(&settings.ac.from, "from");
                order.to = self.number(&settings.ac.to, "to");
                order.per_decade = self
                    .number(&settings.ac.per_decade, "points per decade")
                    .map(RunPlan::count);
            }
            Analysis::Dc => {
                order.from = self.number(&settings.dc.from, "from");
                order.to = self.number(&settings.dc.to, "to");
                order.step = self.number(&settings.dc.step, "step");
                order.sweep = RunPlan::sweep(self.design, catalog);
                if order.sweep.is_none() {
                    self.issues.push(Issue::sheet("A DC sweep needs a source to sweep"));
                }
            }
        }
        order
    }
}

/// A run made ready.
pub struct RunPlan {
    /// What Piperine is asked.
    pub order: RunOrder,
    /// What is made of its rows.
    pub recording: Recording,
}

impl RunPlan {
    /// The run of `analysis` of `design`, whose source is `source`.
    pub fn of(
        design: &Design,
        analysis: Analysis,
        source: &GeneratedSource,
        catalog: &Catalog,
    ) -> Result<RunPlan, Vec<Issue>> {
        let mut settings = Settings {
            design,
            issues: Vec::new(),
        };
        let mut order = settings.order(analysis, catalog);
        let mut issues = settings.issues;
        let signals = RunPlan::signals(design, analysis, source);
        if signals.is_empty() {
            issues.push(Issue::sheet(RunPlan::nothing_to_record(source)));
        }
        let mut planned = Vec::with_capacity(signals.len());
        for signal in signals {
            let print = match order.print.iter().position(|each| *each == signal.signal) {
                Some(place) => place,
                None => {
                    order.print.push(signal.signal.clone());
                    order.print.len() - 1
                }
            };
            planned.push(PlannedSignal {
                name: signal.label,
                unit: signal.unit.to_string(),
                kind: signal.kind,
                terminals: signal
                    .terminals
                    .iter()
                    .map(|each| design.lasting_terminal(each))
                    .collect(),
                probe: signal.probe,
                print,
            });
        }
        if !issues.is_empty() {
            return Err(issues);
        }
        let parts = match analysis {
            Analysis::Op => RunPlan::parts(design, catalog, &mut order),
            Analysis::Transient | Analysis::Ac | Analysis::Dc => DevicePlan::default(),
        };
        let recording = Recording {
            signals: planned,
            scale: RunPlan::scale(analysis, order.sweep.as_deref(), design, catalog),
            circuit: RunPlan::circuit(design, catalog),
            notes: RunPlan::notes(design, analysis),
            disk_floor: DISK_FLOOR,
            parts,
        };
        Ok(RunPlan { order, recording })
    }

    /// The parts an operating point reads, the current of each part of two terminals added to `order`; a model's
    /// values are added when Piperine has named them.
    fn parts(design: &Design, catalog: &Catalog, order: &mut RunOrder) -> DevicePlan {
        let mut devices = Vec::with_capacity(design.components.len());
        for component in &design.components {
            let two = catalog
                .part(&component.part)
                .is_some_and(|part| part.ports.len() == 2 && part.ties.is_empty());
            let current = two.then(|| {
                order.print.push(format!("i({})", component.name));
                order.print.len() - 1
            });
            devices.push(PlannedDevice {
                id: component.identity().to_string(),
                name: component.name.clone(),
                model: component.model.clone(),
                current,
                values: Vec::new(),
            });
        }
        let netlist = Netlist::of(design, catalog);
        let mut grounded: Vec<String> = netlist
            .terminal_nets
            .iter()
            .filter(|(_, net)| *net == GROUND)
            .map(|(terminal, _)| design.lasting_terminal(terminal))
            .collect();
        grounded.sort();
        DevicePlan { devices, grounded }
    }

    /// The order `analysis` of `design` would be given now, signals left out; none when its settings are not numbers.
    pub fn settings_of(design: &Design, analysis: Analysis, catalog: &Catalog) -> Option<RunOrder> {
        let mut settings = Settings {
            design,
            issues: Vec::new(),
        };
        let order = settings.order(analysis, catalog);
        settings.issues.is_empty().then_some(order)
    }

    /// The source of the circuit of `design`, probes left out: a probe only looks.
    pub fn circuit(design: &Design, catalog: &Catalog) -> String {
        let mut unprobed = design.clone();
        unprobed.probes.clear();
        Generator::new(catalog).generate(&unprobed, "design").text
    }

    /// Why there is nothing to record.
    fn nothing_to_record(source: &GeneratedSource) -> String {
        if source.net_signals.is_empty() {
            "The design has no net to show".to_string()
        } else {
            "Only probes are recorded here and there is none: put a probe, or record every net".to_string()
        }
    }

    /// The nets and probes a run records; an operating point gives them all.
    fn signals(design: &Design, analysis: Analysis, source: &GeneratedSource) -> Vec<PrintSignal> {
        let every = match design.run.record {
            Some(RecordChoice::All) => true,
            Some(RecordChoice::Probes) => false,
            None => source.net_signals.len() <= MOST_NETS,
        };
        let mut signals = source.probe_signals.clone();
        if every || analysis == Analysis::Op {
            signals.extend(source.net_signals.iter().cloned());
        } else {
            // A voltage probe records its net, so that a click on the net finds it.
            let probed = source.net_signals.iter().filter(|net| {
                let reads = |probe: &PrintSignal| probe.kind == SignalKind::Voltage && probe.signal == net.signal;
                signals.iter().any(reads)
            });
            let probed: Vec<PrintSignal> = probed.cloned().collect();
            signals.extend(probed);
        }
        signals
    }

    /// The scale of the rows of `analysis`.
    fn scale(analysis: Analysis, sweep: Option<&str>, design: &Design, catalog: &Catalog) -> Option<ScaleEntry> {
        let (name, unit) = match analysis {
            Analysis::Op => return None,
            Analysis::Transient => ("time".to_string(), "s".to_string()),
            Analysis::Ac => ("frequency".to_string(), "Hz".to_string()),
            Analysis::Dc => {
                let sweep = sweep.unwrap_or_default();
                let unit = RunPlan::unit_of(sweep, design, catalog);
                (sweep.to_string(), unit)
            }
        };
        Some(ScaleEntry {
            name,
            unit,
            logarithmic: analysis == Analysis::Ac,
        })
    }

    /// The unit of the param `path`, such as `V1.dc`.
    fn unit_of(path: &str, design: &Design, catalog: &Catalog) -> String {
        let Some((component, param)) = path.split_once('.') else {
            return String::new();
        };
        let found = design
            .component(component)
            .and_then(|placed| catalog.module(&placed.model))
            .and_then(|module| module.param(param));
        found.map(|param| param.unit.clone()).unwrap_or_default()
    }

    /// What to tell with the result.
    fn notes(design: &Design, analysis: Analysis) -> Vec<String> {
        let stimulated = design
            .components
            .iter()
            .any(|component| component.params.contains_key("acmag"));
        if analysis == Analysis::Ac && !stimulated {
            vec!["No source has `acmag`: the small-signal stimulus is zero.".to_string()]
        } else {
            Vec::new()
        }
    }

    /// The points of a decade as a whole number.
    fn count(value: f64) -> u32 {
        let rounded = value.round().clamp(0.0, 1e6);
        format!("{rounded:.0}").parse().unwrap_or_default()
    }

    /// The param of a DC sweep: the chosen one, else the `dc` of the first source.
    fn sweep(design: &Design, catalog: &Catalog) -> Option<String> {
        if !design.run.dc.sweep.trim().is_empty() {
            return Some(design.run.dc.sweep.trim().to_string());
        }
        let mut sources: Vec<&str> = design
            .components
            .iter()
            .filter(|component| catalog.part(&component.part).is_some_and(|part| part.has_waveform))
            .map(|component| component.name.as_str())
            .collect();
        sources.sort_by_key(|name| NaturalOrder::key(name));
        sources.first().map(|name| format!("{name}.dc"))
    }
}
