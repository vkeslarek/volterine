//! The files of a result and what is read of them: windows held to the plain computation, a peak of one sample in ten
//! million, damaged files, the mark of a changed drawing, and the runs that record less, stop or run out of disk.

use std::path::Path;
use std::time::{Duration, Instant};
use volterine_core::sample_result::SampleResult;

use serde_json::{Value, json};
use volterine_core::design::{Analysis, Design, RecordChoice};
use volterine_core::design_file::DesignFile;
use volterine_core::piperine::RunOrder;
use volterine_core::results::ResultFolder;
use volterine_core::results::column_writer::{ColumnSource, ColumnWriter};
use volterine_core::results::manifest::{Manifest, ResultState, SignalEntry, SignalKind};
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

    /// The manifest of these rows.
    fn manifest(&self) -> Manifest {
        let mut manifest = Manifest::new("transient", RunOrder::default(), String::new());
        manifest.state = ResultState::Done;
        manifest.rows = self.scale.len();
        manifest.signals = vec![SignalEntry {
            name: "out".to_string(),
            unit: "V".to_string(),
            kind: SignalKind::Net,
            terminals: Vec::new(),
            column: 0,
            probe: None,
            phase: None,
            unwrapped: None,
        }];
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
        for place in [0.03, 0.5, 0.97] {
            let from = (peak as f64 - width * place).max(0.0);
            let span = Span {
                from,
                to: from + width,
                pixels: 1500,
                logarithmic: false,
            };
            let answer = store.window(&[0], span).expect("a window");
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
    application: volterine_core::application::Application,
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
        let directory = Bench::project(&application, parent.path(), "filter", design);
        LowPass {
            application,
            _parent: parent,
            directory,
        }
    }

    /// The summary of the transient told against `design`.
    fn told(&self, design: &Design) -> Value {
        let arguments = json!({ "directory": self.directory, "design": design });
        let listed = Bench::call(&self.application, "results", arguments);
        listed["results"][0].clone()
    }
}

#[test]
fn a_result_is_marked_when_the_circuit_or_its_settings_change_and_not_for_a_probe() {
    let project = LowPass::of(&LowPass::design());
    Bench::result(&project.application, &project.directory);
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
    let listed = Bench::call(&project.application, "results", arguments.clone());
    assert_eq!(listed["results"], json!([]), "nothing ran yet");

    Bench::result(&project.application, &project.directory);
    let again = Bench::application();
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
    let result = Bench::result(&project.application, &project.directory);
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
    let result = Bench::result(&project.application, &project.directory);
    assert_eq!(names(&result).len(), 35, "the probe and the 34 nets");
}

#[test]
fn a_run_cancelled_half_way_keeps_what_came() {
    let mut design = LowPass::design();
    // Long enough to be cancelled: a hundred thousand periods of the pulse.
    design.run.transient.stop = "1".to_string();
    let project = LowPass::of(&design);
    let start = Bench::call(
        &project.application,
        "start_run",
        json!({ "directory": project.directory }),
    );
    let since = Instant::now();
    loop {
        let found = Bench::call(
            &project.application,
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
    Bench::call(&project.application, "cancel_job", json!({ "job": start["job"] }));
    let found = project.told(&design);
    assert_eq!(found["state"], "stopped", "{found}");
    let rows = found["rows"].as_u64().expect("rows");
    assert!(rows > 100);
    let column = found["signals"][0]["column"].clone().as_u64().expect("a column");
    let arguments = json!({
        "directory": project.directory, "analysis": "transient", "run": found["run"], "columns": [column],
        "from": 0.0, "to": found["reach"][1], "pixels": 100,
    });
    let window = Bench::numbers(&project.application, "window", arguments);
    assert!(window[1] > 0.0);
}

#[test]
fn a_run_that_would_fill_the_disk_stops_and_says_so() {
    let mut application = Bench::application();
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
    let directory = SampleResult::write(folder.path(), 5_000, Bench::catalog()).expect("the sample is written");
    let application = Bench::application();
    let summary = Bench::summary(&application, directory.to_str().expect("a path"), "transient");
    assert_eq!(summary["rows"], 5_000);
    assert_eq!(summary["signals"].as_array().map(Vec::len), Some(6));
    let design = std::fs::read_to_string(directory.join("design.json")).expect("the drawing");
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
fn a_file_that_disagrees_with_the_rows_is_named_damaged() {
    let written = Written::of(100, |place| place as f64, |_| 1.0);
    let folder = written.folder.path();
    let files = [
        ResultFolder::scale(folder),
        ResultFolder::index(folder),
        ResultFolder::column(folder, 0),
        ResultFolder::pyramid(folder, 0),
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
    Bench::result(&project.application, &project.directory);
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
    let start = Bench::call(&project.application, "start_run", arguments);
    assert_eq!(start["analysis"], "ac", "the settings are on the transient");
    let answer = Bench::finish(&project.application, &start);
    assert_eq!(answer["state"], "done", "{answer}");
}

#[test]
fn a_transient_goes_past_the_two_million_steps_of_the_simulator() {
    let mut design = LowPass::design();
    design.run.transient.stop = "1000".to_string();
    let project = LowPass::of(&design);
    let start = Bench::call(
        &project.application,
        "start_run",
        json!({ "directory": project.directory }),
    );
    let since = Instant::now();
    loop {
        let found = project.told(&design);
        if found["rows"].as_u64().unwrap_or(0) > 2_100_000 {
            break;
        }
        let answer = Bench::call(&project.application, "poll_job", json!({ "job": start["job"] }));
        assert_eq!(answer["state"], "running", "{answer}");
        assert!(since.elapsed() < Duration::from_secs(600), "too slow: {found}");
        std::thread::sleep(Duration::from_millis(500));
    }
    Bench::call(&project.application, "cancel_job", json!({ "job": start["job"] }));
    // The run was ended from outside: its files are cut to the rows all of them hold, and it opens as any other.
    let found = Bench::summary(&Bench::application(), &project.directory, "transient");
    assert_eq!(found["state"], "stopped", "{found}");
    assert!(
        found["gone"].is_null() && found["rows"].as_u64().expect("rows") > 2_000_000,
        "{found}"
    );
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
    let nothing = Written::of(10, |place| place as f64, |_| f64::NAN);
    let spread = nothing.store().spread(&[0], false).expect("a spread");
    assert!(spread.iter().all(|value| value.is_nan()), "{spread:?}");
}
