//! What the tests of the core share: the catalog, drawings made in code, and projects in a temporary folder.

use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::{Duration, Instant};

use serde_json::{Value, json};
use volterine_core::application::Application;
use volterine_core::catalog::Catalog;
use volterine_core::design::{Component, Design, Label, Measures, Probe, Waveform};
use volterine_core::netlist::{Netlist, Terminal};

/// The catalog, read once for a test program.
static CATALOG: OnceLock<Catalog> = OnceLock::new();

/// The things every test uses.
pub struct Bench;

impl Bench {
    /// The catalog.
    pub fn catalog() -> &'static Catalog {
        CATALOG.get_or_init(|| Catalog::load().expect("the catalog is read"))
    }

    /// An application whose jobs the worker program does.
    pub fn application() -> Application {
        Application::new(PathBuf::from(env!("CARGO_BIN_EXE_volterine-worker")), Vec::new())
    }

    /// A file of `tests/designs`.
    pub fn fixture(name: &str) -> String {
        let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/designs").join(name);
        std::fs::read_to_string(path).expect("the fixture is read")
    }

    /// Asks a command of `application`, which must accept it.
    pub fn call(application: &Application, command: &str, arguments: Value) -> Value {
        application
            .call(command, arguments)
            .expect("the command is carried out")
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

    /// Runs the saved design of `directory`, which must end well, and gives the result.
    pub fn result(application: &Application, directory: &str) -> Value {
        let start = Bench::call(application, "start_run", json!({ "directory": directory }));
        let answer = Bench::finish(application, &start);
        assert_eq!(answer["state"], "done", "{answer}");
        answer["result"].clone()
    }
}

/// A drawing being made in a test.
pub struct Drawing {
    /// What was drawn.
    pub design: Design,
}

impl Drawing {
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
        found
            .expect("the component is placed")
            .params
            .insert(param.to_string(), value.to_string());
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

    /// Draws a wire.
    pub fn wire(mut self, wire: [i32; 4]) -> Drawing {
        self.design.wires.push(wire);
        self
    }

    /// Puts a ground at a point.
    pub fn ground(mut self, at: [i32; 2]) -> Drawing {
        self.design.grounds.push(at);
        self
    }

    /// Probes the voltage of the point of a terminal.
    pub fn voltage(mut self, name: &str, id: &str) -> Drawing {
        let at = self.terminal(id).at;
        self.design.probes.push(Probe {
            name: name.to_string(),
            measures: Measures::Voltage,
            terminal: None,
            at: Some(at),
        });
        self
    }

    /// Probes the current into a terminal.
    pub fn current(mut self, name: &str, id: &str) -> Drawing {
        self.design.probes.push(Probe {
            name: name.to_string(),
            measures: Measures::Current,
            terminal: Some(id.to_string()),
            at: None,
        });
        self
    }
}
