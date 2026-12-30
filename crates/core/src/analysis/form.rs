//! The form of one analysis: each field with what it holds now and what may be chosen, and what stops the run.

use std::collections::BTreeMap;

use serde::Serialize;

use crate::analysis::catalog::{AnalysisCatalog, AnalysisSpec, Exception, FieldKind, FieldSpec};
use crate::catalog::{Catalog, Part};
use crate::design::{Analysis, Component, Design, Measures};
use crate::issue::Issue;
use crate::loops::Loops;
use crate::netlist::{GROUND, NaturalOrder, Netlist};
use crate::piperine::ParamKind;
use crate::quantity::Quantity;

/// The choice of no source where one may be left out.
pub const NONE: &str = "none";

/// What a field may be set to.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Choice {
    /// What `design.json` keeps.
    pub value: String,
    /// What a person reads.
    pub title: String,
}

/// One field as the dialog shows it.
#[derive(Debug, Clone, Serialize)]
pub struct FormField {
    /// Its name.
    pub id: String,
    /// What the form calls it.
    pub title: String,
    /// Its unit.
    pub unit: String,
    /// What it holds.
    pub kind: FieldKind,
    /// Whether it is under `More`.
    pub more: bool,
    /// Whether it may be left empty.
    pub optional: bool,
    /// What it holds now: what was typed or chosen, else what the circuit gives.
    pub value: String,
    /// What may be chosen; empty for a number.
    pub choices: Vec<Choice>,
    /// What is wrong with what was typed in it.
    pub fault: Option<String>,
}

/// The form of an analysis of a design.
#[derive(Debug, Clone, Serialize)]
pub struct Form {
    /// Which analysis.
    pub analysis: Analysis,
    /// What the dialog calls it.
    pub title: String,
    /// What it tells.
    pub about: String,
    /// Its fields.
    pub fields: Vec<FormField>,
    /// What stops the run.
    pub problems: Vec<Issue>,
    /// What may make it fail.
    pub warnings: Vec<String>,
    /// The ports it is measured between, as they are numbered.
    pub ports: Vec<String>,
}

impl Form {
    /// What the field `id` holds; empty when the form has none.
    pub fn value(&self, id: &str) -> &str {
        self.fields
            .iter()
            .find(|field| field.id == id)
            .map_or("", |field| field.value.as_str())
    }

    /// The number of the field `id`; none when it is empty or no number.
    pub fn number(&self, id: &str) -> Option<f64> {
        Quantity::read(self.value(id)).map(|quantity| quantity.value())
    }
}

/// A port of the sheet.
pub struct SheetPort<'design> {
    /// Its part.
    pub component: &'design Component,
    /// Its number.
    pub number: u32,
}

/// What a form is made from.
pub struct Forms<'design> {
    /// The drawing.
    design: &'design Design,
    /// The catalog.
    catalog: &'design Catalog,
    /// Its nets.
    netlist: Netlist,
}

impl<'design> Forms<'design> {
    /// Forms of `design`.
    pub fn of(design: &'design Design, catalog: &'design Catalog) -> Forms<'design> {
        Forms {
            design,
            catalog,
            netlist: Netlist::of(design, catalog),
        }
    }

    /// The nets of the drawing.
    pub fn netlist(&self) -> &Netlist {
        &self.netlist
    }

    /// The form of every analysis the catalog has.
    pub fn every(&self, analyses: &AnalysisCatalog) -> Vec<Form> {
        analyses.analyses.iter().map(|spec| self.form(spec, analyses)).collect()
    }

    /// The form of `spec`.
    pub fn form(&self, spec: &AnalysisSpec, analyses: &AnalysisCatalog) -> Form {
        let chosen = self.design.run.fields.get(&spec.id);
        let mut problems = Vec::new();
        let fields: Vec<FormField> = spec
            .fields
            .iter()
            .map(|field| self.field(field, chosen, analyses, &mut problems))
            .collect();
        let mut fields: Vec<FormField> = fields;
        self.check(spec.id, &mut fields, &mut problems);
        let ports = if spec.ports {
            self.listed(&mut problems)
        } else {
            Vec::new()
        };
        for (component, what, why) in self.excepted(&spec.refuses) {
            let message = format!("{} cannot treat {} ({what}): {why}", spec.title, component.name);
            // One reason for one part: what keeps it out of the analysis is said, and no lesser fault of it.
            problems.retain(|problem| problem.element.as_deref() != Some(component.name.as_str()));
            problems.push(Issue::element(&component.name, message));
        }
        let warnings = self
            .excepted(&spec.warns)
            .map(|(component, what, why)| format!("{} is {what}: {why}", component.name))
            .collect();
        Form {
            analysis: spec.id,
            title: spec.title.clone(),
            about: spec.about.clone(),
            fields,
            problems,
            warnings,
            ports,
        }
    }

    /// The parts that one of `exceptions` names, each with what of it is named and the reason.
    fn excepted<'list>(
        &self,
        exceptions: &'list [Exception],
    ) -> impl Iterator<Item = (&'design Component, String, &'list str)> {
        let looped = Loops::of(self.design, &self.netlist, self.catalog);
        let looped = looped.latching_names();
        let mut found: Vec<(&Component, String, &str)> = self
            .design
            .components
            .iter()
            .filter_map(|component| {
                let (what, held) = exceptions.iter().find_map(|exception| {
                    let on_loop = exception.closed_loops && looped.contains(component.name.as_str());
                    let what = on_loop.then(|| "on a closed loop of logic".to_string());
                    Some((what.or_else(|| self.named(component, exception))?, exception))
                })?;
                Some((component, what, held.why.as_str()))
            })
            .collect();
        found.sort_by_key(|(component, ..)| NaturalOrder::key(&component.name));
        found.into_iter()
    }

    /// What of `component` the exception names: its model, or the waveform of its source.
    fn named(&self, component: &Component, exception: &Exception) -> Option<String> {
        let by_library = self.catalog.module(&component.model).is_some_and(|module| {
            exception.keeps_past && module.keeps_past || exception.phase_grows && module.phase_grows
        });
        if by_library || exception.models.contains(&component.model) {
            return Some(format!("a {}", component.model));
        }
        let waveform = component.waveform.as_ref()?;
        let named = exception.waveforms.contains(&waveform.model);
        named.then(|| format!("a source with a {} waveform", waveform.model.replace('_', " ")))
    }

    /// One field with its value.
    fn field(
        &self,
        spec: &FieldSpec,
        chosen: Option<&BTreeMap<String, String>>,
        analyses: &AnalysisCatalog,
        problems: &mut Vec<Issue>,
    ) -> FormField {
        let typed = chosen
            .and_then(|fields| fields.get(&spec.id))
            .map(|text| text.trim().to_string());
        let choices = match spec.kind {
            FieldKind::Output => self.outputs(),
            FieldKind::Source => self.sources(spec),
            FieldKind::Params => self.params(),
            FieldKind::Number | FieldKind::Count | FieldKind::Period => Vec::new(),
        };
        // A choice that is gone with its part is chosen anew.
        let typed = typed.filter(|text| !text.is_empty()).filter(|text| match spec.kind {
            FieldKind::Output | FieldKind::Source => choices.iter().any(|choice| choice.value == *text),
            FieldKind::Number | FieldKind::Count | FieldKind::Params | FieldKind::Period => true,
        });
        let value = typed.unwrap_or_else(|| match spec.kind {
            FieldKind::Output => choices.first().map(|choice| choice.value.clone()).unwrap_or_default(),
            FieldKind::Source => choices.first().map(|choice| choice.value.clone()).unwrap_or_default(),
            FieldKind::Params => self.params_at_first(),
            FieldKind::Period => self.period(analyses, problems).map(Quantity::typed).unwrap_or_default(),
            FieldKind::Number | FieldKind::Count => spec.default.clone(),
        });
        FormField {
            id: spec.id.clone(),
            title: spec.title.clone(),
            unit: spec.unit.clone(),
            kind: spec.kind,
            more: spec.more,
            optional: spec.optional,
            value,
            choices,
            fault: None,
        }
    }

    /// The faults of the values of `fields`, each naming its field.
    fn check(&self, analysis: Analysis, fields: &mut [FormField], problems: &mut Vec<Issue>) {
        for field in fields.iter_mut() {
            let text = field.value.as_str();
            let title = &field.title;
            if text.is_empty() {
                let message = match field.kind {
                    FieldKind::Output => "Put a voltage probe on the output, or name its net".to_string(),
                    FieldKind::Source => "The drawing has no source to take as the input".to_string(),
                    FieldKind::Params => "No part has a value to take the sensitivity to".to_string(),
                    FieldKind::Period if !problems.is_empty() => continue,
                    FieldKind::Number | FieldKind::Count | FieldKind::Period => format!("Give a value for `{title}`"),
                };
                if !field.optional {
                    let number = matches!(field.kind, FieldKind::Number | FieldKind::Count | FieldKind::Period);
                    let issue = Issue::sheet(message);
                    problems.push(if number {
                        issue.set_in(analysis, &field.id)
                    } else {
                        issue
                    });
                }
                continue;
            }
            if field.kind == FieldKind::Source && text == NONE {
                continue;
            }
            if !matches!(field.kind, FieldKind::Number | FieldKind::Count | FieldKind::Period) {
                continue;
            }
            field.fault = Forms::faulty(field);
            let fault = field.fault.as_deref();
            problems.extend(fault.map(|fault| Issue::sheet(fault).set_in(analysis, &field.id)));
        }
        let number = |id: &str| {
            let field = fields.iter().find(|field| field.id == id)?;
            Quantity::read(&field.value).map(|quantity| quantity.value())
        };
        if let (Some(from), Some(to)) = (number("from"), number("to"))
            && to <= from
        {
            problems.push(Issue::sheet("`To` must be above `From`").set_in(analysis, "to"));
        }
    }

    /// What is wrong with the number typed in `field`.
    fn faulty(field: &FormField) -> Option<String> {
        let (title, text) = (&field.title, field.value.as_str());
        match Quantity::read(text).map(|quantity| quantity.value()) {
            None => {
                let meant = Quantity::meant(text).map_or_else(String::new, |meant| format!(": write {meant}"));
                Some(format!("{title}: “{text}” is not a number{meant}"))
            }
            Some(_) if Quantity::misfit(text, &field.unit).is_some() => {
                Quantity::misfit(text, &field.unit).map(|why| format!("`{title}`: `{text}`: {why}"))
            }
            Some(value) if value <= 0.0 => Some(format!("`{title}` must be above zero")),
            Some(value) if field.kind == FieldKind::Count && value.fract() != 0.0 => {
                Some(format!("`{title}` must be a whole number"))
            }
            Some(_) => None,
        }
    }

    /// Whether a small-signal analysis gives the net `name` a value: it holds the others, as logic, where they are.
    fn moves(&self, name: &str) -> bool {
        let net = self.netlist.nets.iter().find(|each| each.name == name);
        let kind = net.and_then(|net| self.catalog.wire_types.of(&net.wire_type));
        kind.is_none_or(|kind| kind.small_signal)
    }

    /// The voltage probes, then the nets that are not ground, of the wires that move.
    fn outputs(&self) -> Vec<Choice> {
        let mut probes: Vec<&crate::design::Probe> = self
            .design
            .probes
            .iter()
            .filter(|probe| probe.measures == Measures::Voltage)
            .filter(|probe| {
                self.netlist
                    .probe_nets
                    .get(&probe.name)
                    .is_some_and(|net| net != GROUND && self.moves(net))
            })
            .collect();
        probes.sort_by_key(|probe| NaturalOrder::key(&probe.name));
        let probes = probes.into_iter().map(|probe| Choice {
            value: format!("probe:{}", probe.identity()),
            title: format!("probe {}", probe.name),
        });
        let nets = self
            .netlist
            .nets
            .iter()
            .filter(|net| net.name != GROUND && self.moves(&net.name))
            .filter_map(|net| {
                let terminal = net.terminals.first()?;
                let title = if net.made {
                    format!("net at {terminal}")
                } else {
                    format!("net {}", net.name)
                };
                Some(Choice {
                    value: format!("net:{}", self.design.lasting_terminal(terminal)),
                    title,
                })
            });
        probes.chain(nets).collect()
    }

    /// The net that the output `value` stands on.
    pub fn net_of(&self, value: &str) -> Option<String> {
        if let Some(identity) = value.strip_prefix("probe:") {
            let probe = self.design.probes.iter().find(|probe| probe.identity() == identity)?;
            return self.netlist.probe_nets.get(&probe.name).cloned();
        }
        let terminal = value.strip_prefix("net:")?;
        let (identity, port) = terminal.split_once('.')?;
        let component = self.component(identity)?;
        self.netlist
            .terminal_nets
            .get(&format!("{}.{port}", component.name))
            .cloned()
    }

    /// The part of this identity.
    pub fn component(&self, identity: &str) -> Option<&'design Component> {
        self.design
            .components
            .iter()
            .find(|component| component.identity() == identity)
    }

    /// The parts of the drawing in the order of their names.
    fn components(&self) -> Vec<&'design Component> {
        let mut components: Vec<&Component> = self.design.components.iter().collect();
        components.sort_by_key(|component| NaturalOrder::key(&component.name));
        components
    }

    /// The part of the palette that `component` is.
    fn part(&self, component: &Component) -> Option<&'design Part> {
        self.catalog.part(&component.part)
    }

    /// The sources, those with a small-signal stimulus first where the field asks for one.
    fn sources(&self, spec: &FieldSpec) -> Vec<Choice> {
        let mut sources: Vec<&Component> = self
            .components()
            .into_iter()
            .filter(|component| self.part(component).is_some_and(|part| part.has_waveform))
            .filter(|component| !spec.stimulated || Forms::stimulated(component))
            .collect();
        sources.sort_by_key(|component| !Forms::stimulated(component));
        let none = spec.optional.then(|| Choice {
            value: NONE.to_string(),
            title: "none".to_string(),
        });
        let sources = sources.into_iter().map(|component| Choice {
            value: component.identity().to_string(),
            title: component.name.clone(),
        });
        sources.chain(none).collect()
    }

    /// Whether a source has a small-signal stimulus.
    fn stimulated(component: &Component) -> bool {
        component.params.contains_key("acmag")
    }

    /// The numeric params that a part has a value for, as `identity.param`.
    fn settable(&self, component: &Component) -> Vec<String> {
        let Some(module) = self.catalog.module(&component.model) else {
            return Vec::new();
        };
        let Some(part) = self.part(component) else {
            return Vec::new();
        };
        part.common
            .iter()
            .filter(|name| part.numbered.as_deref() != Some(name.as_str()))
            // Piperine takes a derivative by a number only, not by one that may be left out.
            .filter(|name| {
                let param = module.param(name);
                param.is_some_and(|param| param.kind == ParamKind::Real && param.written_type == "f64")
            })
            .filter(|name| {
                component
                    .params
                    .get(*name)
                    .is_some_and(|text| Quantity::read(text).is_some())
            })
            .map(|name| format!("{}.{name}", component.identity()))
            .collect()
    }

    /// Every value a sensitivity may be taken to.
    fn params(&self) -> Vec<Choice> {
        self.components()
            .into_iter()
            .flat_map(|component| {
                self.settable(component).into_iter().map(move |value| {
                    let param = value.rsplit_once('.').map_or("", |(_, param)| param);
                    Choice {
                        title: format!("{} {param}", component.name),
                        value,
                    }
                })
            })
            .collect()
    }

    /// The first such value of each part, parted by spaces.
    fn params_at_first(&self) -> String {
        let first: Vec<String> = self
            .components()
            .into_iter()
            .filter_map(|component| self.settable(component).into_iter().next())
            .collect();
        first.join(" ")
    }

    /// The longest period of the sources, when the others are whole fractions of it.
    fn period(&self, analyses: &AnalysisCatalog, problems: &mut Vec<Issue>) -> Option<f64> {
        let mut periods = Vec::new();
        for component in self.components() {
            let Some(waveform) = &component.waveform else {
                continue;
            };
            let read = |name: &Option<String>| {
                let text = waveform.params.get(name.as_deref()?)?;
                Quantity::read(text).map(|quantity| quantity.value())
            };
            let rule = analyses.periods.get(&waveform.model).cloned().unwrap_or_default();
            let period = read(&rule.time).or_else(|| read(&rule.frequency).map(|frequency| 1.0 / frequency));
            match period.filter(|period| *period > 0.0 && period.is_finite()) {
                Some(period) => periods.push((component.name.clone(), period)),
                None => {
                    let message = format!("{} does not repeat: its waveform has no period", component.name);
                    problems.push(Issue::element(&component.name, message));
                }
            }
        }
        let longest = periods.iter().map(|(_, period)| *period).fold(0.0, f64::max);
        for (name, period) in &periods {
            let times = longest / period;
            if (times - times.round()).abs() > 1e-6 * times {
                let message = format!(
                    "{name} repeats every {} s, which is no whole fraction of the longest period, {} s",
                    Quantity::typed(*period),
                    Quantity::typed(longest)
                );
                problems.push(Issue::element(name, message));
            }
        }
        if periods.is_empty() && problems.is_empty() {
            problems.push(Issue::sheet(
                "No source of the drawing repeats: a periodic steady state needs a source that repeats, such as a sine",
            ));
        }
        (longest > 0.0).then_some(longest)
    }

    /// The ports of the sheet in the order of their numbers.
    pub fn ports(&self) -> Vec<SheetPort<'design>> {
        let mut ports: Vec<SheetPort<'design>> = self
            .components()
            .into_iter()
            .filter_map(|component| {
                let numbered = self.part(component)?.numbered.as_ref()?;
                let number = component
                    .params
                    .get(numbered)
                    .and_then(|text| text.parse().ok())
                    .unwrap_or(1);
                Some(SheetPort { component, number })
            })
            .collect();
        ports.sort_by_key(|port| port.number);
        ports
    }

    /// The ports as the form lists them, with what is wrong with them.
    fn listed(&self, problems: &mut Vec<Issue>) -> Vec<String> {
        let ports = self.ports();
        if ports.is_empty() {
            problems.push(Issue::sheet(
                "S parameters are measured between port parts: place at least one Port",
            ));
        }
        let mut nets: Vec<(&str, &str)> = Vec::new();
        for (place, port) in ports.iter().enumerate() {
            let name = &port.component.name;
            let number = port.number;
            if let Some(other) = ports.iter().take(place).find(|other| other.number == number) {
                let message = format!("{} and {name} both have the number {number}", other.component.name);
                problems.push(Issue::element(name, message));
            }
            let terminal = self
                .catalog
                .part(&port.component.part)
                .and_then(|part| part.ports.first());
            let Some(terminal) = terminal else {
                continue;
            };
            let net = self.netlist.terminal_nets.get(&format!("{name}.{terminal}"));
            match net {
                Some(net) if net == GROUND => {
                    let message = format!("{name} is wired to ground: it has nothing to measure");
                    problems.push(Issue::element(name, message));
                }
                Some(net) => {
                    if let Some((_, other)) = nets.iter().find(|(seen, _)| *seen == net.as_str()) {
                        let message = format!("{other} and {name} are on the same net");
                        problems.push(Issue::element(name, message));
                    }
                    nets.push((net, name));
                }
                None => {}
            }
        }
        ports
            .iter()
            .map(|port| {
                let impedance = port.component.params.get("impedance").map_or("50", String::as_str);
                format!("{}: {}, {impedance} \u{3a9}", port.number, port.component.name)
            })
            .collect()
    }
}
