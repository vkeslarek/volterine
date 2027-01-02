//! What the run of a design asks of Piperine, and what is to be made of its rows.

use std::collections::{HashMap, HashSet};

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
use crate::time_step::{Fastest, RUN_PARTS, TimeStep};

/// The stretches a run that goes until it is stopped keeps, while the person writes no time.
const STRETCHES_KEPT: f64 = 10.0;

/// The least time a live run goes at a time, in seconds.
const LIVE_STRETCH: f64 = 1e-3;

/// The times of the slowest thing of a drawing that a live run goes at a time.
const SLOWEST_STRETCHED: f64 = 5.0;

/// A field of the built-in setup: its id, what it is called, its unit and what is said when it is empty.
struct Field {
    /// The id.
    id: &'static str,
    /// What it is called.
    title: &'static str,
    /// Its unit.
    unit: &'static str,
    /// What is asked for when it holds nothing.
    asks: &'static str,
}

impl Field {
    /// The temperature.
    const TEMPERATURE: Field = Field::new("temperature", "Temperature", "°C", "Say the temperature");
    /// The end of a transient.
    const STOP: Field = Field::new("stop", "Stop time", "s", "Say how long to simulate");
    /// Its largest step.
    const MAX_STEP: Field = Field::new("max_step", "Largest step", "s", "Say the largest step");
    /// The smallest detail of a fast one.
    const DETAIL: Field = Field::new("fast_step", "Smallest detail", "s", "Say the smallest detail");
    /// The start of an AC sweep.
    const FROM_HERTZ: Field = Field::new("from", "From", "Hz", "Say where the sweep starts");
    /// Its end.
    const TO_HERTZ: Field = Field::new("to", "To", "Hz", "Say where the sweep ends");
    /// Its points.
    const PER_DECADE: Field = Field::new("per_decade", "Points per decade", "", "Say how many points a decade");
    /// The start of a DC sweep.
    const FROM: Field = Field::new("from", "From", "V or A", "Say where the sweep starts");
    /// Its end.
    const TO: Field = Field::new("to", "To", "V or A", "Say where the sweep ends");
    /// Its step.
    const STEP: Field = Field::new("step", "Sweep step", "V or A", "Say the step of the sweep");

    /// The field `id`.
    const fn new(id: &'static str, title: &'static str, unit: &'static str, asks: &'static str) -> Field {
        Field { id, title, unit, asks }
    }
}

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
    /// The number typed as `text` in `field` of the setup of `analysis`.
    fn number(&mut self, analysis: Analysis, field: &Field, text: &str) -> Option<f64> {
        let value = Quantity::read(text).map(|quantity| quantity.value());
        let title = field.title;
        let message = match value {
            None if text.trim().is_empty() => field.asks.to_string(),
            None => format!("{title}: “{text}” is not a number"),
            Some(_) => match Quantity::misfit(text, field.unit) {
                Some(why) => format!("{title}: “{text}” is not taken: {why}"),
                None => return value,
            },
        };
        self.issues.push(Issue::sheet(message).set_in(analysis, field.id));
        None
    }

    /// Makes `order` a transient that goes until it is stopped. Its largest step is written, since Piperine's own
    /// would grow with the stop as the stop is moved on.
    fn endless(&mut self, order: &mut RunOrder) {
        let Some(stop) = order.stop else { return };
        order.max_step = order.max_step.or(Some(stop / RUN_PARTS));
        order.endless = Some(stop * STRETCHES_KEPT);
    }

    /// The fast step of a fast transient of `stop` seconds.
    fn detail(&mut self, catalog: &Catalog, stop: f64) -> f64 {
        let typed = self.design.run.transient.fast_step.trim();
        let asked = (!typed.is_empty())
            .then(|| self.number(Analysis::Transient, &Field::DETAIL, typed))
            .flatten();
        if asked.is_some_and(|step| step <= 0.0) {
            let message = format!("Smallest detail: “{typed}” must be longer than no time");
            let issue = Issue::sheet(message).set_in(Analysis::Transient, Field::DETAIL.id);
            self.issues.push(issue);
        }
        FastDetail::of(self.design, catalog, stop, asked, self.columns).step
    }

    /// Puts into `order` what a transient is asked. A live run reads no stop time: it goes on by stretches that the
    /// drawing gives.
    fn transient(&mut self, order: &mut RunOrder, catalog: &Catalog) {
        let transient = &self.design.run.transient;
        let analysis = Analysis::Transient;
        order.stop = if transient.live {
            let slowest = Fastest::slowest(self.design, catalog).unwrap_or(0.0);
            Some((SLOWEST_STRETCHED * slowest).max(LIVE_STRETCH))
        } else {
            self.number(analysis, &Field::STOP, &transient.stop)
        };
        if !transient.max_step.trim().is_empty() {
            order.max_step = self.number(analysis, &Field::MAX_STEP, &transient.max_step);
            let long = TimeStep::too_long(&transient.max_step, &transient.stop).filter(|_| !transient.live);
            let long = long.map(|long| Issue::sheet(long).set_in(analysis, Field::MAX_STEP.id));
            self.issues.extend(long);
        } else if let Some(span) = order.stop {
            let automatic = TimeStep::of(self.design, catalog, span);
            order.max_step = automatic.step;
            let problem = automatic.problem.filter(|_| !transient.live);
            let problem = problem.map(|problem| Issue::sheet(problem).set_in(analysis, Field::MAX_STEP.id));
            self.issues.extend(problem);
        }
        if transient.live {
            self.endless(order);
        }
        if transient.fast {
            order.fast_step = order.stop.map(|stop| self.detail(catalog, stop));
        }
    }

    /// The order of `analysis`, its signals left out.
    fn order(&mut self, analysis: Analysis, catalog: &Catalog) -> RunOrder {
        let settings = &self.design.run;
        let mut order = RunOrder {
            analysis: analysis.simulator_name().to_string(),
            temperature: self.number(analysis, &Field::TEMPERATURE, &settings.temperature),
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
            Analysis::Transient => self.transient(&mut order, catalog),
            Analysis::Ac => {
                order.from = self.number(analysis, &Field::FROM_HERTZ, &settings.ac.from);
                order.to = self.number(analysis, &Field::TO_HERTZ, &settings.ac.to);
                let per_decade = self.number(analysis, &Field::PER_DECADE, &settings.ac.per_decade);
                order.per_decade = per_decade.map(RunPlan::count);
            }
            Analysis::Dc => {
                order.from = self.number(analysis, &Field::FROM, &settings.dc.from);
                order.to = self.number(analysis, &Field::TO, &settings.dc.to);
                order.step = self.number(analysis, &Field::STEP, &settings.dc.step);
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

    /// The faults of the fields of the setup of `analysis` of `design`: what keeps a run from starting, found before
    /// one is made.
    pub fn faults(design: &Design, catalog: &Catalog, analysis: Analysis) -> Vec<Issue> {
        let mut settings = Settings {
            design,
            issues: Vec::new(),
            columns: None,
        };
        let order = settings.order(analysis, catalog);
        let mut issues = settings.issues;
        if issues.is_empty()
            && AnalysisRequest::serves(analysis)
            && let Err(more) = AnalysisRequest::of(design, catalog, analysis, order)
        {
            issues = more;
        }
        issues.retain(|issue| issue.setting.is_some());
        issues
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

    /// The source of the circuit of `design`, probes left out: a probe only looks. With a generator that reads the
    /// project, the numbers of its table files are in it, so that a file edited by hand makes another circuit.
    pub fn circuit(design: &Design, generator: &Generator<'_>) -> String {
        let mut unprobed = design.clone();
        unprobed.probes.clear();
        // Live or not, it is one circuit.
        unprobed.run.transient.live = false;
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
            // A live run shows the level of the wires of one bit on the sheet, so it records them.
            let bits = source.net_signals.iter().filter(|net| net.bits == Some(1)).count();
            let followed = design.follows_levels(bits);
            let levels = |net: &&PrintSignal| followed && net.bits == Some(1);
            asked.extend(source.net_signals.iter().filter(levels).cloned());
            // A voltage probe records its net, so that a click on the net finds it; so does a part that shows it.
            let netlist = Netlist::of(design, catalog);
            let shown = netlist.shown_nets(design, catalog);
            let probed = source.net_signals.iter().filter(|net| !levels(net)).filter(|net| {
                let reads = |probe: &PrintSignal| probe.kind == SignalKind::Voltage && probe.signal == net.signal;
                shown.contains(net.signal.as_str()) || asked.iter().any(reads)
            });
            let probed: Vec<PrintSignal> = probed.cloned().collect();
            asked.extend(probed);
        }
        if analysis == Analysis::Transient {
            RunPlan::of_the_moment(design, catalog, source, &mut asked);
        }
        let without = |signal: &PrintSignal| analysis == Analysis::Ac && signal.no_small_signal.is_some();
        let (held, mut signals): (Vec<PrintSignal>, Vec<PrintSignal>) = asked.into_iter().partition(without);
        if signals.is_empty() && !held.is_empty() {
            // Only held wires were asked for: the rest of the circuit is shown in their place.
            signals.extend(source.net_signals.iter().filter(|net| !without(net)).cloned());
        }
        (signals, held)
    }

    /// Adds what a live run records beside what is asked, for the sheet to show the values of the moment: the voltage
    /// of every analog net, and the current into every part that has one current, each up to so many.
    fn of_the_moment(design: &Design, catalog: &Catalog, source: &GeneratedSource, asked: &mut Vec<PrintSignal>) {
        if design.follows_voltages(source.net_signals.len()) {
            let held: HashSet<String> = asked.iter().map(|each| each.signal.clone()).collect();
            let analog = source.net_signals.iter().filter(|net| net.bits.is_none());
            asked.extend(analog.filter(|net| !held.contains(&net.signal)).cloned());
        }
        let netlist = Netlist::of(design, catalog);
        let parts = design
            .components
            .iter()
            .filter(|part| netlist.has_one_current(part, catalog));
        let parts: Vec<_> = parts.collect();
        if !design.follows_currents(parts.len()) {
            return;
        }
        asked.extend(parts.into_iter().filter_map(|part| {
            let terminal = Netlist::terminals(part, catalog).into_iter().next()?;
            let signal = format!("i({})", part.name);
            Some(PrintSignal {
                label: signal.clone(),
                signal,
                unit: "A".to_string(),
                kind: SignalKind::Current,
                terminals: vec![terminal.id],
                probe: None,
                changes: None,
                states: Vec::new(),
                bits: None,
                no_small_signal: None,
            })
        }));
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
        if analysis == Analysis::Transient && !design.run.transient.live && RunPlan::is_coarse(design) {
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
