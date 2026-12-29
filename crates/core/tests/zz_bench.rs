//! Temporary: what the results area reads, by the sizes of the survey.
use std::time::Instant;

use volterine_core::application::Application;
use volterine_core::design::Design;
use volterine_core::results::derived::ExpressionQuery;
use volterine_core::results::reader::{ColumnQuery, ResultReader};
use volterine_core::sample_result::SampleResult;

struct Meter;

impl Meter {
    fn bytes() -> u64 {
        let io = std::fs::read_to_string("/proc/self/io").expect("io");
        let line = io.lines().find(|line| line.starts_with("rchar")).expect("rchar");
        line.split_whitespace()
            .nth(1)
            .expect("a number")
            .parse()
            .expect("a number")
    }

    fn took<T>(name: &str, work: impl FnOnce() -> T) -> T {
        let (before, since) = (Meter::bytes(), Instant::now());
        let done = work();
        let read = (Meter::bytes() - before) as f64 / 1e6;
        println!(
            "GATE {name}: {:.1} ms, {read:.2} MB read",
            since.elapsed().as_secs_f64() * 1e3
        );
        done
    }
}

#[test]
fn bench() {
    let Ok(rows) = std::env::var("BENCH_ROWS") else { return };
    let rows: usize = rows.parse().expect("rows");
    let application = Application::new(env!("CARGO_BIN_EXE_volterine-worker").into(), Vec::new());
    let catalog = application.catalog().expect("catalog");
    let parent = std::path::PathBuf::from(format!("/var/tmp/volterine-bench-{}", std::process::id()));
    std::fs::create_dir_all(&parent).expect("folder");
    let directory = Meter::took("write", || SampleResult::write(&parent, rows, catalog).expect("sample"));
    let design: Design =
        serde_json::from_str(&std::fs::read_to_string(directory.join("design.json")).expect("design")).expect("design");
    let size: u64 = std::fs::read_dir(directory.join("target/results/transient"))
        .expect("results")
        .map(|each| each.expect("entry").metadata().expect("metadata").len())
        .sum();
    println!("GATE disk: {:.2} MB", size as f64 / 1e6);
    let reader = ResultReader::default();
    let listed = Meter::took("open: summary", || reader.list(&directory, &design, catalog, &[]));
    let run = listed[0].run.clone();
    let columns: Vec<usize> = listed[0].signals.iter().map(|signal| signal.column).collect();
    let end = rows as f64 * 1e-9;
    let query = |columns: &[usize], from: f64, to: f64| -> ColumnQuery {
        serde_json::from_value(
            serde_json::json!({ "directory": directory, "analysis": "transient", "run": run,
            "columns": columns, "from": from, "to": to, "pixels": 858 }),
        )
        .expect("query")
    };
    Meter::took("open: whole window, 2 curves", || {
        reader.window(&query(&columns[..2], 0.0, end)).expect("window")
    });
    Meter::took("open: spread, 2 curves", || {
        reader.spread(&query(&columns[..2], 0.0, end)).expect("spread")
    });
    Meter::took("zoom to a tenth", || {
        reader
            .window(&query(&columns[..2], 0.4 * end, 0.5 * end))
            .expect("window")
    });
    Meter::took("zoom to a thousandth", || {
        reader
            .window(&query(&columns[..2], 0.4 * end, 0.401 * end))
            .expect("window")
    });
    Meter::took("add a curve: window", || {
        reader.window(&query(&columns[..3], 0.0, end)).expect("window")
    });
    Meter::took("add a curve: spread", || {
        reader.spread(&query(&columns[..3], 0.0, end)).expect("spread")
    });
    for text in ["mean(out1)", "maximum(out1)"] {
        for time in ["first", "again"] {
            let asked: ExpressionQuery = serde_json::from_value(serde_json::json!({ "directory": directory,
                "analysis": "transient", "run": run, "design": design, "text": text }))
            .expect("query");
            let answer = Meter::took(&format!("{text} {time}"), || {
                reader.measurement(&asked, catalog).expect("measured")
            });
            println!("  {}", serde_json::to_string(&answer).expect("answer"));
        }
    }
    let manifest = directory.join("target/results/transient/result.json");
    let done = std::fs::read_to_string(&manifest).expect("manifest");
    let going = done.replace("\"done\"", "\"running\"");
    assert_ne!(done, going);
    std::fs::write(&manifest, going).expect("manifest");
    let running = ["transient".to_string()];
    reader.list(&directory, &design, catalog, &running);
    Meter::took("summary during a run, 10 looks", || {
        for _ in 0..10 {
            reader.list(&directory, &design, catalog, &running);
        }
    });
    std::fs::write(&manifest, done).expect("manifest");
    let fresh = ResultReader::default();
    Meter::took("summary of a run, first look", || {
        fresh.list(&directory, &design, catalog, &running)
    });
    std::fs::remove_dir_all(&parent).expect("removed");
}
