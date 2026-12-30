//! The names of an expression as the drawing has them: `v(out)` is the net labelled `out`, the terminal `R1.p` or a
//! probe; `i(R1)` a current of the part; a bare name a probe, a quantity of the result or its scale.

use crate::catalog::Catalog;
use crate::design::{Design, Measures};
use crate::expression::unit::Unit;
use crate::expression::value::{Complex, Data, Held, Steps, Value};
use crate::netlist::{GROUND, Netlist};
use crate::results::manifest::{Manifest, SignalEntry, SignalKind};

/// Reads the column of a result.
pub trait Columns {
    /// Every row of column `number`.
    fn column(&self, number: usize) -> Result<Vec<f64>, String>;
    /// Every row of the scale.
    fn scale(&self) -> Result<Vec<f64>, String>;
}

/// The names of one result over one drawing.
pub struct Names<'result> {
    /// What the result holds.
    pub manifest: &'result Manifest,
    /// The drawing.
    pub design: &'result Design,
    /// The parts, which tell the terminals of each.
    pub catalog: &'result Catalog,
    /// Its nets.
    pub netlist: &'result Netlist,
    /// Its columns.
    pub columns: &'result dyn Columns,
    /// Whether a signal read so far has stretches without a number, its wires holding neither 0 nor 1.
    pub gaps: std::cell::Cell<bool>,
}

impl Names<'_> {
    /// The value of the signal `signal`: complex when it has a phase.
    fn read(&self, signal: &SignalEntry) -> Result<Value, String> {
        let unit = Unit::read(&signal.unit).ok_or_else(|| {
            let (name, unit) = (&signal.name, &signal.unit);
            format!("`{name}` is in {unit}, a unit that the arithmetic cannot follow.")
        })?;
        let magnitude = self.columns.column(signal.column)?;
        let wires = match signal.coded {
            Some(coded) => Some(Held {
                states: signal.states.clone(),
                codes: self.columns.column(coded)?,
            }),
            None => None,
        };
        if wires.is_some() && magnitude.iter().any(|value| value.is_nan()) {
            self.gaps.set(true);
        }
        let data = match signal.phase {
            Some(phase) => {
                let phase = self.columns.column(phase)?;
                let (real, imaginary) = magnitude
                    .iter()
                    .zip(&phase)
                    .map(|(magnitude, degrees)| Complex::polar(*magnitude, *degrees))
                    .map(|number| (number.real, number.imaginary))
                    .unzip();
                Data::Complex(real, imaginary)
            }
            None => Data::Real(magnitude),
        };
        Ok(Value {
            data,
            unit,
            bare: unit == Unit::NONE && signal.bits.is_none(),
            note: None,
            steps: signal.bits.map(Steps::Signal),
            wires,
        })
    }

    /// The signal of the probe called `name`.
    fn probed(&self, name: &str) -> Option<Result<&SignalEntry, String>> {
        let probe = self.design.probes.iter().find(|probe| probe.name == name)?;
        let found = self.manifest.signals.iter().find(|signal| {
            let current = signal.kind == SignalKind::Current;
            signal.probe.as_deref() == Some(probe.identity()) && current == (probe.measures == Measures::Current)
        });
        Some(found.ok_or_else(|| format!("`{name}` was not recorded: run again.")))
    }

    /// `component.port` of the drawing as the results tell it, by the identity of the part.
    fn identified(&self, terminal: &str) -> String {
        let (name, port) = terminal.split_once('.').unwrap_or((terminal, ""));
        let part = self.design.components.iter().find(|part| part.name == name);
        let id = part.map_or(name, |part| part.identity());
        format!("{id}.{port}")
    }

    /// The net that `name` names: by its label, else by a terminal on it.
    fn net(&self, name: &str) -> Option<&crate::netlist::Net> {
        let by_label = self.netlist.nets.iter().find(|net| !net.made && net.name == name);
        by_label.or_else(|| {
            let holds = |net: &&crate::netlist::Net| net.terminals.iter().any(|each| each == name);
            self.netlist.nets.iter().find(holds)
        })
    }

    /// The voltage, or the level of a digital net, that `name` names.
    pub fn voltage(&self, name: &str) -> Result<Value, String> {
        if name == GROUND {
            return Ok(Value::number(0.0, Unit::VOLT));
        }
        if let Some(net) = self.net(name) {
            if net.name == GROUND {
                return Ok(Value::number(0.0, Unit::VOLT));
            }
            let terminals: Vec<String> = net.terminals.iter().map(|each| self.identified(each)).collect();
            let on_it = self.manifest.signals.iter().filter(|signal| {
                signal.kind != SignalKind::Current && signal.terminals.iter().any(|each| terminals.contains(each))
            });
            let found = on_it.max_by_key(|signal| signal.kind == SignalKind::Net);
            let found = found.ok_or_else(|| format!("`{name}` was not recorded: put a probe on it and run again."))?;
            return self.read(found);
        }
        match self.probed(name) {
            Some(signal) => self.read(signal?),
            None => {
                let nets = self
                    .netlist
                    .nets
                    .iter()
                    .filter(|net| !net.made)
                    .map(|net| net.name.clone());
                let probes = self.design.probes.iter().map(|probe| probe.name.clone());
                Err(Names::unknown(name, "No net or probe", nets.chain(probes)))
            }
        }
    }

    /// The current that `name` names: of a probe, as it reads; of a part or one of its terminals, what enters that
    /// terminal, the first one for a part of two, wherever the probe sits.
    pub fn current(&self, name: &str) -> Result<Value, String> {
        if let Some(signal) = self.probed(name) {
            return self.read(signal?);
        }
        let (part, port) = name
            .split_once('.')
            .map_or((name, None), |(part, port)| (part, Some(port)));
        let Some(found) = self.design.components.iter().find(|each| each.name == part) else {
            let parts = self.design.components.iter().map(|each| each.name.clone());
            return Err(Names::unknown(part, "No part or probe", parts));
        };
        let terminals = Netlist::terminals(found, self.catalog);
        if port.is_none() && terminals.len() > 2 {
            let first = terminals.first().map_or(part, |terminal| terminal.id.as_str());
            return Err(format!(
                "`{part}` has more than two terminals: say which, as in `i({first})`."
            ));
        }
        let wanted = match port {
            Some(port) => terminals.iter().find(|terminal| terminal.port == port),
            None => terminals.first(),
        };
        let wanted = wanted.ok_or_else(|| format!("`{name}` is no terminal of `{part}`."))?;
        if let Some(signal) = self.entering(found.identity(), &wanted.port) {
            return self.read(signal);
        }
        // What enters one terminal of a part of two leaves by the other.
        let other = terminals.iter().find(|terminal| terminal.port != wanted.port);
        let two = self.netlist.has_one_current(found, self.catalog);
        let signal = other
            .filter(|_| two)
            .and_then(|other| self.entering(found.identity(), &other.port));
        let signal =
            signal.ok_or_else(|| format!("No current of `{name}` was recorded: put a current probe on it."))?;
        let read = self.read(signal)?;
        let zero = Complex::default();
        Ok(read.mapped(read.unit, read.is_complex(), |number| zero.minus(number)))
    }

    /// The current recorded as entering the terminal `port` of the part `id`.
    fn entering(&self, id: &str, port: &str) -> Option<&SignalEntry> {
        let terminal = format!("{id}.{port}");
        self.manifest
            .signals
            .iter()
            .find(|signal| signal.kind == SignalKind::Current && signal.terminals.first() == Some(&terminal))
    }

    /// The value of a bare name.
    pub fn bare(&self, name: &str) -> Result<Value, String> {
        if let Some(signal) = self.probed(name) {
            return self.read(signal?);
        }
        let quantity = |signal: &&SignalEntry| signal.kind == SignalKind::Quantity && signal.name == name;
        if let Some(signal) = self.manifest.signals.iter().find(quantity) {
            return self.read(signal);
        }
        if let Some(scale) = &self.manifest.scale {
            let same = name == scale.name || (name == "freq" && scale.name == "frequency");
            if same {
                let unit = Unit::read(&scale.unit);
                let unit = unit.ok_or_else(|| format!("The unit {} of the scale cannot be followed.", scale.unit))?;
                return Ok(Value::curve(self.columns.scale()?, unit));
            }
        }
        if name == "pi" {
            return Ok(Value::typed(std::f64::consts::PI));
        }
        if self.net(name).is_some() {
            return Err(format!("`{name}` is a net: write `v({name})` for its voltage."));
        }
        let probes = self.design.probes.iter().map(|probe| probe.name.clone());
        let quantities = self
            .manifest
            .signals
            .iter()
            .filter(|each| each.kind == SignalKind::Quantity);
        let scale = self.manifest.scale.iter().map(|scale| scale.name.clone());
        let known = probes.chain(quantities.map(|each| each.name.clone())).chain(scale);
        Err(Names::unknown(name, "Nothing", known))
    }

    /// What to say of a name that is nothing, with the nearest of `known` when one is near.
    fn unknown(name: &str, kind: &str, known: impl Iterator<Item = String>) -> String {
        let nearest = known
            .map(|each| (Names::distance(name, &each), each))
            .min()
            .filter(|(distance, each)| *distance <= 2 && *distance < each.chars().count().max(name.chars().count()));
        match nearest {
            Some((_, near)) => format!("{kind} is named `{name}`. Is it `{near}`?"),
            None => format!("{kind} is named `{name}`."),
        }
    }

    /// The least count of letters added, removed or changed that turns `one` into `two`.
    fn distance(one: &str, two: &str) -> usize {
        let two: Vec<char> = two.chars().collect();
        let mut row: Vec<usize> = (0..=two.len()).collect();
        for (place, letter) in one.chars().enumerate() {
            let mut before = row[0];
            row[0] = place + 1;
            for (column, other) in two.iter().enumerate() {
                let changed = before + usize::from(letter != *other);
                before = row[column + 1];
                row[column + 1] = changed.min(row[column] + 1).min(before + 1);
            }
        }
        row.last().copied().unwrap_or(0)
    }
}
