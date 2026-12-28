//! The one door of the shells: a command by name with JSON arguments, a JSON answer.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock, PoisonError};

use serde::Deserialize;
use serde_json::{Value, json};

use crate::catalog::Catalog;
use crate::design::{Analysis, Design};
use crate::generator::{GeneratedSource, Generator, PrintSignal};
use crate::issue::Issue;
use crate::netlist::{NaturalOrder, Netlist};
use crate::piperine::{RunOrder, SimulationFault};
use crate::project_folder::ProjectFolder;
use crate::quantity::Quantity;
use crate::refusal::Refusal;
use crate::run_report::RunReport;
use crate::simulation::{JobState, JobStatus, Simulation};
use crate::simulation_worker::Job;
use crate::toolchain::Toolchain;

/// What the application remembers of a job to read its answer.
#[derive(Debug, Clone, Default)]
struct JobContext {
    /// The design that was run.
    design: Option<Design>,
    /// The source that was run.
    source: GeneratedSource,
    /// The signals printed, in order.
    signals: Vec<PrintSignal>,
    /// The param swept.
    sweep: String,
    /// What to tell the user with the result.
    notes: Vec<String>,
    /// Faults of the drawing that kept the job from starting.
    refused: Vec<Issue>,
}

/// The arguments of the commands.
#[derive(Debug, Default, Deserialize)]
#[serde(deny_unknown_fields)]
struct Arguments {
    /// The folder a project is made in.
    parent: Option<String>,
    /// The name of a new project.
    name: Option<String>,
    /// A folder.
    directory: Option<String>,
    /// The drawing.
    design: Option<Design>,
    /// A job.
    job: Option<u64>,
}

impl Arguments {
    /// The argument `value`, which the command `name` needs.
    fn need<T>(value: Option<T>, name: &str) -> Result<T, Refusal> {
        value.ok_or_else(|| Refusal::new(format!("the argument `{name}` is missing")))
    }

    /// A folder, with a leading `~` read as the home folder.
    fn folder(text: Option<String>, name: &str) -> Result<PathBuf, Refusal> {
        let text = Arguments::need(text, name)?;
        let home = std::env::var_os("HOME").map(PathBuf::from);
        let under_home = text.strip_prefix("~").zip(home);
        Ok(match under_home {
            Some((rest, home)) => home.join(rest.trim_start_matches('/')),
            None => PathBuf::from(text),
        })
    }
}

/// The application behind the window.
pub struct Application {
    /// The catalog, read in the background.
    catalog: Arc<OnceLock<Result<Catalog, Refusal>>>,
    /// The jobs.
    simulation: Simulation,
    /// What each job was started with.
    contexts: Mutex<HashMap<u64, JobContext>>,
    /// The number of the next job.
    next_job: AtomicU64,
}

impl Application {
    /// An application whose jobs are done by `worker` called with `arguments`; the catalog starts to be read.
    pub fn new(worker: PathBuf, arguments: Vec<String>) -> Application {
        let catalog: Arc<OnceLock<Result<Catalog, Refusal>>> = Arc::default();
        let background = Arc::clone(&catalog);
        std::thread::spawn(move || {
            background.get_or_init(Catalog::load);
        });
        Application {
            catalog,
            simulation: Simulation::new(worker, arguments),
            contexts: Mutex::default(),
            next_job: AtomicU64::new(1),
        }
    }

    /// The catalog, waiting for it when it is still being read.
    pub fn catalog(&self) -> Result<&Catalog, Refusal> {
        self.catalog.get_or_init(Catalog::load).as_ref().map_err(Clone::clone)
    }

    /// The jobs.
    pub fn simulation(&self) -> &Simulation {
        &self.simulation
    }

    /// The jobs, to change how they are started.
    pub fn simulation_mut(&mut self) -> &mut Simulation {
        &mut self.simulation
    }

    /// Carries out the command `name`.
    pub fn call(&self, name: &str, arguments: Value) -> Result<Value, Refusal> {
        let arguments = if arguments.is_null() { json!({}) } else { arguments };
        let arguments: Arguments =
            serde_json::from_value(arguments).map_err(|error| Refusal::new(format!("`{name}`: {error}")))?;
        match name {
            "catalog" => Application::answer(self.catalog()?),
            "create_project" => self.create_project(arguments),
            "open_project" => Application::open_project(&Arguments::folder(arguments.directory, "directory")?),
            "save_project" => self.save_project(arguments),
            "analyze" => self.analyze(&Arguments::need(arguments.design, "design")?),
            "start_check" => self.start(&Arguments::folder(arguments.directory, "directory")?, false),
            "start_run" => self.start(&Arguments::folder(arguments.directory, "directory")?, true),
            "poll_job" => self.poll_job(Arguments::need(arguments.job, "job")?),
            "cancel_job" => {
                self.simulation.cancel(Arguments::need(arguments.job, "job")?);
                Ok(json!({}))
            }
            "toolchain" => Application::answer(&Toolchain::look()),
            "list_folders" => Application::list_folders(arguments.directory),
            _ => Err(Refusal::new(format!("no command `{name}`"))),
        }
    }

    /// `value` as JSON.
    fn answer(value: &impl serde::Serialize) -> Result<Value, Refusal> {
        serde_json::to_value(value).map_err(|error| Refusal::new(error.to_string()))
    }

    /// Makes a project and answers its design.
    fn create_project(&self, arguments: Arguments) -> Result<Value, Refusal> {
        let parent = Arguments::folder(arguments.parent, "parent")?;
        let name = Arguments::need(arguments.name, "name")?;
        let folder = ProjectFolder::create(&parent, &name)?;
        Application::open_project(&folder.directory)
    }

    /// The design of the folder at `directory`.
    fn open_project(directory: &Path) -> Result<Value, Refusal> {
        let directory = directory
            .canonicalize()
            .map_err(|error| Refusal::file(directory, &error))?;
        let folder = ProjectFolder::at(directory);
        if !folder.holds_design() {
            return Err(Refusal::new(format!(
                "`{}` holds no `design.json`",
                folder.directory.display()
            )));
        }
        let design = folder.read()?;
        Ok(json!({ "directory": folder.directory, "design": design }))
    }

    /// Writes the design and its source.
    fn save_project(&self, arguments: Arguments) -> Result<Value, Refusal> {
        let folder = ProjectFolder::at(Arguments::folder(arguments.directory, "directory")?);
        let design = Arguments::need(arguments.design, "design")?;
        let source = folder.save(&design, self.catalog()?)?;
        Ok(json!({ "issues": source.issues }))
    }

    /// The faults and nets of a drawing that is not saved.
    fn analyze(&self, design: &Design) -> Result<Value, Refusal> {
        let catalog = self.catalog()?;
        let source = Generator::new(catalog).generate(design, "design");
        let netlist = Netlist::of(design, catalog);
        Ok(json!({ "issues": source.issues, "nets": netlist.nets }))
    }

    /// Starts a check, or the run `design.run` asks for, of the saved design.
    fn start(&self, directory: &Path, run: bool) -> Result<Value, Refusal> {
        let folder = ProjectFolder::at(directory);
        let catalog = self.catalog()?;
        let design = folder.read()?;
        let source = folder.save(&design, catalog)?;
        let mut context = JobContext {
            refused: source.issues.clone(),
            ..JobContext::default()
        };
        let mut order = None;
        if run && context.refused.is_empty() {
            match Application::order(&design, &source, catalog, &mut context) {
                Ok(made) => order = Some(made),
                Err(issues) => context.refused = issues,
            }
        }
        let number = self.next_job.fetch_add(1, Ordering::Relaxed);
        if context.refused.is_empty() {
            let job = Job {
                directory: directory.to_path_buf(),
                order,
            };
            self.simulation.start(number, &job)?;
        }
        context.design = Some(design);
        context.source = source;
        self.contexts().insert(number, context);
        Ok(json!({ "job": number }))
    }

    /// The contexts of the jobs.
    fn contexts(&self) -> std::sync::MutexGuard<'_, HashMap<u64, JobContext>> {
        self.contexts.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// The run that the settings of `design` ask for.
    fn order(
        design: &Design,
        source: &GeneratedSource,
        catalog: &Catalog,
        context: &mut JobContext,
    ) -> Result<RunOrder, Vec<Issue>> {
        let settings = &design.run;
        let mut issues = Vec::new();
        let mut number = |text: &str, name: &str| {
            let value = Quantity::read(text).map(|quantity| quantity.value());
            if value.is_none() {
                issues.push(Issue::sheet(format!("Run setting `{name}`: `{text}` is not a number")));
            }
            value
        };
        let mut order = RunOrder {
            analysis: settings.analysis.simulator_name().to_string(),
            temperature: number(&settings.temperature, "temperature"),
            ..RunOrder::default()
        };
        match settings.analysis {
            Analysis::Op => {}
            Analysis::Transient => order.stop = number(&settings.transient.stop, "stop"),
            Analysis::Ac => {
                order.from = number(&settings.ac.from, "from");
                order.to = number(&settings.ac.to, "to");
                order.per_decade = number(&settings.ac.per_decade, "points per decade").map(Application::count);
                if !design
                    .components
                    .iter()
                    .any(|component| component.params.contains_key("acmag"))
                {
                    context
                        .notes
                        .push("No source has `acmag`: the small-signal stimulus is zero.".to_string());
                }
            }
            Analysis::Dc => {
                order.from = number(&settings.dc.from, "from");
                order.to = number(&settings.dc.to, "to");
                order.step = number(&settings.dc.step, "step");
                order.sweep = Application::sweep(design, catalog);
                context.sweep = order.sweep.clone().unwrap_or_default();
                if order.sweep.is_none() {
                    issues.push(Issue::sheet("A DC sweep needs a source to sweep"));
                }
            }
        }
        context.signals = Application::signals(settings.analysis, source);
        order.print = context.signals.iter().map(|signal| signal.signal.clone()).collect();
        if order.print.is_empty() {
            issues.push(Issue::sheet("The design has no net to show"));
        }
        if issues.is_empty() { Ok(order) } else { Err(issues) }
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

    /// The probes; without probes, every net; an operating point, both.
    fn signals(analysis: Analysis, source: &GeneratedSource) -> Vec<PrintSignal> {
        let mut signals = source.probe_signals.clone();
        if signals.is_empty() || analysis == Analysis::Op {
            let nets = source
                .net_signals
                .iter()
                .filter(|net| !signals.iter().any(|shown| shown.signal == net.signal));
            signals.extend(nets.cloned().collect::<Vec<_>>());
        }
        signals
    }

    /// Where a job is, with its result or its faults.
    fn poll_job(&self, number: u64) -> Result<Value, Refusal> {
        let context = self.contexts().get(&number).cloned();
        let context = context.ok_or_else(|| Refusal::new(format!("no job {number}")))?;
        if !context.refused.is_empty() {
            return Ok(json!({
                "state": JobState::Failed, "stage": "generating", "elapsed": 0, "share": null,
                "result": null, "issues": context.refused,
            }));
        }
        let status = self.simulation.status(number);
        let status = status.ok_or_else(|| Refusal::new(format!("no job {number}")))?;
        let issues: Vec<Issue> = status
            .faults
            .iter()
            .map(|fault| Application::place(fault, &context))
            .collect();
        Ok(json!({
            "state": status.state, "stage": status.stage, "elapsed": status.elapsed, "share": status.share,
            "result": Application::report(&status, &context), "issues": issues,
        }))
    }

    /// The report of a job that ran.
    fn report(status: &JobStatus, context: &JobContext) -> Option<RunReport> {
        let output = status.output.as_ref()?;
        let analysis = context.design.as_ref()?.run.analysis;
        let mut report = RunReport::new(analysis, &context.sweep, &context.signals, output);
        report.notes.clone_from(&context.notes);
        if status.thinned {
            report
                .notes
                .push("The result has more than 100 000 points: only some are shown.".to_string());
        }
        Some(report)
    }

    /// A fault of Piperine on the element that wrote its line or bears the name it says.
    fn place(fault: &SimulationFault, context: &JobContext) -> Issue {
        let by_line = fault
            .line
            .and_then(|line| context.source.line_elements.get(line.checked_sub(1)?)?.clone());
        let element = by_line.or_else(|| Application::named(&fault.message, context));
        let at = element
            .as_ref()
            .zip(context.design.as_ref())
            .and_then(|(name, design)| design.component(name))
            .map(|component| component.at);
        Issue {
            message: fault.message.clone(),
            element,
            at,
        }
    }

    /// The first component a message of the solver names, as `Top.R1` or as a net of `Top`.
    fn named(message: &str, context: &JobContext) -> Option<String> {
        let design = context.design.as_ref()?;
        let names = message.split("Top.").skip(1).map(|rest| {
            rest.split(|character: char| !character.is_ascii_alphanumeric() && character != '_')
                .next()
                .unwrap_or_default()
        });
        for name in names {
            if design.component(name).is_some() {
                return Some(name.to_string());
            }
            let on_net = context
                .source
                .line_elements
                .iter()
                .flatten()
                .find(|element| *element == name);
            if let Some(element) = on_net {
                return Some(element.clone());
            }
        }
        None
    }

    /// The folders in `directory`, the home folder when none is given, for choosing one in a browser.
    fn list_folders(directory: Option<String>) -> Result<Value, Refusal> {
        let given = directory.filter(|text| !text.is_empty());
        let directory = Arguments::folder(Some(given.unwrap_or_else(|| "~".to_string())), "directory")?;
        let directory = directory
            .canonicalize()
            .map_err(|error| Refusal::file(&directory, &error))?;
        let entries = std::fs::read_dir(&directory).map_err(|error| Refusal::file(&directory, &error))?;
        let mut folders: Vec<(String, bool)> = entries
            .filter_map(Result::ok)
            .filter(|entry| entry.path().is_dir())
            .map(|entry| {
                let is_project = ProjectFolder::at(entry.path()).holds_design();
                (entry.file_name().to_string_lossy().into_owned(), is_project)
            })
            .filter(|(name, _)| !name.starts_with('.'))
            .collect();
        folders.sort();
        let folders: Vec<Value> = folders
            .into_iter()
            .map(|(name, project)| json!({ "name": name, "project": project }))
            .collect();
        Ok(json!({ "directory": directory, "parent": directory.parent(), "folders": folders }))
    }
}
