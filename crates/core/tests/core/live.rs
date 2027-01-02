//! Runs that are watched: the fast mode and its smallest detail.

use std::ops::ControlFlow;
use std::path::Path;
use std::time::{Duration, Instant};

use serde_json::{Value, json};
use volterine_core::design::{Analysis, Design, RecordChoice};
use volterine_core::piperine::{ColumnRole, OutputColumn, Piperine, RowSink, RunControl, RunOrder};
use volterine_core::results::ResultFolder;
use volterine_core::results::recording::ResultRecorder;

use crate::support::{Bench, Drawing};

/// The drawing every test of this file runs: a pulse on an RC with a diode, and a clock into a logic output.
struct Sheet;

impl Sheet {
    /// The drawing, set to a fast transient of 1 ms.
    fn fast() -> Design {
        let mut design = Drawing::new()
            .part("V1", "voltage-pulse", [0, 0])
            .part("R1", "resistor", [10, 0])
            .part("C1", "capacitor", [20, 0])
            .part("D1", "diode", [30, 0])
            .part("R2", "resistor", [40, 0])
            .part("CK", "clock", [0, 10])
            .part("Y", "logic-output", [10, 10])
            .part("R3", "resistor", [20, 10])
            .set("CK", "frequency", "4k")
            .set("R1", "r", "1k")
            .set("C1", "c", "100n")
            .net("src", &["V1.p", "R1.p"])
            .net("a", &["R1.n", "C1.p", "D1.a"])
            .net("k", &["D1.k", "R2.p"])
            .net("ck", &["CK.q", "Y.d"])
            .net("y", &["Y.y", "R3.p"])
            .net("gnd", &["V1.n", "C1.n", "R2.n", "R3.n"])
            .design;
        design.run.analysis = Analysis::Transient;
        design.run.transient.stop = "1m".to_string();
        design.run.transient.fast = true;
        design
    }

    /// What the dialog says of the smallest detail of `design` on a board whose widest plot is `columns` wide.
    fn detail(design: &Design, columns: Option<usize>) -> (f64, String) {
        let arguments = json!({ "design": design, "columns": columns });
        let answer = Bench::call(Bench::application(), "analysis_forms", arguments);
        let fast = &answer["fast"];
        let step = fast["step"].as_f64().expect("a step");
        (step, fast["shown"].as_str().expect("words").to_string())
    }

    /// Saves `design` over the project of `directory`, runs it and gives the job's last answer.
    fn run(directory: &str, design: &Design) -> Value {
        let application = Bench::application();
        let saved = json!({ "directory": directory, "design": design });
        Bench::call(application, "save_project", saved);
        let asked = json!({ "directory": directory, "columns": 500 });
        let start = Bench::call(application, "start_run", asked);
        Bench::finish(application, &start)
    }

    /// The summary of the transient's result.
    fn summary(directory: &str) -> Value {
        Bench::summary(Bench::application(), directory, "transient")
    }

    /// The column of times of a CSV taken of the result `summary` tells.
    fn times_of(directory: &str, summary: &Value) -> String {
        let query = json!({
            "directory": directory, "analysis": "transient", "run": summary["run"], "scale": "time [s]",
            "columns": [],
        });
        let answer = Bench::call(Bench::application(), "export_csv", query);
        answer["text"].as_str().expect("text").to_string()
    }

    /// The rows of the result and the instants at which the logic of `ck` changed.
    fn read(directory: &str) -> (u64, Vec<f64>) {
        let result = Bench::read(Bench::application(), directory, "transient");
        let time = result["scale"]["values"].as_array().expect("a scale");
        let traces = result["traces"].as_array().expect("traces");
        let trace = traces.iter().find(|trace| trace["name"] == "ck").expect("the clock");
        let values = trace["values"].as_array().expect("values");
        let changes = values
            .windows(2)
            .zip(time.iter().skip(1))
            .filter(|(pair, _)| pair[0] != pair[1])
            .filter_map(|(_, at)| at.as_f64())
            .collect();
        (result["summary"]["rows"].as_u64().expect("rows"), changes)
    }
}

#[test]
fn the_smallest_detail_is_a_pixel_of_the_plot_unless_typed_or_held() {
    let mut design = Sheet::fast();
    let cases = [
        (None, 1e-6, "a thousandth of the run"),
        (Some(100), 2e-6, "one pixel of the widest plot"),
        (Some(1953), 5.1e-7, "one pixel of the widest plot"),
        (Some(10_000), 2.5e-7, "one pixel of the widest plot"),
    ];
    for (columns, step, origin) in cases {
        let (got, shown) = Sheet::detail(&design, columns);
        assert!(
            (got - step).abs() < 1e-12 && shown.ends_with(origin),
            "{columns:?}: {got} {shown}"
        );
    }
    design.run.transient.fast_step = "5u".to_string();
    assert!((Sheet::detail(&design, Some(500)).0 - 5e-6).abs() < 1e-12);
    design.run.transient.max_step = "1u".to_string();
    let (step, shown) = Sheet::detail(&design, Some(500));
    assert!(step == 1e-6 && shown.ends_with("by the largest step"), "{step} {shown}");
    // A sine paces the run: the detail is never longer than the step it asks for.
    design.run.transient.max_step.clear();
    let mut sine = Drawing::new().part("V2", "voltage-sine", [0, 20]).design;
    let waveform = sine.components[0].waveform.as_mut().expect("a waveform");
    waveform.params.insert("freq".to_string(), "1meg".to_string());
    design.components.extend(sine.components);
    let (step, shown) = Sheet::detail(&design, Some(500));
    assert!(
        (step - 2e-8).abs() < 1e-14 && shown.ends_with("by V2"),
        "{step} {shown}"
    );
}

#[test]
fn a_tenth_of_the_shortest_set_period_holds_the_detail_that_nobody_typed() {
    let modulated = Drawing::new().part("U1", "pwm", [0, 0]).design;
    let mut design = modulated.clone();
    design.run.transient.stop = "10m".to_string();
    let said = |design: &Design| Sheet::detail(design, None);
    // 20 kHz, the frequency the part starts with.
    assert_eq!(said(&design), (5e-6, "5 µs: a tenth of the period of U1".to_string()));
    let faster = Drawing::new().part("U2", "clock", [0, 20]).design;
    design.components.extend(faster.components);
    let clock = design.components.last_mut().expect("the clock");
    clock.params.insert("frequency".to_string(), "50k".to_string());
    assert_eq!(said(&design), (2e-6, "2 µs: a tenth of the period of U2".to_string()));
    design.run.transient.fast_step = "8u".to_string();
    assert_eq!(said(&design), (8e-6, "8 µs: as typed".to_string()));
}

#[test]
fn a_live_run_takes_a_tenth_of_a_set_period_and_the_screen_only_makes_it_finer() {
    let folder = tempfile::tempdir().expect("a folder");
    let application = Bench::application();
    let mut design = Drawing::new()
        .part("V1", "voltage-dc", [0, 0])
        .part("U1", "pwm", [10, 0])
        .part("Y", "logic-output", [20, 0])
        .part("R1", "resistor", [30, 0])
        .set("V1", "dc", "0.5")
        .set("U1", "frequency", "200k")
        .net("duty", &["V1.p", "U1.duty"])
        .net("q", &["U1.q", "Y.d"])
        .net("y", &["Y.y", "R1.p"])
        .net("gnd", &["V1.n", "R1.n"])
        .design;
    design.run.transient.stop = String::new();
    design.run.transient.fast = true;
    let directory = Bench::project(application, folder.path(), "tenth", &design);
    for (screen, step) in [(1e-3, 5e-7), (1e-7, 1e-7)] {
        let asked = json!({ "directory": directory, "live": true, "columns": 500, "screen": screen });
        let start = Bench::call(application, "start_run", asked);
        let job = json!({ "job": start["job"] });
        let ask = json!({ "directory": directory, "design": design });
        // Its first rows, which take the place of those of the run before: it compiles before it makes them.
        let before = Bench::call(application, "results", ask.clone())["live"]["run"].clone();
        Held::until(&job, |_| {
            let live = Bench::call(application, "results", ask.clone())["live"].clone();
            live["run"] != before && live["rows"].as_u64() > Some(0)
        });
        let live = Bench::call(application, "results", ask.clone())["live"].clone();
        Bench::call(application, "stop_job", job.clone());
        Held::until(&job, |answer| answer["state"] == "cancelled");
        let got = live["fast"]["step"].as_f64().expect("a detail");
        assert!((got - step).abs() < 1e-12, "{screen}: {}", live["fast"]);
    }
}

#[test]
fn a_fast_run_takes_fewer_steps_and_lands_on_the_same_edges() {
    let folder = tempfile::tempdir().expect("a folder");
    let application = Bench::application();
    let mut design = Sheet::fast();
    let directory = Bench::project(application, folder.path(), "live", &design);
    design.run.transient.fast = false;
    let precise = Sheet::run(&directory, &design);
    assert_eq!(precise["state"], "done", "{precise}");
    // The file of a precise project says nothing of the fast mode.
    let saved = std::fs::read_to_string(Path::new(&directory).join("design.json")).expect("saved");
    assert!(!saved.contains("fast"), "{saved}");
    let (many, edges) = Sheet::read(&directory);
    let summary = Sheet::summary(&directory);
    assert_eq!(summary["fast"], Value::Null, "{summary}");
    assert!(
        Sheet::times_of(&directory, &summary).starts_with("time [s]\n"),
        "{summary}"
    );
    design.run.transient.fast = true;
    let fast = Sheet::run(&directory, &design);
    assert_eq!(fast["state"], "done", "{fast}");
    let (few, hurried) = Sheet::read(&directory);
    assert!(few * 2 < many, "{few} rows against {many}");
    assert_eq!(edges.len(), hurried.len(), "{edges:?} {hurried:?}");
    assert!(
        edges
            .iter()
            .zip(&hurried)
            .all(|(one, other)| (one - other).abs() < 1e-12),
        "{edges:?} {hurried:?}"
    );
    // The result says it is fast, in the files taken of it too.
    let summary = Sheet::summary(&directory);
    let mark = &summary["fast"];
    assert_eq!(mark["step"].as_f64(), Some(2e-6), "{mark}");
    assert!(mark["report"]["untested_steps"].as_u64() > Some(0), "{mark}");
    assert_eq!(mark["short_levels"], json!([]), "{mark}");
    assert!(
        Sheet::times_of(&directory, &summary).starts_with("\"time [s] (fast run, smallest detail 2e-6 s)\""),
        "{summary}"
    );
    // Asked to be precise once, the same project runs precisely and stays fast.
    let asked = json!({ "directory": directory, "precise": true });
    let start = Bench::call(application, "start_run", asked);
    assert_eq!(Bench::finish(application, &start)["state"], "done");
    assert_eq!(Sheet::read(&directory).0, many);
    assert_eq!(Sheet::summary(&directory)["fast"], Value::Null);
    let saved = std::fs::read_to_string(Path::new(&directory).join("design.json")).expect("saved");
    assert!(
        saved.contains("\"fast\": true") || saved.contains("\"fast\":true"),
        "{saved}"
    );
    // A pulse of the clock narrower than the detail is named with its width, and told by Piperine too.
    let mut narrow = design.clone();
    let clock = narrow
        .components
        .iter_mut()
        .find(|part| part.name == "CK")
        .expect("the clock");
    clock.params.insert("duty".to_string(), "1".to_string());
    narrow.run.transient.fast_step = "5u".to_string();
    let run = Sheet::run(&directory, &narrow);
    assert_eq!(run["state"], "done", "{run}");
    let mark = Sheet::summary(&directory)["fast"].clone();
    let short = &mark["short_levels"][0];
    assert_eq!(short[0], "ck", "{mark}");
    assert!((short[1].as_f64().expect("a time") - 2.5e-6).abs() < 1e-9, "{mark}");
    assert!(mark["report"]["pulses"].as_u64() > Some(0), "{mark}");
    let path = mark["report"]["first_pulse"]["path"].as_str().expect("a path");
    assert!(!path.starts_with("Top."), "{mark}");
    // What Piperine refuses, and what is no time, starts nothing.
    for (typed, said) in [("1e-30", "fast_step"), ("-1u", "Smallest detail")] {
        design.run.transient.fast_step = typed.to_string();
        let refused = Sheet::run(&directory, &design);
        assert_eq!(refused["state"], "failed", "{refused}");
        let message = refused["issues"][0]["message"].as_str().expect("a message");
        assert!(message.contains(said), "{refused}");
    }
}

#[test]
fn a_pulse_or_a_gap_shorter_than_the_detail_is_told_before_the_run() {
    let mut design = Sheet::fast();
    let warnings = |design: &Design| {
        let arguments = json!({ "design": design });
        let answer = Bench::call(Bench::application(), "analysis_forms", arguments);
        answer["fast"]["warnings"].as_array().expect("warnings").clone()
    };
    assert_eq!(warnings(&design), Vec::<Value>::new());
    // A train with a narrow pulse, one with a narrow gap, and points with two edges close together.
    for (model, params, said) in [
        ("pulse", [("pw", "100n"), ("per", "250u")], "102 ns"),
        ("pulse", [("pw", "249.5u"), ("per", "250u")], "500 ns"),
        (
            "piecewise_linear",
            [("points", "0 0, 100u 0, 100.1u 5, 100.4u 5, 100.5u 0"), ("td", "0")],
            "500 ns",
        ),
    ] {
        let source = design
            .components
            .iter_mut()
            .find(|part| part.name == "V1")
            .expect("the source");
        let waveform = source.waveform.as_mut().expect("a waveform");
        waveform.model = model.to_string();
        for (name, value) in params {
            waveform.params.insert(name.to_string(), value.to_string());
        }
        let told = warnings(&design);
        let first = told.first().and_then(Value::as_str).expect("a warning");
        assert!(
            first.starts_with("V1: its pulse or gap of ") && first.contains(said),
            "{told:?}"
        );
    }
}

/// A run spoken to while it goes: a sine of 1 MHz on an RC, long enough to be caught on its way.
struct Held;

impl Held {
    /// The drawing, its transient fast or precise.
    fn design(fast: bool) -> Design {
        let mut design = Drawing::new()
            .part("V1", "voltage-sine", [0, 0])
            .part("R1", "resistor", [10, 0])
            .part("C1", "capacitor", [20, 0])
            .set("R1", "r", "1k")
            .set("C1", "c", "1n")
            .net("src", &["V1.p", "R1.p"])
            .net("o", &["R1.n", "C1.p"])
            .net("gnd", &["V1.n", "C1.n"])
            .design;
        let waveform = design.components[0].waveform.as_mut().expect("a waveform");
        waveform.params.insert("freq".to_string(), "1meg".to_string());
        design.run.analysis = Analysis::Transient;
        design.run.transient.stop = "400u".to_string();
        design.run.transient.fast = fast;
        design
    }

    /// Starts the run of the project at `directory` and holds it once it has gone some way; answers the job and what is
    /// said of it held.
    fn paused(directory: &str) -> (Value, Value) {
        let application = Bench::application();
        let start = Bench::call(application, "start_run", json!({ "directory": directory }));
        let job = json!({ "job": start["job"] });
        Held::until(&job, |answer| answer["share"].as_f64() > Some(0.2));
        Bench::call(application, "pause_job", job.clone());
        let held = Held::until(&job, |answer| answer["state"] == "paused");
        (job, held)
    }

    /// What is said of `job` once `told` holds of it.
    fn until(job: &Value, told: impl Fn(&Value) -> bool) -> Value {
        let since = Instant::now();
        loop {
            let answer = Bench::call(Bench::application(), "poll_job", job.clone());
            if told(&answer) {
                return answer;
            }
            let live = answer["state"] == "running" || answer["state"] == "paused";
            assert!(live && since.elapsed() < Duration::from_secs(300), "{answer}");
            std::thread::sleep(Duration::from_millis(5));
        }
    }

    /// Every column of the result, as the files have them.
    fn columns(directory: &str) -> Vec<(String, Vec<u8>)> {
        let folder = ResultFolder::of(Path::new(directory), "transient");
        let mut files: Vec<(String, Vec<u8>)> = std::fs::read_dir(folder)
            .expect("a result")
            .map(|entry| entry.expect("an entry").path())
            .filter(|path| path.extension().is_some_and(|kind| kind != "json"))
            .map(|path| {
                let bytes = std::fs::read(&path).expect("a column");
                let name = path.file_name().unwrap_or_default().to_string_lossy().into_owned();
                (name, bytes)
            })
            .collect();
        files.sort();
        files
    }
}

#[test]
fn a_paused_run_goes_on_to_the_same_numbers_and_a_stopped_one_keeps_what_came() {
    let folder = tempfile::tempdir().expect("a folder");
    let application = Bench::application();
    for fast in [false, true] {
        let design = Held::design(fast);
        let name = format!("held-{fast}");
        let directory = Bench::project(application, folder.path(), &name, &design);
        let start = Bench::call(application, "start_run", json!({ "directory": directory }));
        let first = Bench::finish(application, &start);
        assert_eq!(first["state"], "done", "{first}");
        let whole = Held::columns(&directory);
        let (job, held) = Held::paused(&directory);
        let at = held["paused_at"].as_f64().expect("a time");
        assert!(at > 0.0 && at < 4e-4, "{held}");
        // Held, what came is all there, and nothing more comes.
        let some = Held::columns(&directory);
        assert!(some.iter().any(|(_, bytes)| !bytes.is_empty()), "{at}");
        std::thread::sleep(Duration::from_millis(200));
        assert_eq!(Held::columns(&directory), some);
        // Held, the meters read the last row and a measurement is taken over what came.
        let summary = Sheet::summary(&directory);
        assert_eq!(summary["span"], json!([0.0, 400.0 * 1e-6]), "{summary}");
        assert!(summary["readings"][0]["value"].is_number(), "{summary}");
        let query = json!({
            "directory": directory, "analysis": "transient", "run": summary["run"], "text": "maximum(v(o))",
            "design": design,
        });
        let measured = Bench::call(application, "measurement", query);
        assert!(measured["number"]["value"].is_number(), "{measured}");
        Bench::call(application, "continue_job", job.clone());
        Held::until(&job, |answer| answer["state"] == "done");
        assert_eq!(Held::columns(&directory), whole, "fast: {fast}");
    }
    // Stopped, the result is whole on the disk and says so.
    let directory = Bench::project(application, folder.path(), "stopped", &Held::design(false));
    let (job, _) = Held::paused(&directory);
    Bench::call(application, "stop_job", job.clone());
    let ended = Bench::call(application, "poll_job", job);
    assert_eq!(ended["state"], "cancelled", "{ended}");
    let summary = Sheet::summary(&directory);
    assert_eq!(summary["state"], "stopped", "{summary}");
    assert!(summary["rows"].as_u64() > Some(0), "{summary}");
    assert!(summary["readings"][0]["value"].is_number(), "{summary}");
    // One stopped before its first row, as at its operating point, leaves the result there is.
    let order = RunOrder {
        analysis: "transient".to_string(),
        stop: Some(4e-4),
        ..RunOrder::default()
    };
    let nothing = json!({ "signals": [], "scale": null, "circuit": "", "notes": [], "disk_floor": 0 });
    let recording = serde_json::from_value(nothing).expect("a recording");
    let mut recorder = ResultRecorder::new(Path::new(&directory), &order, recording);
    let control = RunControl::default();
    control.end();
    let ran = Piperine::run(Path::new(&directory), &order, &mut |_| {}, &mut recorder, &control);
    let output = ran.expect("a stopped run is no fault");
    assert!(output.stopped, "{output:?}");
    recorder.finish(Some(&output), 0.0).expect("nothing to write");
    assert_eq!(Sheet::summary(&directory)["run"], summary["run"]);
}

/// A sink that asks the run to end at its third row.
struct Third<'run> {
    control: &'run RunControl,
    rows: usize,
}

impl RowSink for Third<'_> {
    fn columns(&mut self, _: &[OutputColumn]) {}

    fn row(&mut self, _: &[f64]) -> ControlFlow<()> {
        self.rows += 1;
        if self.rows == 3 {
            self.control.end();
        }
        ControlFlow::Continue(())
    }

    fn change(&mut self, _: f64, _: &str, _: f64) -> ControlFlow<()> {
        ControlFlow::Continue(())
    }
}

#[test]
fn a_sweep_gives_each_point_as_it_is_made_and_keeps_them_when_stopped() {
    let folder = tempfile::tempdir().expect("a folder");
    let application = Bench::application();
    let design = Sheet::fast();
    let directory = Bench::project(application, folder.path(), "swept", &design);
    let order = RunOrder {
        analysis: "dc".to_string(),
        sweep: Some("V1.dc".to_string()),
        from: Some(0.0),
        to: Some(1.0),
        step: Some(0.1),
        ..RunOrder::default()
    };
    let check = json!({ "directory": directory });
    let start = Bench::call(application, "start_check", check);
    assert_eq!(Bench::finish(application, &start)["state"], "done");
    let control = RunControl::default();
    let mut rows = Third {
        control: &control,
        rows: 0,
    };
    let output = Piperine::run(Path::new(&directory), &order, &mut |_| {}, &mut rows, &control).expect("the sweep");
    assert_eq!((rows.rows, output.stopped), (3, true));
}

#[test]
fn a_run_until_stopped_goes_past_its_stretch_and_keeps_the_last_of_it() {
    let folder = tempfile::tempdir().expect("a folder");
    let application = Bench::application();
    let mut design = Held::design(false);
    // A live run reads no stop time. A slower sine, so that the stretches the drawing gives are few rows.
    design.run.transient.stop = String::new();
    let waveform = design.components[0].waveform.as_mut().expect("a waveform");
    waveform.params.insert("freq".to_string(), "10k".to_string());
    let directory = Bench::project(application, folder.path(), "live", &design);
    let start = Bench::call(
        application,
        "start_run",
        json!({ "directory": directory, "live": true }),
    );
    let job = json!({ "job": start["job"] });
    // It drops its oldest rows twice over, and is still going.
    let since = Instant::now();
    let summary = loop {
        let answer = Held::until(&job, |answer| answer["state"] == "running");
        assert_eq!(answer["share"], Value::Null, "{answer}");
        let listed = Bench::call(
            application,
            "results",
            json!({ "directory": directory, "design": design }),
        );
        // A live run is none of the results of the project.
        assert_eq!(listed["results"], json!([]), "{listed}");
        let found = listed["live"].clone();
        if found["kept_from"].as_f64() > Some(2e-2) {
            break found;
        }
        assert!(since.elapsed() < Duration::from_secs(120), "{listed} {answer}");
        std::thread::sleep(Duration::from_millis(50));
    };
    assert_eq!(summary["span"], Value::Null, "{summary}");
    assert_eq!(summary["endless"], json!(true), "{summary}");
    // It says how far it goes at a time, for the scope, and whether the drawing changed under it.
    assert_eq!(
        (&summary["stretch"], &summary["stale"]),
        (&json!(1e-3), &json!(false)),
        "{summary}"
    );
    let mut edited = design.clone();
    let part = edited
        .components
        .iter_mut()
        .find(|part| part.params.contains_key("r"))
        .expect("a resistor");
    part.params.insert("r".to_string(), "4.7k".to_string());
    let ask = json!({ "directory": directory, "design": edited });
    assert_eq!(Bench::call(application, "results", ask)["live"]["stale"], json!(true));
    // Another window that opens the project takes none of its files, and runs it live only once this one stopped.
    let other = Bench::own_application();
    let there = json!({ "directory": directory });
    Bench::call(&other, "open_project", there.clone());
    let second = Bench::call(&other, "start_run", json!({ "directory": directory, "live": true }));
    let refused = Bench::finish(&other, &second);
    assert_eq!(refused["state"], json!("failed"), "{refused}");
    assert!(refused.to_string().contains("in another window"), "{refused}");
    Bench::call(&other, "close_project", there);
    let ask = json!({ "directory": directory, "design": design });
    let still = Bench::call(application, "results", ask)["live"].clone();
    assert_eq!(still["run"], summary["run"], "{still}");
    // Held to a pace, it reaches it and no more.
    let paced = json!({ "job": start["job"], "rate": "20m" });
    Bench::call(application, "pace_job", paced);
    Held::until(&job, |answer| {
        answer["reached"]
            .as_f64()
            .is_some_and(|reached| (1e-2..3e-2).contains(&reached))
    });
    Bench::call(application, "stop_job", job.clone());
    Held::until(&job, |answer| answer["state"] == "cancelled");
    let ask = json!({ "directory": directory, "design": design });
    let summary = Bench::call(application, "results", ask)["live"].clone();
    let from = summary["kept_from"].as_f64().expect("a start");
    let [first, last] = [0, 1].map(|end| summary["reach"][end].as_f64().expect("a reach"));
    assert_eq!(summary["state"], json!("stopped"), "{summary}");
    assert_eq!(first.to_bits(), from.to_bits(), "{summary}");
    // It looks each 16384 rows whether it holds twice what it keeps, so it may hold that and the rows of one look.
    let rows = summary["rows"].as_u64().expect("rows");
    let look = 16384.0 * (last - first) / rows as f64;
    assert!(last - first >= 1e-2 && last - first < 2e-2 + look, "{summary}");
    // What it dropped is gone from the disk, in every folder it wrote.
    let kept = std::path::Path::new(&directory).join("target/results/live");
    let bytes: u64 = Folder::bytes(&kept);
    assert!(bytes < 6 * 8 * 16 * rows, "{bytes} bytes of {rows} rows");
    // The scope finds the period of the sine and its last rise through the middle, on what is kept.
    let ask = json!({
        "directory": directory, "analysis": "transient", "run": summary["run"],
        "columns": [summary["signals"][0]["column"]], "since": from,
    });
    let auto = Bench::call(application, "scope_auto", ask.clone());
    let period = auto["period"].as_f64().expect("a period");
    assert!((period - 1e-4).abs() < 1e-9, "{auto}");
    let [low, high] = [0, 1].map(|end| auto["spans"][0][end].as_f64().expect("a span"));
    let crossing = |before: f64, since: f64| {
        let mut query = ask.clone();
        let fields = query.as_object_mut().expect("an object");
        fields.remove("columns");
        fields.insert("column".into(), summary["signals"][0]["column"].clone());
        fields.insert("level".into(), json!(f64::midpoint(low, high)));
        fields.insert("slope".into(), json!("rising"));
        fields.insert("before".into(), json!(before));
        fields.insert("since".into(), json!(since));
        Bench::call(application, "scope_trigger", query).as_f64()
    };
    let at = crossing(last, from).expect("a crossing");
    let before = crossing(at - 1e-7, from).expect("the one before");
    assert!(
        last - at < 1.01e-4 && (at - before - 1e-4).abs() < 1e-6,
        "{at} {before}"
    );
    assert_eq!(crossing(from - 1e-4, 0.0), None, "what was dropped is not searched");
    // The screen is told what the kept rows of a column reach, auto-set or not.
    let mut query = ask.clone();
    query.as_object_mut().expect("an object").remove("since");
    let bytes = application.bytes("reach", query).expect("the reach");
    let (numbers, _) = bytes.as_chunks::<8>();
    let [least, greatest] = [0, 1].map(|end| f64::from_le_bytes(numbers[end]));
    assert!(
        least <= low && greatest >= high && greatest - least < 1.5 * (high - low),
        "{least} {greatest}"
    );
}

#[test]
fn a_live_run_asked_for_a_longer_screen_keeps_it_by_the_peaks_of_its_rows() {
    let folder = tempfile::tempdir().expect("a folder");
    let application = Bench::application();
    let design = Sheet::fast();
    let directory = Bench::project(application, folder.path(), "slow", &design);
    // By itself it keeps 10 ms.
    let order = RunOrder {
        analysis: "transient".to_string(),
        stop: Some(1e-3),
        endless: Some(1e-2),
        ..RunOrder::default()
    };
    let nothing = json!({ "signals": [], "scale": { "name": "time", "unit": "s", "logarithmic": false },
        "circuit": "", "notes": [], "disk_floor": 0, "from_columns": true });
    let recording = serde_json::from_value(nothing).expect("a recording");
    let mut recorder = ResultRecorder::new(Path::new(&directory), &order, recording);
    let control = RunControl::default();
    recorder.follow(&control);
    let column = |name: &str, role| OutputColumn {
        name: name.to_string(),
        role,
        print: None,
        named: Some((name.to_string(), "V".to_string())),
    };
    let signals = [column("v(a)", ColumnRole::Value), column("v(b)", ColumnRole::Value)];
    let [a, b] = signals;
    recorder.columns(&[column("time", ColumnRole::Scale), a, b]);
    // A 20 kHz pulse of a tenth on, ten volts higher in the first half of each 0.2 s, at steps of 5 µs.
    let row = |step: u32| {
        let pulse = f64::from(u8::from(step.is_multiple_of(10)));
        let slow = if (step / 20_000).is_multiple_of(2) { 10.0 } else { 0.0 };
        [f64::from(step) * 5e-6, slow + pulse, pulse]
    };
    // Until a longer screen is asked, every row is kept; from then on the peaks of each 67 µs, at 1 s a division.
    for step in 0..100 {
        assert!(recorder.row(&row(step)).is_continue());
    }
    control.keep(20.0);
    for step in 100..120_000 {
        assert!(recorder.row(&row(step)).is_continue());
    }
    // Back at a fast screen every row is kept again, and the result says where the peaks are.
    control.keep(1e-3);
    for step in 120_000..120_500 {
        assert!(recorder.row(&row(step)).is_continue());
    }
    recorder.finish(None, 0.0).expect("written");
    let live = Path::new(&directory).join("target/results/live");
    let text = std::fs::read_to_string(live.join("result.json")).expect("a result");
    let result: Value = serde_json::from_str(&text).expect("JSON");
    let [from, to] = ["from", "to"].map(|end| result["peaks"][end].as_f64().expect("an end"));
    assert!((from - 5e-4).abs() < 6e-6 && (to - 0.6).abs() < 6e-6, "{result}");
    let rows = result["rows"].as_u64().expect("rows");
    assert!((10_000..28_000).contains(&rows), "{rows} rows of 120000");
    // Nothing was let go of, though it is much more than it keeps by itself.
    let times = std::fs::read(live.join("x.f64")).expect("the times");
    assert_eq!(times.first_chunk::<8>(), Some(&0.0_f64.to_le_bytes()), "{result}");
    let measured = |signal: usize, since: f64| {
        let query = json!({ "directory": directory, "analysis": "transient", "run": result["run"],
            "columns": [result["signals"][signal]["column"]], "since": since });
        Bench::call(application, "scope_auto", query)
    };
    let slow = measured(1, 0.0);
    assert_eq!(slow["spans"][0], json!([0.0, 11.0]), "{slow}");
    let period = slow["period"].as_f64().expect("a period");
    assert!((period - 0.2).abs() < 1e-3, "{slow}");
    // The pulse alone is shorter than what its rows were kept at: no period is made of it.
    assert_eq!(measured(2, 0.0)["period"], Value::Null);
    let exact = measured(2, 0.6001)["period"].as_f64().expect("a period");
    assert!((exact - 5e-5).abs() < 1e-9, "{exact}");
}

/// A sink that reads the time of each row and asks for no more once it passed `end`.
struct Until {
    end: f64,
    reached: f64,
}

impl RowSink for Until {
    fn columns(&mut self, _: &[OutputColumn]) {}

    fn row(&mut self, row: &[f64]) -> ControlFlow<()> {
        self.reached = row[0];
        match self.reached < self.end {
            true => ControlFlow::Continue(()),
            false => ControlFlow::Break(()),
        }
    }

    fn change(&mut self, _: f64, _: &str, _: f64) -> ControlFlow<()> {
        ControlFlow::Continue(())
    }
}

/// The stops of a live run add up in doubles: after thousands of stretches its last step and its stop are one unit of
/// the last place apart, which once ended the run as failed.
#[test]
fn a_live_run_goes_past_nine_seconds_of_its_circuit() {
    let folder = tempfile::tempdir().expect("a folder");
    let application = Bench::application();
    let mut design = Drawing::new()
        .part("V1", "voltage-dc", [0, 0])
        .part("R1", "resistor", [10, 0])
        .part("C1", "capacitor", [20, 0])
        .set("R1", "r", "1k")
        .set("C1", "c", "1u")
        .net("src", &["V1.p", "R1.p"])
        .net("o", &["R1.n", "C1.p"])
        .net("gnd", &["V1.n", "C1.n"])
        .design;
    design.run.analysis = Analysis::Transient;
    design.run.transient.fast = true;
    let directory = Bench::project(application, folder.path(), "long", &design);
    let order = RunOrder {
        analysis: "transient".to_string(),
        // A stretch that is no round number of ticks, so that the stops add up off them.
        stop: Some(7.000_000_000_001_3e-3),
        endless: Some(1e-2),
        fast_step: Some(1e-5),
        ..RunOrder::default()
    };
    let mut rows = Until { end: 9.5, reached: 0.0 };
    let control = RunControl::default();
    Piperine::run(Path::new(&directory), &order, &mut |_| {}, &mut rows, &control).expect("a run with no end");
    assert!(rows.reached >= rows.end, "{}", rows.reached);
}

/// A folder on disk.
struct Folder;

impl Folder {
    /// The bytes of the files under `folder`.
    fn bytes(folder: &Path) -> u64 {
        std::fs::read_dir(folder)
            .expect("a folder")
            .map(|entry| entry.expect("an entry"))
            .map(|entry| match entry.file_type().expect("a type").is_dir() {
                true => Folder::bytes(&entry.path()),
                false => entry.metadata().expect("its size").len(),
            })
            .sum()
    }
}

#[test]
fn a_fast_run_watching_a_level_goes_on_past_the_second_second() {
    // A sine that begins at 2 s, near the fast step, into a comparator that it never passes: Piperine 0.5.0 gave up
    // here with "64 consecutive rejected attempts".
    let mut design = Drawing::new()
        .part("V1", "voltage-sine", [0, 0])
        .part("R1", "resistor", [10, 0])
        .part("C1", "capacitor", [20, 0])
        .part("U1", "comparator", [30, 0])
        .part("V2", "voltage-dc", [40, 0])
        .set("R1", "r", "1k")
        .set("C1", "c", "100p")
        .set("V2", "dc", "100")
        .net("src", &["V1.p", "R1.p"])
        .net("a", &["R1.n", "C1.p", "U1.plus"])
        .net("level", &["V2.p", "U1.minus"])
        .net("gnd", &["V1.n", "C1.n", "V2.n"])
        .design;
    let waveform = design.components[0].waveform.as_mut().expect("a sine");
    let sine = [("vo", "0"), ("va", "5"), ("freq", "430k"), ("td", "2")];
    waveform.params = sine
        .into_iter()
        .map(|(name, value)| (name.to_string(), value.to_string()))
        .collect();
    design.run.analysis = Analysis::Transient;
    design.run.transient.stop = "2.0002".to_string();
    // Nothing moves before the sine begins, and the program asks for a step that sees it the whole time.
    design.run.transient.max_step = "10m".to_string();
    design.run.transient.fast = true;
    design.run.transient.fast_step = "930n".to_string();
    let folder = tempfile::tempdir().expect("a folder");
    let directory = Bench::project(Bench::application(), folder.path(), "late", &design);
    let answer = Sheet::run(&directory, &design);
    assert_eq!(answer["state"], "done", "{answer}");
}

#[test]
fn a_live_run_records_what_the_sheet_shows_though_only_the_probes_are_asked() {
    let folder = tempfile::tempdir().expect("a folder");
    let application = Bench::application();
    let mut design = Sheet::fast();
    design.run.record = Some(RecordChoice::Probes);
    let directory = Bench::project(application, folder.path(), "levels", &design);
    let asked = json!({ "directory": directory, "live": true });
    let start = Bench::call(application, "start_run", asked);
    let job = json!({ "job": start["job"] });
    let ask = json!({ "directory": directory, "design": design });
    let since = Instant::now();
    let live = loop {
        let found = Bench::call(application, "results", ask.clone())["live"].clone();
        if found["rows"].as_u64() > Some(0) {
            break found;
        }
        assert!(since.elapsed() < Duration::from_secs(120), "{found}");
        std::thread::sleep(Duration::from_millis(50));
    };
    Bench::call(application, "stop_job", job.clone());
    Held::until(&job, |answer| answer["state"] == "cancelled");
    let signals = live["signals"].as_array().expect("signals");
    let mut shown: Vec<&str> = signals.iter().filter_map(|each| each["name"].as_str()).collect();
    shown.sort_unstable();
    let sheet = [
        "a", "ck", "i(C1)", "i(D1)", "i(R1)", "i(R2)", "i(R3)", "i(V1)", "k", "src", "y",
    ];
    assert_eq!((shown, &live["stale"]), (sheet.to_vec(), &json!(false)), "{live}");
}
