//! The parts that are filled in as a table. One sheet holds every one of them, run once and held to the closed forms;
//! then what a table or a file of one is refused for.

use std::collections::BTreeSet;

use serde_json::{Value, json};
use volterine_core::design::{Analysis, Design};
use volterine_core::generator::Generator;

use crate::logic::Curves;
use crate::support::{Bench, Drawing};

/// A sheet being filled: each part below the last, wired by the names of its nets.
struct Sheet {
    /// The drawing.
    drawing: Drawing,
    /// How many parts have been placed.
    placed: i32,
}

impl Sheet {
    /// An empty sheet.
    fn new() -> Sheet {
        Sheet {
            drawing: Drawing::new(),
            placed: 0,
        }
    }

    /// Places `part` as `name` with `params`, each of its `ports` on the net beside it.
    fn part(mut self, name: &str, part: &str, params: &[(&str, &str)], ports: &[(&str, &str)]) -> Sheet {
        let at = [24 * (self.placed % 6), 20 * (self.placed / 6)];
        self.placed += 1;
        let mut drawing = self.drawing.part(name, part, at);
        for (param, value) in params {
            drawing = drawing.set(name, param, value);
        }
        for (port, net) in ports {
            drawing = drawing.net(net, &[&format!("{name}.{port}")]);
        }
        self.drawing = drawing;
        self
    }

    /// Probes the net of the terminal `id` as `name`.
    fn read(mut self, name: &str, id: &str) -> Sheet {
        self.drawing = self.drawing.voltage(name, id);
        self
    }

    /// Every part of the two groups of tables, fed by a ramp from -2 that passes 0 at 2 ms, a constant and a clock.
    fn every() -> Sheet {
        let points = ("points", "-1 0, 0 2, 1 1");
        Sheet::new()
            .part(
                "S1",
                "signal-ramp",
                &[("slope", "1k"), ("initial", "-2"), ("final_value", "")],
                &[("y", "rmp")],
            )
            .part("S2", "signal-constant", &[("value", "0.5")], &[("y", "half")])
            .part("S3", "signal-constant", &[("value", "1")], &[("y", "one")])
            .part("Li", "lookup-table", &[points], &[("u", "rmp"), ("y", "lin")])
            .read("lin", "Li.y")
            .part(
                "Sm",
                "lookup-table",
                &[points, ("between", "Smooth"), ("outside", "Extend")],
                &[("u", "rmp"), ("y", "smo")],
            )
            .read("smo", "Sm.y")
            .part(
                "Ne",
                "lookup-table",
                &[points, ("between", "Nearest")],
                &[("u", "rmp"), ("y", "nea")],
            )
            .read("nea", "Ne.y")
            .part(
                "Tw",
                "lookup-table-two",
                &[],
                &[("u1", "rmp"), ("u2", "half"), ("y", "two")],
            )
            .read("two", "Tw.y")
            .part("V1", "voltage-dc", &[("dc", "5")], &[("p", "src"), ("n", "gnd")])
            .part("R1", "resistor", &[("r", "1k")], &[("p", "src"), ("n", "res")])
            .part("Nl", "table-resistor", &[], &[("p", "res"), ("n", "gnd")])
            .read("res", "Nl.p")
            .part(
                "Ft",
                "from-table",
                &[("points", "0 1, 1m 3, 3m 3, 4m -1")],
                &[("y", "fro")],
            )
            .read("fro", "Ft.y")
            .part(
                "Fh",
                "from-table",
                &[("points", "0 1, 1m 5, 2m 1"), ("between", "Hold"), ("at_end", "Repeat")],
                &[("y", "rep")],
            )
            .read("rep", "Fh.y")
            // A jump between two long lines, read smoothly.
            .part(
                "Fj",
                "from-table",
                &[("points", "0 0, 1m 1, 1.001m -1, 3m 0"), ("between", "Smooth")],
                &[("y", "jmp")],
            )
            .read("jmp", "Fj.y")
            .part("Ff", "from-table", &[], &[("y", "fil")])
            .read("fil", "Ff.y")
            .part(
                "Ss",
                "state-space",
                &[
                    ("a", "0 1; -1000000 -2000"),
                    ("b", "0 1000000"),
                    ("c", "1 0"),
                    ("start", "Held"),
                ],
                &[("u", "one"), ("y", "ssp")],
            )
            .read("ssp", "Ss.y")
            .part("Sr", "state-space", &[], &[("u", "one"), ("y", "ssr")])
            .read("ssr", "Sr.y")
            .part(
                "Ck",
                "clock",
                &[("frequency", "1k"), ("delay", "0.5m")],
                &[("q", "clk")],
            )
            .part("Hi", "logic-constant", &[("level", "High")], &[("q", "high")])
            .part("Lo", "logic-constant", &[("level", "Low")], &[("q", "low")])
            .part(
                "Co",
                "counter",
                &[("bits", "3")],
                &[
                    ("clk", "clk"),
                    ("reset", "low"),
                    ("enable", "high"),
                    ("up", "high"),
                    ("q", "cnt"),
                ],
            )
            .part(
                "Rm",
                "rom",
                &[("contents", "7 0x20 5")],
                &[("address", "cnt"), ("data", "word")],
            )
            .read("word", "Rm.data")
            // A bus of one bit is one wire: a data bit, then an address bit.
            .part(
                "Rd",
                "rom",
                &[("data_bits", "1"), ("contents", "1 0 1")],
                &[("address", "cnt"), ("data", "bit")],
            )
            .read("bit", "Rd.data")
            .part(
                "Ra",
                "rom",
                &[("address_bits", "1"), ("data_bits", "1"), ("contents", "0 1")],
                &[("address", "clk"), ("data", "echo")],
            )
            .read("echo", "Ra.data")
            .part(
                "Tt",
                "truth-table",
                &[("outputs", "0010")],
                &[("a[0]", "high"), ("a[1]", "clk"), ("y", "tru")],
            )
            .read("tru", "Tt.y")
            .part(
                "Sa",
                "state-machine",
                &[("table", "0 1 0; 1 2 1; 2 0 0")],
                &[
                    ("clk", "clk"),
                    ("reset", "low"),
                    ("x", "high"),
                    ("y", "won"),
                    ("state", "stt"),
                ],
            )
            // Its x rises at the very instant of its clock, from a second clock set to meet it; state 1 is final.
            .part(
                "Ct",
                "clock",
                &[("frequency", "1k"), ("delay", "0.5m")],
                &[("q", "met")],
            )
            .part(
                "Sb",
                "state-machine",
                &[("table", "0 1 0; 1 1 1")],
                &[("clk", "clk"), ("reset", "low"), ("x", "met"), ("state", "stb")],
            )
            .read("stb", "Sb.state")
            .read("lit", "Sa.y")
            .read("stt", "Sa.state")
    }
}

/// The project of a drawing, with the file of its table taken.
struct Filled;

impl Filled {
    /// The curves of `design`, its part `Ff` reading `file`.
    fn run(mut design: Design, stop: &str, file: &str) -> Curves {
        design.run.analysis = Analysis::Transient;
        design.run.transient.stop = stop.to_string();
        design.run.transient.max_step = "20u".to_string();
        let folder = tempfile::tempdir().expect("a folder");
        let application = Bench::application();
        let directory = Bench::project(application, folder.path(), "tables", &design);
        let value = Filled::take(&directory, "FromTable", "points", "drive.csv", file).expect("the file reads");
        let placed = design.components.iter_mut().find(|each| each.name == "Ff").expect("Ff");
        placed.params.insert("points".to_string(), value);
        let saved = Bench::call(
            application,
            "save_project",
            json!({ "directory": directory, "design": design }),
        );
        assert_eq!(saved["issues"], json!([]));
        let curves = Curves::read(&Bench::result(application, &directory));
        // A file edited by hand leaves the result told as old, as a changed drawing does.
        let stale = || Bench::summary(application, &directory, "transient")["stale"].clone();
        assert_eq!(stale(), json!(false));
        let copied = std::path::Path::new(&directory).join("tables/drive.csv");
        std::fs::write(copied, "0 1\n1 2\n").expect("written");
        assert_eq!(stale(), json!(true));
        curves
    }

    /// The value a param holds once `text` is taken into the project.
    fn take(directory: &str, model: &str, param: &str, name: &str, text: &str) -> Result<String, String> {
        let arguments = json!({ "directory": directory, "model": model, "param": param, "name": name, "text": text });
        Bench::application()
            .call("take_table_file", arguments)
            .map(|answer| {
                let value = answer["value"].as_str();
                value
                    .unwrap_or_else(|| panic!("`{text}` is not taken: {answer}"))
                    .to_string()
            })
            .map_err(|refusal| refusal.message)
    }
}

#[test]
fn every_table_part_keeps_its_closed_form() {
    let drawing = Sheet::every().drawing;
    let groups = ["Lookup tables", "Tables of logic"];
    let used: BTreeSet<&str> = drawing
        .design
        .components
        .iter()
        .map(|each| each.part.as_str())
        .collect();
    let parts = Bench::catalog().palette.parts.iter();
    let untried: Vec<&str> = parts
        .filter(|part| groups.contains(&part.group.as_str()) && !used.contains(part.id.as_str()))
        .map(|part| part.id.as_str())
        .collect();
    assert!(untried.is_empty(), "{untried:?}");

    let file = "time [ms]; level [mV]\n0; 500\n2; 2500\n";
    let curves = Filled::run(drawing.design, "4m", file);
    let mut wrong = Vec::new();
    // At 0.25, 0.75, 1.25, ... ms the ramp is -1.75, -1.25, ..., 1.75, the clock is low and then high in each ms.
    for quarter in [1.0, 3.0, 5.0, 7.0, 9.0, 11.0, 13.0, 15.0] {
        let time = quarter * 0.25e-3;
        let ramp: f64 = -2.0 + quarter * 0.25;
        let linear = if ramp < -1.0 {
            0.0
        } else if ramp < 0.0 {
            2.0 * (ramp + 1.0)
        } else {
            (2.0 - ramp).max(1.0)
        };
        // Cubic between the points, with the slopes 2, 0 and -1 at them: level where the lines turn.
        let smooth = if ramp < -1.0 {
            2.0 * (ramp + 1.0)
        } else if ramp > 1.0 {
            1.0 - (ramp - 1.0)
        } else {
            let from_low = ramp < 0.0;
            let f: f64 = if from_low { ramp + 1.0 } else { ramp };
            let (low, high, slope_low, slope_high) = if from_low {
                (0.0, 2.0, 2.0, 0.0)
            } else {
                (2.0, 1.0, 0.0, -1.0)
            };
            let (square, cube) = (f * f, f * f * f);
            (2.0 * cube - 3.0 * square + 1.0) * low
                + (cube - 2.0 * square + f) * slope_low
                + (3.0 * square - 2.0 * cube) * high
                + (cube - square) * slope_high
        };
        let nearest = if ramp < -0.5 {
            0.0
        } else if ramp < 0.5 {
            2.0
        } else {
            1.0
        };
        let seconds = time * 1e3;
        let table = if time < 1e-3 {
            1.0 + 2.0 * seconds
        } else if time < 3e-3 {
            3.0
        } else {
            3.0 - 4.0 * (seconds - 3.0)
        };
        let ms = seconds.floor() as i32;
        let forms = [
            ("lin", linear),
            ("smo", smooth),
            ("nea", nearest),
            ("two", 2.0 * ramp.clamp(0.0, 1.0) + 0.5),
            // 5 V behind 1 kohm into 1 mA/V, which goes on past 1 V.
            ("res", 2.5),
            ("fro", table),
            ("rep", if ms % 2 == 0 { 1.0 } else { 5.0 }),
            // 0.5 V to 2.5 V over 2 ms, from the file in ms and mV.
            ("fil", (0.5 + seconds).min(2.5)),
            // A step into 1 / (s / 1000 + 1) squared, and into a first order that rests.
            ("ssp", 1.0 - (1.0 + 1000.0 * time) * (-1000.0 * time).exp()),
            ("ssr", 1.0),
        ];
        let jumped = curves.between("jmp", time);
        if jumped.abs() > 1.0 {
            wrong.push(format!("jmp at {time}: {jumped} leaves the points"));
        }
        for (name, wanted) in forms {
            let found = curves.between(name, time);
            if (found - wanted).abs() > 3e-3 {
                wrong.push(format!("{name} at {time}: {found}, not {wanted}"));
            }
        }
    }
    // The clock rises at 0.5, 1.5, 2.5 and 3.5 ms: the counter and the machine have then gone 1 to 4 steps.
    for (rises, time) in [(0, 0.25e-3), (1, 1.25e-3), (2, 2.25e-3), (3, 3.25e-3), (4, 3.75e-3)] {
        let not_clock = if time > 3.6e-3 { 0.0 } else { 1.0 };
        let state = f64::from(rises % 3);
        let forms = [
            ("word", [7.0, 32.0, 5.0, 0.0, 0.0][rises as usize]),
            ("tru", not_clock),
            ("bit", [1.0, 0.0, 1.0, 0.0, 0.0][rises as usize]),
            ("echo", 1.0 - not_clock),
            // The new level of x takes it to state 1 at the first rise; the old one would leave it at 0 for ever.
            ("stb", if rises == 0 { 0.0 } else { 1.0 }),
            ("stt", state),
            ("lit", f64::from(u8::from(rises % 3 == 1))),
        ];
        for (name, wanted) in forms {
            let found = curves.between(name, time);
            if (found - wanted).abs() > 1e-9 {
                wrong.push(format!("{name} at {time}: {found}, not {wanted}"));
            }
        }
    }
    assert!(wrong.is_empty(), "{}", wrong.join("\n"));
}

#[test]
fn a_table_that_cannot_be_is_refused_at_its_part() {
    let cases = [
        (
            "lookup-table",
            "points",
            "0 0, 2 1, 1 2",
            "`points`: row 3 is at 1, below row 2 at 2: sort the rows",
        ),
        (
            "lookup-table",
            "points",
            "0 0, 0 1",
            "`points`: rows 1 and 2 are both at 0: give the second a larger one",
        ),
        ("lookup-table", "points", "0 0", "`points` needs at least 2 rows"),
        (
            "from-table",
            "points",
            "-1m 0, 1m 1",
            "`points`: row 1 is at -1m: the first may not be below 0",
        ),
        (
            "lookup-table",
            "points",
            "0 0, ? 1",
            "`points`: row 2, column 1 is empty",
        ),
        (
            "state-space",
            "b",
            "1 2",
            "`b` has 2 rows and needs 1, as many as `a` has",
        ),
        (
            "lookup-table-two",
            "values",
            "0 1 2; 3 4 5",
            "`values`: row 1 has 3 numbers and needs 2, one for each row of `columns`",
        ),
        (
            "state-machine",
            "table",
            "0 2 0; 1 0 1",
            "state 0 goes to state 2, and there are 2, from 0",
        ),
        ("truth-table", "outputs", "01?1", "row 3 (inputs 10) has no output"),
        (
            "truth-table",
            "outputs",
            "0!11",
            "row 2 (inputs 01) has two different outputs",
        ),
        (
            "truth-table",
            "outputs",
            "01",
            "the truth table has 2 rows and 2 inputs have 4: fill in every row",
        ),
        (
            "rom",
            "contents",
            "0 256",
            "the word at address 1 is 256: with 8 data bits it goes up to 255",
        ),
        (
            "rom",
            "contents",
            "1 2 3 4 5 6 7 8 9",
            "9 words, and 3 address bits reach 8",
        ),
    ];
    for (part, param, value, said) in cases {
        let drawing = Sheet::new().part("X1", part, &[(param, value)], &[]).drawing;
        let source = Generator::new(Bench::catalog()).generate(&drawing.design, "design");
        let messages: Vec<&str> = source.issues.iter().map(|issue| issue.message.as_str()).collect();
        let wanted = format!("X1: {said}");
        assert!(messages.contains(&wanted.as_str()), "{part}: {messages:?}");
    }

    // A table told to stop the run does.
    let mut stops = Sheet::new()
        .part("S1", "signal-constant", &[("value", "2")], &[("y", "two")])
        .part(
            "Li",
            "lookup-table",
            &[("outside", "Stop")],
            &[("u", "two"), ("y", "won")],
        )
        .drawing
        .design;
    stops.run.analysis = Analysis::Op;
    let folder = tempfile::tempdir().expect("a folder");
    let application = Bench::application();
    let directory = Bench::project(application, folder.path(), "stops", &stops);
    let start = Bench::call(application, "start_run", json!({ "directory": directory }));
    let job = Bench::finish(application, &start);
    let messages = job["issues"].to_string();
    assert!(
        messages.contains("Li") && messages.contains("outside the table"),
        "{job}"
    );
}

/// What is typed, pasted or put in a file reads by one rule, and what may be read two ways is asked.
#[test]
fn numbers_read_the_same_however_they_come_and_are_never_guessed() {
    let ask = |model: &str, param: &str, column: usize, inputs: Option<usize>, typed: bool, text: &str| {
        let mut arguments = json!({ "model": model, "param": param, "column": column, "text": text });
        arguments["inputs"] = json!(inputs);
        arguments["typed"] = json!(typed);
        Bench::application()
            .call("read_numbers", arguments)
            .map_err(|refusal| refusal.message)
    };
    let read = |model: &str, param: &str, column: usize, inputs: Option<usize>, text: &str| {
        ask(model, param, column, inputs, false, text).map(|answer| answer["rows"].clone())
    };
    let points = |column: usize, text: &str| read("LookupTable", "points", column, None, text);
    let list = |text: &str| read("StateSpace", "b", 0, None, text);
    let truth = |text: &str| read("TruthTable", "outputs", 0, Some(2), text);
    let typed = |text: &str| ask("LookupTable", "points", 0, None, true, text);
    let ways = |answer: Result<Value, String>| {
        let answer = answer.expect("read");
        assert!(answer["readings"].is_array(), "{answer}");
        let ways = answer["readings"].as_array().expect("several readings");
        ways.iter()
            .map(|way| way["said"].as_str().expect("said").to_string())
            .collect::<Vec<_>>()
    };

    // A typed cell is one number: its comma is decimal or of thousands, never between two cells.
    for (text, meant) in [
        ("1,5", "1.5"),
        ("0,5", "0.5"),
        ("1.234,56", "1234.56"),
        ("1,234.56", "1234.56"),
    ] {
        assert_eq!(
            typed(text).map(|answer| answer["rows"].clone()),
            Ok(json!([[meant]])),
            "{text}"
        );
    }
    assert_eq!(ways(typed("1,234")), ["`1,234` is 1234", "`1,234` is 1.234"]);
    assert!(typed("1,5 2,5").expect_err("refused").contains("`1,5 2,5` is no value"));
    // A pasted column that could be decimals or two columns is asked, in a matrix too.
    let either = ["`0,5` is 0.5", "`0,5` is 0 and 5"];
    assert_eq!(
        ways(ask("LookupTable", "points", 0, None, false, "0,5\n1,5\n2,5")),
        either
    );
    assert_eq!(ways(ask("StateSpace", "a", 0, None, false, "0,5\n1,5")), either);
    // Where only one reading fits, it is used.
    assert_eq!(points(0, "0\t0,5\n1,5\t2\n"), Ok(json!([["0", "0.5"], ["1.5", "2"]])));
    assert_eq!(points(0, "0,5;1k"), Ok(json!([["0.5", "1k"]])));
    assert_eq!(points(0, "1,5 2,5"), Ok(json!([["1.5", "2.5"]])));
    assert_eq!(list("0,5\n1,5"), Ok(json!([["0.5"], ["1.5"]])));
    assert_eq!(list("1,2,3"), Ok(json!([["1"], ["2"], ["3"]])));
    // A point beside it says what a comma is, and a comma what a point is.
    assert_eq!(
        points(0, "0.5\t1,234\n1.5\t2,345"),
        Ok(json!([["0.5", "1234"], ["1.5", "2345"]]))
    );
    assert_eq!(points(0, "0,5\t1.234"), Ok(json!([["0.5", "1234"]])));
    // A point alone is the decimal mark, as in MSL. How a text was read is told: its columns and what a comma was.
    for (text, meant, told) in [
        ("1.234\t5", json!([["1.234", "5"]]), "2 columns, tab between"),
        (
            "0,5;1k",
            json!([["0.5", "1k"]]),
            "2 columns, semicolon between, comma decimal",
        ),
        (
            "1,5 2",
            json!([["1.5", "2"]]),
            "2 columns, blank between, comma decimal",
        ),
        (
            "0,1.5\n1,2.5",
            json!([["0", "1.5"], ["1", "2.5"]]),
            "2 columns, comma between",
        ),
        (
            "0.5\t1,234",
            json!([["0.5", "1234"]]),
            "2 columns, tab between, comma of thousands",
        ),
    ] {
        let answer = ask("LookupTable", "points", 0, None, false, text).expect("read");
        assert_eq!((&answer["rows"], &answer["read"]), (&meant, &json!(told)), "{text}");
    }
    // A comment has a blank or a word after its mark; an error of a spreadsheet is a fault at its cell.
    assert_eq!(points(0, "# time, value\n0 1"), Ok(json!([["0", "1"]])));
    for error in ["#N/A", "#DIV/0!", "###"] {
        let said = points(0, &format!("0 1\n{error} 2\n2 3")).expect_err("refused");
        assert!(said.starts_with("pasted line 2, column 1:"), "{said}");
    }
    // Empty cells keep their places.
    assert_eq!(points(0, "1\t\n\t3"), Ok(json!([["1", ""], ["", "3"]])));
    // A header's unit counts, after a byte order mark too.
    let timed = read("FromTable", "points", 0, None, "\u{feff}time [ms]\tv\n2\t5\n");
    assert_eq!(timed, Ok(json!([["0.002", "5"]])));
    // What does not fit is refused with the counts.
    let wide = "the pasted rows have 2 columns, and the table has room for 1";
    assert_eq!(points(1, "1\t2\n3\t4"), Err(wide.to_string()));
    let narrow = "pasted row 1 has 4 columns: 2 inputs and 1 output are 3, or the output alone 1";
    assert_eq!(truth("a b c y\n0 0 0 0"), Err(narrow.to_string()));
    assert_eq!(truth("a b y\n0 1 1"), Ok(json!([["0", "1", "1"]])));
}

#[test]
fn a_file_of_a_table_is_taken_with_its_units_and_told_when_it_is_gone_or_changed() {
    let application = Bench::application();
    let folder = tempfile::tempdir().expect("a folder");
    let drawing = Sheet::new().part("Ff", "from-table", &[], &[("y", "won")]).drawing;
    let mut design = drawing.design;
    let directory = Bench::project(application, folder.path(), "file", &design);
    let take = |name: &str, text: &str| Filled::take(&directory, "FromTable", "points", name, text);
    let read = |value: &str| {
        let arguments = json!({ "directory": directory, "model": "FromTable", "param": "points", "value": value });
        application
            .call("table_file", arguments)
            .map_err(|refusal| refusal.message)
    };

    let wrong = take("t.csv", "time [ms],v\n0,1\n1,one\n").expect_err("refused");
    assert_eq!(wrong, "`t.csv`, line 3: `1,one` is not all numbers");
    let unit = take("t.csv", "time [V],v\n0,1\n").expect_err("refused");
    assert_eq!(unit, "`t.csv`, line 1: column 1 is in V, and the table takes s");

    // A first row that may be data is never dropped.
    for (text, said) in [
        ("0;n/a\n1;2\n", "`t.csv`, line 1: `0;n/a` is not all numbers"),
        ("O,1\n1,2\n", "`t.csv`, line 1: `O,1` is not all numbers"),
        ("0\t\n1\t2\n", "`t.csv`, line 1: column 2 is empty"),
    ] {
        assert_eq!(take("t.csv", text), Err(said.to_string()));
    }
    // A byte order mark hides no row.
    let marked = take("bom.csv", "\u{feff}0,1\n1,3\n").expect("taken");
    let arguments = json!({ "directory": directory, "model": "FromTable", "param": "points", "value": marked });
    let kept = Bench::call(application, "table_file", arguments);
    assert_eq!(kept["grid"], json!("0 1, 1 3"));
    assert_eq!(kept["read"], json!("2 columns, comma between"));
    let rom = |text: &str| Filled::take(&directory, "Rom", "contents", "rom.hex", text);
    let addresses = rom("0;0A\n1;1F\n").expect_err("refused");
    assert!(addresses.contains("counts up from 0 like addresses"), "{addresses}");
    for header in ["address,data", "address,word"] {
        rom(&format!("{header}\n0,10\n1,31\n")).expect("a header");
    }
    let named = rom("address,word\n0, 0A\n1, 1F\n").expect("taken");
    let arguments = json!({ "directory": directory, "model": "Rom", "param": "contents", "value": named });
    let held = Bench::call(application, "table_file", arguments);
    assert_eq!(held["grid"], json!("10 31"));
    // A file that reads two ways is asked, and the choice stays with the part.
    let matrix = |reading: Option<&str>| {
        let arguments = json!({ "directory": directory, "model": "StateSpace", "param": "a", "name": "a.csv",
            "text": "0,5\n1,5\n", "reading": reading });
        Bench::call(application, "take_table_file", arguments)
    };
    assert_eq!(matrix(None)["readings"].as_array().map(Vec::len), Some(2));
    let chosen = matrix(Some("comma"))["value"].as_str().expect("a value").to_string();
    assert!(chosen.ends_with(":comma"), "{chosen}");
    let arguments = json!({ "directory": directory, "model": "StateSpace", "param": "a", "value": chosen });
    assert_eq!(
        Bench::call(application, "table_file", arguments)["grid"],
        json!("0.5; 1.5")
    );
    // The rows of a file that cannot be are told by their lines.
    for (text, said) in [
        (
            "t,v\n0,0\n\n2,1\n1,2\n",
            "row 3 is at 1, below row 2 at 2: sort the rows (`tables/bad.csv`, line 5)",
        ),
        ("\u{feff}0;1\n", "needs at least 2 rows (`tables/bad.csv`, line 1)"),
    ] {
        let placed = Filled::take(&directory, "FromTable", "points", "bad.csv", text).expect("it reads");
        design.components[0].params.insert("points".to_string(), placed);
        let saved = Bench::call(
            application,
            "save_project",
            json!({ "directory": directory, "design": design }),
        );
        let message = saved["issues"][0]["message"].as_str().expect("a fault").to_string();
        assert!(message.ends_with(said), "{message}");
        assert_eq!(saved["issues"].as_array().map(Vec::len), Some(1), "{saved}");
        std::fs::remove_file(std::path::Path::new(&directory).join("tables/bad.csv")).expect("removed");
    }

    let value = take("a/t.csv", "# from a scope\ntime (us)\tv\n0\t1\n5\t2k\n").expect("taken");
    assert!(value.starts_with("file:tables/t.csv#"), "{value}");
    let held: Value = json!({ "grid": "0 1, 0.000005 2000", "changed": false, "read": "2 columns, tab between" });
    assert_eq!(read(&value), Ok(held));
    // Another file of the same name is kept beside it.
    let second = take("t.csv", "0,1\n1,2\n").expect("taken");
    assert!(second.starts_with("file:tables/t-2.csv#"), "{second}");

    design.components[0].params.insert("points".to_string(), value.clone());
    let path = std::path::Path::new(&directory).join("tables/t.csv");
    std::fs::write(&path, "0 1\n1 4\n").expect("written");
    assert_eq!(
        read(&value),
        Ok(json!({ "grid": "0 1, 1 4", "changed": true, "read": "2 columns, blank between" }))
    );
    let save = |design: &Design| {
        Bench::call(
            application,
            "save_project",
            json!({ "directory": directory, "design": design }),
        )
    };
    assert_eq!(save(&design)["issues"], json!([]));
    let source = std::fs::read_to_string(std::path::Path::new(&directory).join("src/lib.msl")).expect("a source");
    assert!(source.contains("points: [(0.0, 1.0), (1.0, 4.0)]"), "{source}");

    std::fs::remove_file(&path).expect("removed");
    let gone = "the file `tables/t.csv` is gone";
    assert_eq!(read(&value), Err(gone.to_string()));
    assert_eq!(save(&design)["issues"][0]["message"], json!(format!("Ff: {gone}")));
    let opened = Bench::call(application, "open_project", json!({ "directory": directory }));
    assert_eq!(opened["design"]["components"][0]["params"]["points"], json!(value));
}
