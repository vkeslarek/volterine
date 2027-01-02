//! Checks and runs in the child process: results held to formulas, faults on their elements, cancel and crash.

use std::f64::consts::PI;
use std::ops::ControlFlow;
use std::path::Path;
use std::time::{Duration, Instant};

use serde_json::{Value, json};
use volterine_core::application::Application;
use volterine_core::design::{Analysis, Design};
use volterine_core::design_file::DesignFile;
use volterine_core::generator::Generator;
use volterine_core::piperine::{OutputColumn, Piperine, RowSink, RunControl, RunOrder};
use volterine_core::results::ResultFolder;
use volterine_core::toolchain::Toolchain;

use crate::support::{Bench, Drawing};

/// The rows of a run, kept.
#[derive(Default)]
struct Kept {
    /// The rows.
    rows: Vec<Vec<f64>>,
}

impl RowSink for Kept {
    fn columns(&mut self, _: &[OutputColumn]) {}

    fn row(&mut self, values: &[f64]) -> ControlFlow<()> {
        self.rows.push(values.to_vec());
        ControlFlow::Continue(())
    }

    fn change(&mut self, _: f64, _: &str, _: f64) -> ControlFlow<()> {
        ControlFlow::Continue(())
    }
}

/// A project made for one test, with the application that runs it.
struct Project {
    /// The application.
    application: &'static Application,
    /// Holds the folder.
    _parent: tempfile::TempDir,
    /// The project's folder.
    directory: String,
}

impl Project {
    /// A project that holds `design`.
    fn of(design: &Design) -> Project {
        Project::in_application(Bench::application(), design)
    }

    /// A project that holds `design`, run by `application`.
    fn in_application(application: &'static Application, design: &Design) -> Project {
        let parent = tempfile::tempdir().expect("a folder");
        let directory = Bench::project(application, parent.path(), "bench", design);
        Project {
            application,
            _parent: parent,
            directory,
        }
    }

    /// The result of a run.
    fn result(&self) -> Value {
        Bench::result(self.application, &self.directory)
    }

    /// The last answer of a run that may fail.
    fn ran(&self) -> Value {
        let start = Bench::call(self.application, "start_run", json!({ "directory": self.directory }));
        Bench::finish(self.application, &start)
    }

    /// The reading of an operating point called `name`.
    fn reading(result: &Value, name: &str) -> f64 {
        let readings = result["readings"].as_array().expect("readings");
        let found = readings.iter().find(|reading| reading["name"] == name);
        found.expect("the reading")["value"].as_f64().expect("a number")
    }

    /// The numbers of a JSON list.
    fn numbers(list: &Value) -> Vec<f64> {
        let values = list.as_array().expect("a list").iter();
        values.map(|value| value.as_f64().expect("a number")).collect()
    }

    /// The low-pass of the design.
    fn low_pass() -> Design {
        DesignFile::read(&Bench::fixture("low_pass.json")).expect("a design")
    }

    /// A source of `volts` through `ohms` into `part`, whose terminal `into` is probed as `out` and whose terminal `back`
    /// is grounded.
    fn biased(part: &str, into: &str, back: &str, volts: &str, ohms: &str) -> Drawing {
        Drawing::new()
            .part("V1", "voltage-dc", [0, 0])
            .set("V1", "dc", volts)
            .part("R1", "resistor", [10, 0])
            .set("R1", "r", ohms)
            .part("X1", part, [20, 0])
            .net("supply", &["V1.p", "R1.p"])
            .net("mid", &["R1.n", &format!("X1.{into}")])
            .net("gnd", &["V1.n", &format!("X1.{back}")])
            .voltage("out_voltage", "R1.n")
    }
}

#[test]
fn the_low_pass_meets_its_formula() {
    let project = Project::of(&Project::low_pass());
    let result = project.result();
    let time = Project::numbers(&result["scale"]["values"]);
    let traces = result["traces"].as_array().expect("traces");
    let filtered = traces
        .iter()
        .find(|trace| trace["name"] == "filtered")
        .expect("the probe");
    let values = Project::numbers(&filtered["values"]);
    let time_constant = 1e3 * 1e-9;
    let mut compared = 0;
    for (time, value) in time.iter().zip(&values) {
        // The pulse rises from 1 us in 1 ns and holds for 5 us; the middle of the rise is the start of the step.
        if *time > 1.01e-6 && *time < 6e-6 {
            let expected = 1.0 - (-(time - 1.0005e-6) / time_constant).exp();
            assert!((value - expected).abs() < 0.01, "at {time}: {value} and {expected}");
            compared += 1;
        }
    }
    assert!(compared > 20, "{compared} points of the rise");

    let mut design = Project::low_pass();
    design.run.analysis = Analysis::Ac;
    design.run.ac.from = "159154.943".to_string();
    design.run.ac.to = "1591549.43".to_string();
    design.run.ac.per_decade = "1".to_string();
    let result = Project::of(&design).result();
    let filtered = result["traces"]
        .as_array()
        .and_then(|traces| traces.iter().find(|trace| trace["name"] == "filtered"))
        .expect("the probe");
    let corner = 1.0 / (2.0 * PI * time_constant);
    let frequency = Project::numbers(&result["scale"]["values"])[0];
    assert!((frequency - corner).abs() < 1.0, "{frequency}");
    let decibels = Project::numbers(&filtered["values"])[0];
    assert!((decibels + 3.0103).abs() < 0.01, "{decibels} dB at the corner");
    let degrees = Project::numbers(&filtered["degrees"])[0];
    assert!((degrees + 45.0).abs() < 0.01, "{degrees}");
}

#[test]
fn the_emitted_probes_equal_the_shown_ones() {
    let folder = tempfile::tempdir().expect("a folder");
    let application = Bench::application();
    let directory = Bench::project(application, folder.path(), "low_pass", &Project::low_pass());
    let source = Generator::new(Bench::catalog()).generate(&Project::low_pass(), "low_pass");
    let order = RunOrder {
        analysis: "transient".to_string(),
        stop: Some(2e-5),
        print: source
            .probe_signals
            .iter()
            .map(|signal| signal.signal.clone())
            .collect(),
        keep_emitted: true,
        ..RunOrder::default()
    };
    let mut kept = Kept::default();
    let output = Piperine::run(
        directory.as_ref(),
        &order,
        &mut |_| {},
        &mut kept,
        &RunControl::default(),
    )
    .expect("the run");
    assert!(kept.rows.len() > 20);
    assert_eq!(output.emitted.len(), kept.rows.len());
    for (row, fields) in kept.rows.iter().zip(&output.emitted) {
        let names: Vec<&str> = fields.iter().map(|field| field.0.as_str()).collect();
        assert_eq!(names, ["charging", "filtered"]);
        let shown: Vec<f64> = fields.iter().map(|field| field.1).collect();
        assert_eq!(row[1..], shown[..]);
    }
}

#[test]
fn a_fault_found_by_piperine_is_on_its_element() {
    let refused = Project::biased("diode", "a", "k", "5", "1k").set("X1", "rs", "-1");
    let answer = Project::of(&refused.design).ran();
    assert_eq!(answer["state"], "failed", "{answer}");
    assert_eq!(answer["issues"][0]["element"], "X1", "{answer}");
    let message = answer["issues"][0]["message"].as_str().expect("a message");
    assert!(
        message.starts_with("X1: Series resistance does not take this value."),
        "{message}"
    );

    let floating = Drawing::new()
        .part("V1", "voltage-dc", [0, 0])
        .part("R1", "resistor", [10, 0])
        .net("a", &["V1.p", "R1.p"])
        .net("gnd", &["V1.n", "R1.n"])
        .part("R3", "resistor", [30, 0])
        .part("R4", "resistor", [30, 10])
        .net("loose", &["R3.p", "R4.p"])
        .net("adrift", &["R3.n", "R4.n"]);
    let answer = Project::of(&floating.design).ran();
    assert_eq!(answer["state"], "failed", "{answer}");
    let element = answer["issues"][0]["element"].as_str().expect("an element");
    assert!(["R3", "R4", "loose", "adrift"].contains(&element), "{answer}");
}

#[test]
fn a_check_of_a_saved_design_ends_well() {
    let project = Project::of(&Project::low_pass());
    let start = Bench::call(
        project.application,
        "start_check",
        json!({ "directory": project.directory }),
    );
    let answer = Bench::finish(project.application, &start);
    assert_eq!(answer["state"], "done", "{answer}");
}

#[test]
fn cancel_ends_the_compiler_too() {
    let cache = tempfile::tempdir().expect("a folder");
    let mut application = Bench::own_application();
    let cache_path = cache.path().to_str().expect("a path");
    application
        .simulation_mut()
        .set_variable("PIPERINE_CACHE_DIR", cache_path);
    let project = Project::in_application(Box::leak(Box::new(application)), &Project::low_pass());
    let start = Bench::call(
        project.application,
        "start_run",
        json!({ "directory": project.directory }),
    );
    let job = start["job"].as_u64().expect("a job");
    let group = project.application.simulation().group(job).expect("a process");
    let since = Instant::now();
    while !Group::members(group).iter().any(|name| name.starts_with("rustc")) {
        assert!(since.elapsed() < Duration::from_secs(120), "rustc never started");
        std::thread::sleep(Duration::from_millis(20));
    }
    Bench::call(project.application, "cancel_job", json!({ "job": job }));
    std::thread::sleep(Duration::from_secs(1));
    assert_eq!(Group::members(group), Vec::<String>::new());
    let answer = Bench::call(project.application, "poll_job", json!({ "job": job }));
    assert_eq!(answer["state"], "cancelled", "{answer}");
}

#[test]
fn a_killed_worker_is_a_failure_and_no_more() {
    let project = Project::of(&Project::low_pass());
    let start = Bench::call(
        project.application,
        "start_run",
        json!({ "directory": project.directory }),
    );
    let group = project
        .application
        .simulation()
        .group(start["job"].as_u64().expect("a job"))
        .expect("a process");
    Group::end_from_outside(group);
    let answer = Bench::finish(project.application, &start);
    assert_eq!(answer["state"], "failed", "{answer}");
    let message = answer["issues"][0]["message"].as_str().expect("a message");
    assert!(message.contains("stopped without an answer"), "{message}");
    assert_eq!(project.ran()["state"], "done", "the next run works");
}

#[test]
fn a_missing_compiler_is_named() {
    let toolchain = Toolchain::look_on(&"/nowhere".into(), None);
    assert_eq!((toolchain.rustc, toolchain.linker), (None, None));
    assert!(toolchain.advice[0].contains("rustc") && toolchain.advice[0].contains("rustup"));
    assert!(toolchain.advice[1].contains("cc") && toolchain.advice[1].contains("build-essential"));
}

#[test]
fn a_zener_regulates_and_diodes_drop_what_their_names_say() {
    // Reverse: the cathode towards the resistor.
    let zener = |volts: &str| {
        let result = Project::of(&Project::biased("diode-zener", "k", "a", volts, "1k").design).result();
        Project::reading(&result, "out_voltage")
    };
    let (low, high) = (zener("9"), zener("15"));
    assert!((4.9..5.6).contains(&low) && (4.9..5.6).contains(&high), "{low} {high}");
    assert!(high - low < 0.1, "it regulates: {low} {high}");
    let drop = |part: &str| {
        let result = Project::of(&Project::biased(part, "a", "k", "5", "330").design).result();
        Project::reading(&result, "out_voltage")
    };
    let led = drop("diode-led");
    assert!((1.7..2.3).contains(&led), "LED {led}");
    let schottky = drop("diode-schottky");
    assert!((0.15..0.45).contains(&schottky), "Schottky {schottky}");
    let silicon = drop("diode");
    assert!((0.6..0.8).contains(&silicon), "diode {silicon}");
}

#[test]
fn a_varactor_loses_capacitance_with_reverse_voltage() {
    let gain = |bias: &str| {
        let mut drawing = Project::biased("diode-varactor", "k", "a", bias, "10k").set("V1", "acmag", "1");
        drawing.design.run.analysis = Analysis::Ac;
        drawing.design.run.ac.from = "1M".to_string();
        drawing.design.run.ac.to = "1M".to_string();
        let result = Project::of(&drawing.design).result();
        Project::numbers(&result["traces"][0]["values"])[0]
    };
    let (at_zero, reversed) = (gain("0"), gain("3"));
    // 100 pF against 10 k at 1 MHz is -16 dB; 100 pF / (1 + 3/0.75)^0.8 = 28 pF is -6 dB.
    assert!(at_zero < -14.0, "{at_zero}");
    assert!((reversed + 6.0).abs() < 0.5, "{reversed}");
}

#[test]
fn the_ideal_amplifier_follows_and_a_depletion_transistor_conducts_at_zero() {
    let follower = Drawing::new()
        .part("V1", "voltage-dc", [0, 0])
        .set("V1", "dc", "1.5")
        .part("X1", "opamp", [10, 0])
        .part("R1", "resistor", [20, 0])
        .net("input", &["V1.p", "X1.cp"])
        .net("output", &["X1.p", "X1.cn", "R1.p"])
        .net("gnd", &["V1.n", "R1.n"])
        .voltage("follows", "R1.p");
    let result = Project::of(&follower.design).result();
    let output = Project::reading(&result, "follows");
    assert!((output - 1.5).abs() < 1e-3, "{output}");

    let drain = |part: &str, volts: &str| {
        let drawing = Project::biased(part, "d", "s", volts, "1k").net("gnd", &["X1.g"]);
        Project::reading(&Project::of(&drawing.design).result(), "out_voltage")
    };
    assert!(drain("nmos-depletion", "5") < 4.95);
    assert!(drain("nmos", "5") > 4.999);
    assert!(drain("pmos-depletion", "-5") > -4.95);
}

#[test]
fn a_failed_run_keeps_its_sentence_live_or_not_with_rows_or_none_and_a_stopped_one_has_none() {
    let application = Bench::application();
    // A run long enough to be ended in the middle of, live and not.
    let mut design = Project::low_pass();
    design.run.transient.stop = "1".to_string();
    let project = Project::of(&design);
    let shown = json!({ "directory": project.directory, "design": design });
    let listed = |application: &Application| Bench::call(application, "results", shown.clone());
    let begin = |live: bool| {
        let asked = json!({ "directory": project.directory, "live": live });
        let start = Bench::call(application, "start_run", asked);
        let since = Instant::now();
        loop {
            let found = listed(application);
            let summary = if live {
                found["live"].clone()
            } else {
                found["results"]
                    .as_array()
                    .and_then(|all| all.last())
                    .cloned()
                    .unwrap_or_default()
            };
            if summary["state"] == "running" && summary["rows"].as_u64() > Some(0) {
                break start;
            }
            assert!(since.elapsed() < Duration::from_secs(120), "no row came: {found}");
            std::thread::sleep(Duration::from_millis(100));
        }
    };
    let ended = |start: &Value| {
        let job = start["job"].as_u64().expect("a job");
        Group::end_from_outside(application.simulation().group(job).expect("a process"));
        let answer = Bench::finish(application, start);
        assert_eq!(answer["state"], "failed", "{answer}");
        assert!(
            answer["issues"][0]["message"].to_string().contains("without an answer"),
            "{answer}"
        );
        answer
    };
    // A live run says why, also after its project is closed and opened again by a program started anew.
    ended(&begin(true));
    let there = json!({ "directory": project.directory });
    Bench::call(application, "close_project", there.clone());
    let later: &'static _ = Box::leak(Box::new(Bench::own_application()));
    Bench::call(later, "open_project", there.clone());
    let live = listed(later)["live"].clone();
    assert_eq!(live["state"], "failed", "{live}");
    assert!(live["notes"].to_string().contains("without an answer"), "{live}");
    Bench::call(later, "close_project", there);
    // One the person stops is not a failure.
    let start = begin(false);
    Bench::call(application, "cancel_job", json!({ "job": start["job"] }));
    assert_eq!(Bench::finish(application, &start)["state"], "cancelled");
    let stopped = listed(application)["results"][0].clone();
    assert_eq!(stopped["state"], "stopped", "{stopped}");
    assert!(!stopped["notes"].to_string().contains("without an answer"), "{stopped}");
    // Where the sentence cannot be written, it is still the first thing said.
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let start = begin(false);
        let folder = ResultFolder::of(Path::new(&project.directory), "transient");
        let allow = |mode| {
            std::fs::set_permissions(&folder, std::fs::Permissions::from_mode(mode)).expect("permissions");
        };
        allow(0o500);
        let answer = ended(&start);
        allow(0o700);
        assert!(
            answer["issues"][1]["message"].to_string().contains("could not be kept"),
            "{answer}"
        );
    }
    // One that fails before its first row makes a result of its own, which is none of the older ones.
    let shorted = Drawing { design: design.clone() }
        .part("V2", "voltage-dc", [0, 20])
        .set("V2", "dc", "3")
        .part("V3", "voltage-dc", [10, 20])
        .set("V3", "dc", "4")
        .net("clash", &["V2.p", "V3.p"])
        .net("gnd", &["V2.n", "V3.n"])
        .design;
    let before = listed(application)["results"].as_array().map_or(0, Vec::len);
    Bench::call(
        application,
        "save_project",
        json!({ "directory": project.directory, "design": shorted }),
    );
    let answer = project.ran();
    assert_eq!(answer["state"], "failed", "{answer}");
    let ask = json!({ "directory": project.directory, "design": shorted });
    let all = Bench::call(application, "results", ask)["results"].clone();
    let last = all.as_array().and_then(|all| all.last()).expect("a result");
    assert_eq!(all.as_array().map(Vec::len), Some(before + 1), "{all}");
    assert_eq!((&last["state"], &last["rows"]), (&json!("failed"), &json!(0)), "{last}");
    assert_eq!(
        last["notes"].as_array().and_then(|notes| notes.last()),
        Some(&answer["issues"][0]["message"]),
        "{last}"
    );
}

/// The processes a worker leads: on Linux its group, read from `/proc`; on Windows those it started, asked of the system.
struct Group;

impl Group {
    /// The names of the processes `group` started that still run, and its own.
    #[cfg(windows)]
    fn members(group: u32) -> Vec<String> {
        let asked = format!(
            "Get-CimInstance Win32_Process -Filter 'ParentProcessId={group} OR ProcessId={group}' | ForEach-Object Name"
        );
        let listed = std::process::Command::new("powershell")
            .args(["-NoProfile", "-Command", &asked])
            .output()
            .expect("the processes");
        assert!(listed.status.success(), "{listed:?}");
        String::from_utf8_lossy(&listed.stdout)
            .lines()
            .map(str::to_string)
            .collect()
    }

    /// Ends the worker `group` as something outside this program would.
    fn end_from_outside(group: u32) {
        let (program, arguments) = if cfg!(windows) {
            ("taskkill", ["/F".to_string(), "/PID".to_string(), group.to_string()])
        } else {
            ("kill", ["-KILL".to_string(), "--".to_string(), format!("-{group}")])
        };
        let killed = std::process::Command::new(program)
            .args(arguments)
            .status()
            .expect("it runs");
        assert!(killed.success());
    }

    /// The names of the processes of `group` that still run, asked of `ps` where there is no `/proc`.
    #[cfg(target_os = "macos")]
    fn members(group: u32) -> Vec<String> {
        let listed = std::process::Command::new("ps")
            .args(["-A", "-o", "pgid=,state=,ucomm="])
            .output()
            .expect("the processes");
        let text = String::from_utf8_lossy(&listed.stdout);
        let member = |line: &str| {
            let mut fields = line.split_whitespace();
            let (pgid, state, name) = (fields.next()?, fields.next()?, fields.next()?);
            (pgid.parse() == Ok(group) && !state.starts_with('Z')).then(|| name.to_string())
        };
        text.lines().filter_map(member).collect()
    }

    /// The names of the processes of `group` that still run.
    #[cfg(all(unix, not(target_os = "macos")))]
    fn members(group: u32) -> Vec<String> {
        let entries = std::fs::read_dir("/proc").expect("the processes");
        entries
            .filter_map(Result::ok)
            .filter_map(|entry| std::fs::read_to_string(entry.path().join("stat")).ok())
            .filter_map(|stat| {
                let (head, rest) = stat.rsplit_once(") ")?;
                let fields: Vec<&str> = rest.split(' ').collect();
                let is_member = fields.get(2)?.parse() == Ok(group) && fields.first() != Some(&"Z");
                is_member.then(|| head.split_once('(').map_or("", |parts| parts.1).to_string())
            })
            .collect()
    }
}

/// The faults of a run of `design`, which must fail.
struct Faults;

impl Faults {
    fn of(drawing: Drawing) -> Value {
        let answer = Project::of(&drawing.design).ran();
        assert_eq!(answer["state"], "failed", "{answer}");
        answer["issues"][0].clone()
    }
}

#[test]
fn a_loop_without_ground_is_said_in_plain_words_and_marks_its_parts_and_wires() {
    // A grounded source and resistor, and apart from them V3 across R2 with no ground.
    let drawing = Drawing::new()
        .part("V1", "voltage-dc", [0, 0])
        .part("R1", "resistor", [0, 8])
        .wire([-3, 0, -3, 8])
        .wire([3, 0, 3, 8])
        .ground([3, 8])
        .part("V3", "voltage-dc", [20, 0])
        .part("R2", "resistor", [20, 8])
        .wire([17, 0, 17, 8])
        .wire([23, 0, 23, 8]);
    let issue = Faults::of(drawing);
    let message = issue["message"].as_str().expect("a message");
    assert!(message.starts_with("These cannot be found: "), "{issue}");
    assert!(message.contains("R2.p") || message.contains("V3"), "{issue}");
    let parts: Vec<&str> = issue["parts"]
        .as_array()
        .expect("parts")
        .iter()
        .filter_map(Value::as_str)
        .collect();
    assert!(
        !parts.is_empty() && parts.iter().all(|part| ["V3", "R2"].contains(part)),
        "{issue}"
    );
    assert!(issue["detail"].as_str().expect("detail").contains("E0503"), "{issue}");
    for text in [message, issue["detail"].as_str().expect("detail")] {
        assert!(!text.contains("Top.n"), "a made net name is shown: {issue}");
    }
}

#[test]
fn a_loop_of_voltage_sources_marks_both() {
    let drawing = Drawing::new()
        .part("V1", "voltage-sine", [0, 0])
        .part("V4", "voltage-dc", [0, 8])
        .wire([-3, 0, -3, 8])
        .wire([3, 0, 3, 8])
        .ground([3, 8]);
    let issue = Faults::of(drawing);
    let parts: Vec<&str> = issue["parts"]
        .as_array()
        .expect("parts")
        .iter()
        .filter_map(Value::as_str)
        .collect();
    assert!(parts.contains(&"V1") && parts.contains(&"V4"), "{issue}");
    assert!(
        issue["message"]
            .as_str()
            .expect("a message")
            .contains("the current of V"),
        "{issue}"
    );
}
