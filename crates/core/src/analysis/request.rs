//! What a form asks of Piperine: the order of one of the analyses of the catalog, and what is made of its answer.

use crate::analysis::catalog::AnalysisCatalog;
use crate::analysis::form::{Form, Forms, NONE};
use crate::catalog::Catalog;
use crate::design::{Analysis, Component, Design};
use crate::issue::Issue;
use crate::piperine::RunOrder;
use crate::quantity::Quantity;
use crate::results::manifest::ScaleEntry;
use crate::results::recording::TablePlan;
use crate::time_step::TimeStep;

/// Steps of a period in the first attempt at a periodic steady state.
const PSS_FIRST: f64 = 500.0;

/// An analysis of the catalog made ready.
pub struct AnalysisRequest {
    /// What Piperine is asked, its printed signals left out but for a sensitivity.
    pub order: RunOrder,
    /// The scale of its rows; none for a table.
    pub scale: Option<ScaleEntry>,
    /// The table made of its answer.
    pub table: Option<TablePlan>,
}

impl AnalysisRequest {
    /// Whether `analysis` has a form of the catalog; the four others have forms of their own.
    pub fn serves(analysis: Analysis) -> bool {
        !matches!(
            analysis,
            Analysis::Op | Analysis::Dc | Analysis::Ac | Analysis::Transient
        )
    }

    /// The request of `analysis` of `design` on `base`, which has its name and temperature; else what stops it.
    pub fn of(
        design: &Design,
        catalog: &Catalog,
        analysis: Analysis,
        base: RunOrder,
    ) -> Result<AnalysisRequest, Vec<Issue>> {
        let analyses = AnalysisCatalog::written().map_err(|refusal| vec![Issue::sheet(refusal.message)])?;
        let Some(spec) = analyses.analysis(analysis) else {
            let message = format!("The catalog has no analysis `{}`", analysis.simulator_name());
            return Err(vec![Issue::sheet(message)]);
        };
        let forms = Forms::of(design, catalog);
        let form = forms.form(spec, &analyses);
        if !form.problems.is_empty() {
            return Err(form.problems);
        }
        let mut request = AnalysisRequest {
            order: base,
            scale: None,
            table: None,
        };
        request.fill(&forms, &form, design, catalog);
        Ok(request)
    }

    /// Puts into the order what `form` holds.
    fn fill(&mut self, forms: &Forms<'_>, form: &Form, design: &Design, catalog: &Catalog) {
        let frequency = || {
            Some(ScaleEntry {
                name: "frequency".to_string(),
                unit: "Hz".to_string(),
                logarithmic: true,
            })
        };
        match form.analysis {
            Analysis::Noise => {
                self.sweep(form);
                self.input_and_output(forms, form, catalog);
                self.scale = frequency();
            }
            Analysis::Sp => {
                self.sweep(form);
                self.ports(forms, catalog);
                self.scale = frequency();
            }
            Analysis::Pz => {
                self.input_and_output(forms, form, catalog);
                self.table = Some(TablePlan::Roots);
            }
            Analysis::Tf => {
                self.input_and_output(forms, form, catalog);
                self.table = Some(TablePlan::Transfer);
            }
            Analysis::Sens => self.sensitivity(forms, form, design),
            Analysis::Pss => {
                self.order.period = form.number("period");
                self.order.tstab = form.number("tstab");
                self.order.max_step = form.number("max_step").or_else(|| {
                    let period = self.order.period?;
                    let automatic = TimeStep::of(design, catalog, period);
                    // Only what is finer than the steps tried anyway.
                    automatic.step.filter(|step| *step < period / PSS_FIRST)
                });
                self.scale = Some(ScaleEntry {
                    name: "time".to_string(),
                    unit: "s".to_string(),
                    logarithmic: false,
                });
            }
            Analysis::Op | Analysis::Dc | Analysis::Ac | Analysis::Transient => {}
        }
    }

    /// The frequencies of a sweep.
    fn sweep(&mut self, form: &Form) {
        self.order.from = form.number("from");
        self.order.to = form.number("to");
        self.order.per_decade = form.value("per_decade").parse().ok().or_else(|| {
            let count = form.number("per_decade")?;
            format!("{count:.0}").parse().ok()
        });
    }

    /// The path of a source's stimulus: a carried source is inside its part.
    fn path(component: &Component, catalog: &Catalog) -> String {
        if catalog.palette.carried.contains_key(&component.model) {
            format!("{}.source", component.name)
        } else {
            component.name.clone()
        }
    }

    /// The input source and the output net.
    fn input_and_output(&mut self, forms: &Forms<'_>, form: &Form, catalog: &Catalog) {
        let input = form.value("input");
        self.order.input = Some(input)
            .filter(|input| *input != NONE)
            .and_then(|input| forms.component(input))
            .map(|component| AnalysisRequest::path(component, catalog));
        self.order.input_unit = Some(input)
            .filter(|input| *input != NONE)
            .and_then(|input| forms.component(input))
            .and_then(|component| catalog.part(&component.part)?.signal.clone());
        self.order.output = forms.net_of(form.value("output"));
    }

    /// The nets of the ports and the impedance of each.
    fn ports(&mut self, forms: &Forms<'_>, catalog: &Catalog) {
        for port in forms.ports() {
            let terminal = catalog.part(&port.component.part).and_then(|part| part.ports.first());
            let id = terminal.map(|terminal| format!("{}.{terminal}", port.component.name));
            let net = id.and_then(|id| forms.netlist().terminal_nets.get(&id).cloned());
            self.order.ports.extend(net);
            let impedance = port.component.params.get("impedance");
            let impedance = impedance
                .and_then(|text| Quantity::read(text))
                .map_or(50.0, |read| read.value());
            self.order.z0.push(impedance);
            self.order.port_numbers.push(port.number);
        }
    }

    /// The output and the values it is taken to.
    fn sensitivity(&mut self, forms: &Forms<'_>, form: &Form, design: &Design) {
        self.order.print = forms.net_of(form.value("output")).into_iter().collect();
        let mut params = Vec::new();
        for chosen in form.value("params").split_whitespace() {
            let Some((identity, param)) = chosen.split_once('.') else {
                continue;
            };
            let component = design
                .components
                .iter()
                .find(|component| component.identity() == identity);
            let Some(component) = component else {
                continue;
            };
            let value = component.params.get(param).and_then(|text| Quantity::read(text));
            if let Some(value) = value {
                self.order.wrt.push(format!("{}.{param}", component.name));
                params.push((format!("{} {param}", component.name), value.value()));
            }
        }
        self.table = Some(TablePlan::Sensitivity { params });
    }
}
