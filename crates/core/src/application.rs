//! The one door of the shells: a command by name with JSON arguments, a JSON answer.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock, PoisonError};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::Deserialize;
use serde_json::{Value, json};

use crate::analysis::catalog::AnalysisCatalog;
use crate::analysis::form::Forms;
use crate::analysis::stimulus::Stimulus;
use crate::catalog::Catalog;
use crate::compiler::{CompilerChoice, Compilers};
use crate::crash_report::CrashReports;
use crate::design::{Analysis, Design};
use crate::diagnosis::Diagnosis;
use crate::expression::function::FUNCTIONS;
use crate::fast_detail::FastDetail;
use crate::generator::{GeneratedSource, Generator};
use crate::host::open_files::OpenFiles;
use crate::installation::{About, Folder};
use crate::issue::Issue;
use crate::loops::Loops;
use crate::menu_entry::{MenuEntry, MenuState};
use crate::model_readings::{ModelReadings, ValuesState};
use crate::netlist::{NaturalOrder, Netlist};
use crate::piperine::RunOrder;
use crate::places::Places;
use crate::plots_file::SavedBoard;
use crate::project_folder::ProjectFolder;
use crate::project_holds::ProjectHolds;
use crate::quantity::Quantity;
use crate::refusal::Refusal;
use crate::results::ResultFolder;
use crate::results::column_writer::ColumnWriter;
use crate::results::derived::ExpressionQuery;
use crate::results::edge::{EdgeQuery, InstantQuery};
use crate::results::export::{Export, ExportQuery};
use crate::results::kept::KeptResults;
use crate::results::manifest::{Manifest, ResultState};
use crate::results::operating::{OperatingFile, ValuesFile};
use crate::results::reader::{ColumnQuery, ResultReader};
use crate::results::recording::{Recording, ResultRecorder};
use crate::results::scope::{AutoQuery, TriggerQuery};
use crate::results::statistics::StatisticsQuery;
use crate::run_plan::RunPlan;
use crate::sample_result::SpeedSample;
use crate::settings_file::{Settings, SettingsFile};
use crate::simulation::{JobState, Simulation};
use crate::simulation_worker::Command as Ask;
use crate::simulation_worker::Job;
use crate::table_file::{Shape, TableFiles, Target};
use crate::time_step::TimeStep;
use crate::toolchain::Toolchain;

/// What the application remembers of a job to read its answer.
#[derive(Debug, Clone, Default)]
struct JobContext {
    /// The design that was run.
    design: Option<Design>,
    /// The source that was run.
    source: GeneratedSource,
    /// Whether that run is a live one.
    live: bool,
    /// When a run was asked for: a result made since is its own.
    began: Option<SystemTime>,
    /// The project and the analysis of a run.
    run: Option<(PathBuf, String)>,
    /// What that run was to write, for one that fails before it has a result.
    planned: Option<(RunOrder, Recording)>,
    /// What was refused before the job started.
    refused: Vec<Issue>,
    /// The project whose operating point the job makes: its result is marked when the job fails.
    operating: Option<PathBuf>,
}

/// What a run is asked beside the saved design.
#[derive(Debug, Clone, Copy)]
struct Asked {
    /// The analysis, when it is not the one the settings are on.
    analysis: Option<Analysis>,
    /// The device pixels across the widest plot of the transient.
    columns: Option<usize>,
    /// Whether the run is precise whatever the settings say.
    precise: bool,
    /// Whether the run is a transient that goes until it is stopped.
    live: bool,
    /// The seconds of one pixel of the screen such a run is watched on.
    screen: Option<f64>,
    /// Whether no run is made when a result is what it would make.
    unless_same: bool,
}

/// The most open files asked of the system.
const MOST_FILES: u64 = 65_536;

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
    /// The analysis to run, when it is not the one the settings of the design are on.
    analysis: Option<Analysis>,
    /// The device pixels across the widest plot of the transient on the board.
    columns: Option<usize>,
    /// Whether this run is precise whatever the settings say.
    #[serde(default)]
    precise: bool,
    /// Whether this run is a transient that goes until it is stopped.
    #[serde(default)]
    live: bool,
    /// The analyses whose setup is to be read before a run.
    #[serde(default)]
    analyses: Vec<Analysis>,
    /// The simulated seconds the scope of a live run asks it to keep.
    seconds: Option<f64>,
    /// The seconds of one pixel of the screen a live run is watched on.
    screen: Option<f64>,
    /// The simulated time a second of a pace, as typed; absent or empty is as fast as it can.
    rate: Option<String>,
    /// The run of a result the page knows.
    run: Option<String>,
    /// The runs of the results to close.
    #[serde(default)]
    runs: Vec<String>,
    /// Whether no run is made when a result is what it would make.
    #[serde(default, rename = "unlessSame")]
    unless_same: bool,
    /// The identity of a part.
    part: Option<String>,
    /// The board, when the save is to write it.
    board: Option<SavedBoard>,
    /// Whether the person changed the board, so that a file that cannot be read is written over.
    #[serde(default, rename = "boardChanged")]
    board_changed: bool,
    /// Whether the person chose to write over a board of a newer Volterine.
    #[serde(default, rename = "replaceBoard")]
    replace_board: bool,
    /// A model.
    model: Option<String>,
    /// One of its params.
    param: Option<String>,
    /// What a param holds.
    value: Option<String>,
    /// The text of a file, or what was pasted or typed into a table.
    text: Option<String>,
    /// The column of a table where a paste begins.
    column: Option<usize>,
    /// The inputs of the truth table pasted into.
    inputs: Option<usize>,
    /// Whether the text was typed in one cell.
    typed: Option<bool>,
    /// The reading chosen of a file that may be read in more than one way.
    reading: Option<String>,
    /// What is to be kept between windows.
    settings: Option<Settings>,
}

impl Arguments {
    /// The argument `value`, which the command `name` needs.
    fn need<T>(value: Option<T>, name: &str) -> Result<T, Refusal> {
        value.ok_or_else(|| Refusal::new(format!("the argument `{name}` is missing")))
    }

    /// A folder, with a leading `~` read as the home folder.
    fn folder(text: Option<String>, name: &str) -> Result<PathBuf, Refusal> {
        let text = Arguments::need(text, name)?;
        Ok(Places::here().expanded(&text))
    }
}

/// A file the page made, to be written where the person chose.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct SavedFile {
    /// Where.
    path: PathBuf,
    /// Its bytes.
    data: Vec<u8>,
}

/// The readings of models' values, by project and run.
type Readings = HashMap<(PathBuf, String), Option<u64>>;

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
    /// The job that reads the models' values of one run of a project's operating point; none when the person stopped
    /// it.
    fetching: Mutex<Readings>,
    /// The results being read.
    results: ResultReader,
    /// The room a run leaves free on the disk, in bytes.
    disk_floor: u64,
    /// The sample whose speed the window is to measure, when the program was started for that.
    sample: Option<SpeedSample>,
    /// The person's folders.
    places: Places,
    /// What is kept between windows; one write at a time.
    settings: Mutex<SettingsFile>,
    /// The compilers a run can be built with.
    compilers: Compilers,
    /// The projects open here, told to the other windows.
    holds: ProjectHolds,
}

impl Application {
    /// An application whose jobs are done by `worker` called with `arguments`; the catalog starts to be read.
    pub fn new(worker: PathBuf, arguments: Vec<String>) -> Application {
        OpenFiles::allow(MOST_FILES);
        let catalog: Arc<OnceLock<Result<Catalog, Refusal>>> = Arc::default();
        let background = Arc::clone(&catalog);
        std::thread::spawn(move || {
            background.get_or_init(Catalog::load);
        });
        let places = Places::here();
        let simulation = Simulation::new(worker, arguments);
        // The circuits of Volterine are apart from those a `piperine` of the command line compiles.
        if let Some(cache) = places.cache.as_deref().and_then(Path::to_str) {
            simulation.set_variable("PIPERINE_CACHE_DIR", cache);
        }
        let settings = SettingsFile::in_folder(places.settings.clone());
        let compilers = Compilers::here();
        Application::set_compiler(&simulation, &compilers, settings.read().0.compiler);
        Application {
            catalog,
            compilers,
            holds: ProjectHolds::default(),
            settings: Mutex::new(settings),
            places,
            simulation,
            contexts: Mutex::default(),
            next_job: AtomicU64::new(1),
            fetching: Mutex::default(),
            results: ResultReader::default(),
            disk_floor: crate::results::recording::DISK_FLOOR,
            sample: None,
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

    /// Makes a sample of `rows` rows for the window to measure its speed on.
    pub fn measure(&mut self, rows: usize, gestures: bool) -> Result<(), Refusal> {
        let sample = SpeedSample::make(rows, gestures, self.catalog()?)?;
        self.sample = Some(sample);
        Ok(())
    }

    /// Takes the figures the window measured: the text to print, when a measure was asked for.
    pub fn measured(&self, figures: &Value) -> Option<String> {
        let lines: Vec<String> = serde_json::from_value(figures["lines"].clone()).ok()?;
        self.sample.as_ref().map(|sample| sample.report(&lines))
    }

    /// Sets the room in bytes that a run started from now leaves free on the disk.
    pub fn set_disk_floor(&mut self, bytes: u64) {
        self.disk_floor = bytes;
    }

    /// The jobs, to change how they are started.
    pub fn simulation_mut(&mut self) -> &mut Simulation {
        &mut self.simulation
    }

    /// Carries out the command `name`.
    pub fn call(&self, name: &str, arguments: Value) -> Result<Value, Refusal> {
        let arguments = if arguments.is_null() { json!({}) } else { arguments };
        if name == "values" {
            let values = self.results.values(&Application::query(name, arguments)?)?;
            return Application::answer(&values);
        }
        if let Some(answer) = self.analysis_of_results(name, &arguments)? {
            return Ok(answer);
        }
        let arguments: Arguments =
            serde_json::from_value(arguments).map_err(|error| Refusal::new(format!("`{name}`: {error}")))?;
        match name {
            "catalog" => Application::answer(self.catalog()?),
            "take_table_file" => self.take_table_file(arguments),
            "table_file" => self.table_file(arguments),
            "read_numbers" => self.read_numbers(arguments),
            "create_project" => self.create_project(arguments),
            "keep_recovery" => self.keep_recovery(arguments),
            "drop_recovery" => Application::drop_recovery(arguments),
            "open_project" => self.open_project(&Arguments::folder(arguments.directory, "directory")?),
            "save_project" => self.save_project(arguments),
            "save_board" => Application::save_board(arguments),
            "analysis_forms" => self.analysis_forms(&Arguments::need(arguments.design, "design")?, arguments.columns),
            "close_results" | "restore_results" | "drop_closed" | "rename_result" => self.kept_results(name, arguments),
            "settings_faults" => self.settings_faults(
                Arguments::need(arguments.design, "design")?,
                &arguments.analyses,
                arguments.live,
            ),
            "analyze" => self.analyze(
                &Arguments::need(arguments.design, "design")?,
                arguments.directory.as_deref(),
            ),
            "start_check" => self.start_check(&Arguments::folder(arguments.directory, "directory")?),
            "start_run" => self.start_run(
                &Arguments::folder(arguments.directory, "directory")?,
                Asked {
                    analysis: arguments.analysis,
                    columns: arguments.columns,
                    precise: arguments.precise,
                    live: arguments.live,
                    screen: arguments.screen,
                    unless_same: arguments.unless_same,
                },
            ),
            "poll_job" => self.poll_job(Arguments::need(arguments.job, "job")?),
            "cancel_job" => self.cancel_job(Arguments::need(arguments.job, "job")?),
            "stop_job" => self.stop_job(Arguments::need(arguments.job, "job")?),
            "pause_job" => self.pause_job(Arguments::need(arguments.job, "job")?),
            "continue_job" => self.continue_job(Arguments::need(arguments.job, "job")?),
            "keep_job" => self.keep_job(
                Arguments::need(arguments.job, "job")?,
                Arguments::need(arguments.seconds, "seconds")?,
            ),
            "pace_job" => self.pace_job(Arguments::need(arguments.job, "job")?, arguments.rate.as_deref()),
            "results" => self.list_results(arguments),
            "operating_point" => Application::operating_point(arguments),
            "device_values" => self.device_values(arguments),
            "stop_values" => self.stop_values(arguments),
            "read_values_again" => self.read_values_again(arguments),
            "close_project" => self.close_project(arguments),
            "measure" => Ok(self.sample.as_ref().map_or_else(|| json!({}), SpeedSample::order)),
            "toolchain" => Application::answer(&self.toolchain()),
            "compilers" => Application::answer(&self.compilers.choosable()),
            "list_folders" => self.list_folders(arguments.directory),
            "settings" => self.kept_settings(),
            "menu" => Application::answer(&MenuState::of(self.menu_entry()?.as_ref())?),
            "add_to_menu" => self.menu()?.add().map(|()| json!({})),
            "remove_from_menu" => self.menu()?.remove().map(|()| json!({})),
            "decline_menu" => self.menu()?.answer().map(|()| json!({})),
            "about" => Application::answer(&About::of(self.toolchain().rustc)),
            "folders" => Application::answer(&Folder::all(&self.places, self.offered_folder())),
            "empty_cache" => self.empty_cache(),
            "open_releases" => About::open_releases().map(|()| json!({})),
            "keep_settings" => self.keep_settings(&Arguments::need(arguments.settings, "settings")?),
            _ => Err(Refusal::new(format!("no command `{name}`"))),
        }
    }

    /// The commands of expressions, measurements, statistics and export; none for any other command.
    fn analysis_of_results(&self, name: &str, arguments: &Value) -> Result<Option<Value>, Refusal> {
        let answered = match name {
            "expression" => {
                let query: ExpressionQuery = Application::read(name, arguments.clone())?;
                Application::answer(&self.results.curve(&query, self.catalog()?)?)?
            }
            "measurement" => {
                let query: ExpressionQuery = Application::read(name, arguments.clone())?;
                Application::answer(&self.results.measurement(&query, self.catalog()?)?)?
            }
            "functions" => Application::answer(&FUNCTIONS)?,
            "edge" => {
                let query: EdgeQuery = Application::read(name, arguments.clone())?;
                Application::answer(&self.results.edge(&query)?)?
            }
            "scope_trigger" => {
                let query: TriggerQuery = Application::read(name, arguments.clone())?;
                Application::answer(&self.results.trigger(&query)?)?
            }
            "scope_auto" => {
                let query: AutoQuery = Application::read(name, arguments.clone())?;
                Application::answer(&self.results.auto(&query)?)?
            }
            "instant" => {
                let query: InstantQuery = Application::read(name, arguments.clone())?;
                Application::answer(&self.results.instant(&query)?)?
            }
            "statistics" => {
                let query: StatisticsQuery = Application::read(name, arguments.clone())?;
                Application::answer(&self.results.statistics(&query)?)?
            }
            "export_csv" => {
                let query: ExportQuery = Application::read(name, arguments.clone())?;
                match &query.path {
                    Some(path) => json!({ "rows": Export::csv_file(&query, path)? }),
                    None => {
                        let mut text = Vec::new();
                        Export::csv(&query, &mut text)?;
                        json!({ "text": String::from_utf8_lossy(&text) })
                    }
                }
            }
            "save_file" => {
                let file: SavedFile = Application::read(name, arguments.clone())?;
                std::fs::write(&file.path, &file.data).map_err(|error| Refusal::file(&file.path, &error))?;
                json!({})
            }
            _ => return Ok(None),
        };
        Ok(Some(answered))
    }

    /// The arguments of the command `name` as `Read`.
    fn read<Read: serde::de::DeserializeOwned>(name: &str, arguments: Value) -> Result<Read, Refusal> {
        serde_json::from_value(arguments).map_err(|error| Refusal::new(format!("`{name}`: {error}")))
    }

    /// `value` as JSON.
    fn answer(value: &impl serde::Serialize) -> Result<Value, Refusal> {
        serde_json::to_value(value).map_err(|error| Refusal::new(error.to_string()))
    }

    /// Makes a project and answers its design.
    fn create_project(&self, arguments: Arguments) -> Result<Value, Refusal> {
        let parent = Arguments::folder(arguments.parent, "parent")?;
        let name = Arguments::need(arguments.name, "name")?;
        // The folder new projects are offered in is made with the first of them.
        if !parent.exists() && Some(&parent) == self.offered_folder().as_ref() {
            std::fs::create_dir_all(&parent).map_err(|error| Refusal::file(&parent, &error))?;
        }
        let folder = ProjectFolder::create(&parent, &name)?;
        self.open_project(&folder.directory)
    }

    /// The folder new projects are offered in.
    fn offered_folder(&self) -> Option<PathBuf> {
        self.places.projects(Places::documents_asked())
    }

    /// What was kept between windows, the folder offered to new projects, and what is to be told of the file.
    fn kept_settings(&self) -> Result<Value, Refusal> {
        let (settings, notice) = self.settings.lock().unwrap_or_else(PoisonError::into_inner).read();
        let notice = notice.or_else(|| self.repair_menu().err().map(|refusal| refusal.message));
        let report = CrashReports::of(&self.places).untold();
        Ok(json!({ "settings": settings, "projects": self.offered_folder(), "notice": notice, "report": report }))
    }

    /// Keeps `settings` for the next window.
    fn keep_settings(&self, settings: &Settings) -> Result<Value, Refusal> {
        self.settings
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .write(settings)?;
        Application::set_compiler(&self.simulation, &self.compilers, settings.compiler);
        Ok(json!({}))
    }

    /// Has the runs started from now build with the compiler of `choice`.
    fn set_compiler(simulation: &Simulation, compilers: &Compilers, choice: CompilerChoice) {
        for (name, value) in compilers.environment(choice) {
            simulation.set_variable(name, value);
        }
    }

    /// What runs are built with, as the settings are now.
    fn toolchain(&self) -> Toolchain {
        let settings = self.settings.lock().unwrap_or_else(PoisonError::into_inner);
        let carried = self.compilers.rustc(settings.read().0.compiler);
        carried.map_or_else(Toolchain::look, Toolchain::carried)
    }

    /// The design of the folder at `directory`.
    fn open_project(&self, directory: &Path) -> Result<Value, Refusal> {
        let directory = dunce::canonicalize(directory).map_err(|error| Refusal::file(directory, &error))?;
        let folder = ProjectFolder::at(directory);
        if !folder.holds_design() {
            return Err(Refusal::new(format!(
                "`{}` holds no `design.json`",
                folder.directory.display()
            )));
        }
        let design = folder.read()?;
        // A window closed on a live run, or before the time to take a closing back was over, left their files here:
        // they go unless another window has the project open, whose they may be.
        let runs = |context: &JobContext| {
            let project = context.run.as_ref().map(|(project, _)| project);
            project == Some(&folder.directory)
        };
        let ran = self.contexts().values().any(runs);
        let left = self.holds.take(&folder.directory, || match ran {
            true => Ok(()),
            false => Application::let_go(&folder.directory),
        });
        left.unwrap_or(Ok(()))?;
        // A board that cannot be read is said, and the project opens without it.
        let (board, fault, newer) = match folder.board() {
            Ok(board) => (board, None, false),
            Err(fault) => (None, Some(fault.refusal.message), fault.newer),
        };
        let (recovery, recovery_fault) = match folder.recovery() {
            Ok(found) => (found.map(Application::recovered), None),
            Err(refusal) => (None, Some(refusal.message)),
        };
        Ok(json!({
            "recovery": recovery,
            "recoveryFault": recovery_fault,
            "directory": folder.directory,
            "design": design,
            "board": board,
            "boardFault": fault,
            "boardNewer": newer,
        }))
    }

    /// A copy not saved as the page takes it: the drawing and when it was kept, in milliseconds since 1970.
    fn recovered((design, kept): (Design, SystemTime)) -> Value {
        let at = kept.duration_since(UNIX_EPOCH).map_or(0, |since| since.as_millis());
        json!({ "design": design, "at": u64::try_from(at).unwrap_or(u64::MAX) })
    }

    /// Keeps the drawing of a project that is changed and not saved.
    fn keep_recovery(&self, arguments: Arguments) -> Result<Value, Refusal> {
        let folder = ProjectFolder::at(Arguments::folder(arguments.directory, "directory")?);
        folder.keep_recovery(&Arguments::need(arguments.design, "design")?, self.catalog()?)?;
        Ok(json!({}))
    }

    /// Removes the copy of a project: the person took it, or would not.
    fn drop_recovery(arguments: Arguments) -> Result<Value, Refusal> {
        ProjectFolder::at(Arguments::folder(arguments.directory, "directory")?).drop_recovery()?;
        Ok(json!({}))
    }

    /// Writes the board alone: what a person looked at, kept as the project closes.
    fn save_board(arguments: Arguments) -> Result<Value, Refusal> {
        let folder = ProjectFolder::at(Arguments::folder(arguments.directory, "directory")?);
        let board = Arguments::need(arguments.board, "board")?;
        let kept = folder.save_board(&board, arguments.board_changed, arguments.replace_board)?;
        Ok(json!({ "boardKept": kept }))
    }

    /// Writes the design and its source, and the board when the page gives one.
    fn save_project(&self, arguments: Arguments) -> Result<Value, Refusal> {
        let folder = ProjectFolder::at(Arguments::folder(arguments.directory, "directory")?);
        let design = Arguments::need(arguments.design, "design")?;
        let catalog = self.catalog()?;
        let source = folder.save(&design, catalog)?;
        let kept = match &arguments.board {
            Some(board) => folder.save_board(board, arguments.board_changed, arguments.replace_board)?,
            None => false,
        };
        let drawn = Generator::new(catalog)
            .reading(&folder.directory)
            .generate(&design, "design");
        Ok(json!({ "issues": drawn.issues, "inTheWay": source.in_the_way, "boardKept": kept }))
    }

    /// Copies a file a person chose for a table into the project, and answers what the param then holds.
    fn take_table_file(&self, arguments: Arguments) -> Result<Value, Refusal> {
        let files = TableFiles::of(&Arguments::folder(arguments.directory, "directory")?);
        let (model, param) = (
            Arguments::need(arguments.model, "model")?,
            Arguments::need(arguments.param, "param")?,
        );
        let shape = self.table_shape(&model, &param)?;
        let name = Arguments::need(arguments.name, "name")?;
        let text = Arguments::need(arguments.text, "text")?;
        Application::answer(&files.take(&name, &text, &shape, arguments.reading.as_deref())?)
    }

    /// The table of a param that names a file of the project.
    fn table_file(&self, arguments: Arguments) -> Result<Value, Refusal> {
        let files = TableFiles::of(&Arguments::folder(arguments.directory, "directory")?);
        let (model, param) = (
            Arguments::need(arguments.model, "model")?,
            Arguments::need(arguments.param, "param")?,
        );
        let value = Arguments::need(arguments.value, "value")?;
        Application::answer(&files.read(&value, &self.table_shape(&model, &param)?)?)
    }

    /// The cells of what a person pasted into a table or typed in one of its cells.
    fn read_numbers(&self, arguments: Arguments) -> Result<Value, Refusal> {
        let (model, param) = (
            Arguments::need(arguments.model, "model")?,
            Arguments::need(arguments.param, "param")?,
        );
        let target = Target {
            column: Arguments::need(arguments.column, "column")?,
            inputs: arguments.inputs,
            typed: arguments.typed.unwrap_or(false),
        };
        let text = Arguments::need(arguments.text, "text")?;
        Application::answer(&self.table_shape(&model, &param)?.pasted(&text, target)?)
    }

    /// What a file of the table `param` of `model` must hold.
    fn table_shape(&self, model: &str, param: &str) -> Result<Shape<'_>, Refusal> {
        let shape = self.catalog()?.shape(model, param);
        shape.ok_or_else(|| Refusal::new(format!("`{model}` has no table `{param}`")))
    }

    /// The form of each analysis of the catalog, filled from the drawing.
    fn analysis_forms(&self, design: &Design, columns: Option<usize>) -> Result<Value, Refusal> {
        let analyses = AnalysisCatalog::written()?;
        let catalog = self.catalog()?;
        let forms = Forms::of(design, catalog).every(&analyses);
        let stop = Quantity::read(&design.run.transient.stop).map_or(0.0, |quantity| quantity.value());
        let mut step = TimeStep::of(design, catalog, stop);
        let transient = &design.run.transient;
        if !transient.max_step.trim().is_empty() {
            step.problem = TimeStep::too_long(&transient.max_step, &transient.stop);
        }
        let stimulus = Stimulus::missing(design, catalog);
        let typed = Quantity::read(&design.run.transient.fast_step).map(|quantity| quantity.value());
        let fast = (stop > 0.0).then(|| {
            let detail = FastDetail::of(design, catalog, stop, typed, columns);
            detail.refusing(&design.run.transient.fast_step)
        });
        Ok(json!({ "forms": forms, "step": step, "stimulus": stimulus, "fast": fast }))
    }

    /// Does with the results of a project what `command` says: closes those of `runs`, brings back those closed last,
    /// removes their files, or names one.
    fn kept_results(&self, command: &str, arguments: Arguments) -> Result<Value, Refusal> {
        let directory = Arguments::folder(arguments.directory, "directory")?;
        let kept = KeptResults::of(&directory);
        match command {
            // What was closed before goes now; what is closed now may be brought back, and is held until then.
            "close_results" => self.results.released(&directory, || kept.close(&arguments.runs))?,
            "restore_results" => kept.restore()?,
            "drop_closed" => {
                kept.let_go()?;
                self.results.forget(&directory, false);
            }
            _ => {
                let analysis = Arguments::need(arguments.analysis, "analysis")?;
                let run = Arguments::need(arguments.run, "run")?;
                let name = Arguments::need(arguments.name, "name")?;
                kept.rename(analysis.simulator_name(), &run, &name)?;
            }
        }
        Ok(json!({}))
    }

    /// The faults of the setup of each of `analyses` of `design`, or of what a live run reads of it.
    fn settings_faults(&self, mut design: Design, analyses: &[Analysis], live: bool) -> Result<Value, Refusal> {
        design.run.transient.live = live;
        let catalog = self.catalog()?;
        let faults = analyses
            .iter()
            .flat_map(|analysis| RunPlan::faults(&design, catalog, *analysis));
        let issues: Vec<Issue> = faults.collect();
        Ok(json!({ "issues": issues }))
    }

    /// The faults and nets of a drawing that is not saved.
    fn analyze(&self, design: &Design, directory: Option<&str>) -> Result<Value, Refusal> {
        let catalog = self.catalog()?;
        let generator = Generator::new(catalog);
        let generator = match directory {
            Some(directory) => generator.reading(Path::new(directory)),
            None => generator,
        };
        let source = generator.generate(design, "design");
        let netlist = Netlist::of(design, catalog);
        Ok(json!({ "issues": source.issues, "nets": netlist.nets }))
    }

    /// The arguments of a command about columns.
    fn query(name: &str, arguments: Value) -> Result<ColumnQuery, Refusal> {
        Application::read(name, arguments)
    }

    /// Carries out a command whose answer is numbers: little-endian, eight bytes each.
    pub fn bytes(&self, name: &str, arguments: Value) -> Result<Vec<u8>, Refusal> {
        let query = Application::query(name, arguments)?;
        let numbers = match name {
            "window" => self.results.window(&query)?,
            "table" => self.results.table(&query)?,
            "spread" => self.results.spread(&query)?,
            "reach" => self.results.reach(&query)?,
            _ => return Err(Refusal::new(format!("no command `{name}`"))),
        };
        Ok(numbers.into_iter().flat_map(f64::to_le_bytes).collect())
    }

    /// The results of a project, told against its design.
    fn list_results(&self, arguments: Arguments) -> Result<Value, Refusal> {
        let directory = Arguments::folder(arguments.directory, "directory")?;
        let design = Arguments::need(arguments.design, "design")?;
        let found = self
            .results
            .list(&directory, &design, self.catalog()?, &self.running(&directory));
        let ran_live = self
            .contexts()
            .values()
            .any(|context| context.live && context.run.as_ref().is_some_and(|(project, _)| *project == directory));
        let alive = self.running(&directory).iter().any(|each| each == ResultFolder::LIVE);
        let live = match ran_live || Application::live_failed(&directory) {
            true => self.results.live(&directory, &design, self.catalog()?, alive),
            false => None,
        };
        Ok(json!({ "results": Application::answer(&found)?, "live": Application::answer(&live)? }))
    }

    /// What the operating point of a project gives of its parts: the current of each and the terminals on ground.
    fn operating_point(arguments: Arguments) -> Result<Value, Refusal> {
        let file = Application::operating_file(arguments.directory, arguments.run)?;
        let parts: Vec<Value> = file
            .parts
            .iter()
            .map(|(id, part)| json!({ "id": id, "current": part.current }))
            .collect();
        Ok(json!({ "grounded": file.grounded, "parts": parts }))
    }

    /// What is shown of one part at the operating point of a project: its currents and voltages at once, the models'
    /// values once they are read, which this starts.
    fn device_values(&self, arguments: Arguments) -> Result<Value, Refusal> {
        let part = Arguments::need(arguments.part, "part")?;
        let directory = Arguments::folder(arguments.directory.clone(), "directory")?;
        let file = Application::operating_file(arguments.directory, arguments.run)?;
        let Some(values) = file.parts.get(&part) else {
            return Ok(Value::Null);
        };
        let palette = &self.catalog()?.palette;
        let placed = palette.parts.iter().find(|each| each.id == values.part);
        let placed = placed.ok_or_else(|| Refusal::new(format!("no part `{}`", values.part)))?;
        let op = Analysis::Op.simulator_name();
        let folder = ResultReader::named(&directory, op, &file.run)?.0;
        let (read, state) = match ValuesFile::read(&folder, &file.run) {
            Some(mut held) => (held.parts.shift_remove(&part), ValuesState::Ready),
            None => (None, self.fetch(&directory, &file.run)?),
        };
        // A part whose model reports nothing has no entry: that is every value there is.
        let readings = ModelReadings::written()?;
        Application::answer(&readings.readout(placed, values, read.as_deref(), state))
    }

    /// Where the job that reads the models' values of the run `run` is, starting it when there is none and no run is
    /// in course.
    fn fetch(&self, directory: &Path, run: &str) -> Result<ValuesState, Refusal> {
        let key = (directory.to_path_buf(), run.to_string());
        let mut fetching = self.readings();
        let held = fetching.get(&key).copied();
        if held == Some(None) {
            return Ok(ValuesState::Stopped);
        }
        let Some(status) = held.flatten().and_then(|number| self.simulation.status(number)) else {
            if self.any_run() {
                return Ok(ValuesState::Fetching("waiting for the run".to_string()));
            }
            let number = self.next_job.fetch_add(1, Ordering::Relaxed);
            let job = Job {
                directory: directory.to_path_buf(),
                run: None,
                circuit: None,
                values_of: Some(run.to_string()),
                loops: Loops::default(),
            };
            self.simulation.start(number, &job)?;
            fetching.insert(key, Some(number));
            return Ok(ValuesState::Fetching("starting, 0 s".to_string()));
        };
        Ok(match status.state {
            JobState::Running | JobState::Paused => {
                ValuesState::Fetching(format!("{}, {:.0} s", status.stage, status.elapsed))
            }
            JobState::Failed => {
                let said: Vec<String> = status.faults.iter().map(|fault| fault.message.clone()).collect();
                ValuesState::Failed(said.join("; "))
            }
            // Ended and its file is not there: asked again from the start.
            JobState::Done | JobState::Cancelled => {
                fetching.remove(&key);
                ValuesState::Fetching("starting, 0 s".to_string())
            }
        })
    }

    /// The readings, also after a panic of another thread.
    fn readings(&self) -> std::sync::MutexGuard<'_, Readings> {
        self.fetching.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Ends the readings of the project at `directory` and forgets them.
    fn end_readings(&self, fetching: &mut Readings, directory: &Path) {
        fetching.retain(|(project, _), number| {
            if project != directory {
                return true;
            }
            if let Some(number) = number {
                self.simulation.cancel(*number);
            }
            false
        });
    }

    /// The project and run that the commands about a reading name.
    fn reading(arguments: Arguments) -> Result<(PathBuf, String), Refusal> {
        let directory = Arguments::folder(arguments.directory, "directory")?;
        Ok((directory, Arguments::need(arguments.run, "run")?))
    }

    /// Stops a reading, which stays stopped until it is asked again.
    fn stop_values(&self, arguments: Arguments) -> Result<Value, Refusal> {
        let key = Application::reading(arguments)?;
        if let Some(Some(number)) = self.readings().insert(key, None) {
            self.simulation.cancel(number);
        }
        Ok(json!({}))
    }

    /// Forgets a reading that failed or was stopped, so that the next look starts it.
    fn read_values_again(&self, arguments: Arguments) -> Result<Value, Refusal> {
        let key = Application::reading(arguments)?;
        if let Some(Some(number)) = self.readings().remove(&key) {
            self.simulation.cancel(number);
        }
        Ok(json!({}))
    }

    /// Ends what goes on for a project that is being closed.
    fn close_project(&self, arguments: Arguments) -> Result<Value, Refusal> {
        let directory = Arguments::folder(arguments.directory, "directory")?;
        self.stop_runs(&directory)?;
        self.end_readings(&mut self.readings(), &directory);
        self.results.forget(&directory, true);
        let left = self.holds.leave(&directory, || Application::let_go(&directory));
        left.unwrap_or(Ok(()))?;
        Ok(json!({}))
    }

    /// Removes the files of the results closed last and of the live run of the project at `directory`: a live run is not
    /// kept as a result of the project.
    fn let_go(directory: &Path) -> Result<(), Refusal> {
        KeptResults::of(directory).let_go()?;
        // A live run that failed stays, to say why when the project is opened again.
        if Application::live_failed(directory) {
            return Ok(());
        }
        let folder = ResultFolder::base(directory, ResultFolder::LIVE);
        match std::fs::remove_dir_all(&folder) {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(Refusal::file(&folder, &error)),
            _ => Ok(()),
        }
    }

    /// The menu entry of this person for this installation.
    fn menu(&self) -> Result<MenuEntry, Refusal> {
        let entry = self.menu_entry()?;
        entry.ok_or_else(|| Refusal::new("a menu entry is not offered on this system"))
    }

    /// The same, none on a system that offers none.
    fn menu_entry(&self) -> Result<Option<MenuEntry>, Refusal> {
        let program = std::env::current_exe().map_err(|error| Refusal::new(error.to_string()))?;
        let package = Places::package(|name| std::env::var_os(name), &program);
        Ok(MenuEntry::of(&self.places, package.as_deref()))
    }

    /// Has an entry of the menu name this installation, whose folder may have moved since: done at every start, as
    /// the page asks for the menu only where it shows it.
    fn repair_menu(&self) -> Result<(), Refusal> {
        self.menu_entry()?.map_or(Ok(()), |entry| entry.state().map(|_| ()))
    }

    /// Removes the compiled circuits, which a run in course needs.
    fn empty_cache(&self) -> Result<Value, Refusal> {
        if self.any_run() {
            return Err(Refusal::new(
                "a run is going on: stop it or wait for its end, then empty the cache",
            ));
        }
        Folder::empty_cache(&self.places)?;
        Ok(json!({}))
    }

    /// Whether a run is going on in any project.
    fn any_run(&self) -> bool {
        self.contexts().iter().any(|(number, context)| {
            let status = self.simulation.status(*number);
            context.run.is_some() && status.is_some_and(|status| status.state.is_live())
        })
    }

    /// The `operating.json` of the run `run` of the project at `directory`, its paths told from the project.
    fn operating_file(directory: Option<String>, run: Option<String>) -> Result<OperatingFile, Refusal> {
        let directory = Arguments::folder(directory, "directory")?;
        let run = Arguments::need(run, "run")?;
        let op = Analysis::Op.simulator_name();
        let folder = ResultReader::named(&directory, op, &run)
            .map_or_else(|_| ResultFolder::of(&directory, op), |found| found.0);
        OperatingFile::read(&folder, &run)
            .map_err(|refusal| Refusal::new(ResultReader::within(&directory, &refusal.message)))
    }

    /// Writes why the run of `context` failed in the result it made, when it made one.
    fn keep_failure(context: &JobContext, issues: &[Issue]) -> Result<(), Refusal> {
        let (Some((directory, analysis)), Some(began)) = (&context.run, context.began) else {
            return Ok(());
        };
        let name = if context.live { ResultFolder::LIVE } else { analysis };
        let sentences: Vec<&str> = issues.iter().map(|issue| issue.message.as_str()).collect();
        if Manifest::keep_failure(&ResultFolder::of(directory, name), began, &sentences)? {
            return Ok(());
        }
        // It failed before its first row: the result that says so is made here.
        match &context.planned {
            Some((order, recording)) => ResultRecorder::new(directory, order, recording.clone()).keep_empty(&sentences),
            None => Ok(()),
        }
    }

    /// Whether the live run of the project at `directory` is kept as failed.
    fn live_failed(directory: &Path) -> bool {
        let folder = ResultFolder::of(directory, ResultFolder::LIVE);
        Manifest::read(&folder).is_ok_and(|found| found.is_some_and(|manifest| manifest.state == ResultState::Failed))
    }

    /// Marks the operating point of the project of job `number` as followed by a failure, once.
    fn supersede(&self, number: u64) -> Result<(), Refusal> {
        let asked = self
            .contexts()
            .get_mut(&number)
            .and_then(|context| context.operating.take());
        match asked {
            Some(directory) => Manifest::supersede(&ResultFolder::of(&directory, Analysis::Op.simulator_name())),
            None => Ok(()),
        }
    }

    /// The analyses that jobs are doing now in the project at `directory`.
    fn running(&self, directory: &Path) -> Vec<String> {
        let contexts = self.contexts();
        let mut running = Vec::new();
        for (number, context) in contexts.iter() {
            let Some((project, analysis)) = &context.run else {
                continue;
            };
            let status = self.simulation.status(*number);
            let alive = status.is_some_and(|status| status.state.is_live());
            if alive && project == directory {
                let name = if context.live { ResultFolder::LIVE } else { analysis };
                running.push(name.to_string());
            }
        }
        running
    }

    /// Ends a job at once; a run keeps the rows that came.
    fn cancel_job(&self, number: u64) -> Result<Value, Refusal> {
        self.end_job(number, false)
    }

    /// Ends a job with what it has made: a run writes its result whole and says it was stopped.
    fn stop_job(&self, number: u64) -> Result<Value, Refusal> {
        self.end_job(number, true)
    }

    /// Ends the job `number`, asking it to end itself when `asked`.
    fn end_job(&self, number: u64, asked: bool) -> Result<Value, Refusal> {
        let context = self.contexts().get(&number).cloned();
        let live = self
            .simulation
            .status(number)
            .is_some_and(|status| status.state.is_live());
        if asked {
            self.simulation.stop(number);
        } else {
            self.simulation.cancel(number);
        }
        // A run that was killed left its result as running.
        let ran = context.and_then(|context| context.run.map(|run| (run, context.live)));
        if let Some(((directory, analysis), continuous)) = ran.filter(|_| live) {
            let name = if continuous { ResultFolder::LIVE } else { &analysis };
            let folder = ResultFolder::of(&directory, name);
            if let Some(manifest) = Manifest::read(&folder)?
                && manifest.state == ResultState::Running
            {
                ColumnWriter::settle(&folder, manifest)?;
            }
        }
        Ok(json!({}))
    }

    /// Asks a transient to hold where it is.
    fn pause_job(&self, number: u64) -> Result<Value, Refusal> {
        let context = self.contexts().get(&number).cloned();
        let transient = context
            .and_then(|context| context.run)
            .is_some_and(|(_, analysis)| analysis == Analysis::Transient.simulator_name());
        if !transient {
            return Err(Refusal::new("only a transient can be paused"));
        }
        self.simulation.say(number, Ask::Pause);
        Ok(json!({}))
    }

    /// Holds a transient to the pace `rate` says, seconds of its time in a second, or lets it go as fast as it can.
    fn pace_job(&self, number: u64, rate: Option<&str>) -> Result<Value, Refusal> {
        let rate = rate.map(str::trim).filter(|rate| !rate.is_empty());
        let rate = match rate {
            None => None,
            Some(text) => {
                let read = Quantity::read(text).map(|quantity| quantity.value());
                let read = read.filter(|value| *value > 0.0 && Quantity::misfit(text, "s").is_none());
                Some(read.ok_or_else(|| Refusal::new(format!("`{text}` is not a time simulated in a second")))?)
            }
        };
        self.simulation.say(number, Ask::Pace { rate });
        Ok(json!({}))
    }

    /// Asks a live run to keep `seconds` of simulated time.
    fn keep_job(&self, number: u64, seconds: f64) -> Result<Value, Refusal> {
        self.simulation.say(number, Ask::Keep { seconds });
        Ok(json!({}))
    }

    /// Lets a paused transient go on.
    fn continue_job(&self, number: u64) -> Result<Value, Refusal> {
        self.simulation.say(number, Ask::Continue);
        Ok(json!({}))
    }

    /// Stops every run of the project at `directory` that has not ended.
    fn stop_runs(&self, directory: &Path) -> Result<(), Refusal> {
        let numbers: Vec<u64> = self
            .contexts()
            .iter()
            .filter(|(_, context)| context.run.as_ref().is_some_and(|(project, _)| project == directory))
            .map(|(number, _)| *number)
            .collect();
        for number in numbers {
            self.stop_job(number)?;
        }
        Ok(())
    }

    /// Starts a check of the saved design.
    fn start_check(&self, directory: &Path) -> Result<Value, Refusal> {
        self.start(directory, None)
    }

    /// Starts a run of `analysis` of the saved design, or of the one `design.run` is on.
    fn start_run(&self, directory: &Path, asked: Asked) -> Result<Value, Refusal> {
        self.start(directory, Some(asked))
    }

    /// Starts a job on the saved design: a check, or with `run` the analysis it names or the settings are on.
    fn start(&self, directory: &Path, run: Option<Asked>) -> Result<Value, Refusal> {
        // A run takes the place of the one of the project that goes or is paused.
        if run.is_some_and(|asked| !asked.unless_same) {
            self.stop_runs(directory)?;
        }
        // Held until the job of a run is there, so that no reading starts in between.
        let mut fetching = run.is_some().then(|| self.readings());
        let folder = ProjectFolder::at(directory);
        let catalog = self.catalog()?;
        let mut design = folder.read()?;
        let source = folder.save(&design, catalog)?;
        let mut context = JobContext {
            refused: source.issues.clone(),
            ..JobContext::default()
        };
        let mut plan = None;
        let live = run.is_some_and(|asked| asked.live);
        let analysis = run.map(|asked| match asked.live {
            true => Analysis::Transient,
            false => asked.analysis.unwrap_or(design.run.analysis),
        });
        design.run.transient.live = live;
        design.run.transient.screen_pixel = run.and_then(|asked| asked.screen).filter(|step| *step > 0.0);
        let columns = run.and_then(|asked| asked.columns);
        // A run asked to be precise is planned so, and the settings of the project stay as they are.
        if run.is_some_and(|asked| asked.precise) {
            design.run.transient.fast = false;
        }
        context.operating = (analysis == Some(Analysis::Op)).then(|| directory.to_path_buf());
        let mut source = source;
        let mut circuit = None;
        if let Some(analysis) = analysis.filter(|_| context.refused.is_empty()) {
            if analysis == Analysis::Op {
                // An operating point runs the circuit with a meter at each terminal, whose lines a fault names.
                if let Some(fetching) = fetching.as_mut() {
                    self.end_readings(fetching, &folder.directory);
                }
                source = Generator::new(catalog)
                    .reading(&folder.directory)
                    .generate_metered(&design, &folder.package()?);
                circuit = Some(source.text.clone());
            }
            if live {
                // A live run is told of more changes than the saved circuit, for the levels on the sheet.
                source = Generator::new(catalog)
                    .reading(&folder.directory)
                    .generate(&design, &folder.package()?);
                circuit = Some(source.text.clone());
            }
            if analysis == Analysis::Pss {
                source = Generator::new(catalog)
                    .reading(&folder.directory)
                    .generate_quiet(&design, &folder.package()?);
                circuit = Some(source.text.clone());
            }
            let generator = Generator::new(catalog).reading(&folder.directory);
            match RunPlan::of(&design, analysis, &source, &generator, columns) {
                Ok(mut made) => {
                    let asked_anew = run.is_some_and(|asked| asked.unless_same);
                    let same = KeptResults::of(directory).same(&made.order, &made.recording);
                    if let Some(same) = same.filter(|_| asked_anew && !live) {
                        return Ok(json!({ "job": null, "analysis": made.order.analysis, "same": same }));
                    }
                    // Only now that a run is to be made does it take the place of the one that goes.
                    if asked_anew {
                        self.stop_runs(directory)?;
                    }
                    made.recording.disk_floor = self.disk_floor;
                    context.run = Some((directory.to_path_buf(), made.order.analysis.clone()));
                    context.live = live;
                    context.began = Some(SystemTime::now());
                    context.planned = Some((made.order.clone(), made.recording.clone()));
                    plan = Some((made.order, made.recording));
                }
                Err(issues) => context.refused = issues,
            }
        }
        let number = self.next_job.fetch_add(1, Ordering::Relaxed);
        let analysis = context.run.as_ref().map(|(_, analysis)| analysis.clone());
        let refused = !context.refused.is_empty();
        let loops = plan
            .as_ref()
            .map(|_| Loops::of(&design, &Netlist::of(&design, catalog), catalog));
        context.design = Some(design);
        context.source = source;
        self.contexts().insert(number, context);
        if !refused {
            let job = Job {
                directory: directory.to_path_buf(),
                run: plan,
                circuit,
                values_of: None,
                loops: loops.unwrap_or_default(),
            };
            self.simulation.start(number, &job)?;
        }
        Ok(json!({ "job": number, "analysis": analysis }))
    }

    /// The contexts of the jobs.
    fn contexts(&self) -> std::sync::MutexGuard<'_, HashMap<u64, JobContext>> {
        self.contexts.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Where a job is, with its faults.
    fn poll_job(&self, number: u64) -> Result<Value, Refusal> {
        let context = self.contexts().get(&number).cloned();
        let context = context.ok_or_else(|| Refusal::new(format!("no job {number}")))?;
        if !context.refused.is_empty() {
            self.supersede(number)?;
            return Ok(json!({
                "state": JobState::Failed, "stage": "generating", "elapsed": 0, "share": null,
                "issues": context.refused,
            }));
        }
        let status = self.simulation.status(number);
        let status = status.ok_or_else(|| Refusal::new(format!("no job {number}")))?;
        // What cannot be written after a failure is told beside its reason, never in its place.
        let mut unwritten = None;
        if status.state == JobState::Failed {
            unwritten = self.supersede(number).err();
        }
        let mut issues: Vec<Issue> = match &context.design {
            Some(design) if !status.faults.is_empty() => {
                let catalog = self.catalog()?;
                let netlist = Netlist::of(design, catalog);
                let loops = Loops::of(design, &netlist, catalog);
                let mut switching: Vec<(String, String)> = design
                    .components
                    .iter()
                    .filter(|each| catalog.module(&each.model).is_some_and(|module| module.switches_itself))
                    .map(|each| (each.name.clone(), each.model.clone()))
                    .collect();
                switching.sort_by_key(|(name, _)| NaturalOrder::key(name));
                let diagnosis = Diagnosis::new(design, &netlist, &context.source)
                    .with_loops(loops)
                    .with_switching(switching)
                    .with_catalog(catalog);
                status.faults.iter().map(|fault| diagnosis.issue(fault)).collect()
            }
            _ => status.faults.iter().map(|fault| Issue::sheet(&fault.message)).collect(),
        };
        if status.state == JobState::Failed {
            unwritten = Application::keep_failure(&context, &issues).err().or(unwritten);
        }
        if let (Some(refusal), Some((directory, _))) = (unwritten, &context.run) {
            let said = ResultReader::within(directory, &refusal.message);
            issues.push(Issue::sheet(format!(
                "Why the run failed could not be kept with its result: {said}"
            )));
        }
        Ok(json!({
            "state": status.state, "stage": status.stage, "elapsed": status.elapsed, "share": status.share,
            "paused_at": status.paused_at, "reached": status.reached,
            "issues": issues,
        }))
    }

    /// The folders in `directory`, the home folder when none is given, for choosing one in a browser.
    fn list_folders(&self, directory: Option<String>) -> Result<Value, Refusal> {
        let given = directory.filter(|text| !text.is_empty());
        let directory = Arguments::folder(Some(given.unwrap_or_else(|| "~".to_string())), "directory")?;
        // The offered folder shows as an empty one before its first project.
        if !directory.exists() && Some(&directory) == self.offered_folder().as_ref() {
            return Ok(json!({ "directory": directory, "parent": directory.parent(), "folders": [] }));
        }
        let directory = dunce::canonicalize(&directory).map_err(|error| Refusal::file(&directory, &error))?;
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
