//! The analyses of the catalog, each against numbers worked out by hand: noise, S parameters, poles and zeros,
//! transfer function, sensitivity and periodic steady state, with the forms that fill them and what stops them.

use std::f64::consts::{PI, TAU};
use std::ops::ControlFlow;

use serde_json::{Value, json};
use volterine_core::application::Application;
use volterine_core::design::{Analysis, Design, Measures, Probe};
use volterine_core::piperine::{OutputColumn, Piperine, RowSink, RunControl, RunOrder};

use crate::support::{Bench, Drawing};

/// Boltzmann's constant as `std::spice` has it, and the temperature of the runs, 27 degrees Celsius.
const BOLTZMANN: f64 = 1.380_648_52e-23;
const KELVIN: f64 = 300.15;

/// A project under test.
struct Trial {
    /// The application.
    application: &'static Application,
    /// Where the project is.
    directory: String,
    /// The folder that holds it.
    _parent: tempfile::TempDir,
}

impl Trial {
    /// A project of `design`.
    fn of(design: &Design) -> Trial {
        let application = Bench::application();
        let parent = tempfile::tempdir().expect("a folder");
        let directory = Bench::project(application, parent.path(), "trial", design);
        Trial {
            application,
            directory,
            _parent: parent,
        }
    }

    /// Runs `analysis` of `drawing` with a voltage probe at `output`, typing `fields` into its form.
    fn ran(drawing: Drawing, output: &str, analysis: Analysis, fields: &[(&str, &str)]) -> (Trial, Value) {
        let design = Trial::asked(drawing, output, analysis, fields);
        let trial = Trial::of(&design);
        let start = Bench::call(trial.application, "start_run", json!({ "directory": trial.directory }));
        let answer = Bench::finish(trial.application, &start);
        assert_eq!(answer["state"], "done", "{analysis:?}: {answer}");
        let summary = Bench::summary(trial.application, &trial.directory, analysis.simulator_name());
        (trial, summary)
    }

    /// `drawing` with a voltage probe at `output`, set to run `analysis` with `fields` typed.
    fn asked(drawing: Drawing, output: &str, analysis: Analysis, fields: &[(&str, &str)]) -> Design {
        let at = drawing.terminal(output).at;
        let mut design = drawing.design;
        design.probes.push(Probe {
            id: String::new(),
            name: "vout".to_string(),
            measures: Measures::Voltage,
            terminal: None,
            at: Some(at),
        });
        design.run.analysis = analysis;
        let typed = fields
            .iter()
            .map(|(name, value)| ((*name).to_string(), (*value).to_string()));
        design.run.fields.insert(analysis, typed.collect());
        design
    }

    /// The scale and the values of the signal `name`, then its degrees when it has a phase.
    fn signal(&self, summary: &Value, name: &str) -> Vec<Vec<f64>> {
        let signals = summary["signals"].as_array().expect("signals");
        let found = signals.iter().find(|signal| signal["name"] == name);
        let signal = found.unwrap_or_else(|| panic!("no {name} in {summary}"));
        let mut wanted = vec![signal["column"].as_u64().expect("a column")];
        wanted.extend(signal["phase"].as_u64());
        Bench::columns(self.application, &self.directory, summary, &wanted)
    }

    /// The row of the table that starts with `first`.
    /// The field `id` of a form.
    fn field(form: &Value, id: &str) -> Value {
        let fields = form["fields"].as_array().expect("fields");
        fields
            .iter()
            .find(|field| field["id"] == id)
            .expect("the field")
            .clone()
    }

    /// The row of a table that begins with `first`.
    fn row(summary: &Value, first: &str) -> Vec<Value> {
        let rows = summary["table"]["rows"].as_array().expect("a table");
        let found = rows.iter().find(|row| row[0] == first);
        found
            .unwrap_or_else(|| panic!("no {first} in {summary}"))
            .as_array()
            .expect("a row")
            .clone()
    }

    /// The number of a cell.
    fn number(cell: &Value) -> f64 {
        cell.as_f64().unwrap_or_else(|| panic!("no number: {cell}"))
    }

    /// What the form of `analysis` of `design` says.
    fn form(design: &Design, analysis: &str) -> Value {
        let application = Bench::application();
        let answer = Bench::call(application, "analysis_forms", json!({ "design": design }));
        let forms = answer["forms"].as_array().expect("forms");
        let found = forms.iter().find(|form| form["analysis"] == analysis);
        found.expect("the analysis").clone()
    }

    /// Holds a row of poles and zeros.
    fn holds_root(row: &Value, kind: &str, real: f64, imaginary: f64) {
        assert_eq!(row[0], kind, "{row}");
        let size = real.hypot(imaginary);
        assert!(
            (Trial::number(&row[1]) - real).abs() < 1e-6 * size,
            "{row} is not {real} {imaginary}"
        );
        assert!(
            (Trial::number(&row[2]) - imaginary).abs() < 1e-6 * size,
            "{row} is not {real} {imaginary}"
        );
        Near::relative(Trial::number(&row[3]), size / TAU, 1e-6, "the frequency");
        Near::relative(Trial::number(&row[4]), -real / size, 1e-6, "the damping");
    }

    /// The least and the greatest of the values at times of `from` or later.
    fn reach(columns: &[Vec<f64>], from: f64) -> (f64, f64) {
        let kept = columns[0].iter().zip(&columns[1]).filter(|(time, _)| **time >= from);
        kept.fold((f64::INFINITY, f64::NEG_INFINITY), |(least, greatest), (_, value)| {
            (least.min(*value), greatest.max(*value))
        })
    }

    /// The messages of the problems of a form.
    fn problems(design: &Design, analysis: &str) -> Vec<String> {
        let form = Trial::form(design, analysis);
        let problems = form["problems"].as_array().expect("problems");
        problems
            .iter()
            .map(|problem| problem["message"].as_str().expect("a message").to_string())
            .collect()
    }
}

/// Holds `value` to `expected` within `tolerance` of it.
struct Near;

impl Near {
    /// Relative.
    fn relative(value: f64, expected: f64, tolerance: f64, what: &str) {
        let scale = expected.abs();
        assert!(
            (value - expected).abs() <= tolerance * scale,
            "{what}: {value} is not {expected}"
        );
    }
}

#[test]
fn the_noise_of_an_rc_is_kt_over_c() {
    let fields = [("from", "1"), ("to", "1G"), ("per_decade", "100")];
    let (trial, summary) = Trial::ran(Circuits::low_pass(), "C1.p", Analysis::Noise, &fields);
    let corner = 1.0 / (TAU * 1e3 * 1e-9);
    let band = ((1e9 / corner).atan() - (1.0 / corner).atan()) * 2.0 / PI;
    let expected = (BOLTZMANN * KELVIN / 1e-9 * band).sqrt();
    let total = Trial::row(&summary, "Total at the output");
    Near::relative(Trial::number(&total[1]), expected, 2e-4, "the total at the output");
    let output = trial.signal(&summary, "Output noise");
    let flat = (4.0 * BOLTZMANN * KELVIN * 1e3).sqrt();
    Near::relative(output[1][0], flat, 1e-5, "the density far below the corner");
    let input = trial.signal(&summary, "Input noise");
    for value in &input[1] {
        Near::relative(*value, flat, 1e-5, "the density referred to the input is flat");
    }
    let part = Trial::row(&summary, "R1");
    Near::relative(Trial::number(&part[2]), 100.0, 1e-9, "the resistor is all of it");
    let curve = trial.signal(&summary, "R1");
    Near::relative(curve[1][0], flat, 1e-5, "the curve of the part");
}

#[test]
fn the_noise_figure_of_a_divider() {
    let fields = [("from", "1k"), ("to", "2k")];
    let (trial, summary) = Trial::ran(Circuits::divider("1k", "1k"), "R2.p", Analysis::Noise, &fields);
    // The two resistors in parallel make the noise at the output; half the input reaches it.
    let output = (4.0 * BOLTZMANN * KELVIN * 500.0).sqrt();
    Near::relative(trial.signal(&summary, "Output noise")[1][0], output, 1e-5, "the output");
    let input = trial.signal(&summary, "Input noise")[1][0];
    let of_the_source_resistor = 4.0 * BOLTZMANN * KELVIN * 1e3;
    Near::relative(
        input * input / of_the_source_resistor,
        2.0,
        1e-5,
        "a noise figure of 3 dB",
    );
    for part in ["R1", "R2"] {
        Near::relative(Trial::number(&Trial::row(&summary, part)[2]), 50.0, 1e-6, part);
    }
}

#[test]
fn a_port_makes_the_noise_of_its_impedance() {
    let drawing = Drawing::new()
        .part("P1", "port", [0, 0])
        .part("R1", "resistor", [10, 0])
        .set("R1", "r", "50")
        .net("a", &["P1.p", "R1.p"])
        .net("gnd", &["R1.n"]);
    let (trial, summary) = Trial::ran(drawing, "R1.p", Analysis::Noise, &[("from", "1k"), ("to", "2k")]);
    let both = (4.0 * BOLTZMANN * KELVIN * 25.0).sqrt();
    Near::relative(
        trial.signal(&summary, "Output noise")[1][0],
        both,
        1e-5,
        "50 ohm against 50 ohm",
    );
    Near::relative(
        Trial::number(&Trial::row(&summary, "P1")[2]),
        50.0,
        1e-6,
        "the port's share",
    );
}

#[test]
fn a_port_keeps_its_bias_and_its_load_while_s_is_measured() {
    // An NMOS stage biased at 1.5 V through the port at its gate, the drain at 5 V through 200 ohm and loaded by the
    // other port: it works in the triode region, at the drain voltage that solves the square law.
    let drawing = Drawing::new()
        .part("P1", "port", [0, 0])
        .set("P1", "number", "1")
        .set("P1", "dc", "1.5")
        .part("M1", "nmos", [10, 0])
        .set("M1", "w", "200u")
        .set("M1", "l", "1u")
        .set("M1", "vto", "0.7")
        .set("M1", "kp", "110u")
        .part("V1", "voltage-dc", [20, 0])
        .set("V1", "dc", "5")
        .part("R1", "resistor", [30, 0])
        .set("R1", "r", "200")
        .part("P2", "port", [40, 0])
        .set("P2", "number", "2")
        .net("g", &["P1.p", "M1.g"])
        .net("d", &["M1.d", "R1.n", "P2.p"])
        .net("vdd", &["V1.p", "R1.p"])
        .net("gnd", &["V1.n", "M1.s"]);
    let fields = [("from", "1k"), ("to", "10k")];
    let (trial, summary) = Trial::ran(drawing, "M1.d", Analysis::Sp, &fields);
    // Thevenin at the drain: 1 V behind 40 ohm, the port's 50 ohm in the operating point.
    let gain: f64 = 110e-6 * 200.0;
    let overdrive = 1.5 - 0.7;
    let (a, b) = (20.0 * gain, -(1.0 + 40.0 * gain * overdrive));
    let drain = (-b - (b * b - 4.0 * a).sqrt()) / (2.0 * a);
    let output = gain * (overdrive - drain);
    let forward = 2.0 * gain * drain / (1.0 / 50.0 + 1.0 / 200.0 + output);
    Near::relative(forward, 1.186_83, 1e-5, "what ngspice gives");
    let s21 = trial.signal(&summary, "S21");
    Near::relative(s21[1][0], forward, 1e-5, "S21");
    Near::relative(s21[2][0].abs(), 180.0, 1e-6, "its angle");
}

#[test]
fn a_port_biases_a_diode() {
    let drawing = Drawing::new()
        .part("P1", "port", [0, 0])
        .set("P1", "dc", "0.8")
        .part("D1", "diode", [10, 0])
        .set("D1", "is", "10f")
        .set("D1", "n", "1")
        .net("a", &["P1.p", "D1.a"])
        .net("gnd", &["D1.k"]);
    let fields = [("from", "1k"), ("to", "2k")];
    let (trial, summary) = Trial::ran(drawing, "D1.a", Analysis::Sp, &fields);
    let thermal = BOLTZMANN * KELVIN / 1.602_176_621_3e-19;
    let mut voltage: f64 = 0.7;
    for _ in 0..50 {
        let current = 1e-14 * (voltage / thermal).exp();
        voltage -= (voltage + 50.0 * current - 0.8) / (1.0 + 50.0 * current / thermal);
    }
    let resistance = thermal / (1e-14 * (voltage / thermal).exp());
    let reflected = (resistance - 50.0) / (resistance + 50.0);
    let s11 = trial.signal(&summary, "S11");
    Near::relative(s11[1][0], reflected.abs(), 1e-3, "S11");
}

#[test]
fn a_periodic_run_with_a_line_is_refused_on_the_line() {
    // A matched line: the load sees half the source, one delay later. Piperine's periodic state starts the line with no
    // past and calls it done, so the app must not run it.
    let drawing = Drawing::new()
        .part("V1", "voltage-sine", [0, 0])
        .part("R1", "resistor", [10, 0])
        .set("R1", "r", "50")
        .part("T1", "line-lossless", [20, 0])
        .set("T1", "z0", "50")
        .set("T1", "td", "100n")
        .part("R2", "resistor", [30, 0])
        .set("R2", "r", "50")
        .net("feed", &["V1.p", "R1.p"])
        .net("near", &["R1.n", "T1.p1"])
        .net("far", &["T1.p2", "R2.p"])
        .net("gnd", &["V1.n", "T1.n1", "T1.n2", "R2.n"]);
    let mut design = Trial::asked(drawing, "R2.p", Analysis::Pss, &[]);
    let source = design.components[0].waveform.as_mut().expect("a sine");
    source.params.insert("freq".to_string(), "1M".to_string());
    let trial = Trial::of(&design);
    let start = Bench::call(trial.application, "start_run", json!({ "directory": trial.directory }));
    let answer = Bench::finish(trial.application, &start);
    if answer["state"] == "done" {
        let summary = Bench::summary(trial.application, &trial.directory, "pss");
        let curve = trial.signal(&summary, "vout");
        let worst = curve[0]
            .iter()
            .zip(&curve[1])
            .map(|(time, value)| (value - 0.5 * (TAU * 1e6 * (time - 100e-9)).sin()).abs());
        panic!("done, {} V from the closed form", worst.fold(0.0, f64::max));
    }
    let message = answer["issues"][0]["message"].as_str().expect("a message");
    assert!(message.contains("T1") && message.contains("past"), "{message}");
    assert_eq!(answer["issues"][0]["element"], "T1");
}

#[test]
fn a_periodic_run_with_a_repeating_edge_source_is_refused_on_the_source() {
    let sources = [
        ("voltage-pulse", "pulse", vec![]),
        (
            "voltage-sine",
            "piecewise_linear",
            vec![("points", "0 0, 0.5m 1, 1m 0"), ("r", "0")],
        ),
    ];
    for (part, model, params) in sources {
        let drawing = Drawing::new()
            .part("V1", part, [0, 0])
            .part("R1", "resistor", [10, 0])
            .net("a", &["V1.p", "R1.p"])
            .net("gnd", &["V1.n", "R1.n"]);
        let mut design = Trial::asked(drawing, "R1.p", Analysis::Pss, &[("period", "1m")]);
        let waveform = design.components[0].waveform.as_mut().expect("a waveform");
        if waveform.model != model {
            waveform.model = model.to_string();
            waveform.params = params
                .iter()
                .map(|(name, value)| ((*name).to_string(), (*value).to_string()))
                .collect();
        }
        let problems = Trial::problems(&design, "pss");
        let named = problems
            .iter()
            .find(|message| message.contains("V1") && message.contains("cannot treat"));
        let message = named.unwrap_or_else(|| panic!("{model}: {problems:?}"));
        assert!(message.contains("sine") && message.contains("transient"), "{message}");
        let told = problems.iter().filter(|message| message.contains("V1")).count();
        assert_eq!(told, 1, "one reason for one source: {problems:?}");
    }
    let drawing = Drawing::new().part("R1", "resistor", [10, 0]).net("gnd", &["R1.n"]);
    let design = Trial::asked(drawing, "R1.p", Analysis::Pss, &[]);
    let problems = Trial::problems(&design, "pss").join(" ");
    assert!(
        problems.contains("such as a sine") && !problems.contains("pulse"),
        "{problems}"
    );
}

#[test]
fn the_noise_referred_to_a_current_source_is_in_amperes() {
    let drawing = Drawing::new()
        .part("I1", "current-dc", [0, 0])
        .set("I1", "acmag", "1")
        .part("R1", "resistor", [10, 0])
        .net("a", &["I1.p", "R1.p"])
        .net("gnd", &["I1.n", "R1.n"]);
    let fields = [("from", "1k"), ("to", "2k")];
    let (trial, summary) = Trial::ran(drawing, "R1.p", Analysis::Noise, &fields);
    let density = (4.0 * BOLTZMANN * KELVIN / 1e3).sqrt();
    let signals = summary["signals"].as_array().expect("signals");
    let input = signals
        .iter()
        .find(|signal| signal["name"] == "Input noise")
        .expect("the input");
    assert_eq!(input["unit"], "A/\u{221a}Hz");
    Near::relative(
        trial.signal(&summary, "Input noise")[1][0],
        density,
        1e-5,
        "the density",
    );
    let total = Trial::row(&summary, "Total referred to the input");
    Near::relative(Trial::number(&total[1]), density * 1000f64.sqrt(), 1e-4, "over 1 kHz");
    assert_eq!(total[3], "A rms");
    assert_eq!(Trial::row(&summary, "Total at the output")[3], "V rms");
}

#[test]
fn the_parts_of_the_noise_add_up_to_the_total() {
    // A narrow resonance on a coarse sweep, where two rules of integration part ways.
    let drawing = Drawing::new()
        .part("V1", "voltage-ac", [0, 0])
        .part("R1", "resistor", [10, 0])
        .set("R1", "r", "10")
        .part("L1", "inductor", [20, 0])
        .set("L1", "l", "1m")
        .part("C1", "capacitor", [30, 0])
        .set("C1", "c", "1n")
        .part("R2", "resistor", [40, 0])
        .set("R2", "r", "100k")
        .net("feed", &["V1.p", "R1.p"])
        .net("mid", &["R1.n", "L1.p"])
        .net("vo", &["L1.n", "C1.p", "R2.p"])
        .net("gnd", &["V1.n", "C1.n", "R2.n"]);
    let (_, summary) = Trial::ran(drawing, "C1.p", Analysis::Noise, &[]);
    let total = Trial::number(&Trial::row(&summary, "Total at the output")[1]);
    let parts = ["R1", "R2"].map(|part| Trial::number(&Trial::row(&summary, part)[1]));
    let together = parts.iter().map(|noise| noise * noise).sum::<f64>().sqrt();
    Near::relative(together, total, 1e-9, "the parts together");
    let shares = ["R1", "R2"].map(|part| Trial::number(&Trial::row(&summary, part)[2]));
    Near::relative(shares.iter().sum(), 100.0, 1e-9, "their shares");
    // Its total is not to be trusted, and says so; on a finer sweep of a gentler peak it is kT/C and says nothing.
    let coarse = |summary: &Value| {
        let notes = summary["notes"].as_array().expect("notes");
        notes
            .iter()
            .any(|note| note.as_str().is_some_and(|said| said.contains("points per decade")))
    };
    assert!(coarse(&summary), "{summary}");
    let gentle = Drawing::new()
        .part("V1", "voltage-ac", [0, 0])
        .part("R1", "resistor", [10, 0])
        .set("R1", "r", "1")
        .part("L1", "inductor", [20, 0])
        .set("L1", "l", "1m")
        .part("C1", "capacitor", [30, 0])
        .set("C1", "c", "1u")
        .net("feed", &["V1.p", "R1.p"])
        .net("mid", &["R1.n", "L1.p"])
        .net("vo", &["L1.n", "C1.p"])
        .net("gnd", &["V1.n", "C1.n"]);
    let fields = [("from", "1"), ("to", "10M"), ("per_decade", "200")];
    let (_, summary) = Trial::ran(gentle, "C1.p", Analysis::Noise, &fields);
    let total = Trial::number(&Trial::row(&summary, "Total at the output")[1]);
    Near::relative(total, (BOLTZMANN * KELVIN / 1e-6).sqrt(), 2e-2, "kT/C");
    assert!(!coarse(&summary), "{summary}");
}

#[test]
fn s_parameters_carry_the_numbers_of_their_ports() {
    let drawing = Drawing::new()
        .part("P1", "port", [0, 0])
        .set("P1", "number", "2")
        .part("R1", "resistor", [10, 0])
        .set("R1", "r", "50")
        .part("P2", "port", [20, 0])
        .set("P2", "number", "3")
        .set("P2", "impedance", "75")
        .part("R9", "resistor", [30, 0])
        .net("a", &["P1.p", "R1.p"])
        .net("b", &["R1.n", "P2.p"])
        .net("gnd", &["R9.p", "R9.n"]);
    let (trial, summary) = Trial::ran(drawing, "R1.p", Analysis::Sp, &[("from", "1k"), ("to", "2k")]);
    let signals = summary["signals"].as_array().expect("signals");
    let mut names: Vec<&str> = signals.iter().filter_map(|signal| signal["name"].as_str()).collect();
    names.sort_unstable();
    assert_eq!(names, ["S22", "S23", "S32", "S33"]);
    // Port 2 sees 50 + 75 ohm against its 50, port 3 sees 50 + 50 against its 75.
    Near::relative(trial.signal(&summary, "S22")[1][0], 75.0 / 175.0, 1e-9, "S22");
    Near::relative(trial.signal(&summary, "S33")[1][0], 25.0 / 175.0, 1e-9, "S33");
}

#[test]
fn a_period_is_filled_in_as_a_person_writes_it() {
    let drawing = Circuits::rectifier();
    let mut design = Trial::asked(drawing, "R1.p", Analysis::Pss, &[]);
    let waveform = design.components[0].waveform.as_mut().expect("a waveform");
    waveform.params.insert("freq".to_string(), "100k".to_string());
    assert_eq!(Trial::field(&Trial::form(&design, "pss"), "period")["value"], "10u");
}

#[test]
fn a_value_that_is_no_number_is_marked_on_its_field() {
    let design = Trial::asked(Circuits::rectifier(), "R1.p", Analysis::Noise, &[("from", "1x")]);
    let noise = Trial::form(&design, "noise");
    assert_eq!(Trial::field(&noise, "from")["fault"], "`From`: `1x` is not a number");
    assert_eq!(Trial::field(&noise, "to")["fault"], serde_json::Value::Null);
}

#[test]
fn a_drawing_with_no_small_signal_size_offers_one_to_its_source() {
    let lacking = |source: &str, size: &str| {
        let drawing = Drawing::new()
            .part("V1", source, [0, 0])
            .set("V1", "acmag", size)
            .part("R1", "resistor", [10, 0])
            .part("C1", "capacitor", [20, 0])
            .net("vin", &["V1.p", "R1.p"])
            .net("vo", &["R1.n", "C1.p"])
            .net("gnd", &["V1.n", "C1.n"]);
        let asked = json!({ "design": drawing.design });
        Bench::call(Bench::application(), "analysis_forms", asked)["stimulus"].clone()
    };
    let offer = &lacking("voltage-pulse", "0")["offers"][0];
    assert_eq!(offer["title"], "Use V1 as the stimulus, 1 V");
    assert_eq!((&offer["param"], &offer["value"]), (&json!("acmag"), &json!("1")));
    assert_eq!(lacking("voltage-ac", "1"), serde_json::Value::Null);
}

#[test]
fn the_gain_from_a_current_is_in_ohms() {
    let drawing = Drawing::new()
        .part("I1", "current-dc", [0, 0])
        .set("I1", "acmag", "1")
        .part("R1", "resistor", [10, 0])
        .net("a", &["I1.p", "R1.p"])
        .net("gnd", &["I1.n", "R1.n"]);
    let (_, summary) = Trial::ran(drawing, "R1.p", Analysis::Tf, &[]);
    assert_eq!(Trial::row(&summary, "Gain")[2], "\u{3a9}");
}

#[test]
fn every_analysis_of_a_sheet_with_a_latch_starts_from_a_state_it_rests_in() {
    let fields = [("from", "1k"), ("to", "2k")];
    let filter = || {
        let divider = Circuits::divider("1k", "3k")
            .set("V1", "dc", "4")
            .set("V1", "acmag", "1");
        Circuits::latched(
            divider
                .part("C1", "capacitor", [30, 0])
                .set("C1", "c", "1n")
                .net("vo", &["C1.p"])
                .net("gnd", &["C1.n"]),
        )
    };
    let (_, noise) = Trial::ran(filter(), "R2.p", Analysis::Noise, &fields);
    assert!(Trial::number(&Trial::row(&noise, "Total at the output")[1]) > 0.0);
    let (_, poles) = Trial::ran(filter(), "R2.p", Analysis::Pz, &[]);
    let rows = poles["table"]["rows"].as_array().expect("rows");
    // 1 nF into 1 kOhm beside 3 kOhm.
    assert!(
        rows.iter().any(|row| (Trial::number(&row[1]) + 4e6 / 3.0).abs() < 1.0),
        "{poles}"
    );
    let (_, gain) = Trial::ran(filter(), "R2.p", Analysis::Tf, &[]);
    Near::relative(Trial::number(&Trial::row(&gain, "Gain")[1]), 0.75, 1e-6, "the gain");
    let (_, moved) = Trial::ran(filter(), "R2.p", Analysis::Sens, &[]);
    let derivative = Trial::number(&Trial::row(&moved, "R1 r")[2]);
    Near::relative(derivative, -4.0 * 3000.0 / 16e6, 1e-6, "the derivative");
    let between = Circuits::between_ports(Drawing::new())
        .part("R1", "resistor", [10, 0])
        .set("R1", "r", "50")
        .net("a", &["P1.p", "R1.p"])
        .net("b", &["R1.n", "P2.p"]);
    let ports = Circuits::latched(between);
    let (trial, waves) = Trial::ran(ports, "R1.p", Analysis::Sp, &fields);
    Near::relative(trial.signal(&waves, "S21")[1][0], 2.0 / 3.0, 1e-6, "S21");
}

#[test]
fn a_periodic_run_refuses_what_keeps_a_value_and_runs_gates_that_do_not() {
    let sine = Circuits::rectifier().design.components[0].waveform.clone();
    let base = || {
        let mut drawing = Circuits::low_pass().part("H", "logic-constant", [0, 40]);
        drawing.design.components[0].part = "voltage-sine".to_string();
        drawing.design.components[0].waveform = sine.clone();
        drawing
    };
    let flip = base()
        .part("F", "d-flip-flop", [20, 40])
        .net("in1", &["H.q", "F.d", "F.clk", "F.reset"]);
    let latch = base()
        .part("A", "inverter", [0, 60])
        .part("B", "inverter", [20, 60])
        .set("A", "delay", "10n")
        .set("B", "delay", "10n")
        .net("la", &["A.y", "B.a"])
        .net("lb", &["B.y", "A.a"]);
    // A phase that never comes back is refused before it starts; the rest is tried.
    let turning = base().part("W", "vco", [80, 40]);
    let refused = [
        (turning, ["W (a Vco)"].as_slice()),
        (flip, &["F (a DFlipFlop)"]),
        (latch, &["A (on a closed loop", "B (on a"]),
    ];
    for (drawing, names) in refused {
        let problems = Trial::problems(&Trial::asked(drawing, "C1.p", Analysis::Pss, &[]), "pss");
        assert_eq!(problems.len(), names.len(), "{problems:?}");
        for (problem, name) in problems.iter().zip(names) {
            assert!(problem.contains(name), "{problem}");
        }
    }
    let chain = base()
        .part("A", "inverter", [20, 40])
        .part("X9", "logic-output", [40, 40])
        .part("R9", "resistor", [60, 40])
        .net("in1", &["H.q", "A.a"])
        .net("la", &["A.y", "X9.d"])
        .net("held", &["X9.y", "R9.p"])
        .net("gnd", &["R9.n"]);
    Trial::ran(chain, "C1.p", Analysis::Pss, &[]);
    // A motor's speed and load close a loop of signals and the circuit, which holds no logic.
    let motor = base()
        .part("M", "dc-motor", [0, 80])
        .part("Z", "signal-constant", [0, 100])
        .set("Z", "value", "0")
        .net("vin", &["M.plus"])
        .net("gnd", &["M.minus"])
        .net("z", &["Z.y", "M.load"]);
    Trial::ran(motor, "C1.p", Analysis::Pss, &[]);
    // A comparator switches by itself, and Piperine finds its periodic state: high while the sine is above 0.3 V.
    let compared = base()
        .part("S", "signal-sine", [0, 80])
        .part("K", "comparator", [20, 80])
        .part("T", "signal-constant", [0, 100])
        .set("T", "value", "0.3")
        .net("s", &["S.y", "K.plus"])
        .net("t", &["T.y", "K.minus"])
        .voltage("level", "K.d");
    let (trial, waves) = Trial::ran(compared, "C1.p", Analysis::Pss, &[]);
    let level = trial.signal(&waves, "level");
    let high = level[1].iter().filter(|value| **value > 0.5).count();
    assert!(high > 0 && high < level[1].len(), "{high} of {}", level[1].len());
    for (time, value) in level[0].iter().zip(&level[1]) {
        let over = (TAU * 1e3 * time).sin() - 0.3;
        assert!(over.abs() < 0.05 || (over > 0.0) == (*value > 0.5), "{time}: {value}");
    }
}

/// The circuits of the tests.
struct Circuits;

impl Circuits {
    /// A source through 1 kOhm into 1 nF.
    fn low_pass() -> Drawing {
        Drawing::new()
            .part("V1", "voltage-ac", [0, 0])
            .part("R1", "resistor", [10, 0])
            .part("C1", "capacitor", [20, 0])
            .set("C1", "c", "1n")
            .net("vin", &["V1.p", "R1.p"])
            .net("vo", &["R1.n", "C1.p"])
            .net("gnd", &["V1.n", "C1.n"])
    }

    /// A source over two resistors to ground, `R1` above `R2`.
    fn divider(upper: &str, lower: &str) -> Drawing {
        Drawing::new()
            .part("V1", "voltage-ac", [0, 0])
            .part("R1", "resistor", [10, 0])
            .part("R2", "resistor", [20, 0])
            .set("R1", "r", upper)
            .set("R2", "r", lower)
            .net("vin", &["V1.p", "R1.p"])
            .net("vo", &["R1.n", "R2.p"])
            .net("gnd", &["V1.n", "R2.n"])
    }

    /// Two ports with `between` them.
    fn between_ports(between: Drawing) -> Drawing {
        between
            .part("P1", "port", [0, 10])
            .part("P2", "port", [30, 10])
            .set("P2", "number", "2")
    }

    /// `drawing` beside a latch of two inverters, which rests only once a start is looked for, its level driven into
    /// a load.
    fn latched(drawing: Drawing) -> Drawing {
        drawing
            .part("A", "inverter", [0, 40])
            .part("B", "inverter", [20, 40])
            .set("A", "delay", "10n")
            .set("B", "delay", "10n")
            .part("X9", "logic-output", [40, 40])
            .part("R9", "resistor", [60, 40])
            .net("la", &["A.y", "B.a", "X9.d"])
            .net("lb", &["B.y", "A.a"])
            .net("held", &["X9.y", "R9.p"])
            .net("gnd", &["R9.n"])
    }

    /// A sine of 5 V at 1 kHz through a diode into 1 kOhm and 10 uF.
    fn rectifier() -> Drawing {
        Drawing::new()
            .part("V1", "voltage-sine", [0, 0])
            .part("D1", "diode", [10, 0])
            .part("R1", "resistor", [20, 0])
            .part("C1", "capacitor", [30, 0])
            .set("C1", "c", "10u")
            .net("a", &["V1.p", "D1.a"])
            .net("vo", &["D1.k", "R1.p", "C1.p"])
            .net("gnd", &["V1.n", "R1.n", "C1.n"])
    }
}

/// A complex number, as much of one as the closed forms need.
#[derive(Clone, Copy)]
struct Phasor(f64, f64);

impl Phasor {
    fn add(self, other: Phasor) -> Phasor {
        Phasor(self.0 + other.0, self.1 + other.1)
    }

    fn times(self, other: Phasor) -> Phasor {
        Phasor(self.0 * other.0 - self.1 * other.1, self.0 * other.1 + self.1 * other.0)
    }

    fn over(self, other: Phasor) -> Phasor {
        let size = other.0 * other.0 + other.1 * other.1;
        let turned = self.times(Phasor(other.0, -other.1));
        Phasor(turned.0 / size, turned.1 / size)
    }

    /// The `S11` and `S21` between 50 ohm ports of the two-port with the chain matrix `[a, b, c, d]`.
    fn scattering([a, b, c, d]: [Phasor; 4]) -> [Phasor; 2] {
        let reference = Phasor(50.0, 0.0);
        let through = b.over(reference);
        let across = c.times(reference);
        let under = a.add(through).add(across).add(d);
        let minus = Phasor(-1.0, 0.0);
        let reflected = a.add(through).add(across.times(minus)).add(d.times(minus));
        [reflected.over(under), Phasor(2.0, 0.0).over(under)]
    }

    /// Holds the columns of an S parameter, at its row `row`, to `expected`.
    fn holds_phasor(columns: &[Vec<f64>], row: usize, expected: Phasor, what: &str) {
        let (size, degrees) = (columns[1][row], columns[2][row].to_radians());
        let (real, imaginary) = (size * degrees.cos(), size * degrees.sin());
        let error = (real - expected.0).hypot(imaginary - expected.1);
        assert!(error < 1e-6, "{what} at {} Hz is {real}+{imaginary}j", columns[0][row]);
    }
}

#[test]
fn a_matched_and_a_mismatched_line() {
    for impedance in [50.0, 75.0] {
        let line = Drawing::new()
            .part("T1", "line-lossless", [15, 0])
            .set("T1", "z0", &format!("{impedance}"));
        let drawing = Circuits::between_ports(line)
            .net("a", &["P1.p", "T1.p1"])
            .net("b", &["P2.p", "T1.p2"])
            .net("gnd", &["T1.n1", "T1.n2"]);
        let fields = [("from", "100M"), ("to", "1G"), ("per_decade", "10")];
        let (trial, summary) = Trial::ran(drawing, "P2.p", Analysis::Sp, &fields);
        let [first, forth, back, second] = ["S11", "S21", "S12", "S22"].map(|name| trial.signal(&summary, name));
        assert_eq!(first[0].len(), 11, "one decade of ten points");
        for (row, frequency) in first[0].iter().enumerate() {
            let angle = TAU * frequency * 1e-9;
            let along = Phasor(angle.cos(), 0.0);
            let series = Phasor(0.0, impedance * angle.sin());
            let shunt = Phasor(0.0, angle.sin() / impedance);
            let [reflected, passed] = Phasor::scattering([along, series, shunt, along]);
            Phasor::holds_phasor(&first, row, reflected, "S11");
            Phasor::holds_phasor(&second, row, reflected, "S22");
            Phasor::holds_phasor(&forth, row, passed, "S21");
            Phasor::holds_phasor(&back, row, passed, "S12");
        }
    }
}

#[test]
fn an_lc_filter_is_reciprocal_and_loses_nothing() {
    let parts = Drawing::new()
        .part("C1", "capacitor", [10, 0])
        .part("L1", "inductor", [15, 0])
        .part("C2", "capacitor", [20, 0])
        .set("C1", "c", "3.183n")
        .set("L1", "l", "15.915u")
        .set("C2", "c", "3.183n");
    let drawing = Circuits::between_ports(parts)
        .net("a", &["P1.p", "C1.p", "L1.p"])
        .net("b", &["P2.p", "C2.p", "L1.n"])
        .net("gnd", &["C1.n", "C2.n"]);
    let fields = [("from", "10k"), ("to", "10M"), ("per_decade", "7")];
    let (trial, summary) = Trial::ran(drawing, "P2.p", Analysis::Sp, &fields);
    let [first, forth, back] = ["S11", "S21", "S12"].map(|name| trial.signal(&summary, name));
    for (row, frequency) in first[0].iter().enumerate() {
        let angular = TAU * frequency;
        let admittance = Phasor(0.0, angular * 3.183e-9);
        let impedance = Phasor(0.0, angular * 15.915e-6);
        let one = Phasor(1.0, 0.0);
        let a = one.add(impedance.times(admittance));
        let c = admittance.times(one.add(a));
        let [reflected, passed] = Phasor::scattering([a, impedance, c, a]);
        Phasor::holds_phasor(&first, row, reflected, "S11");
        Phasor::holds_phasor(&forth, row, passed, "S21");
        Phasor::holds_phasor(&back, row, passed, "S12");
        let power = first[1][row].powi(2) + forth[1][row].powi(2);
        Near::relative(power, 1.0, 1e-9, "what does not pass comes back");
    }
}

#[test]
fn poles_and_zeros_of_rc_and_rlc_and_a_pole_that_grows() {
    let (_trial, summary) = Trial::ran(Circuits::low_pass(), "C1.p", Analysis::Pz, &[]);
    let rows = summary["table"]["rows"].as_array().expect("rows").clone();
    assert_eq!(rows.len(), 1, "{rows:?}");
    Trial::holds_root(&rows[0], "pole", -1e6, 0.0);
    assert_eq!(rows[0][5], "");
    let columns = summary["table"]["columns"].as_array().expect("columns");
    let units: Vec<&Value> = columns.iter().map(|column| &column["unit"]).collect();
    assert_eq!(units, ["", "rad/s", "rad/s", "Hz", "", ""]);

    let series = Drawing::new()
        .part("V1", "voltage-ac", [0, 0])
        .part("R1", "resistor", [10, 0])
        .part("L1", "inductor", [20, 0])
        .part("C1", "capacitor", [30, 0])
        .set("R1", "r", "100")
        .set("C1", "c", "1n")
        .net("a", &["V1.p", "R1.p"])
        .net("b", &["R1.n", "L1.p"])
        .net("vo", &["L1.n", "C1.p"])
        .net("gnd", &["V1.n", "C1.n"]);
    let (_trial, summary) = Trial::ran(series, "C1.p", Analysis::Pz, &[]);
    let rows = summary["table"]["rows"].as_array().expect("rows").clone();
    assert_eq!(rows.len(), 2, "{rows:?}");
    let damping: f64 = 100.0 / 2.0 / 1e-3;
    let ringing = (1.0 / (1e-3 * 1e-9) - damping * damping).sqrt();
    for row in &rows {
        Trial::holds_root(row, "pole", -damping, ringing.copysign(Trial::number(&row[2])));
    }

    // A negative resistance across a capacitor grows.
    let growing = Circuits::divider("1k", "-500")
        .part("C1", "capacitor", [30, 0])
        .net("vo", &["C1.p"])
        .net("gnd", &["C1.n"]);
    let (_trial, summary) = Trial::ran(growing, "R2.p", Analysis::Pz, &[]);
    let rows = summary["table"]["rows"].as_array().expect("rows").clone();
    assert!(Trial::number(&rows[0][1]) > 0.0, "{rows:?}");
    assert_eq!(rows[0][5], "unstable");
}

#[test]
fn a_transfer_function_gives_gain_and_resistances() {
    let (_trial, summary) = Trial::ran(Circuits::divider("1k", "3k"), "R2.p", Analysis::Tf, &[]);
    Near::relative(Trial::number(&Trial::row(&summary, "Gain")[1]), 0.75, 1e-9, "gain");
    Near::relative(
        Trial::number(&Trial::row(&summary, "Input resistance")[1]),
        4e3,
        1e-9,
        "input",
    );
    Near::relative(
        Trial::number(&Trial::row(&summary, "Output resistance")[1]),
        750.0,
        1e-9,
        "output",
    );
    assert_eq!(summary["notes"], json!([]));

    let coupled = Drawing::new()
        .part("V1", "voltage-ac", [0, 0])
        .part("C1", "capacitor", [10, 0])
        .part("R1", "resistor", [20, 0])
        .net("a", &["V1.p", "C1.p"])
        .net("vo", &["C1.n", "R1.p"])
        .net("gnd", &["V1.n", "R1.n"]);
    let (_trial, summary) = Trial::ran(coupled, "R1.p", Analysis::Tf, &[]);
    assert_eq!(Trial::number(&Trial::row(&summary, "Gain")[1]), 0.0);
    assert_eq!(Trial::row(&summary, "Input resistance")[1], "infinite");
    let note = summary["notes"][0].as_str().expect("a note");
    assert!(note.contains("DC"), "{note}");
}

#[test]
fn a_sensitivity_agrees_with_a_finite_difference() {
    // 5 V over 1 kOhm and 3 kOhm.
    let drawing = Circuits::divider("1k", "3k").set("V1", "dc", "5");
    let (_trial, summary) = Trial::ran(drawing, "R2.p", Analysis::Sens, &[]);
    let output = |upper: f64, lower: f64| 5.0 * lower / (upper + lower);
    for (name, upper, lower) in [("R1 r", 1010.0, 3000.0), ("R2 r", 1000.0, 3030.0)] {
        let changed = output(upper, lower) - output(1000.0, 3000.0);
        let row = Trial::row(&summary, name);
        Near::relative(Trial::number(&row[3]), changed, 0.01, name);
    }
    let derivative = -5.0 * 3000.0 / (4000.0_f64 * 4000.0);
    Near::relative(
        Trial::number(&Trial::row(&summary, "R1 r")[2]),
        derivative,
        1e-6,
        "the derivative",
    );
    let rows = summary["table"]["rows"].as_array().expect("rows");
    let sizes: Vec<f64> = rows.iter().map(|row| Trial::number(&row[3]).abs()).collect();
    assert!(sizes.is_sorted_by(|left, right| left >= right), "{sizes:?}");
}

#[test]
fn a_sensitivity_that_is_nought_everywhere_says_why() {
    // An AC source has no DC value: nothing drives the output.
    let (_, summary) = Trial::ran(Circuits::low_pass(), "R1.n", Analysis::Sens, &[]);
    let notes = summary["notes"].to_string();
    assert!(notes.contains("Every derivative is 0"), "{notes}");
}

#[test]
fn a_periodic_rectifier_agrees_with_a_long_transient() {
    let mut drawing = Circuits::rectifier();
    drawing.design.components[0]
        .waveform
        .as_mut()
        .expect("a sine")
        .params
        .insert("va".to_string(), "5".to_string());
    let (trial, summary) = Trial::ran(drawing, "R1.p", Analysis::Pss, &[]);
    let periodic = trial.signal(&summary, "vout");
    assert_eq!(*periodic[0].last().expect("rows"), 1e-3, "one period");
    // A step given: Piperine's own steps over whole periods of the sine here.
    let order = RunOrder {
        analysis: "transient".to_string(),
        stop: Some(0.1),
        max_step: Some(2e-6),
        print: vec!["vo".to_string()],
        ..RunOrder::default()
    };
    let mut long = Rows(vec![Vec::new(), Vec::new()]);
    Piperine::run(
        std::path::Path::new(&trial.directory),
        &order,
        &mut |_| {},
        &mut long,
        &RunControl::default(),
    )
    .expect("a transient");
    let settled = Trial::reach(&long.0, 99e-3);
    let found = Trial::reach(&periodic, 0.0);
    Near::relative(found.0, settled.0, 2e-3, "the least");
    Near::relative(found.1, settled.1, 2e-3, "the greatest");
}

/// The rows of a run, a list for each column.
struct Rows(Vec<Vec<f64>>);

impl RowSink for Rows {
    fn columns(&mut self, _columns: &[OutputColumn]) {}

    fn row(&mut self, values: &[f64]) -> ControlFlow<()> {
        for (column, value) in self.0.iter_mut().zip(values) {
            column.push(*value);
        }
        ControlFlow::Continue(())
    }

    fn change(&mut self, _: f64, _: &str, _: f64) -> ControlFlow<()> {
        ControlFlow::Continue(())
    }
}

#[test]
fn a_periodic_failure_says_what_to_try() {
    // A period that the sine does not repeat in.
    let design = Trial::asked(Circuits::rectifier(), "R1.p", Analysis::Pss, &[("period", "0.7m")]);
    let trial = Trial::of(&design);
    let start = Bench::call(trial.application, "start_run", json!({ "directory": trial.directory }));
    let answer = Bench::finish(trial.application, &start);
    assert_eq!(answer["state"], "failed", "{answer}");
    let message = answer["issues"][0]["message"].as_str().expect("a fault");
    assert!(message.contains("did not settle into a periodic state"), "{message}");
    assert!(message.contains("settling time"), "{message}");
    let switched = Circuits::rectifier()
        .part("S1", "switch-voltage", [40, 0])
        .net("vo", &["S1.p"])
        .net("a", &["S1.cp"]);
    let switched = switched.net("gnd", &["S1.n", "S1.cn"]);
    let form = Trial::form(&Trial::asked(switched, "R1.p", Analysis::Pss, &[]), "pss");
    assert!(
        form["warnings"][0].as_str().expect("a warning").contains("S1"),
        "{form}"
    );
}

#[test]
fn a_form_is_filled_from_the_circuit() {
    let drawing = Circuits::low_pass()
        .part("V2", "voltage-dc", [40, 0])
        .net("vin", &["V2.p"])
        .net("gnd", &["V2.n"]);
    let design = Trial::asked(drawing, "C1.p", Analysis::Noise, &[]);
    let noise = Trial::form(&design, "noise");
    let chosen = |form: &Value, id: &str| {
        let field = Trial::field(form, id);
        let choices = field["choices"].as_array().expect("choices");
        let found = choices.iter().find(|choice| choice["value"] == field["value"]);
        found.expect("a choice")["title"].clone()
    };
    assert_eq!(chosen(&noise, "output"), "probe vout");
    assert_eq!(chosen(&noise, "input"), "V1", "the source with a stimulus");
    assert_eq!(Trial::field(&noise, "from")["value"], "10");
    assert_eq!(Trial::field(&noise, "per_decade")["more"], true);
    assert_eq!(noise["problems"], json!([]));
    let sens = Trial::form(&design, "sens");
    assert_eq!(Trial::field(&sens, "params")["value"], "C1.c R1.r");

    let driven = Circuits::between_ports(Circuits::rectifier());
    let design = Trial::asked(driven, "R1.p", Analysis::Pss, &[]);
    let pss = Trial::form(&design, "pss");
    assert_eq!(Trial::field(&pss, "period")["value"], "1m", "the period of the sine");
    let sp = Trial::form(&design, "sp");
    assert_eq!(sp["ports"], json!(["1: P1, 50 \u{3a9}", "2: P2, 50 \u{3a9}"]));
}

#[test]
fn a_form_names_what_stops_the_run() {
    let design = Trial::asked(
        Circuits::low_pass(),
        "C1.p",
        Analysis::Noise,
        &[("from", "1x"), ("to", "1G")],
    );
    assert_eq!(Trial::problems(&design, "noise"), ["`From`: `1x` is not a number"]);
    let design = Trial::asked(
        Circuits::low_pass(),
        "C1.p",
        Analysis::Noise,
        &[("from", "1k"), ("to", "1")],
    );
    assert_eq!(Trial::problems(&design, "noise"), ["`To` must be above `From`"]);
    assert!(Trial::problems(&design, "sp")[0].contains("place at least one Port"));
    assert!(Trial::problems(&design, "pss")[0].contains("No source of the drawing repeats"));

    let same = Circuits::between_ports(Circuits::low_pass())
        .set("P2", "number", "1")
        .net("vin", &["P1.p"])
        .net("vo", &["P2.p"]);
    let found = Trial::problems(&Trial::asked(same, "C1.p", Analysis::Sp, &[]), "sp");
    assert_eq!(found, ["P1 and P2 both have the number 1"]);

    let transistor = Circuits::rectifier()
        .part("Q1", "npn", [40, 0])
        .net("vo", &["Q1.c"])
        .net("a", &["Q1.b"]);
    let transistor = transistor.net("gnd", &["Q1.e"]);
    let design = Trial::asked(transistor, "R1.p", Analysis::Pss, &[]);
    let found = Trial::problems(&design, "pss");
    assert!(
        found[0].starts_with("Periodic steady state cannot treat Q1 (a Bjt)"),
        "{found:?}"
    );
    let trial = Trial::of(&design);
    let start = Bench::call(trial.application, "start_run", json!({ "directory": trial.directory }));
    let answer = Bench::finish(trial.application, &start);
    assert_eq!(answer["issues"][0]["element"], "Q1", "it is refused before it is run");
}

#[test]
fn a_version_1_file_is_read_and_version_2_keeps_the_ticks() {
    let trial = Trial::of(&Circuits::low_pass().design);
    let file = std::path::Path::new(&trial.directory).join("design.json");
    let written = std::fs::read_to_string(&file).expect("the file");
    assert!(written.contains("\"version\": 2"), "{written}");
    std::fs::write(&file, written.replace("\"version\": 2", "\"version\": 1")).expect("written");
    let mut design = Bench::design(trial.application, &trial.directory);
    assert_eq!(design["version"], 1);
    design["run"]["ticked"] = json!(["ac", "noise"]);
    design["run"]["fields"] = json!({ "noise": { "from": "100" } });
    Bench::call(
        trial.application,
        "save_project",
        json!({ "directory": trial.directory, "design": design }),
    );
    let read = Bench::design(trial.application, &trial.directory);
    assert_eq!(read["run"]["ticked"], json!(["ac", "noise"]));
    assert_eq!(read["run"]["fields"]["noise"]["from"], "100");
    let written = std::fs::read_to_string(&file).expect("the file");
    assert!(written.contains("\"version\": 2"), "{written}");
}
