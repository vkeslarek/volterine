//! The files of a result and what is read of them: windows held to the plain computation, a peak of one sample in ten
//! million, damaged files, the mark of a changed drawing, and the runs that record less, stop or run out of disk.

use std::ops::ControlFlow;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};
use volterine_core::sample_result::SampleResult;

use serde_json::{Value, json};
use volterine_core::design::{Analysis, Design, RecordChoice};
use volterine_core::design_file::DesignFile;
use volterine_core::piperine::{OutputColumn, Piperine, RowSink, RunControl, RunOrder};
use volterine_core::results::ResultFolder;
use volterine_core::results::column_writer::{ColumnSource, ColumnWriter};
use volterine_core::results::manifest::{Manifest, ResultState, SignalEntry, SignalKind};
use volterine_core::results::reader::ResultReader;
use volterine_core::results::store::{ResultStore, Span};

use crate::support::{Bench, Drawing};

/// A result of one column written by the test, held with its folder.
struct Written {
    /// Holds the folder.
    folder: tempfile::TempDir,
    /// The scale of each row.
    scale: Vec<f64>,
    /// The sample of each row.
    values: Vec<f64>,
}

impl Written {
    /// The rows of `count` places of `at`, each with the sample of `of`.
    fn of(count: usize, at: impl Fn(usize) -> f64, of: impl Fn(usize) -> f64) -> Written {
        let folder = tempfile::tempdir().expect("a folder");
        let scale: Vec<f64> = (0..count).map(at).collect();
        let values: Vec<f64> = (0..count).map(of).collect();
        let mut writer = ColumnWriter::new(folder.path(), &[ColumnSource::Value(0)]).expect("a writer");
        for (at, value) in scale.iter().zip(&values) {
            writer.row(*at, &[*value]).expect("a row");
        }
        writer.flush().expect("written");
        Written { folder, scale, values }
    }

    /// The one signal of a result of these tests.
    fn signals() -> Vec<SignalEntry> {
        vec![SignalEntry {
            states: Vec::new(),
            bits: None,
            name: "out".to_string(),
            unit: "V".to_string(),
            kind: SignalKind::Net,
            terminals: Vec::new(),
            column: 0,
            probe: None,
            coded: None,
            phase: None,
            unwrapped: None,
        }]
    }

    /// The manifest of these rows.
    fn manifest(&self) -> Manifest {
        let mut manifest = Manifest::new("transient", RunOrder::default(), String::new());
        manifest.state = ResultState::Done;
        manifest.rows = self.scale.len();
        manifest.signals = Written::signals();
        manifest
    }

    /// The store of these rows.
    fn store(&self) -> ResultStore {
        ResultStore::open(self.folder.path(), self.manifest()).expect("a store")
    }

    /// The window of the plain computation: every row looked at.
    fn plain(&self, span: Span) -> (Vec<f64>, Vec<f64>) {
        let count = f64::from(u32::try_from(span.pixels).expect("few pixels"));
        let edge = |pixel: usize| {
            let share = f64::from(u32::try_from(pixel).expect("few pixels")) / count;
            if span.logarithmic {
                span.from * (span.to / span.from).powf(share)
            } else {
                span.from + (span.to - span.from) * share
            }
        };
        let edges: Vec<f64> = (1..span.pixels).map(edge).collect();
        let mut least = vec![f64::INFINITY; span.pixels];
        let mut greatest = vec![f64::NEG_INFINITY; span.pixels];
        for (at, value) in self.scale.iter().zip(&self.values) {
            if *at >= span.from && *at <= span.to {
                let pixel = edges.partition_point(|edge| edge < at);
                least[pixel] = least[pixel].min(*value);
                greatest[pixel] = greatest[pixel].max(*value);
            }
        }
        (least, greatest)
    }
}

/// Numbers that are the same at every run and look like noise.
struct Noise;

impl Noise {
    /// A number from 0 to 1 for `place`.
    fn at(place: usize) -> f64 {
        let mixed = (place as u64).wrapping_add(1).wrapping_mul(0x9E37_79B9_7F4A_7C15);
        let mixed = (mixed ^ (mixed >> 29)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        f64::from(u32::try_from(mixed >> 40).expect("24 bits")) / f64::from(1_u32 << 24)
    }

    /// The scale of `place` of a run of uneven steps.
    fn uneven(place: usize) -> f64 {
        1.0 + place as f64 + 0.9 * Noise::at(place)
    }
}

/// The columns of pixels of an answer of a window.
struct Pixels;

impl Pixels {
    /// The least and the greatest of each column of pixels.
    fn of(answer: &[f64]) -> (&[f64], &[f64]) {
        let pixels = answer[1] as usize;
        (&answer[2..2 + pixels], &answer[2 + pixels..2 + 2 * pixels])
    }
}

#[test]
fn a_window_is_the_plain_computation_on_uneven_rows() {
    let rising = Written::of(70_000, Noise::uneven, |place| Noise::at(place * 7 + 1) - 0.5);
    let falling = Written::of(
        70_000,
        |place| 100_000.0 - Noise::uneven(place),
        |place| Noise::at(place) * 3.0,
    );
    for written in [&rising, &falling] {
        let mut store = written.store();
        let (low, high) = (
            written.scale.iter().copied().fold(f64::INFINITY, f64::min),
            written.scale.iter().copied().fold(f64::NEG_INFINITY, f64::max),
        );
        for trial in 0..60 {
            let width = (high - low) * [1.0, 0.4, 0.07, 0.011][trial % 4];
            let from = low + (high - low - width) * Noise::at(trial * 13);
            let logarithmic = trial % 3 == 0;
            let span = Span {
                from,
                to: from + width,
                pixels: [1, 7, 100, 311][(trial / 4) % 4],
                logarithmic,
            };
            let answer = store.window(&[0], span).expect("a window");
            if answer[0] == 0.0 {
                let count = answer[1] as usize;
                let inside = written
                    .scale
                    .iter()
                    .filter(|at| (span.from..=span.to).contains(at))
                    .count();
                assert!(count >= inside && count <= inside + 2, "{count} rows of {inside}");
                continue;
            }
            let (least, greatest) = Pixels::of(&answer);
            let (plain_least, plain_greatest) = written.plain(span);
            for pixel in 0..span.pixels {
                if plain_least[pixel] <= plain_greatest[pixel] {
                    assert_eq!(
                        (least[pixel], greatest[pixel]),
                        (plain_least[pixel], plain_greatest[pixel]),
                        "trial {trial}, pixel {pixel}"
                    );
                }
            }
        }
    }
    // A window of 5 000 rows asked for more pixels than half of them is given as the rows themselves, and reads them:
    // a time and a value of each. Of the index only the part that finds them is read, and nothing of the pyramid.
    let mut fresh = rising.store();
    let span = Span {
        from: rising.scale[1000],
        to: rising.scale[5999],
        pixels: 8000,
        logarithmic: false,
    };
    let answer = fresh.window(&[0], span).expect("the rows");
    let rows = answer[1] as u64;
    assert!((5000..=5002).contains(&rows), "{rows} rows");
    let read = fresh.numbers_read();
    assert!(
        (2 * rows..2 * rows + 2_200).contains(&read),
        "{read} read for {rows} rows"
    );
}

#[test]
fn a_column_of_pixels_without_a_row_is_on_the_line_that_crosses_it() {
    // Two rows far apart and a crowd at the end: the columns between them have no row of their own.
    let written = Written::of(
        3000,
        |place| {
            if place < 2 {
                place as f64 * 50.0
            } else {
                100.0 + place as f64 * 1e-3
            }
        },
        |place| if place == 1 { 5.0 } else { 0.0 },
    );
    let span = Span {
        from: 0.0,
        to: 103.0,
        pixels: 103,
        logarithmic: false,
    };
    let answer = written.store().window(&[0], span).expect("a window");
    let (least, greatest) = Pixels::of(&answer);
    for pixel in 1..50 {
        let expected = (pixel as f64 + 0.5) / 50.0 * 5.0;
        assert!((least[pixel] - expected).abs() < 0.06 && (greatest[pixel] - expected).abs() < 0.06);
    }
}

#[test]
fn a_peak_of_one_row_in_ten_million_shows_at_every_zoom() {
    let count = 10_000_000;
    let peak = 3_333_333;
    let written = Written::of(
        count,
        |place| place as f64,
        |place| if place == peak { 9.0 } else { 0.0 },
    );
    let mut store = written.store();
    let end = (count - 1) as f64;
    for zoom in 0..=24 {
        let width = (end * 10_f64.powf(-f64::from(zoom) / 4.0)).max(10.0);
        // Few pixels are answered from the coarsest levels, many from the finer ones.
        for (place, pixels) in [(0.03, 1500), (0.5, 50), (0.97, 4)] {
            let from = (peak as f64 - width * place).max(0.0);
            let span = Span {
                from,
                to: from + width,
                pixels,
                logarithmic: false,
            };
            let before = store.numbers_read();
            let answer = store.window(&[0], span).expect("a window");
            // What a pixel reads does not grow with the rows it holds.
            let read = store.numbers_read() - before;
            assert!(
                read <= 600 * pixels as u64 + 32_768,
                "zoom {zoom}, {pixels} pixels: {read} read"
            );
            let highest = if answer[0] == 0.0 {
                let rows = answer[1] as usize;
                answer[2 + rows..].iter().copied().fold(0.0, f64::max)
            } else {
                Pixels::of(&answer).1.iter().copied().fold(0.0, f64::max)
            };
            assert!((highest - 9.0).abs() < 1e-12, "zoom {zoom} at {place}: {highest}");
        }
    }
    assert_eq!(store.values(&[0], peak as f64, false).expect("a value"), [9.0]);
    // Columns of pixels that stand near one another are read at once: of thousands of places, a few reads.
    let mut fresh = written.store();
    let span = Span {
        from: 3_000_000.0,
        to: 3_200_000.0,
        pixels: 858,
        logarithmic: false,
    };
    let before = fresh.reads_made();
    fresh.window(&[0], span).expect("a window");
    let reads = fresh.reads_made() - before;
    assert!(reads <= 100, "{reads} reads");
}

#[test]
fn a_result_saved_with_one_level_of_its_pyramid_is_given_the_others_when_it_opens() {
    let written = Written::of(100_000, |place| place as f64, |place| Noise::at(place) - 0.5);
    let span = Span {
        from: 0.0,
        to: 99_999.0,
        pixels: 20,
        logarithmic: false,
    };
    let expected = written.store().window(&[0], span).expect("a window");
    for level in 1..5 {
        std::fs::remove_file(ResultFolder::pyramid(written.folder.path(), 0, level)).expect("removed");
    }
    // Where they cannot be made, a folder standing where one is to be written, what there is is read.
    let block = ResultFolder::pyramid(written.folder.path(), 0, 1).with_extension("part");
    std::fs::create_dir(&block).expect("a folder in the way");
    assert_eq!(written.store().window(&[0], span).expect("a window"), expected);
    std::fs::remove_dir(&block).expect("removed");
    let mut store = written.store();
    assert_eq!(store.window(&[0], span).expect("a window"), expected);
    assert!(store.numbers_read() < 20_000, "{} read", store.numbers_read());
}

#[test]
fn a_phase_is_written_without_the_jumps_of_a_turn() {
    let folder = tempfile::tempdir().expect("a folder");
    let sources = [ColumnSource::Value(0), ColumnSource::Unwrapped(0)];
    let mut writer = ColumnWriter::new(folder.path(), &sources).expect("a writer");
    for (row, phase) in [-90.0, -170.0, 170.0, 90.0, -10.0].into_iter().enumerate() {
        writer.row(row as f64, &[phase]).expect("a row");
    }
    writer.flush().expect("written");
    let bytes = std::fs::read(ResultFolder::column(folder.path(), 1)).expect("the column");
    let (chunks, _) = bytes.as_chunks::<8>();
    let written: Vec<f64> = chunks.iter().map(|chunk| f64::from_le_bytes(*chunk)).collect();
    assert_eq!(written, [-90.0, -170.0, -190.0, -270.0, -370.0]);
}

#[test]
fn a_result_that_lost_rows_is_named_damaged() {
    let written = Written::of(100, |place| place as f64, |_| 1.0);
    let column = ResultFolder::column(written.folder.path(), 0);
    let file = std::fs::OpenOptions::new()
        .write(true)
        .open(&column)
        .expect("the column");
    file.set_len(80).expect("cut");
    let refused = ResultStore::open(written.folder.path(), written.manifest()).err();
    let message = refused.expect("a refusal").message;
    assert!(message.contains("damaged"), "{message}");
    std::fs::remove_file(column).expect("removed");
    let refused = ResultStore::open(written.folder.path(), written.manifest()).err();
    assert!(refused.expect("a refusal").message.contains("s0.f64"));
}

/// The project of the low-pass, run once.
struct LowPass {
    /// The application.
    application: &'static volterine_core::application::Application,
    /// Holds the folder.
    _parent: tempfile::TempDir,
    /// The project.
    directory: String,
}

impl LowPass {
    /// The design.
    fn design() -> Design {
        DesignFile::read(&Bench::fixture("low_pass.json")).expect("a design")
    }

    /// A project holding `design`.
    fn of(design: &Design) -> LowPass {
        let application = Bench::application();
        let parent = tempfile::tempdir().expect("a folder");
        let directory = Bench::project(application, parent.path(), "filter", design);
        LowPass {
            application,
            _parent: parent,
            directory,
        }
    }

    /// The summary of the transient told against `design`.
    fn told(&self, design: &Design) -> Value {
        let arguments = json!({ "directory": self.directory, "design": design });
        let listed = Bench::call(self.application, "results", arguments);
        listed["results"][0].clone()
    }
}

#[test]
fn a_result_is_marked_when_the_circuit_or_its_settings_change_and_not_for_a_probe() {
    let project = LowPass::of(&LowPass::design());
    Bench::result(project.application, &project.directory);
    let design = LowPass::design();
    assert_eq!(project.told(&design)["stale"], false);

    let mut probed = design.clone();
    probed.probes.pop();
    assert_eq!(project.told(&probed)["stale"], false, "a probe only looks");
    let mut moved = design.clone();
    moved.components[0].at[0] += 0;
    moved.run.temperature = "27".to_string();
    assert_eq!(project.told(&moved)["stale"], false);

    let mut changed = design.clone();
    let resistor = changed
        .components
        .iter_mut()
        .find(|each| each.name == "R1")
        .expect("R1");
    resistor.params.insert("r".to_string(), "2k".to_string());
    assert_eq!(project.told(&changed)["stale"], true, "a param changed");
    let mut longer = design.clone();
    longer.run.transient.stop = "1m".to_string();
    assert_eq!(project.told(&longer)["stale"], true, "a setting changed");
    assert_eq!(project.told(&design)["stale"], false, "and undone");
}

#[test]
fn a_project_reopened_has_its_results_and_an_old_one_none() {
    let project = LowPass::of(&LowPass::design());
    let arguments = json!({ "directory": project.directory, "design": LowPass::design() });
    let listed = Bench::call(project.application, "results", arguments.clone());
    assert_eq!(listed["results"], json!([]), "nothing ran yet");

    Bench::result(project.application, &project.directory);
    let again = Bench::own_application();
    let listed = Bench::call(&again, "results", arguments);
    assert_eq!(listed["results"][0]["analysis"], "transient");
    assert_eq!(listed["results"][0]["state"], "done");
    assert_eq!(listed["results"][0]["stale"], false);
    let ignore = Path::new(&project.directory).join("target/results/.gitignore");
    assert_eq!(std::fs::read_to_string(ignore).expect("kept out of git"), "*\n");

    std::fs::remove_file(ResultFolder::of(Path::new(&project.directory), "transient").join("x.f64")).expect("removed");
    let listed = Bench::call(
        &again,
        "results",
        json!({ "directory": project.directory, "design": LowPass::design() }),
    );
    assert!(
        listed["results"][0]["gone"].as_str().expect("why").contains("x.f64"),
        "{listed}"
    );
}

#[test]
fn the_results_of_one_analysis_are_listed_by_their_numbers_and_an_old_folder_is_the_first() {
    let folder = tempfile::tempdir().expect("a folder");
    let directory = folder.path();
    let make = |base: &Path, number: u32| {
        std::fs::create_dir_all(base).expect("a folder");
        let mut writer = ColumnWriter::new(base, &[ColumnSource::Value(0)]).expect("a writer");
        writer.row(0.0, &[1.0]).expect("a row");
        writer.flush().expect("written");
        let mut manifest = Manifest::new("transient", RunOrder::default(), String::new());
        (manifest.state, manifest.rows, manifest.signals) = (ResultState::Done, 1, Written::signals());
        manifest.number = number;
        manifest.write(base).expect("a manifest");
    };
    make(&ResultFolder::root(directory).join("transient"), 1);
    for _ in 0..2 {
        let (number, base) = ResultFolder::next(directory, "transient").expect("a number");
        make(&base, number);
    }
    let arguments = json!({ "directory": directory, "design": LowPass::design() });
    let listed = Bench::call(Bench::application(), "results", arguments.clone());
    let numbers: Vec<Option<u64>> = listed["results"]
        .as_array()
        .expect("results")
        .iter()
        .map(|result| result["number"].as_u64())
        .collect();
    assert_eq!(numbers, [Some(1), Some(2), Some(3)], "{listed}");
    // A list alone keeps no file open: a project may hold hundreds of results.
    let open = std::fs::read_dir("/proc/self/fd").expect("the open files").flatten();
    let held = open.filter_map(|each| std::fs::read_link(each.path()).ok());
    assert_eq!(held.filter(|path| path.starts_with(directory)).count(), 0);
    // One that cannot be read hides no other, and is closed as any.
    std::fs::write(ResultFolder::root(directory).join("transient-3/result.json"), "{").expect("damaged");
    let listed = Bench::call(Bench::application(), "results", arguments.clone());
    let [first, .., damaged] = listed["results"].as_array().expect("results").as_slice() else {
        panic!("{listed}");
    };
    assert!(damaged["gone"].is_string(), "{listed}");
    let run = &first["run"];
    let export = json!({ "directory": directory, "analysis": "transient", "run": run, "scale": "t", "columns": [] });
    assert_eq!(
        Bench::call(Bench::application(), "export_csv", export)["text"],
        "t\n0\n"
    );
    // A number is never given twice, also when its result is gone: not that of the old folder either.
    let runs: Vec<&Value> = listed["results"]
        .as_array()
        .expect("results")
        .iter()
        .map(|each| &each["run"])
        .collect();
    Bench::call(
        Bench::application(),
        "close_results",
        json!({ "directory": directory, "runs": runs }),
    );
    assert_eq!(
        Bench::call(Bench::application(), "results", arguments)["results"],
        json!([])
    );
    let (number, _) = ResultFolder::next(directory, "transient").expect("a number");
    assert_eq!(number, 4);
    let old = ResultFolder::root(directory).join("ac");
    std::fs::create_dir_all(&old).expect("a folder");
    Bench::call(
        Bench::application(),
        "close_results",
        json!({ "directory": directory, "runs": ["ac"] }),
    );
    assert_eq!(ResultFolder::next(directory, "ac").expect("a number").0, 2);
}

#[test]
fn a_closed_result_can_be_brought_back_until_the_next_is_closed_and_the_same_run_is_not_made_twice() {
    let project = LowPass::of(&LowPass::design());
    let directory = project.directory.clone();
    let call = |command: &str, arguments: Value| Bench::call(project.application, command, arguments);
    let listed = || {
        let asked = json!({ "directory": directory, "design": LowPass::design() });
        call("results", asked)["results"].as_array().expect("results").clone()
    };
    Bench::result(project.application, &directory);
    let first = listed()[0].clone();
    assert!(first["bytes"].as_u64() > Some(0), "{first}");
    // The same circuit and settings: the result there is stands.
    let again = call("start_run", json!({ "directory": directory, "unlessSame": true }));
    assert_eq!(
        again,
        json!({ "job": null, "analysis": "transient", "same": first["run"] })
    );
    let named = json!({ "directory": directory, "analysis": "transient", "run": first["run"], "name": "light load" });
    call("rename_result", named);
    assert_eq!(listed()[0]["name"], "light load");
    let close = json!({ "directory": directory, "runs": [first["run"]] });
    call("close_results", close.clone());
    assert_eq!(listed(), Vec::<Value>::new());
    call("restore_results", json!({ "directory": directory }));
    assert_eq!(listed()[0]["run"], first["run"]);
    // One that lost a file stands for no run: a new one is made.
    std::fs::remove_file(ResultFolder::column(
        &ResultFolder::of(Path::new(&directory), "transient"),
        0,
    ))
    .expect("removed");
    assert!(listed()[0]["gone"].is_string());
    let made = call("start_run", json!({ "directory": directory, "unlessSame": true }));
    assert!(made["job"].is_u64(), "{made}");
    call("close_project", json!({ "directory": directory }));
    call("close_results", close);
    call("close_results", json!({ "directory": directory, "runs": [] }));
    call("restore_results", json!({ "directory": directory }));
    assert!(
        listed().iter().all(|each| each["run"] != first["run"]),
        "gone at the next closing"
    );
}

#[test]
fn over_thirty_two_nets_only_probes_are_recorded() {
    // A chain of 34 resistors after a source has 35 nets; one is probed.
    let mut drawing = Drawing::new()
        .part("V1", "voltage-dc", [0, 0])
        .net("n0", &["V1.p"])
        .net("gnd", &["V1.n"]);
    for link in 1..=34 {
        let name = format!("R{link}");
        let at = [10 * link, 0];
        drawing = drawing.part(&name, "resistor", at);
        let (left, right) = (format!("{name}.p"), format!("{name}.n"));
        let before = format!("n{}", link - 1);
        let after = if link == 34 {
            "gnd".to_string()
        } else {
            format!("n{link}")
        };
        drawing = drawing.net(&before, &[&left]).net(&after, &[&right]);
    }
    let mut design = drawing.voltage("tap", "R3.n").design;
    design.run.analysis = Analysis::Transient;
    let project = LowPass::of(&design);
    let result = Bench::result(project.application, &project.directory);
    let names = |result: &Value| -> Vec<String> {
        let traces = result["traces"].as_array().expect("traces");
        traces
            .iter()
            .filter_map(|trace| trace["name"].as_str())
            .map(str::to_string)
            .collect()
    };
    assert_eq!(names(&result), ["tap", "n3"]);

    design.run.record = Some(RecordChoice::All);
    let project = LowPass::of(&design);
    let result = Bench::result(project.application, &project.directory);
    assert_eq!(names(&result).len(), 35, "the probe and the 34 nets");
}

#[test]
fn a_run_cancelled_half_way_keeps_what_came() {
    let mut design = LowPass::design();
    // Long enough to be cancelled: a hundred thousand periods of the pulse.
    design.run.transient.stop = "1".to_string();
    let project = LowPass::of(&design);
    let start = Bench::call(
        project.application,
        "start_run",
        json!({ "directory": project.directory }),
    );
    let since = Instant::now();
    loop {
        let found = Bench::call(
            project.application,
            "results",
            json!({ "directory": project.directory, "design": design }),
        );
        let rows = found["results"][0]["rows"].as_u64().unwrap_or(0);
        if rows > 100 {
            assert_eq!(found["results"][0]["state"], "running", "{found}");
            break;
        }
        assert!(since.elapsed() < Duration::from_secs(300), "no rows: {found}");
        std::thread::sleep(Duration::from_millis(100));
    }
    Bench::call(project.application, "cancel_job", json!({ "job": start["job"] }));
    let found = project.told(&design);
    assert_eq!(found["state"], "stopped", "{found}");
    let rows = found["rows"].as_u64().expect("rows");
    assert!(rows > 100);
    let column = found["signals"][0]["column"].clone().as_u64().expect("a column");
    let arguments = json!({
        "directory": project.directory, "analysis": "transient", "run": found["run"], "columns": [column],
        "from": 0.0, "to": found["reach"][1], "pixels": 100,
    });
    let window = Bench::numbers(project.application, "window", arguments);
    assert!(window[1] > 0.0);
}

#[test]
fn a_run_that_would_fill_the_disk_stops_and_says_so() {
    let mut application = Bench::own_application();
    application.set_disk_floor(u64::MAX);
    let parent = tempfile::tempdir().expect("a folder");
    let directory = Bench::project(&application, parent.path(), "filter", &LowPass::design());
    let start = Bench::call(&application, "start_run", json!({ "directory": directory }));
    let answer = Bench::finish(&application, &start);
    assert_eq!(answer["state"], "done", "{answer}");
    let summary = Bench::summary(&application, &directory, "transient");
    assert_eq!(summary["state"], "disk", "{summary}");
}

#[test]
fn the_sample_of_the_speed_measure_reads_as_a_result() {
    let folder = tempfile::tempdir().expect("a folder");
    let directory = SampleResult::write(folder.path(), 5_000, 0, Bench::catalog()).expect("the sample is written");
    let application = Bench::application();
    let summary = Bench::summary(application, directory.to_str().expect("a path"), "transient");
    assert_eq!(summary["rows"], 5_000);
    assert_eq!(summary["signals"].as_array().map(Vec::len), Some(6));
    let design = std::fs::read_to_string(directory.join("design.json")).expect("the drawing");
    // The list reads the manifest, the lengths of the files and the two ends of the scale: no column, however long.
    let reader = volterine_core::results::reader::ResultReader::default();
    let drawn = serde_json::from_str(&design).expect("a drawing");
    let listed = reader.list(&directory, &drawn, Bench::catalog(), &[]);
    assert_eq!((listed[0].rows, listed[0].signals.len()), (5_000, 6));
    assert!(reader.numbers_read() <= 4, "{} read", reader.numbers_read());
    let design: serde_json::Value = serde_json::from_str(&design).expect("a drawing");
    for (place, signal) in summary["signals"].as_array().expect("the signals").iter().enumerate() {
        assert_eq!(
            signal["probe"], design["probes"][place]["id"],
            "a signal that no probe of the drawing reads"
        );
    }
    assert_eq!(summary["stale"], false, "{summary}");
}

#[test]
fn there_is_no_value_where_there_is_no_data() {
    let rising = Written::of(100, |place| 1.0 + place as f64, |place| place as f64);
    let falling = Written::of(100, |place| 100.0 - place as f64, |place| 99.0 - place as f64);
    for written in [rising, falling] {
        let mut store = written.store();
        for outside in [-5.0, 0.5, 100.5, 1e9] {
            let value = store.values(&[0], outside, false).expect("an answer");
            assert!(value[0].is_nan(), "{outside}: {value:?}");
        }
        assert_eq!(store.values(&[0], 1.0, false).expect("a value"), [0.0]);
        assert_eq!(store.values(&[0], 100.0, true).expect("a value"), [99.0]);
        // A window wider than the data has columns of pixels with nothing in them.
        let span = Span {
            from: -100.0,
            to: 300.0,
            pixels: 4,
            logarithmic: false,
        };
        let answer = store.window(&[0], span).expect("a window");
        assert_eq!(answer[0], 1.0);
        let (least, greatest) = Pixels::of(&answer);
        assert!(least[3].is_nan() && greatest[3].is_nan(), "{answer:?}");
    }
}

#[test]
fn a_window_is_of_the_run_it_names_while_others_replace_it() {
    let project = tempfile::tempdir().expect("a project");
    let folder = ResultFolder::of(project.path(), "transient");
    let done = AtomicBool::new(false);
    let reader = ResultReader::default();
    let mut read = 0;
    std::thread::scope(|scope| {
        scope.spawn(|| {
            // Each run holds its own number everywhere.
            for run in 1..=60 {
                let _none_yet = std::fs::remove_dir_all(&folder);
                std::fs::create_dir_all(&folder).expect("the folder");
                let mut writer = ColumnWriter::new(&folder, &[ColumnSource::Value(0)]).expect("a writer");
                for place in 0..20_000 {
                    writer.row(f64::from(place), &[f64::from(run)]).expect("a row");
                }
                writer.flush().expect("written");
                let mut manifest = Manifest::new("transient", RunOrder::default(), String::new());
                (manifest.run, manifest.state, manifest.rows) = (run.to_string(), ResultState::Done, 20_000);
                manifest.signals = Written::signals();
                manifest.write(&folder).expect("a manifest");
                std::thread::sleep(Duration::from_millis(4));
            }
            done.store(true, Ordering::SeqCst);
        });
        while !done.load(Ordering::SeqCst) {
            let Ok(Some(manifest)) = Manifest::read(&folder) else {
                continue;
            };
            let run: f64 = manifest.run.parse().expect("a number");
            let query = json!({
                "directory": project.path(), "analysis": "transient", "run": manifest.run, "columns": [0],
                "from": 10.0, "to": 15_000.0 + run, "pixels": 100,
            });
            // A run that is no more is refused.
            if let Ok(answer) = reader.window(&serde_json::from_value(query).expect("a query")) {
                assert!(
                    answer[2..].iter().all(|value| *value == run),
                    "run {run} has the values of another"
                );
                read += 1;
            }
        }
    });
    assert!(read > 0, "no window was read");
}

#[test]
fn a_file_that_disagrees_with_the_rows_is_named_damaged() {
    let written = Written::of(100, |place| place as f64, |_| 1.0);
    let folder = written.folder.path();
    let files = [
        ResultFolder::scale(folder),
        ResultFolder::index(folder),
        ResultFolder::column(folder, 0),
        ResultFolder::pyramid(folder, 0, 0),
    ];
    for path in files {
        let whole = std::fs::read(&path).expect("the file");
        let name = path.file_name().expect("a name").to_string_lossy().into_owned();
        let longer = [whole.clone(), vec![0; 8]].concat();
        for wrong in [&whole[..whole.len() - 8], &whole[..whole.len() - 3], &longer] {
            std::fs::write(&path, wrong).expect("written");
            let refused = ResultStore::open(folder, written.manifest()).err();
            let message = refused
                .unwrap_or_else(|| panic!("{name} of {} bytes", wrong.len()))
                .message;
            assert!(message.contains("damaged") && message.contains(&name), "{message}");
        }
        std::fs::write(&path, whole).expect("restored");
    }
    assert!(ResultStore::open(folder, written.manifest()).is_ok());
}

#[test]
fn a_cut_index_is_told_from_the_project_without_the_path_of_the_machine() {
    let project = LowPass::of(&LowPass::design());
    Bench::result(project.application, &project.directory);
    let folder = ResultFolder::of(Path::new(&project.directory), "transient");
    let index = std::fs::OpenOptions::new()
        .write(true)
        .open(ResultFolder::index(&folder))
        .expect("the index");
    index.set_len(16).expect("cut");
    let told = project.told(&LowPass::design());
    let gone = told["gone"].as_str().unwrap_or_else(|| panic!("gone: {told}"));
    assert!(
        gone.contains("x.index.f64") && !gone.contains(&project.directory),
        "{gone}"
    );
}

#[test]
fn the_analysis_asked_for_runs_whatever_the_settings_are_on() {
    let project = LowPass::of(&LowPass::design());
    let arguments = json!({ "directory": project.directory, "analysis": "ac" });
    let start = Bench::call(project.application, "start_run", arguments);
    assert_eq!(start["analysis"], "ac", "the settings are on the transient");
    let answer = Bench::finish(project.application, &start);
    assert_eq!(answer["state"], "done", "{answer}");
}

/// Counts the rows of a run.
#[derive(Default)]
struct Counted(usize);

impl RowSink for Counted {
    fn columns(&mut self, _columns: &[OutputColumn]) {}

    fn row(&mut self, _values: &[f64]) -> ControlFlow<()> {
        self.0 += 1;
        ControlFlow::Continue(())
    }

    fn change(&mut self, _: f64, _: &str, _: f64) -> ControlFlow<()> {
        ControlFlow::Continue(())
    }
}

#[test]
fn a_transient_stops_at_the_steps_the_application_allows_and_not_before() {
    let project = LowPass::of(&LowPass::design());
    let run = |max_steps| {
        let order = RunOrder {
            analysis: "transient".to_string(),
            stop: Some(2e-3),
            max_steps: Some(max_steps),
            ..RunOrder::default()
        };
        let mut rows = Counted::default();
        let ran = Piperine::run(
            Path::new(&project.directory),
            &order,
            &mut |_| {},
            &mut rows,
            &RunControl::default(),
        );
        (ran.map(|_| ()).map_err(|faults| faults[0].message.clone()), rows.0)
    };
    // 200 periods of the pulse: thousands of steps.
    let (ran, rows) = run(500);
    let said = ran.expect_err("the limit ends the run");
    assert!(said.contains("step") && rows <= 501, "{rows} rows: {said}");
    let (ran, rows) = run(100_000);
    assert_eq!(ran, Ok(()));
    assert!(rows > 500, "{rows} rows");
}

#[test]
fn a_spread_tells_where_a_curve_spends_its_time_and_how_far_its_peaks_go() {
    // A square wave of 36 mA with a spike of 2.3 A at each edge, one row in a thousand: a million rows.
    let count = 1_000_000;
    let square = |place: usize| match place % 100_000 {
        0 => 2.3,
        1..50_000 => 0.036,
        _ => 0.0,
    };
    let written = Written::of(count, |place| place as f64, square);
    let spread = written.store().spread(&[0], false).expect("a spread");
    assert_eq!(&spread[..2], [0.0, 2.3]);
    assert!(spread[2].abs() < 1e-8 && (spread[3] - 0.036).abs() < 1e-8, "{spread:?}");
}

#[test]
fn a_spread_weighs_each_row_by_the_length_of_the_scale_it_stands_for() {
    // Ninety rows crowd into the first thousandth of the scale at 5 V; ten span the rest at 1 V.
    let at = |place: usize| {
        if place < 90 {
            place as f64 * 1e-5
        } else {
            1e-3 + (place - 90) as f64 * 0.111
        }
    };
    let value = |place: usize| if place < 90 { 5.0 } else { 1.0 };
    let written = Written::of(100, at, value);
    let spread = written.store().spread(&[0], false).expect("a spread");
    assert_eq!(&spread[..2], [1.0, 5.0]);
    assert!(
        (spread[2] - 1.0).abs() < 1e-8 && (spread[3] - 1.0).abs() < 1e-8,
        "{spread:?}"
    );
    // In the logarithm of the scale the crowded decades are most of it.
    let logarithmic = Written::of(100, |place| at(place) + 1e-7, value);
    let spread = logarithmic.store().spread(&[0], true).expect("a spread");
    assert!((spread[3] - 5.0).abs() < 1e-8, "{spread:?}");
}

#[test]
fn a_spread_of_a_slope_leaves_half_a_percent_out_at_each_end_and_of_no_number_is_none() {
    let written = Written::of(1001, |place| place as f64, |place| place as f64 / 1000.0);
    let spread = written.store().spread(&[0], false).expect("a spread");
    assert!(
        (spread[2] - 0.005).abs() < 1e-6 && (spread[3] - 0.995).abs() < 1e-6,
        "{spread:?}"
    );
    // A long curve is measured on the blocks of its pyramid, and what was found is kept beside the result.
    let long = Written::of(1_000_000, |place| place as f64, |place| place as f64 / 999_999.0);
    let mut store = long.store();
    let spread = store.spread(&[0], false).expect("a spread");
    assert!(
        (spread[2] - 0.005).abs() < 2e-5 && (spread[3] - 0.995).abs() < 2e-5,
        "{spread:?}"
    );
    assert!(store.numbers_read() < 300_000, "{} read", store.numbers_read());
    let mut again = long.store();
    assert_eq!(again.spread(&[0], false).expect("a spread"), spread);
    assert!(again.numbers_read() < 100, "{} read", again.numbers_read());
    let nothing = Written::of(10, |place| place as f64, |_| f64::NAN);
    let spread = nothing.store().spread(&[0], false).expect("a spread");
    assert!(spread.iter().all(|value| value.is_nan()), "{spread:?}");
}

/// A curve given as its rows, as a result on disk.
struct Rows;

impl Rows {
    /// The result of `rows`, each a place of the scale and a sample.
    fn written(rows: &[(f64, f64)]) -> Written {
        Written::of(rows.len(), |place| rows[place].0, |place| rows[place].1)
    }

    /// The spread of `rows`: `least, greatest, lower, upper`.
    fn spread(rows: &[(f64, f64)]) -> Vec<f64> {
        Rows::written(rows).store().spread(&[0], false).expect("a spread")
    }
}

#[test]
fn a_spread_of_short_pulses_over_zero_rests_at_zero_itself() {
    // Twenty pulses of 0 to 5 V, 200 ns in every 50 us, with edges of 1 ns.
    let rows: Vec<(f64, f64)> = (0..20)
        .flat_map(|period| {
            let start = f64::from(period) * 50e-6;
            let pulse = [
                (0.0, 0.0),
                (1e-6, 0.0),
                (1.001e-6, 5.0),
                (1.201e-6, 5.0),
                (1.202e-6, 0.0),
                (25e-6, 0.0),
            ];
            pulse.map(|(at, value)| (start + at, value))
        })
        .collect();
    let spread = Rows::spread(&rows);
    assert_eq!(spread, [0.0, 5.0, 0.0, 0.0]);
    // So do three rows in every thousand of a long result, each inside one block of its pyramid.
    let pulse = |place| if place % 1000 < 3 { 5.0 } else { 0.0 };
    let long = Written::of(300_000, |place| place as f64, pulse);
    let spread = long.store().spread(&[0], false).expect("a spread");
    assert_eq!(spread, [0.0, 5.0, 0.0, 0.0]);
}

#[test]
fn a_spread_of_a_decay_that_reaches_the_smallest_numbers_rests_at_zero() {
    // 5 V for a microsecond of ten milliseconds, then a decay through numbers that differ by less than 1e-315.
    let rows = [
        (0.0, 5.0),
        (1e-6, 5.0),
        (1.1e-6, -3.416e-9),
        (2e-6, 1.0e-315),
        (3e-6, 1.000_000_1e-315),
        (4e-6, 5e-324),
        (5e-6, 0.0),
        (5e-3, 0.0),
        (1e-2, 0.0),
    ];
    let spread = Rows::spread(&rows);
    assert_eq!(&spread[..2], [-3.416e-9, 5.0]);
    assert!(spread[2].abs() < 1e-8 && spread[3].abs() < 1e-8, "{spread:?}");
}

#[test]
fn what_is_read_of_a_result_has_no_endless_and_no_denormal_number() {
    let rows = [
        (0.0, f64::INFINITY),
        (1.0, 1e-320),
        (2.0, 2.0),
        (3.0, f64::NEG_INFINITY),
    ];
    let written = Rows::written(&rows);
    let mut store = written.store();
    let span = Span {
        from: 0.0,
        to: 3.0,
        pixels: 8,
        logarithmic: false,
    };
    let window = store.window(&[0], span).expect("a window");
    assert!(
        window[6..]
            .iter()
            .all(|value| !value.is_infinite() && !value.is_subnormal()),
        "{window:?}"
    );
    assert_eq!(store.spread(&[0], false).expect("a spread")[..2], [0.0, 2.0]);
    assert_eq!(store.extent(0).expect("an extent"), Some([0.0, 2.0]));
}

/// The kinds of signal the random test makes.
struct Signal;

impl Signal {
    /// A curve of the kind `kind`, made of the noise of `seed`.
    fn made(kind: usize, seed: usize) -> Vec<(f64, f64)> {
        let noise = |place: usize| Noise::at(seed * 7919 + place);
        let size = 10f64.powi((noise(1) * 12.0) as i32 - 6);
        let count = if kind == 7 { 1 } else { 2 + (noise(2) * 4000.0) as usize };
        let duty = noise(3) * noise(3);
        let period = 3 + (noise(4) * 200.0) as usize;
        let rest = if noise(5) < 0.5 { 0.0 } else { (noise(6) - 0.5) * size };
        let value = |place: usize| {
            let share = place as f64 / count as f64;
            let wave = noise(100 + place);
            match kind {
                // A train of pulses of any duty.
                0 => {
                    rest + if (place % period) as f64 >= duty * period as f64 {
                        0.0
                    } else {
                        size
                    }
                }
                // An exponential down to the smallest numbers.
                1 => rest * 0.0 + size * (-share * 2000.0 * noise(7)).exp(),
                2 => rest,
                3 => rest + share * size,
                4 => rest + (wave - 0.5) * size,
                // Bursts over a rest.
                5 => {
                    rest + if (place / period).is_multiple_of(17) {
                        (wave - 0.5) * size * 100.0
                    } else {
                        0.0
                    }
                }
                // Denormals beside a peak.
                6 => {
                    if place == count / 2 {
                        size
                    } else {
                        wave * 1e-318
                    }
                }
                // Gaps: numbers that are none.
                8 => {
                    if wave < 0.2 {
                        f64::NAN
                    } else {
                        rest + wave * size
                    }
                }
                _ => rest + wave * size,
            }
        };
        let step = 1e-6 * noise(8) + 1e-9;
        let downwards = noise(9) < 0.3;
        (0..count)
            .map(|place| {
                let at = (place as f64 + 0.9 * noise(20_000 + place)) * step;
                (if downwards { 1.0 - at } else { at }, value(place))
            })
            .collect()
    }

    /// The level `rows` stays at longest, when it does for more than a hundredth of the scale.
    fn rest_of(rows: &[(f64, f64)]) -> Option<f64> {
        let mut held: std::collections::HashMap<u64, f64> = std::collections::HashMap::new();
        let mut whole = 0.0;
        for pair in rows.windows(2) {
            let length = (pair[1].0 - pair[0].0).abs();
            if pair[0].1.is_finite() && pair[1].1.is_finite() {
                whole += length;
                if pair[0].1 == pair[1].1 {
                    *held.entry(pair[0].1.to_bits()).or_default() += length;
                }
            }
        }
        let longest = held.into_iter().max_by(|one, other| one.1.total_cmp(&other.1))?;
        (longest.1 > whole * 0.01).then(|| f64::from_bits(longest.0))
    }

    /// The share of the scale that `rows` spends from `low` to `high`, as straight lines.
    fn within(rows: &[(f64, f64)], low: f64, high: f64) -> f64 {
        let mut inside = 0.0;
        let mut whole = 0.0;
        for pair in rows.windows(2) {
            let length = (pair[1].0 - pair[0].0).abs();
            let (least, greatest) = (pair[0].1.min(pair[1].1), pair[0].1.max(pair[1].1));
            if pair[0].1.is_finite() && pair[1].1.is_finite() {
                whole += length;
                if greatest > least {
                    inside += length * ((greatest.min(high) - least.max(low)) / (greatest - least)).max(0.0);
                } else if least >= low && least <= high {
                    inside += length;
                }
            }
        }
        if whole > 0.0 { inside / whole } else { 1.0 }
    }
}

#[test]
fn the_bounds_of_any_signal_are_inside_it_hold_where_it_rests_and_hold_most_of_it() {
    for trial in 0..900 {
        let kind = trial % 9;
        let rows = Signal::made(kind, trial);
        let spread = Rows::spread(&rows);
        let told = format!("trial {trial} of kind {kind}: {spread:?}");
        let numbers: Vec<f64> = rows
            .iter()
            .map(|row| row.1)
            .filter(|value| value.is_finite())
            .map(|value| if value.is_subnormal() { 0.0 } else { value })
            .collect();
        if numbers.is_empty() {
            assert!(spread.iter().all(|value| value.is_nan()), "{told}");
            continue;
        }
        assert!(
            spread.iter().all(|value| value.is_finite() && !value.is_subnormal()),
            "{told}"
        );
        let [least, greatest, lower, upper] = [spread[0], spread[1], spread[2], spread[3]];
        assert!(least <= lower && lower <= upper && upper <= greatest, "{told}");
        let slack = (greatest - least) * 1e-8;
        if let Some(rest) = Signal::rest_of(&rows) {
            let rest = if rest.is_subnormal() { 0.0 } else { rest };
            assert!(lower <= rest + slack && upper >= rest - slack, "rest {rest}: {told}");
        }
        let held = Signal::within(&rows, lower - slack, upper + slack);
        assert!(held > 0.98, "only {held} inside: {told}");
    }
}

#[test]
fn a_table_tells_a_number_without_end_from_none() {
    let odd = [f64::INFINITY, f64::NEG_INFINITY, f64::NAN];
    let written = Written::of(100, |place| place as f64, |place| *odd.get(place).unwrap_or(&1.0));
    let answer = written.store().table(&[0], 0, 100).expect("a table");
    // The count, the scale of each row, then the column.
    let cells = &answer[101..104];
    assert_eq!(cells[0], f64::INFINITY);
    assert_eq!(cells[1], f64::NEG_INFINITY);
    assert!(cells[2].is_nan());
    // An axis has no place for either.
    assert_eq!(written.store().extent(0).expect("an extent"), Some([1.0, 1.0]));
}

#[test]
fn a_stored_block_with_a_number_without_end_keeps_the_curve() {
    let endless = |place: usize| if place == 40 { f64::INFINITY } else { place as f64 };
    let written = Written::of(70_000, |place| place as f64, endless);
    // As an earlier version wrote the block of that row: with the number in it.
    let file = ResultFolder::pyramid(written.folder.path(), 0, 0);
    let mut bytes = std::fs::read(&file).expect("the blocks");
    bytes[2 * 2 * 8 + 8..2 * 2 * 8 + 16].copy_from_slice(&f64::INFINITY.to_le_bytes());
    std::fs::write(&file, bytes).expect("written");
    let mut store = written.store();
    assert_eq!(store.extent(0).expect("an extent"), Some([0.0, 69_999.0]));
    let span = Span {
        from: 0.0,
        to: 69_999.0,
        pixels: 100,
        logarithmic: false,
    };
    let answer = store.window(&[0], span).expect("a window");
    let (_, greatest) = Pixels::of(&answer);
    // The first column of pixels ends below row 700, and row 47 is the last of the block.
    assert!(greatest.iter().all(|value| value.is_finite()), "{greatest:?}");
    assert_eq!(greatest[0], 699.0);
}
