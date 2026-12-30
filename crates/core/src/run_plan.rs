//! What the run of a design asks of Piperine, and what is to be made of its rows.

use std::collections::HashMap;

use crate::analysis::request::AnalysisRequest;
use crate::catalog::Catalog;
use crate::clock_pace::ClockPace;
use crate::design::{Analysis, Component, Design};
use crate::fast_detail::FastDetail;
use crate::generator::{GeneratedSource, Generator, PrintSignal};
use crate::issue::Issue;
use crate::netlist::{GROUND, NaturalOrder, Netlist};
use crate::piperine::RunOrder;
use crate::quantity::Quantity;
use crate::results::device_plan::{DevicePlan, PlannedDevice, PlannedTerminal};
use crate::results::manifest::{ScaleEntry, SignalKind};
use crate::results::recording::{DISK_FLOOR, PlannedSignal, Recording};
use crate::time_step::RUN_PARTS;
use crate::time_step::TimeStep;

/// The stretches a run that goes until it is stopped keeps, while the person writes no time.
const STRETCHES_KEPT: f64 = 10.0;

/// The settings of one analysis read as numbers, with the faults met.
struct Settings<'design> {
    /// The design.
    design: &'design Design,
    /// The faults.
    issues: Vec<Issue>,
    /// The device pixels across the widest plot of the transient, when the page tells.
    columns: Option<usize>,
}

impl Settings<'_> {
    /// The number of the setting `name`, in `unit`, typed as `text`.
    fn number(&mut self, text: &str, name: &str, unit: &str) -> Option<f64> {
        let value = Quantity::read(text).map(|quantity| quantity.value());
        let why = match value {
            None => Some("is not a number".to_string()),
            Some(_) => Quantity::misfit(text, unit).map(|why| format!("is not taken: {why}")),
        };
        match why {
            Some(why) => {
                let message = format!("Run setting `{name}`: `{text}` {why}");
                self.issues.push(Issue::sheet(message));
                None
            }
            None => value,
        }
    }

    /// Makes `order` a transient that goes until it is stopped. Its largest step is written, since Piperine's own
    /// would grow with the stop as the stop is moved on.
    fn endless(&mut self, order: &mut RunOrder) {
        let Some(stop) = order.stop else { return };
        order.max_step = order.max_step.or(Some(stop / RUN_PARTS));
        let typed = self.design.run.transient.keep.trim();
        let keep = if typed.is_empty() {
            Some(stop * STRETCHES_KEPT)
        } else {
            self.number(typed, "keep the last", "s")
        };
        if keep.is_some_and(|keep| keep <= 0.0) {
            let message = format!("Run setting `keep the last`: `{typed}` must be longer than no time");
            self.issues.push(Issue::sheet(message));
        }
        order.endless = keep;
    }

    /// The fast step of a fast transient of `stop` seconds.
    fn detail(&mut self, catalog: &Catalog, stop: f64) -> f64 {
        let typed = self.design.run.transient.fast_step.trim();
        let asked = (!typed.is_empty())
            .then(|| self.number(typed, "smallest detail", "s"))
            .flatten();
        if asked.is_some_and(|step| step <= 0.0) {
            let message = format!("Run setting `smallest detail`: `{typed}` must be longer than no time");
            self.issues.push(Issue::sheet(message));
        }
        FastDetail::of(self.design, catalog, stop, asked, self.columns).step
    }

    /// The order of `analysis`, its signals left out.
    fn order(&mut self, analysis: Analysis, catalog: &Catalog) -> RunOrder {
        let settings = &self.design.run;
        let mut order = RunOrder {
            analysis: analysis.simulator_name().to_string(),
            temperature: self.number(&settings.temperature, "temperature", "°C"),
            ..RunOrder::default()
        };
        match analysis {
            Analysis::Op
            | Analysis::Noise
            | Analysis::Sp
            | Analysis::Pz
            | Analysis::Tf
            | Analysis::Sens
            | Analysis::Pss => {}
            Analysis::Transient => {
                order.stop = self.number(&settings.transient.stop, "stop", "s");
                if !settings.transient.max_step.trim().is_empty() {
                    order.max_step = self.number(&settings.transient.max_step, "largest step", "s");
                    let long = TimeStep::too_long(&settings.transient.max_step, &settings.transient.stop);
                    self.issues.extend(long.map(Issue::sheet));
                } else if let Some(span) = order.stop {
                    let automatic = TimeStep::of(self.design, catalog, span);
                    order.max_step = automatic.step;
                    self.issues.extend(automatic.problem.map(Issue::sheet));
                }
                if settings.transient.endless {
                    self.endless(&mut order);
                }
                if settings.transient.fast {
                    order.fast_step = order.stop.map(|stop| self.detail(catalog, stop));
                }
            }
            Analysis::Ac => {
                order.from = self.number(&settings.ac.from, "from", "Hz");
                order.to = self.number(&settings.ac.to, "to", "Hz");
                order.per_decade = self
                    .number(&settings.ac.per_decade, "points per decade", "")
                    .map(RunPlan::count);
            }
            Analysis::Dc => {
                order.from = self.number(&settings.dc.from, "from", "V or A");
                order.to = self.number(&settings.dc.to, "to", "V or A");
                order.step = self.number(&settings.dc.step, "step", "V or A");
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
    /// The run of `analysis` of `design`, whose source is `source`; the widest plot of a transient is `columns` device
    /// pixels across.
    pub fn of(
        design: &Design,
        analysis: Analysis,
        source: &GeneratedSource,
        generator: &Generator<'_>,
        columns: Option<usize>,
    ) -> Result<RunPlan, Vec<Issue>> {
        let catalog = generator.catalog();
        let mut settings = Settings {
            design,
            issues: Vec::new(),
            columns,
        };
        let mut order = settings.order(analysis, catalog);
        let mut issues = settings.issues;
        if AnalysisRequest::serves(analysis) {
            return RunPlan::of_form(design, analysis, source, generator, order, issues);
        }
        let (signals, held) = RunPlan::signals(design, catalog, analysis, source);
        if signals.is_empty() {
            issues.push(Issue::sheet(RunPlan::nothing_to_record(source, &held)));
        }
        let planned = RunPlan::planned(design, analysis, signals, &mut order);
        if !issues.is_empty() {
            return Err(issues);
        }
        let parts = match analysis {
            Analysis::Op => RunPlan::parts(design, catalog, source, &mut order),
            Analysis::Transient
            | Analysis::Ac
            | Analysis::Dc
            | Analysis::Noise
            | Analysis::Sp
            | Analysis::Pz
            | Analysis::Tf
            | Analysis::Sens
            | Analysis::Pss => DevicePlan::default(),
        };
        let recording = Recording {
            signals: planned,
            scale: RunPlan::scale(analysis, order.sweep.as_deref(), design, catalog),
            circuit: RunPlan::circuit(design, generator),
            notes: RunPlan::notes(design, analysis, &held, catalog),
            disk_floor: DISK_FLOOR,
            parts,
            from_columns: false,
            table: None,
        };
        Ok(RunPlan { order, recording })
    }

    /// The run of an analysis of the catalog. A periodic steady state records what a transient does; a sweep over
    /// frequency names its signals in its columns; a table has none.
    fn of_form(
        design: &Design,
        analysis: Analysis,
        source: &GeneratedSource,
        generator: &Generator<'_>,
        base: RunOrder,
        mut issues: Vec<Issue>,
    ) -> Result<RunPlan, Vec<Issue>> {
        if !issues.is_empty() {
            return Err(issues);
        }
        let request = AnalysisRequest::of(design, generator.catalog(), analysis, base)?;
        let mut order = request.order;
        let signals = match analysis {
            Analysis::Pss => {
                let (signals, held) = RunPlan::signals(design, generator.catalog(), analysis, source);
                if signals.is_empty() {
                    issues.push(Issue::sheet(RunPlan::nothing_to_record(source, &held)));
                }
                RunPlan::planned(design, analysis, signals, &mut order)
            }
            Analysis::Op
            | Analysis::Dc
            | Analysis::Ac
            | Analysis::Transient
            | Analysis::Noise
            | Analysis::Sp
            | Analysis::Pz
            | Analysis::Tf
            | Analysis::Sens => Vec::new(),
        };
        if !issues.is_empty() {
            return Err(issues);
        }
        let recording = Recording {
            signals,
            scale: request.scale,
            circuit: RunPlan::circuit(design, generator),
            notes: RunPlan::held(analysis, source),
            disk_floor: DISK_FLOOR,
            parts: DevicePlan::default(),
            from_columns: matches!(analysis, Analysis::Noise | Analysis::Sp),
            table: request.table,
        };
        Ok(RunPlan { order, recording })
    }

    /// The line that says which kind of wire a small-signal analysis holds, when the drawing has one.
    fn held(analysis: Analysis, source: &GeneratedSource) -> Vec<String> {
        if analysis == Analysis::Pss {
            return Vec::new();
        }
        let held = source.net_signals.iter().find_map(|net| net.no_small_signal.as_deref());
        held.map(|kind| format!("A {kind} wire is held at its operating point."))
            .into_iter()
            .collect()
    }

    /// What is recorded of `signals`, each asked for once in `order`.
    fn planned(
        design: &Design,
        analysis: Analysis,
        signals: Vec<PrintSignal>,
        order: &mut RunOrder,
    ) -> Vec<PlannedSignal> {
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
                states: signal.states.clone(),
                bits: signal.bits,
                name: signal.label,
                unit: signal.unit,
                kind: signal.kind,
                terminals: signal
                    .terminals
                    .iter()
                    .map(|each| design.lasting_terminal(each))
                    .collect(),
                probe: signal.probe,
                print,
                changes: signal.changes.filter(|_| analysis == Analysis::Transient),
            });
        }
        planned
    }

    /// The parts an operating point reads: the current of each part of two terminals, and of the others the current
    /// into each terminal, from the meter the source puts in series with it, and the voltage of its net.
    fn parts(design: &Design, catalog: &Catalog, source: &GeneratedSource, order: &mut RunOrder) -> DevicePlan {
        let netlist = Netlist::of(design, catalog);
        let meters: HashMap<&str, &str> = source
            .meters
            .iter()
            .map(|meter| (meter.terminal.as_str(), meter.instance.as_str()))
            .collect();
        let mut asked = |signal: String| {
            order.print.iter().position(|each| *each == signal).unwrap_or_else(|| {
                order.print.push(signal);
                order.print.len() - 1
            })
        };
        let mut devices = Vec::with_capacity(design.components.len());
        for component in &design.components {
            let one = netlist.has_one_current(component, catalog);
            let current = one.then(|| asked(format!("i({})", component.name)));
            let mut terminals = Vec::new();
            for terminal in Netlist::terminals(component, catalog) {
                let Some(meter) = meters.get(terminal.id.as_str()) else {
                    continue;
                };
                let joined = netlist.terminal_nets.get(&terminal.id);
                let net = joined.filter(|net| *net != GROUND);
                terminals.push(PlannedTerminal {
                    port: terminal.port,
                    net: joined.cloned().unwrap_or_default(),
                    current: asked(format!("i({meter})")),
                    voltage: net.map(|net| asked(net.clone())),
                });
            }
            devices.push(PlannedDevice {
                id: component.identity().to_string(),
                name: component.name.clone(),
                part: component.part.clone(),
                model: component.model.clone(),
                current,
                terminals,
            });
        }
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
            columns: None,
        };
        let order = settings.order(analysis, catalog);
        if !settings.issues.is_empty() {
            return None;
        }
        if AnalysisRequest::serves(analysis) {
            return AnalysisRequest::of(design, catalog, analysis, order)
                .ok()
                .map(|request| request.order);
        }
        Some(order)
    }

    /// The source of the circuit of `design`, probes left out: a probe only looks. With a generator that reads the
    /// project, the numbers of its table files are in it, so that a file edited by hand makes another circuit.
    pub fn circuit(design: &Design, generator: &Generator<'_>) -> String {
        let mut unprobed = design.clone();
        unprobed.probes.clear();
        generator.generate(&unprobed, "design").text
    }

    /// Why there is nothing to record.
    fn nothing_to_record(source: &GeneratedSource, held: &[PrintSignal]) -> String {
        if source.net_signals.is_empty() {
            "The design has no net to show".to_string()
        } else if !held.is_empty() {
            "Nothing here has a curve in an AC run: run a transient to see these wires".to_string()
        } else {
            "Only probes are recorded here and there is none: put a probe, or record every net".to_string()
        }
    }

    /// The nets and probes a run records, an operating point giving them all; and apart those it was asked for that
    /// have no curve in this analysis, which holds their wires at the operating point.
    fn signals(
        design: &Design,
        catalog: &Catalog,
        analysis: Analysis,
        source: &GeneratedSource,
    ) -> (Vec<PrintSignal>, Vec<PrintSignal>) {
        let every = design.records_every_net(source.net_signals.len());
        let mut asked = source.probe_signals.clone();
        if every || analysis == Analysis::Op {
            asked.extend(source.net_signals.iter().cloned());
        } else {
            // A net that holds one of a few things is recorded whatever is asked: what it holds is told of.
            asked.extend(source.net_signals.iter().filter(|net| !net.states.is_empty()).cloned());
            // A voltage probe records its net, so that a click on the net finds it; so does a part that shows it.
            let netlist = Netlist::of(design, catalog);
            let shown = netlist.shown_nets(design, catalog);
            let probed = source.net_signals.iter().filter(|net| {
                let reads = |probe: &PrintSignal| probe.kind == SignalKind::Voltage && probe.signal == net.signal;
                shown.contains(net.signal.as_str()) || asked.iter().any(reads)
            });
            let probed: Vec<PrintSignal> = probed.cloned().collect();
            asked.extend(probed);
        }
        let without = |signal: &PrintSignal| analysis == Analysis::Ac && signal.no_small_signal.is_some();
        let (held, mut signals): (Vec<PrintSignal>, Vec<PrintSignal>) = asked.into_iter().partition(without);
        if signals.is_empty() && !held.is_empty() {
            // Only held wires were asked for: the rest of the circuit is shown in their place.
            signals.extend(source.net_signals.iter().filter(|net| !without(net)).cloned());
        }
        (signals, held)
    }

    /// The scale of the rows of `analysis`.
    fn scale(analysis: Analysis, sweep: Option<&str>, design: &Design, catalog: &Catalog) -> Option<ScaleEntry> {
        let (name, unit) = match analysis {
            Analysis::Op
            | Analysis::Noise
            | Analysis::Sp
            | Analysis::Pz
            | Analysis::Tf
            | Analysis::Sens
            | Analysis::Pss => return None,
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
    fn notes(design: &Design, analysis: Analysis, held: &[PrintSignal], catalog: &Catalog) -> Vec<String> {
        let stimulated = design
            .components
            .iter()
            .any(|component| component.params.contains_key("acmag"));
        let mut notes = Vec::new();
        if analysis == Analysis::Transient && RunPlan::is_coarse(design) {
            notes.push(
                "The largest step is more than a 100th of the run: fast changes are missed between the points."
                    .to_string(),
            );
        }
        if analysis == Analysis::Transient {
            notes.extend(ClockPace::new(design, &Netlist::of(design, catalog), catalog).note());
        }
        if analysis == Analysis::Dc {
            notes.extend(RunPlan::without_delays(design, catalog));
        }
        if analysis == Analysis::Ac && !stimulated {
            notes.push("No source has `acmag`: the small-signal stimulus is zero.".to_string());
        }
        notes.extend(RunPlan::without_curves(held));
        notes
    }

    /// The line that says what a DC sweep does with parts that keep a value.
    fn without_delays(design: &Design, catalog: &Catalog) -> Option<String> {
        let keeps = |component: &&Component| {
            let part = catalog.part(&component.part);
            part.is_some_and(|part| part.memory && !part.follows_at_rest)
        };
        let mut names: Vec<&str> = design
            .components
            .iter()
            .filter(keeps)
            .map(|each| each.name.as_str())
            .collect();
        names.sort_by_key(|name| NaturalOrder::key(name));
        let gate = if names.len() == 1 { "its clock" } else { "their clocks" };
        (!names.is_empty()).then(|| {
            format!(
                "No delay acts in a DC sweep: {} may take a new value a step early when a gate stands in {gate}.",
                names.join(", ")
            )
        })
    }

    /// Whether the largest step written is larger than the simulator's own, which leaves fewer points than an empty field.
    fn is_coarse(design: &Design) -> bool {
        let value = |text: &str| Quantity::read(text).map(|quantity| quantity.value());
        let transient = &design.run.transient;
        let steps = value(&transient.max_step).zip(value(&transient.stop));
        steps.is_some_and(|(step, stop)| step > stop / RUN_PARTS)
    }

    /// The line that says which probes have no curve, their wires being held at the operating point.
    fn without_curves(held: &[PrintSignal]) -> Option<String> {
        let probed: Vec<&PrintSignal> = held.iter().filter(|signal| signal.probe.is_some()).collect();
        let kind = probed.first()?.no_small_signal.as_deref()?;
        let names: Vec<String> = probed.iter().map(|signal| format!("`{}`", signal.label)).collect();
        let names = names.join(", ");
        Some(format!(
            "No curve for {names}: an AC run holds a {kind} wire at its operating point."
        ))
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
