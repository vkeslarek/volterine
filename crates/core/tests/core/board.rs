//! The board in `plots.json`, through the commands of opening and saving; the histogram and the scatter of curves
//! written by the test, held to closed forms, with no simulation.

use std::f64::consts::TAU;

use serde_json::{Value, json};
use volterine_core::design::Design;
use volterine_core::results::statistics::StatisticsQuery;

use crate::measure::{Shape, Signal, Written};
use crate::support::Bench;

/// A project in a folder of the test, and the commands on it.
struct Project {
    folder: tempfile::TempDir,
}

impl Project {
    /// An empty project.
    fn new() -> Project {
        let project = Project {
            folder: tempfile::tempdir().expect("a folder"),
        };
        let asked = json!({ "parent": project.folder.path(), "name": "boards" });
        Bench::application().call("create_project", asked).expect("made");
        project
    }

    /// Its folder.
    fn directory(&self) -> std::path::PathBuf {
        self.folder.path().join("boards")
    }

    /// Saves it, with `board` when there is one.
    fn save(&self, board: Option<Value>) {
        let mut asked = json!({ "directory": self.directory(), "design": Design::empty() });
        if let Some(board) = board {
            asked["board"] = board;
        }
        Bench::application().call("save_project", asked).expect("saved");
    }

    /// What opening it answers.
    fn open(&self) -> Value {
        let asked = json!({ "directory": self.directory() });
        Bench::application().call("open_project", asked).expect("opened")
    }

    /// The text of `plots.json`.
    fn file(&self) -> String {
        std::fs::read_to_string(self.directory().join("plots.json")).expect("a board")
    }
}

#[test]
fn the_board_goes_and_comes_one_curve_to_a_line() {
    let project = Project::new();
    assert_eq!(project.open()["board"], Value::Null);
    let board = json!({ "scroll": 40.0, "plots": [
        { "analysis": "transient", "title": "Output", "place": [0, 0, 6, 4],
          "curves": [{ "called": "out", "colour": 0 }, { "called": "in", "colour": 1 }] },
        { "curves": [] },
    ]});
    project.save(Some(board.clone()));
    let opened = project.open();
    assert_eq!(opened["board"], board);
    assert_eq!(opened["boardFault"], Value::Null);
    let file = project.file();
    let curves: Vec<&str> = file.lines().filter(|line| line.contains("\"called\"")).collect();
    assert_eq!(curves.len(), 2, "{file}");
    // A save that says nothing of the board leaves it.
    project.save(None);
    assert_eq!(project.file(), file);
}

#[test]
fn a_board_that_cannot_be_read_is_named_and_left() {
    let project = Project::new();
    for (text, said) in [
        ("{ half", "is not valid"),
        (
            r#"{"format":"volterine-board","version":9,"plots":[]}"#,
            "newer Volterine",
        ),
        (
            r#"{"format":"volterine-board","version":1,"plots":[{}]}"#,
            "is not valid",
        ),
        (r#"{"plots":[]}"#, "not a Volterine board"),
    ] {
        std::fs::write(project.directory().join("plots.json"), text).expect("written");
        let opened = project.open();
        let fault = opened["boardFault"].as_str().expect("a fault");
        assert!(fault.contains(said), "{text}: {fault}");
        assert_eq!(opened["board"], Value::Null);
        project.save(None);
        assert_eq!(project.file(), text);
        // What was only looked at leaves such a file; a changed board replaces a broken one, and a newer one only when
        // the person says so.
        let newer = opened["boardNewer"] == json!(true);
        let mut asked = json!({ "directory": project.directory(), "board": { "plots": [] } });
        let answer = Bench::application()
            .call("save_board", asked.clone())
            .expect("answered");
        assert_eq!(
            (answer["boardKept"].clone(), project.file()),
            (json!(true), text.to_string())
        );
        asked["boardChanged"] = json!(true);
        let answer = Bench::application()
            .call("save_board", asked.clone())
            .expect("answered");
        assert_eq!(answer["boardKept"], json!(newer), "{text}");
        assert_eq!(project.file() == text, newer);
        if newer {
            let mut replaced = asked;
            replaced["replaceBoard"] = json!(true);
            Bench::application().call("save_board", replaced).expect("replaced");
            assert_ne!(project.file(), text);
        }
    }
}

impl Written {
    /// What the statistics of `columns` in four bins answer.
    fn statistics(&self, columns: &[usize], range: Option<[f64; 2]>) -> Value {
        let query = StatisticsQuery {
            directory: self.folder.path().to_path_buf(),
            analysis: "transient".to_string(),
            run: self.run.clone(),
            columns: columns.to_vec(),
            bins: 4,
            from: range.map(|range| range[0]),
            to: range.map(|range| range[1]),
        };
        let answered = self.reader.statistics(&query).expect("answered");
        serde_json::to_value(answered).expect("JSON")
    }
}

impl Shape {
    /// The numbers of the list `value`.
    fn numbers(value: &Value) -> Vec<f64> {
        let list = value.as_array().expect("a list");
        list.iter().map(|each| each.as_f64().expect("a number")).collect()
    }
}

#[test]
fn a_histogram_shares_the_scale_between_the_levels() {
    // A ramp up to 4 over uneven steps fills four bins alike; a step that holds 1 then 3 fills two.
    let at = Shape::uneven(1.0, 101);
    let ramp: Vec<f64> = at.iter().map(|time| 4.0 * time).collect();
    let held: Vec<f64> = at.iter().map(|time| if *time <= at[50] { 1.0 } else { 3.0 }).collect();
    let mut holed = ramp.clone();
    holed[10] = f64::NAN;
    let written = Written::timed(
        &at,
        vec![
            Signal::of("ramp", "V", ramp),
            Signal::of("held", "V", held),
            Signal::of("holed", "V", holed),
        ],
    );
    let found = written.statistics(&[0], None);
    let histogram = &found["histogram"];
    assert_eq!(
        (histogram["low"].as_f64(), histogram["high"].as_f64()),
        (Some(0.0), Some(4.0))
    );
    for share in Shape::numbers(&histogram["shares"]) {
        assert!((share - 0.25).abs() < 1e-12, "{found}");
    }
    let found = written.statistics(&[1], None);
    let shares = Shape::numbers(&found["histogram"]["shares"]);
    // The one step between the two levels is shared by all the bins in between.
    let step = at[51] - at[50];
    assert!((shares[0] - at[50] - step / 4.0).abs() < 1e-12, "{found}");
    assert!((shares.iter().sum::<f64>() - 1.0).abs() < 1e-12, "{found}");
    // Between cursors, the ramp from 1 to 2 alone.
    let found = written.statistics(&[0], Some([0.5, 0.25]));
    assert!((found["histogram"]["low"].as_f64().expect("low") - 1.0).abs() < 1e-12);
    assert!((found["histogram"]["high"].as_f64().expect("high") - 2.0).abs() < 1e-12);
    let gaps = written.statistics(&[2], None)["histogram"]["gaps"]
        .as_f64()
        .expect("gaps");
    assert!((gaps - (at[11] - at[9])).abs() < 1e-12, "{gaps}");
}

#[test]
fn a_scatter_has_the_line_and_the_correlation_of_its_points() {
    let at = Shape::uneven(1.0, 20_001);
    let sine: Vec<f64> = at.iter().map(|time| (TAU * time).sin()).collect();
    let cosine: Vec<f64> = at.iter().map(|time| (TAU * time).cos()).collect();
    let line: Vec<f64> = sine.iter().map(|value| 1.0 - 2.0 * value).collect();
    let flat = vec![0.1; at.len()];
    let written = Written::timed(
        &at,
        vec![
            Signal::of("sine", "V", sine),
            Signal::of("line", "V", line),
            Signal::of("cosine", "V", cosine),
            Signal::of("flat", "V", flat),
        ],
    );
    let close = |value: &Value, expected: f64| {
        let value = value.as_f64().expect("a number");
        assert!((value - expected).abs() < 1e-6, "{value} and {expected}");
    };
    let found = written.statistics(&[0, 1], None);
    let scatter = &found["scatter"];
    close(&scatter["line"]["slope"], -2.0);
    close(&scatter["line"]["intercept"], 1.0);
    close(&scatter["line"]["correlation"], -1.0);
    assert_eq!(scatter["points"], json!(20_001));
    assert!(Shape::numbers(&scatter["x"]).len() <= 4000);
    // A circle: no line rises through it.
    let circle = written.statistics(&[0, 2], None);
    close(&circle["scatter"]["line"]["slope"], 0.0);
    close(&circle["scatter"]["line"]["correlation"], 0.0);
    // A level has no correlation, and nothing rises from it.
    assert_eq!(
        written.statistics(&[0, 3], None)["scatter"]["line"]["correlation"],
        Value::Null
    );
    assert_eq!(written.statistics(&[3, 0], None)["scatter"]["line"], Value::Null);
    assert!(written.statistics(&[0, 1], Some([2.0, 3.0]))["reason"].is_string());
    // Between two rows the curves have values still.
    let between = written.statistics(&[0, 1], Some([at[10] + 1e-6, at[10] + 2e-6]));
    assert_eq!(between["scatter"]["points"], json!(2), "{between}");
    // A peak of one row is among the points a plot is given.
    let mut spiked = vec![0.0; at.len()];
    spiked[12_345] = 5.0;
    let written = Written::timed(
        &at,
        vec![Signal::of("ramp", "V", at.clone()), Signal::of("spike", "V", spiked)],
    );
    let found = written.statistics(&[0, 1], None);
    assert!(Shape::numbers(&found["scatter"]["y"]).contains(&5.0));
    assert!(Shape::numbers(&found["scatter"]["x"]).len() <= 4000);
}
