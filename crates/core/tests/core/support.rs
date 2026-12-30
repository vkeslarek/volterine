//! What the tests of the core share: the catalog, drawings made in code, and projects in a temporary folder.

use std::collections::BTreeMap;
use std::ops::Deref;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use serde_json::{Value, json};
use volterine_core::application::Application;
use volterine_core::catalog::Catalog;
use volterine_core::design::{Analysis, Component, Design, Label, Measures, Probe, Waveform};
use volterine_core::netlist::{Netlist, Terminal};

/// The application the tests share.
static APPLICATION: OnceLock<Application> = OnceLock::new();

/// The applications no test holds alone.
static IDLE: Mutex<Vec<&'static Application>> = Mutex::new(Vec::new());

/// An application one test holds alone, given back when the test ends so that the next one has its catalog read.
pub struct Lease(&'static Application);

impl Deref for Lease {
    type Target = Application;

    fn deref(&self) -> &Application {
        self.0
    }
}

impl Drop for Lease {
    fn drop(&mut self) {
        IDLE.lock().expect("the idle applications").push(self.0);
    }
}

/// A complex number.
#[derive(Debug, Clone, Copy)]
pub struct Phasor {
    /// The real part.
    pub real: f64,
    /// The imaginary part.
    pub imaginary: f64,
}

impl Phasor {
    /// A number of the two parts.
    pub fn new(real: f64, imaginary: f64) -> Phasor {
        Phasor { real, imaginary }
    }

    /// The sum.
    pub fn plus(self, other: Phasor) -> Phasor {
        Phasor::new(self.real + other.real, self.imaginary + other.imaginary)
    }

    /// The product.
    pub fn times(self, other: Phasor) -> Phasor {
        Phasor::new(
            self.real * other.real - self.imaginary * other.imaginary,
            self.real * other.imaginary + self.imaginary * other.real,
        )
    }

    /// The quotient.
    pub fn over(self, other: Phasor) -> Phasor {
        let square = other.real * other.real + other.imaginary * other.imaginary;
        let turned = self.times(Phasor::new(other.real, -other.imaginary));
        Phasor::new(turned.real / square, turned.imaginary / square)
    }

    /// The magnitude.
    pub fn magnitude(self) -> f64 {
        self.real.hypot(self.imaginary)
    }
}

/// The things every test uses.
pub struct Bench;

impl Bench {
    /// The catalog.
    pub fn catalog() -> &'static Catalog {
        Bench::application().catalog().expect("the catalog is read")
    }

    /// The application the tests of this process share, so that the catalog is read once: each test has its own project
    /// folder and jobs are told apart by their numbers.
    pub fn application() -> &'static Application {
        APPLICATION.get_or_init(Bench::own_application)
    }

    /// An application no other test uses meanwhile: reading a model's values waits while any run of the application is
    /// in course, so the tests that read them hold one each.
    pub fn alone_application() -> Lease {
        let idle = IDLE.lock().expect("the idle applications").pop();
        Lease(idle.unwrap_or_else(|| Box::leak(Box::new(Bench::own_application()))))
    }

    /// An application of one test's own, whose jobs the worker program does: for a test that changes it, or that reads a
    /// project as a program just opened would.
    pub fn own_application() -> Application {
        Application::new(PathBuf::from(env!("CARGO_BIN_EXE_volterine-worker")), Vec::new())
    }

    /// Asks a command of `application`, which must accept it.
    pub fn call(application: &Application, command: &str, arguments: Value) -> Value {
        application
            .call(command, arguments)
            .expect("the command is carried out")
    }

    /// The values at rest of the probes of `design`, by name.
    pub fn at_rest(mut design: Design) -> BTreeMap<String, f64> {
        design.run.analysis = Analysis::Op;
        let folder = tempfile::tempdir().expect("a folder");
        let application = Bench::application();
        let directory = Bench::project(application, folder.path(), "rest", &design);
        let result = Bench::result(application, &directory);
        let readings = result["readings"].as_array().expect("readings");
        let value = |reading: &Value| {
            let name = reading["name"].as_str().expect("a name").to_string();
            (name, reading["value"].as_f64().expect("a number"))
        };
        readings.iter().map(value).collect()
    }

    /// Creates a project called `name` under `parent` and saves `design` in it.
    pub fn project(application: &Application, parent: &Path, name: &str, design: &Design) -> String {
        let made = Bench::call(application, "create_project", json!({ "parent": parent, "name": name }));
        let directory = made["directory"].as_str().expect("a folder").to_string();
        Bench::call(
            application,
            "save_project",
            json!({ "directory": directory, "design": design }),
        );
        directory
    }

    /// Waits for the job `start` answered and gives its last answer.
    pub fn finish(application: &Application, start: &Value) -> Value {
        let job = start["job"].clone();
        let since = Instant::now();
        loop {
            let answer = Bench::call(application, "poll_job", json!({ "job": job }));
            if answer["state"] != "running" {
                return answer;
            }
            assert!(
                since.elapsed() < Duration::from_secs(600),
                "the job does not end: {answer}"
            );
            std::thread::sleep(Duration::from_millis(100));
        }
    }

    /// Runs the saved design of `directory`, which must end well, and reads its result back from the files.
    pub fn result(application: &Application, directory: &str) -> Value {
        let start = Bench::call(application, "start_run", json!({ "directory": directory }));
        let answer = Bench::finish(application, &start);
        assert_eq!(answer["state"], "done", "{answer}");
        let analysis = start["analysis"].as_str().expect("an analysis");
        Bench::read(application, directory, analysis)
    }

    /// The design saved in `directory`.
    pub fn design(application: &Application, directory: &str) -> Value {
        Bench::call(application, "open_project", json!({ "directory": directory }))["design"].clone()
    }

    /// The summary of the result of `analysis`, told against the saved design.
    pub fn summary(application: &Application, directory: &str, analysis: &str) -> Value {
        let design = Bench::design(application, directory);
        let arguments = json!({ "directory": directory, "design": design });
        let listed = Bench::call(application, "results", arguments);
        let results = listed["results"].as_array().expect("results");
        let found = results.iter().rfind(|result| result["analysis"] == analysis);
        found.unwrap_or_else(|| panic!("no {analysis} in {listed}")).clone()
    }

    /// The numbers a `bytes` command answers.
    pub fn numbers(application: &Application, command: &str, arguments: Value) -> Vec<f64> {
        let bytes = application
            .bytes(command, arguments)
            .expect("the command is carried out");
        let (chunks, _) = bytes.as_chunks::<8>();
        chunks.iter().map(|chunk| f64::from_le_bytes(*chunk)).collect()
    }

    /// Every row of the columns of a result: the scale, then each column.
    pub fn columns(application: &Application, directory: &str, summary: &Value, columns: &[u64]) -> Vec<Vec<f64>> {
        // A window holds some rows at a time.
        let mut found = vec![Vec::new(); columns.len() + 1];
        loop {
            let arguments = json!({
                "directory": directory, "analysis": summary["analysis"], "run": summary["run"], "columns": columns,
                "first": found[0].len(), "count": 100_000,
            });
            let answer = Bench::numbers(application, "table", arguments);
            let rows = answer[0] as usize;
            if rows == 0 {
                assert_eq!(Value::from(found[0].len()), summary["rows"], "every row is read");
                return found;
            }
            for (column, values) in found.iter_mut().enumerate() {
                values.extend_from_slice(&answer[1 + column * rows..1 + (column + 1) * rows]);
            }
        }
    }

    /// A result as its scale, its traces (an AC sweep's in decibels and degrees) and its readings.
    pub fn read(application: &Application, directory: &str, analysis: &str) -> Value {
        let summary = Bench::summary(application, directory, analysis);
        let readings: Vec<Value> = summary["readings"]
            .as_array()
            .expect("readings")
            .iter()
            .map(|reading| {
                let signal = &reading["signal"];
                json!({ "name": signal["name"], "unit": signal["unit"], "value": reading["value"] })
            })
            .collect();
        let mut traces = Vec::new();
        let mut scale = Vec::new();
        for signal in summary["signals"].as_array().expect("signals") {
            if analysis == "op" {
                continue;
            }
            let mut wanted = vec![signal["column"].as_u64().expect("a column")];
            wanted.extend(signal["phase"].as_u64());
            let mut columns = Bench::columns(application, directory, &summary, &wanted);
            scale = columns.remove(0);
            let mut values = columns.remove(0);
            let degrees = columns.pop();
            if degrees.is_some() {
                values = values.into_iter().map(|value| 20.0 * value.log10()).collect();
            }
            traces.push(json!({ "name": signal["name"], "values": values, "degrees": degrees }));
        }
        json!({ "scale": { "values": scale }, "traces": traces, "readings": readings, "summary": summary })
    }
}

/// A drawing being made in a test.
pub struct Drawing {
    /// What was drawn.
    pub design: Design,
}

impl Drawing {
    /// Probes the voltage of the point of a terminal.
    pub fn voltage(mut self, name: &str, id: &str) -> Drawing {
        let at = self.terminal(id).at;
        self.design.probes.push(Probe {
            id: String::new(),
            name: name.to_string(),
            measures: Measures::Voltage,
            terminal: None,
            at: Some(at),
        });
        self
    }

    /// An empty sheet.
    pub fn new() -> Drawing {
        Drawing {
            design: Design::empty(),
        }
    }

    /// Places `part` as a user does: its first model, its starting values and waveform.
    pub fn part(self, name: &str, part: &str, at: [i32; 2]) -> Drawing {
        let found = Bench::catalog().part(part).expect("the part exists");
        let model = found.models[0].clone();
        self.part_of(name, part, &model, at)
    }

    /// Places `part` with `model`, its starting values being those the model has.
    pub fn part_of(mut self, name: &str, part: &str, model: &str, at: [i32; 2]) -> Drawing {
        let catalog = Bench::catalog();
        let found = catalog.part(part).expect("the part exists");
        let module = catalog.module(model).expect("the model exists");
        let params = found
            .starts
            .iter()
            .chain(catalog.palette.model_starts.get(model).into_iter().flatten())
            .filter(|(name, _)| module.param(name).is_some())
            .map(|(name, value)| (name.clone(), value.clone()))
            .collect();
        let waveform = found.waveform.as_ref().map(|waveform| {
            let mut params = catalog.palette.waveforms.starts[waveform].clone();
            params.extend(found.waveform_starts.clone());
            Waveform {
                model: waveform.clone(),
                params,
            }
        });
        self.design.components.push(Component {
            id: String::new(),
            name: name.to_string(),
            part: part.to_string(),
            model: model.to_string(),
            at,
            turn: 0,
            mirror: false,
            params,
            waveform,
        });
        self
    }

    /// Sets a param of a placed part.
    pub fn set(mut self, component: &str, param: &str, value: &str) -> Drawing {
        let found = self
            .design
            .components
            .iter_mut()
            .find(|placed| placed.name == component);
        let params = &mut found.expect("the component is placed").params;
        // As the field does: an emptied one is left out.
        if value.is_empty() {
            params.shift_remove(param);
        } else {
            params.insert(param.to_string(), value.to_string());
        }
        self
    }

    /// The terminal `component.port`.
    pub fn terminal(&self, id: &str) -> Terminal {
        let name = id.split('.').next().expect("a component");
        let component = self.design.component(name).expect("the component is placed");
        let terminals = Netlist::terminals(component, Bench::catalog());
        terminals
            .into_iter()
            .find(|terminal| terminal.id == id)
            .expect("the terminal exists")
    }

    /// Puts each terminal of `ids` on the net `net`, by a label or, for `gnd`, a ground.
    pub fn net(mut self, net: &str, ids: &[&str]) -> Drawing {
        for id in ids {
            let at = self.terminal(id).at;
            if net == "gnd" {
                self.design.grounds.push(at);
            } else {
                self.design.labels.push(Label {
                    name: net.to_string(),
                    at,
                });
            }
        }
        self
    }
}
