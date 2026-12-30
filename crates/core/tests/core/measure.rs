//! Expressions and measurements on curves written by the test, held to closed forms, with no simulation but for one
//! run of an RC from end to end; and the CSV of a result.

use std::f64::consts::TAU;

use serde_json::{Value, json};
use volterine_core::design::{Analysis, Design, Measures, Probe};
use volterine_core::piperine::RunOrder;
use volterine_core::results::ResultFolder;
use volterine_core::results::column_writer::{ColumnSource, ColumnWriter};
use volterine_core::results::derived::ExpressionQuery;
use volterine_core::results::export::{Export, ExportColumn, ExportQuery};
use volterine_core::results::manifest::{Manifest, ResultState, ScaleEntry, SignalEntry, SignalKind};
use volterine_core::results::reader::ResultReader;

use crate::support::{Bench, Drawing};

/// A signal of the test: what it is called, its unit, its terminals and its samples, with a phase over frequency.
pub(crate) struct Signal {
    name: &'static str,
    unit: &'static str,
    terminals: &'static [&'static str],
    values: Vec<f64>,
    degrees: Option<Vec<f64>>,
    bits: Option<u32>,
}

impl Signal {
    /// A real quantity.
    pub(crate) fn of(name: &'static str, unit: &'static str, values: Vec<f64>) -> Signal {
        Signal {
            name,
            unit,
            terminals: &[],
            values,
            degrees: None,
            bits: None,
        }
    }

    /// The quantity as a digital signal of `bits`.
    pub(crate) fn digital(self, bits: u32) -> Signal {
        Signal {
            bits: Some(bits),
            ..self
        }
    }
}

/// A result written by the test, and the drawing its names are read on.
pub(crate) struct Written {
    pub(crate) folder: tempfile::TempDir,
    pub(crate) reader: ResultReader,
    pub(crate) run: String,
    design: Design,
}

impl Written {
    /// A finished result of `signals` on `scale`, called `name` in `unit`, logarithmic when `logarithmic`.
    pub(crate) fn of(design: Design, scale: (&str, &str, bool), at: &[f64], signals: Vec<Signal>) -> Written {
        let folder = tempfile::tempdir().expect("a folder");
        let results = ResultFolder::of(folder.path(), "transient");
        std::fs::create_dir_all(&results).expect("the folder");
        let mut sources = Vec::new();
        let mut entries = Vec::new();
        let mut columns: Vec<&[f64]> = Vec::new();
        for signal in &signals {
            let place = columns.len();
            columns.push(&signal.values);
            sources.push(ColumnSource::Value(place));
            let mut entry = SignalEntry {
                states: Vec::new(),
                bits: signal.bits,
                name: signal.name.to_string(),
                unit: signal.unit.to_string(),
                kind: match signal.terminals {
                    [] => SignalKind::Quantity,
                    _ if signal.unit == "A" => SignalKind::Current,
                    _ => SignalKind::Net,
                },
                terminals: signal.terminals.iter().map(ToString::to_string).collect(),
                probe: None,
                column: place,
                coded: None,
                phase: None,
                unwrapped: None,
            };
            if let Some(degrees) = &signal.degrees {
                columns.push(degrees);
                sources.push(ColumnSource::Value(place + 1));
                sources.push(ColumnSource::Unwrapped(place + 1));
                columns.push(degrees);
                entry.phase = Some(place + 1);
                entry.unwrapped = Some(place + 2);
            }
            entries.push(entry);
        }
        let mut writer = ColumnWriter::new(&results, &sources).expect("a writer");
        for (row, at) in at.iter().enumerate() {
            let values: Vec<f64> = columns.iter().map(|column| column[row]).collect();
            writer.row(*at, &values).expect("a row");
        }
        writer.flush().expect("written");
        let mut manifest = Manifest::new("transient", RunOrder::default(), String::new());
        manifest.state = ResultState::Done;
        manifest.rows = at.len();
        manifest.signals = entries;
        manifest.scale = Some(ScaleEntry {
            name: scale.0.to_string(),
            unit: scale.1.to_string(),
            logarithmic: scale.2,
        });
        manifest.write(&results).expect("the manifest");
        Written {
            folder,
            reader: ResultReader::default(),
            run: manifest.run,
            design,
        }
    }

    /// Signals over time.
    pub(crate) fn timed(at: &[f64], signals: Vec<Signal>) -> Written {
        Written::of(Design::empty(), ("time", "s", false), at, signals)
    }

    /// The query of `text` over the range `range`.
    fn query(&self, text: &str, range: Option<[f64; 2]>) -> ExpressionQuery {
        ExpressionQuery {
            directory: self.folder.path().to_path_buf(),
            analysis: "transient".to_string(),
            run: self.run.clone(),
            design: self.design.clone(),
            text: text.to_string(),
            from: range.map(|range| range[0]),
            to: range.map(|range| range[1]),
        }
    }

    /// What the measurement `text` answers.
    fn answer(&self, text: &str, range: Option<[f64; 2]>) -> Value {
        let answered = self.reader.measurement(&self.query(text, range), Bench::catalog());
        serde_json::to_value(answered.expect("answered")).expect("JSON")
    }

    /// The number and unit of `text`, which must have one.
    fn number(&self, text: &str) -> (f64, String) {
        let answer = self.answer(text, None);
        let value = answer["number"]["value"].as_f64();
        let value = value.unwrap_or_else(|| panic!("{text}: {answer}"));
        (value, answer["number"]["unit"].as_str().expect("a unit").to_string())
    }

    /// Holds `text` to `expected` within `tolerance` of it.
    fn holds(&self, text: &str, expected: f64, unit: &str, tolerance: f64) {
        let (value, said) = self.number(text);
        assert_eq!(said, unit, "{text}");
        let allowed = tolerance * expected.abs().max(1e-12);
        assert!((value - expected).abs() <= allowed, "{text}: {value} and {expected}");
    }

    /// The reason `text` gives no number.
    fn reason(&self, text: &str) -> String {
        let answer = self.answer(text, None);
        let reason = answer["reason"].as_str();
        reason.unwrap_or_else(|| panic!("{text}: {answer}")).to_string()
    }

    /// The fault of `text`: the part of the text underlined and the message.
    fn fault(&self, text: &str) -> (String, String) {
        let answer = self.answer(text, None);
        let fault = &answer["fault"];
        let message = fault["message"].as_str();
        let message = message.unwrap_or_else(|| panic!("{text}: {answer}"));
        let place = |name: &str| usize::try_from(fault[name].as_u64().expect("a place")).expect("small");
        let part: String = text
            .chars()
            .skip(place("from"))
            .take(place("to") - place("from"))
            .collect();
        (part, message.to_string())
    }

    /// The signal of the curve `text`.
    fn curve(&self, text: &str) -> Value {
        let answered = self.reader.curve(&self.query(text, None), Bench::catalog());
        serde_json::to_value(answered.expect("answered")).expect("JSON")
    }
}

/// Shapes of the test.
pub(crate) struct Shape;

impl Shape {
    /// Times from 0 to `end`, uneven.
    pub(crate) fn uneven(end: f64, count: usize) -> Vec<f64> {
        let step = end / (count - 1) as f64;
        (0..count)
            .map(|place| {
                let jitter = if place == 0 || place == count - 1 {
                    0.0
                } else {
                    0.3 * (place as f64).sin()
                };
                (place as f64 + jitter) * step
            })
            .collect()
    }

    /// A trapezoid of 1 ms: up in 0.1 ms, high 0.4 ms, down in 0.2 ms, low 0.3 ms; 5 V, late by `delay`.
    fn trapezoid(time: f64, delay: f64) -> f64 {
        let at = (time - delay).rem_euclid(1e-3) / 1e-3;
        if time < delay {
            return 0.0;
        }
        5.0 * if at < 0.1 {
            at / 0.1
        } else if at < 0.5 {
            1.0
        } else if at < 0.7 {
            (0.7 - at) / 0.2
        } else {
            0.0
        }
    }

    /// Ten pulses of 0 to 1 at 10 kHz with edges of 2 µs, the fifth only `lower` high.
    fn pulses(time: f64, lower: f64) -> f64 {
        let cycles = time * 1e4 + 0.75;
        let part = cycles.fract();
        let height = if cycles.floor() == 5.0 { lower } else { 1.0 };
        height * ((part / 0.02).clamp(0.0, 1.0) - ((part - 0.5) / 0.02).clamp(0.0, 1.0))
    }

    /// A square of 10 kHz, 0 to 1 V, that rings by 40 % at 150 kHz after each edge and dies in 8 µs.
    fn ringing(time: f64) -> f64 {
        let since = (time * 1e4 + 0.75).fract() * 1e-4;
        let high = since < 5e-5;
        let edge = if high { since } else { since - 5e-5 };
        let ring = 0.4 * (-edge / 8e-6).exp() * (TAU * 150e3 * edge).cos();
        if high { 1.0 - ring } else { ring }
    }

    /// The step of a second order of damping 0.2 at 1 kHz.
    fn step(time: f64) -> f64 {
        let (damping, natural) = (0.2_f64, TAU * 1e3);
        let damped = natural * (1.0 - damping * damping).sqrt();
        let phase = damping.acos();
        1.0 - (-damping * natural * time).exp() / (1.0 - damping * damping).sqrt() * (damped * time + phase).sin()
    }

    /// The first time the step passes `level`, by halving.
    fn passes(level: f64) -> f64 {
        let (mut low, mut high) = (0.0, 4e-4);
        for _ in 0..60 {
            let middle = (low + high) / 2.0;
            if Shape::step(middle) < level {
                low = middle
            } else {
                high = middle
            }
        }
        low
    }

    /// The last time the step is farther than 2 % from 1, scanned finely.
    fn settled() -> f64 {
        let last = (0..100_000)
            .rev()
            .find(|place| (Shape::step(f64::from(*place) * 1e-7) - 1.0).abs() > 0.02);
        f64::from(last.expect("outside at first")) * 1e-7
    }

    /// The gain and phase of an amplifier of 1000 with a pole at each of `poles`.
    fn amplifier(frequency: f64, poles: &[f64]) -> (f64, f64) {
        poles.iter().fold((1000.0, 0.0), |(gain, degrees), pole| {
            let ratio: f64 = frequency / pole;
            (gain / ratio.hypot(1.0), degrees - ratio.atan().to_degrees())
        })
    }

    /// Where `value` of a frequency falls through `level`, by halving in the logarithm.
    fn falls(level: f64, value: impl Fn(f64) -> f64) -> f64 {
        let (mut low, mut high): (f64, f64) = (10.0, 1e9);
        for _ in 0..80 {
            let middle = (low * high).sqrt();
            if value(middle) > level {
                low = middle
            } else {
                high = middle
            }
        }
        low
    }

    /// A sweep from 10 Hz to 100 MHz of an amplifier, with its frequencies.
    fn sweep(poles: &[f64]) -> (Vec<f64>, Written) {
        let frequencies: Vec<f64> = (0..=700)
            .map(|place| 10.0 * 10f64.powf(f64::from(place) / 100.0))
            .collect();
        let response: Vec<(f64, f64)> = frequencies.iter().map(|each| Shape::amplifier(*each, poles)).collect();
        let signal = Signal {
            name: "gain_out",
            unit: "",
            terminals: &[],
            values: response.iter().map(|each| each.0).collect(),
            // As a simulator tells it, within one turn.
            degrees: Some(
                response
                    .iter()
                    .map(|each| (each.1 + 180.0).rem_euclid(360.0) - 180.0)
                    .collect(),
            ),
            bits: None,
        };
        let design = Design::empty();
        let written = Written::of(design, ("frequency", "Hz", true), &frequencies, vec![signal]);
        (frequencies, written)
    }
}

#[test]
fn arithmetic_follows_the_units() {
    let at = [0.0, 1.0, 2.0];
    let written = Written::timed(
        &at,
        vec![
            Signal::of("u", "V", vec![2.0, 4.0, 6.0]),
            Signal::of("flow", "A", vec![1.0, 2.0, 3.0]),
            Signal::of("turning", "rad/s", vec![10.0, 20.0, 30.0]),
            Signal::of("setpoint", "", vec![1.0, 1.0, 1.0]),
        ],
    );
    // A signal keeps the unit its part declares, and one that says none may be taken from it.
    written.holds("mean(turning)", 20.0, "rad/s", 1e-15);
    written.holds("maximum(turning - setpoint)", 29.0, "rad/s", 1e-15);
    written.holds("maximum(u - setpoint)", 5.0, "V", 1e-15);
    written.holds("maximum(u * flow)", 18.0, "W", 1e-15);
    // A name that is not a plain word stands between quotes wherever a name does.
    written.holds("maximum(\"u\" * \"flow\")", 18.0, "W", 1e-15);
    written.holds("mean(u / flow)", 2.0, "\u{3a9}", 1e-15);
    written.holds("maximum(u - 2.5) + 1m", 3.501, "V", 1e-15);
    written.holds("maximum(-u^2 / 4k)", -0.001, "V\u{b2}", 1e-15);
    written.holds("maximum(sqrt(u * u))", 6.0, "V", 1e-15);
    written.holds("maximum(db20(u))", 20.0 * 6f64.log10(), "dB", 1e-15);
    written.holds("maximum(integral(flow))", 4.0, "C", 1e-15);
    written.holds("maximum(derivative(u))", 2.0, "V/s", 1e-15);
    written.holds("at(max(u, 3) - min(u, 5) , 2)", 1.0, "V", 1e-15);
    written.holds("maximum(exp(ln(u * 2 / u)) * cos(0 * pi) + u / u - 1)", 2.0, "", 1e-15);
    let (value, unit) = written.number("maximum(u * u * flow)");
    assert_eq!((value, unit.as_str()), (108.0, "V^2\u{b7}A"));
}

#[test]
fn a_greatest_of_a_long_signal_reads_no_row_and_a_measure_is_read_once() {
    let at: Vec<f64> = (0..100_000).map(f64::from).collect();
    let rising = at.iter().map(|place| place / 99_999.0).collect();
    let written = Written::timed(&at, vec![Signal::of("u", "V", rising)]);
    let read = |text: &str| {
        let before = written.reader.numbers_read();
        let (value, _) = written.number(text);
        (value, written.reader.numbers_read() - before)
    };
    for (text, expected) in [("maximum(u)", 1.0), ("peak_to_peak(u)", 1.0)] {
        let (value, numbers) = read(text);
        assert!(
            (value - expected).abs() < 1e-15 && numbers < 2_000,
            "{text}: {value}, {numbers} read"
        );
    }
    let (mean, first) = read("mean(u)");
    let (again, second) = read("mean(u)");
    assert!(first >= 200_000 && second <= 4, "{first}, then {second} read");
    assert!((mean - 0.5).abs() < 1e-12 && (again - mean).abs() < 1e-15);
}

#[test]
fn a_wrong_expression_says_where_and_why() {
    let written = Written::timed(
        &[0.0, 1.0],
        vec![
            Signal::of("u", "V", vec![1.0, 2.0]),
            Signal::of("flow", "A", vec![1.0, 2.0]),
        ],
    );
    let faults = [
        ("maximum(u + flow)", "u + flow", "V and A cannot be added."),
        ("maximum(uu)", "uu", "Nothing is named `uu`. Is it `u`?"),
        ("maximum(sine(u))", "sine(u)", "There is no function `sine`."),
        ("maximum(ln(u))", "u", "`ln` takes a number without unit, not V."),
        ("maximum(u", "", "A `)` is missing."),
        ("maximum(u))", ")", "Nothing was expected here. Is an operator missing?"),
        (
            "u + 1",
            "u + 1",
            "This is a curve, not one number: measure it, as in `mean(…)`, or add it as a curve.",
        ),
        ("frequency(2)", "2", "`frequency` takes a curve."),
        ("maximum(bandwidth(u))", "u", "`bandwidth` is of a run over frequency."),
        ("u^u", "u^u", "A power is one number without unit."),
        ("3.3.3", "3.3.3", "`3.3.3` is no number."),
        ("maximum(u + 5A)", "5A", "`5A` is no number."),
        ("maximum(\"u)", "\"", "A `\"` is missing."),
    ];
    for (text, part, message) in faults {
        assert_eq!(written.fault(text), (part.to_string(), message.to_string()), "{text}");
    }
    let deep = format!("{}1", "(".repeat(5000));
    assert!(written.fault(&deep).1.contains("nested too deeply"));
}

#[test]
fn names_are_those_of_the_drawing() {
    let mut drawing = Drawing::new()
        .part("R1", "resistor", [0, 0])
        .part("C1", "capacitor", [10, 0])
        .net("input", &["R1.p"])
        .net("out", &["R1.n", "C1.p"])
        .net("gnd", &["C1.n"])
        .part("R2", "resistor", [20, 0]);
    drawing.design.probes.push(Probe {
        id: String::new(),
        name: "load".to_string(),
        measures: Measures::Voltage,
        terminal: None,
        at: Some(drawing.terminal("C1.p").at),
    });
    let mut probed = Signal::of("load", "V", vec![3.0, 3.0]);
    probed.terminals = &["R1.n", "C1.p"];
    let mut input = Signal::of("input", "V", vec![5.0, 5.0]);
    input.terminals = &["R1.p"];
    let mut current = Signal::of("i(R1.p)", "A", vec![2e-3, 2e-3]);
    current.terminals = &["R1.p"];
    let mut second = Signal::of("i(R2.n)", "A", vec![3e-3, 3e-3]);
    second.terminals = &["R2.n"];
    let written = Written::of(
        drawing.design,
        ("time", "s", false),
        &[0.0, 1.0],
        vec![probed, input, current, second],
    );
    written.holds("mean(v(input) - v(out))", 2.0, "V", 1e-15);
    written.holds("mean(v(input, out) / i(R1))", 1000.0, "\u{3a9}", 1e-15);
    written.holds("mean(v(R1.n))", 3.0, "V", 1e-15);
    written.holds("mean(v(gnd) + v(input))", 5.0, "V", 1e-15);
    // The current of a part is that into its first terminal, wherever the probe sits.
    written.holds("mean(i(R2))", -3e-3, "A", 1e-15);
    written.holds("mean(i(R2.p))", -3e-3, "A", 1e-15);
    written.holds("mean(i(R2.n))", 3e-3, "A", 1e-15);
    written.holds("mean(i(R1.n))", -2e-3, "A", 1e-15);
    let faults = [
        ("v(imput)", "imput", "No net or probe is named `imput`. Is it `input`?"),
        (
            "i(C1)",
            "C1",
            "No current of `C1` was recorded: put a current probe on it.",
        ),
        ("out", "out", "`out` is a net: write `v(out)` for its voltage."),
        ("v(1)", "1", "`v()` takes a name."),
    ];
    for (text, part, message) in faults {
        let text = format!("mean({text})");
        assert_eq!(written.fault(&text), (part.to_string(), message.to_string()), "{text}");
    }
}

#[test]
fn levels_and_averages_of_a_sine_on_uneven_steps() {
    let at = Shape::uneven(5e-3, 20_001);
    let values = at.iter().map(|time| 2.0 + 3.0 * (TAU * 1e3 * time).sin()).collect();
    let written = Written::timed(&at, vec![Signal::of("y", "V", values)]);
    written.holds("mean(y)", 2.0, "V", 1e-6);
    written.holds("rms(y)", 8.5_f64.sqrt(), "V", 1e-6);
    written.holds("minimum(y)", -1.0, "V", 1e-5);
    written.holds("maximum(y)", 5.0, "V", 1e-5);
    written.holds("peak_to_peak(y)", 6.0, "V", 1e-5);
    written.holds("at(y, 1.25m)", 5.0, "V", 1e-5);
    written.holds("crossing(y, 2, 2)", 1e-3, "s", 1e-5);
    written.holds("crossing(y, 3.5)", 1e-3 / 12.0, "s", 1e-4);
    written.holds("frequency(y)", 1e3, "Hz", 1e-5);
    written.holds("period(y)", 1e-3, "s", 1e-5);
    written.holds("duty(y)", 50.0, "%", 1e-4);
    // Between the cursors: half a period, from the mean to the mean over the top.
    let half = written.answer("mean(y)", Some([5e-4, 0.0]));
    let value = half["number"]["value"].as_f64().expect("a mean");
    assert!(
        (value - (2.0 + 3.0 * 2.0 / std::f64::consts::PI)).abs() < 1e-5,
        "{half}"
    );
}

#[test]
fn edges_of_a_trapezoid() {
    let at = Shape::uneven(4.5e-3, 45_001);
    let values = at.iter().map(|time| Shape::trapezoid(*time, 0.0)).collect();
    let written = Written::timed(&at, vec![Signal::of("y", "V", values)]);
    written.holds("rise_time(y)", 0.08e-3, "s", 1e-4);
    written.holds("fall_time(y)", 0.16e-3, "s", 1e-4);
    written.holds("frequency(y)", 1e3, "Hz", 1e-6);
    // High from the middle of the rise at 0.05 ms to that of the fall at 0.6 ms.
    written.holds("duty(y)", 55.0, "%", 1e-3);
    let later = written.answer("rise_time(y)", Some([1.9e-3, 3e-3]));
    assert!(
        (later["number"]["value"].as_f64().expect("a time") - 0.08e-3).abs() < 1e-8,
        "{later}"
    );
}

#[test]
fn a_duty_of_a_wave_whose_ring_crosses_its_middle_is_not_given_bare() {
    // 95 % high at 20 kHz, ringing by 68 % after each edge and dying in 20 us, and in 5 us.
    let at: Vec<f64> = (0..5_000).map(|row| f64::from(row) * 1e-7).collect();
    for (ring, decay) in [(200e3, 20e-6), (400e3, 5e-6)] {
        let wave = at
            .iter()
            .map(|time| {
                let since = (time / 50e-6).fract() * 50e-6;
                let high = since < 47.5e-6;
                let edge = if high { since } else { since - 47.5e-6 };
                let left = 0.68 * (-edge / decay).exp() * (TAU * ring * edge).cos();
                if high { 1.0 - left } else { left }
            })
            .collect();
        let written = Written::timed(&at, vec![Signal::of("u", "V", wave)]);
        let answer = written.answer("duty(u)", None);
        let right = answer["number"]["value"]
            .as_f64()
            .is_some_and(|found| (found - 95.0).abs() < 1.2);
        let said = answer["number"]["note"]
            .as_str()
            .is_some_and(|note| note.contains("rings"));
        assert!(right || said, "{answer}");
    }
}

#[test]
fn periods_of_uneven_curves_are_all_counted() {
    let at = Shape::uneven(1e-3, 40_001);
    let modulated = at
        .iter()
        .map(|time| (1.0 + 0.15 * (TAU * 3e3 * time).sin()) * (TAU * 20e3 * time + 0.3).sin())
        .collect();
    let pulses = |lower: f64| at.iter().map(|time| Shape::pulses(*time, lower)).collect();
    let shaped = |shape: &dyn Fn(f64) -> f64| at.iter().map(|time| shape(*time)).collect();
    let fast = |time: f64| (TAU * 20e3 * time).sin();
    let dying = |time: f64| (-time / 1e-4).exp();
    // A step of 5 V at 10 µs into 30 Ω, 1 mH and 63.3 nF: the voltage of the capacitor and the current of the coil.
    let (decay, ringing) = (15e3_f64, (1.0 / (1e-3 * 63.3e-9) - 15e3_f64 * 15e3).sqrt());
    let ring = |time: f64| {
        let since = (time - 1e-5).max(0.0);
        let turned = (ringing * since).cos() + decay / ringing * (ringing * since).sin();
        5.0 * (1.0 - (-decay * since).exp() * turned)
    };
    let coil = |time: f64| {
        let since = (time - 1e-5).max(0.0);
        5.0 / (ringing * 1e-3) * (-decay * since).exp() * (ringing * since).sin()
    };
    // Noise of a twentieth of the amplitude, the same at each run.
    let noisy = at
        .iter()
        .enumerate()
        .map(|(row, time)| fast(*time) + 0.05 * (2.0 * (43758.5453 * (12.9898 * row as f64).sin()).fract().abs() - 1.0))
        .collect();
    // Noise of a hundredth of the step on a square.
    let hiss = at
        .iter()
        .enumerate()
        .map(|(row, time)| {
            Shape::pulses(*time, 1.0) + 0.01 * (2.0 * (43758.5453 * (12.9898 * row as f64).sin()).fract().abs() - 1.0)
        })
        .collect();
    let written = Written::timed(
        &at,
        vec![
            Signal::of("modulated", "V", modulated),
            Signal::of("lower", "V", pulses(0.7)),
            Signal::of("missed", "V", pulses(0.3)),
            Signal::of("dying", "V", shaped(&|time| dying(time) * fast(time))),
            Signal::of(
                "raised",
                "V",
                shaped(&|time| 5.0 - dying(time) * (TAU * 20e3 * time).cos()),
            ),
            Signal::of(
                "riding",
                "V",
                shaped(&|time| fast(time) + 3.0 * (TAU * 1e3 * time).sin()),
            ),
            Signal::of("ring", "V", shaped(&ring)),
            Signal::of("coil", "A", shaped(&coil)),
            Signal::of("ringing", "V", shaped(&Shape::ringing)),
            Signal::of("noisy", "V", noisy),
            Signal::of("sloped", "V", shaped(&|time| fast(time) + 5e3 * time)),
            Signal::of("mixed", "V", shaped(&|time| fast(time) + (TAU * 27e3 * time).sin())),
            Signal::of(
                "buried",
                "V",
                shaped(&|time| fast(time) + 7.0 * (TAU * 1e3 * time).sin()),
            ),
            Signal::of(
                "third",
                "V",
                shaped(&|time| fast(time) + 0.6 * (TAU * 60e3 * time).sin()),
            ),
            Signal::of("hiss", "V", hiss),
            Signal::of(
                "slower",
                "V",
                shaped(&|time| fast(time) + 2.0 * (TAU * 5e3 * time).sin()),
            ),
            Signal::of(
                "second",
                "V",
                shaped(&|time| fast(time) + 0.8 * (TAU * 40e3 * time).sin()),
            ),
        ],
    );
    written.holds("frequency(modulated)", 20e3, "Hz", 1e-3);
    written.holds("frequency(lower)", 10e3, "Hz", 1e-3);
    written.holds("duty(lower)", 50.0, "%", 1e-2);
    assert!(written.answer("frequency(lower)", None)["number"]["note"].is_null());
    // A curve that repeats is counted by the passes of its middle, another by its swings, each rise at its own.
    written.holds("frequency(third)", 20e3, "Hz", 1e-3);
    written.holds("frequency(hiss)", 10e3, "Hz", 1e-3);
    written.holds("frequency(second)", 20e3, "Hz", 1e-3);
    for text in ["third", "hiss"] {
        assert!(
            written.answer(&format!("frequency({text})"), None)["number"]["note"].is_null(),
            "{text}"
        );
    }
    // On a swing seven times larger neither count is sure: there is no bare number that is not the right one.
    let buried = written.answer("frequency(buried)", None);
    let right = buried["number"]["value"]
        .as_f64()
        .is_some_and(|found| (found / 20e3 - 1.0).abs() < 1e-2);
    assert!(
        right || !buried["reason"].is_null() || !buried["number"]["note"].is_null(),
        "{buried}"
    );
    for text in ["dying", "raised", "riding", "sloped"] {
        written.holds(&format!("frequency({text})"), 20e3, "Hz", 1e-3);
        assert!(
            written.answer(&format!("frequency({text})"), None)["number"]["note"].is_null(),
            "{text}"
        );
    }
    for text in ["frequency(ring)", "frequency(coil)"] {
        let answer = written.answer(text, Some([1e-5, 1.6e-4]));
        let found = answer["number"]["value"]
            .as_f64()
            .unwrap_or_else(|| panic!("{text}: {answer}"));
        // Too few periods to show that the curve repeats: the number is right, or it says that it may not be.
        let right = (found / (ringing / TAU) - 1.0).abs() < 1e-3;
        let few = answer["number"]["note"]
            .as_str()
            .is_some_and(|note| note.contains("few periods"));
        assert!(right || few, "{text}: {answer}");
    }
    for text in [
        "frequency(missed)",
        "duty(missed)",
        "period(missed) * 2",
        "frequency(mixed)",
        "duty(mixed)",
        // Evenly spaced passes of a curve that is another one period later.
        "frequency(slower)",
    ] {
        let note = written.answer(text, None)["number"]["note"].clone();
        let note = note.as_str().unwrap_or_else(|| panic!("{text}: no note"));
        assert!(note.contains("does not repeat evenly"), "{text}: {note}");
    }
}

#[test]
fn a_second_order_step() {
    let at = Shape::uneven(10e-3, 100_001);
    let values = at.iter().map(|time| Shape::step(*time)).collect();
    let written = Written::timed(&at, vec![Signal::of("y", "V", values)]);
    let beyond = 100.0 * (-std::f64::consts::PI * 0.2 / 0.96_f64.sqrt()).exp();
    written.holds("overshoot(y)", beyond, "%", 2e-4);
    written.holds("rise_time(y)", Shape::passes(0.9) - Shape::passes(0.1), "s", 2e-3);
    written.holds("settling_time(y)", Shape::settled(), "s", 1e-3);
}

#[test]
fn the_delay_between_two_curves() {
    let at = Shape::uneven(3e-3, 30_001);
    let first = at.iter().map(|time| Shape::trapezoid(*time, 0.0)).collect();
    let second = at.iter().map(|time| Shape::trapezoid(*time, 0.13e-3)).collect();
    let written = Written::timed(&at, vec![Signal::of("a", "V", first), Signal::of("b", "V", second)]);
    written.holds("delay(a, b)", 0.13e-3, "s", 1e-4);
}

#[test]
fn a_digital_level_is_a_number_held_between_changes() {
    // A clock of 1 kHz high for a quarter: a row just before and just after each change, at one time.
    let mut at = vec![0.0];
    let mut levels = vec![0.0];
    for period in 0..4 {
        for (when, level) in [(0.2e-3, 1.0), (0.45e-3, 0.0)] {
            let when = f64::from(period) * 1e-3 + when;
            at.extend([when, when]);
            levels.extend([1.0 - level, level]);
        }
    }
    at.push(4e-3);
    levels.push(0.0);
    let written = Written::timed(&at, vec![Signal::of("clock", "", levels)]);
    written.holds("frequency(clock)", 1e3, "Hz", 1e-12);
    written.holds("duty(clock)", 25.0, "%", 1e-12);
    written.holds("mean(clock)", 0.25, "", 1e-12);
    written.holds("maximum(clock * 3.3)", 3.3, "", 1e-12);
}

#[test]
fn a_measurement_the_curve_does_not_hold_says_why() {
    let at: Vec<f64> = (0..=1000).map(|place| f64::from(place) * 1e-3).collect();
    let flat = vec![1.0; at.len()];
    let once = at.iter().map(|time| if *time < 0.5 { 0.0 } else { 1.0 }).collect();
    let slow = at.clone();
    let half = at.iter().map(|time| 0.5 * time).collect::<Vec<f64>>();
    let mut broken = slow.clone();
    broken[500] = f64::NAN;
    let swing = at.iter().map(|time| time - 0.5).collect();
    let written = Written::timed(
        &at,
        vec![
            Signal::of("swing", "", swing),
            Signal::of("flat", "V", flat),
            Signal::of("once", "V", once),
            Signal::of("ramp", "V", slow),
            Signal::of("half", "V", half),
            Signal::of("broken", "V", broken),
        ],
    );
    let reasons = [
        ("rise_time(flat)", "flat"),
        ("frequency(once)", "Less than one period"),
        ("duty(once)", "Less than one period"),
        ("fall_time(once)", "never falls"),
        ("crossing(ramp, 2)", "never crosses"),
        ("crossing(ramp, 0.5, 3)", "only 1 times"),
        ("overshoot(ramp)", "not settled"),
        ("settling_time(half)", "not settled"),
        ("overshoot(flat)", "no step"),
        ("at(ramp, 2)", "outside the curve"),
        ("delay(once, flat)", "flat"),
        ("maximum(broken)", "no finite value"),
        // A negative number has no root, broken power or logarithm: a gap, not a number.
        ("mean(sqrt(swing))", "no finite value"),
        ("mean(swing ^ 0.5)", "no finite value"),
        ("mean(ln(swing))", "no finite value"),
        ("minimum(min(sqrt(swing), 1))", "no finite value"),
    ];
    for (text, part) in reasons {
        let reason = written.reason(text);
        assert!(reason.contains(part), "{text}: {reason}");
    }
    let outside = written.answer("mean(ramp)", Some([2.0, 3.0]));
    assert_eq!(outside["reason"], "The cursors are outside the curve.");
}

#[test]
fn the_frequency_measurements_of_a_two_pole_amplifier() {
    let poles = [1e3, 1e6];
    let (frequencies, written) = Shape::sweep(&poles);
    let gain = |frequency: f64| Shape::amplifier(frequency, &poles).0;
    let greatest = gain(frequencies[0]);
    let unity = Shape::falls(1.0, gain);
    written.holds("gain(gain_out)", 20.0 * greatest.log10(), "dB", 1e-9);
    written.holds(
        "bandwidth(gain_out)",
        Shape::falls(greatest / 2f64.sqrt(), gain),
        "Hz",
        1e-4,
    );
    written.holds("unity_gain_frequency(gain_out)", unity, "Hz", 1e-4);
    written.holds(
        "phase_margin(gain_out)",
        180.0 + Shape::amplifier(unity, &poles).1,
        "\u{b0}",
        1e-3,
    );
    assert!(written.reason("gain_margin(gain_out)").contains("never reaches -180"));
    // A margin of any curve but a loop gain means nothing, which the reading says.
    let margin = written.answer("phase_margin(gain_out)", None);
    assert!(
        margin["number"]["note"]
            .as_str()
            .is_some_and(|note| note.contains("loop gain")),
        "{margin}"
    );
    assert!(written.fault("phase_margin(db20(gain_out))").1.contains("not its dB"));
    assert!(written.fault("maximum(gain_out)").1.contains("`mag()` or `db20()`"));
    written.holds(
        "maximum(db20(gain_out * 2))",
        20.0 * (2.0 * greatest).log10(),
        "dB",
        1e-9,
    );
    written.holds(
        "minimum(phase(gain_out))",
        Shape::amplifier(1e8, &poles).1,
        "\u{b0}",
        1e-9,
    );
    written.holds(
        "maximum(real(gain_out) + imag(gain_out) * 0)",
        greatest * Shape::amplifier(10.0, &poles).1.to_radians().cos(),
        "",
        1e-9,
    );
    // Of a complex number the root and the logarithm are complex numbers.
    let at_start = Shape::amplifier(frequencies[0], &poles).1.to_radians();
    written.holds("maximum(mag(sqrt(gain_out)))", greatest.sqrt(), "", 1e-9);
    written.holds("maximum(real(ln(gain_out)))", greatest.ln(), "", 1e-9);
    written.holds("maximum(imag(log10(gain_out)))", at_start / 10f64.ln(), "", 1e-9);
    // A complex curve is written as magnitude, phase and phase without jumps.
    let curve = written.curve("gain_out / 1000");
    let signal = &curve["signal"];
    assert!(signal["phase"].is_u64() && signal["unwrapped"].is_u64(), "{curve}");

    let three = [1e3, 1e5, 1e6];
    let (_, written) = Shape::sweep(&three);
    let half_turn = Shape::falls(-180.0, |frequency| Shape::amplifier(frequency, &three).1);
    let margin = -20.0 * Shape::amplifier(half_turn, &three).0.log10();
    written.holds("gain_margin(gain_out)", margin, "dB", 1e-3);

    let flat = Shape::sweep(&[1e12]).1;
    assert!(flat.reason("bandwidth(gain_out)").contains("never falls 3 dB"));
    assert!(
        flat.reason("unity_gain_frequency(gain_out)")
            .contains("never crosses 0 dB")
    );
}

#[test]
fn the_total_of_a_noise_density() {
    let frequencies: Vec<f64> = (0..=40)
        .map(|place| 10.0 * 10f64.powf(f64::from(place) / 10.0))
        .collect();
    let white = vec![4e-9; frequencies.len()];
    let pink: Vec<f64> = frequencies.iter().map(|each| 1e-6 / each.sqrt()).collect();
    let written = Written::of(
        Design::empty(),
        ("frequency", "Hz", true),
        &frequencies,
        vec![
            Signal::of("white", "V/\u{221a}Hz", white),
            Signal::of("pink", "V/\u{221a}Hz", pink.clone()),
            Signal::of("Output noise", "V/\u{221a}Hz", pink),
        ],
    );
    written.holds("total(white)", 4e-9 * (1e5 - 10.0_f64).sqrt(), "V", 1e-9);
    written.holds("total(pink)", 1e-6 * (1e4_f64).ln().sqrt(), "V", 1e-9);
    // As the list of measurements writes a curve whose name has a space.
    written.holds("total(\"Output noise\")", 1e-6 * (1e4_f64).ln().sqrt(), "V", 1e-9);
    written.holds("total(white, 100, 1k)", 4e-9 * 900f64.sqrt(), "V", 1e-9);
    // A band the sweep does not hold is refused, not answered for the part it holds.
    for band in ["1, 10", "1, 1k", "100, 1G"] {
        let reason = written.reason(&format!("total(white, {band})"));
        assert!(reason.contains("from 1e1 Hz to 1e5 Hz"), "{band}: {reason}");
    }
    assert!(written.fault("total(db20(white))").1.contains("not its dB"));
    assert!(written.reason("total(white, 100, 100)").contains("no width"));
    // An edge is compared by its own size, however far the sweep goes.
    let wide: Vec<f64> = (0..=90)
        .map(|place| 10.0 * 10f64.powf(f64::from(place) / 10.0))
        .collect();
    let flat = vec![4e-9; wide.len()];
    let signal = Signal::of("white", "V/\u{221a}Hz", flat);
    let widest = Written::of(Design::empty(), ("frequency", "Hz", true), &wide, vec![signal]);
    // A top between two much lower points may have been stepped over, and the total says so; a flat one says nothing.
    let peak = vec![1e-9, 3e-9, 1e-9, 1e-9];
    let sharp = Written::of(
        Design::empty(),
        ("frequency", "Hz", true),
        &[10.0, 20.0, 30.0, 40.0],
        vec![Signal::of("peaked", "V/\u{221a}Hz", peak)],
    );
    let said = sharp.answer("total(peaked)", None);
    assert!(
        said["number"]["note"]
            .as_str()
            .is_some_and(|note| note.contains("points per decade")),
        "{said}"
    );
    assert!(widest.answer("total(white)", None)["number"]["note"].is_null());
    for band in ["1, 10", "1, 20"] {
        let reason = widest.reason(&format!("total(white, {band})"));
        assert!(reason.contains("from 1e1 Hz"), "{band}: {reason}");
    }
}

#[test]
fn csv_holds_every_point_with_names_and_units() {
    let at = [0.0, 0.1 + 0.2, 1.0, 2.0];
    let values = vec![1.0 / 3.0, f64::NAN, f64::NEG_INFINITY, -2.5e-300];
    let written = Written::timed(&at, vec![Signal::of("u", "V", values)]);
    let curve = written.curve("u * 2");
    let derived = curve["signal"]["column"].as_u64().expect("a column");
    let mut query = ExportQuery {
        changes: false,
        directory: written.folder.path().to_path_buf(),
        analysis: "transient".to_string(),
        run: written.run.clone(),
        scale: "time [s]".to_string(),
        columns: vec![
            ExportColumn {
                whole: false,
                title: "v(a, b) [V]".to_string(),
                column: 0,
                states: Vec::new(),
                bits: None,
            },
            ExportColumn {
                whole: false,
                title: "u * 2 [V]".to_string(),
                column: usize::try_from(derived).expect("small"),
                states: Vec::new(),
                bits: None,
            },
        ],
        from: None,
        to: None,
        path: None,
    };
    let mut text = Vec::new();
    assert_eq!(Export::csv(&query, &mut text).expect("written"), 4);
    let text = String::from_utf8(text).expect("text");
    let mut lines = text.lines();
    assert_eq!(lines.next(), Some("time [s],\"v(a, b) [V]\",u * 2 [V]"));
    let cells: Vec<Vec<&str>> = lines.map(|line| line.split(',').collect()).collect();
    for (row, at) in cells.iter().zip(at) {
        assert_eq!(row[0].parse::<f64>().expect("a number").to_bits(), at.to_bits());
    }
    assert_eq!(
        cells[0][1].parse::<f64>().expect("a number").to_bits(),
        (1.0_f64 / 3.0).to_bits()
    );
    assert_eq!(cells[0][2].parse::<f64>().expect("a number"), 2.0 / 3.0);
    assert_eq!([cells[1][1], cells[2][1]], ["", "-inf"]);
    query.from = Some(0.2);
    query.to = Some(1.0);
    let file = written.folder.path().join("out.csv");
    assert_eq!(Export::csv_file(&query, &file).expect("written"), 2);
    assert_eq!(std::fs::read_to_string(&file).expect("read").lines().count(), 3);
}

#[test]
fn the_rise_and_the_expression_of_an_rc_run() {
    let application = Bench::application();
    let parent = tempfile::tempdir().expect("a folder");
    let mut drawing = Drawing::new()
        .part("V1", "voltage-pulse", [0, 0])
        .part("R1", "resistor", [10, 0])
        .set("R1", "r", "1k")
        .part("C1", "capacitor", [20, 0])
        .set("C1", "c", "1u")
        .net("vin", &["V1.p", "R1.p"])
        .net("vout", &["R1.n", "C1.p"])
        .net("gnd", &["V1.n", "C1.n"]);
    let waveform = drawing.design.components[0].waveform.as_mut().expect("a pulse");
    for (name, value) in [("v2", "5"), ("tr", "1u"), ("pw", "20m"), ("per", "40m")] {
        waveform.params.insert(name.to_string(), value.to_string());
    }
    drawing.design.run.analysis = Analysis::Transient;
    drawing.design.run.transient.stop = "8m".to_string();
    let directory = Bench::project(application, parent.path(), "rc", &drawing.design);
    let start = Bench::call(application, "start_run", json!({ "directory": directory }));
    let ended = Bench::finish(application, &start);
    assert_eq!(ended["state"], "done", "{ended}");
    let run = Bench::summary(application, &directory, "transient")["run"].clone();
    let design = Bench::design(application, &directory);
    let ask = |command: &str, text: &str| {
        let arguments =
            json!({ "directory": directory, "analysis": "transient", "run": run, "design": design, "text": text });
        Bench::call(application, command, arguments)
    };
    let rise = ask("measurement", "rise_time(v(vout))");
    let value = rise["number"]["value"].as_f64().unwrap_or_else(|| panic!("{rise}"));
    let expected = 1e-3 * 9f64.ln();
    // The simulator's own points, a thousandth of the run at most, and straight lines between them.
    assert!((value - expected).abs() < 0.01 * expected, "{value} and {expected}");
    // Across the resistor and the capacitor together: the source.
    let across = ask("expression", "v(vin, vout) + v(vout)");
    assert_eq!(across["signal"]["unit"], "V", "{across}");
    let summary = Bench::summary(application, &directory, "transient");
    let columns = [across["signal"]["column"].as_u64().expect("a column")];
    let read = Bench::columns(application, &directory, &summary, &columns);
    assert_eq!(read[1].len(), read[0].len());
    let held = read[0].iter().zip(&read[1]).filter(|(time, _)| **time > 2e-6).count();
    assert!(held > 100);
    for (time, value) in read[0].iter().zip(&read[1]) {
        assert!(*time <= 2e-6 || (value - 5.0).abs() < 1e-9, "{value} at {time}");
    }
}

#[test]
fn a_level_is_stepped_edge_by_edge_taken_bit_by_bit_measured_and_written_as_its_changes() {
    // A count of two bits, one step each second, each change between two rows at one instant; a clock beside it.
    let at = [0.0, 1.0, 1.0, 1.5, 2.0, 2.0, 3.0, 3.0, 4.0];
    let count = [0.0, 0.0, 1.0, 1.0, 1.0, 2.0, 2.0, 40_000.0, 40_000.0];
    let clock = [0.0, 0.0, 0.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0];
    let ramp = at.iter().map(|time| time / 4.0).collect();
    let signals = vec![
        Signal::of("count", "", count.to_vec()).digital(16),
        Signal::of("clock", "", clock.to_vec()).digital(1),
        Signal::of("ramp", "", ramp),
    ];
    let written = Written::timed(&at, signals);
    let edge = |from: f64, toward: &str, within: f64| {
        let asked = json!({ "directory": written.folder.path(), "analysis": "transient", "run": written.run,
                            "column": 0, "at": from, "toward": toward, "within": within });
        let query = serde_json::from_value(asked).expect("a query");
        written.reader.edge(&query).expect("answered")
    };
    assert_eq!(edge(1.0, "next", 0.0), Some(2.0));
    assert_eq!(edge(3.0, "next", 0.0), None);
    assert_eq!(edge(2.5, "previous", 0.0), Some(2.0));
    assert_eq!(edge(1.0, "previous", 0.0), None);
    assert_eq!(edge(1.8, "nearest", 0.5), Some(2.0));
    assert_eq!(edge(1.5, "nearest", 0.4), None);
    // What a level passed through at one instant is told in order; an instant without a row has nothing.
    let held = |at: f64| {
        let asked = json!({ "directory": written.folder.path(), "analysis": "transient", "run": written.run,
                            "columns": [0], "at": at });
        let query = serde_json::from_value(asked).expect("a query");
        written.reader.instant(&query).expect("answered")
    };
    assert_eq!(held(1.0), [vec![0.0, 1.0]]);
    assert_eq!(held(1.2), [Vec::<f64>::new()]);
    // Its lowest bit is a level of its own.
    let bit = written.curve("bit(count, 0)");
    assert_eq!(bit["signal"]["bits"], 1, "{bit}");
    let sum = written.curve("bit(count, 0) + bit(count, 1)");
    assert_eq!(sum["signal"]["bits"], Value::Null, "{sum}");
    assert_eq!(written.number("maximum(count)").0, 40_000.0);
    // The lowest bit rises at 1 and falls at 2.
    assert_eq!(written.number("edges(bit(count, 0))").0, 2.0);
    // Each change of a count of two bits is an edge, and what reads levels is refused of it, as is a bit it lacks.
    assert_eq!(written.number("edges(count)").0, 3.0);
    written.holds("delay(clock, count)", 0.75, "s", 1e-12);
    for text in ["period(count)", "rise_time(count + 1)"] {
        let said = written.fault(text).1;
        assert!(said.contains("a bus is a count"), "{text}: {said}");
    }
    let said = written.fault("bit(count, 16)").1;
    assert!(said.contains("bits 0 to 15"), "{said}");
    // A bit of a count is a level again, and a count times a curve without steps is such a curve.
    let said = written.reason("period(bit(count, 0))");
    assert!(said.contains("Less than one period"), "{said}");
    let said = written.fault("bit(bit(count, 0), 1)").1;
    assert!(said.contains("the one bit 0"), "{said}");
    assert_eq!(written.number("edges(count * ramp)").0, 1.0);
    let asked = json!({ "directory": written.folder.path(), "analysis": "transient", "run": written.run,
                        "scale": "time", "changes": true,
                        "columns": [{ "title": "count", "column": 0, "whole": true }] });
    let mut text = Vec::new();
    Export::csv(&serde_json::from_value(asked).expect("a query"), &mut text).expect("written");
    assert_eq!(
        String::from_utf8(text).expect("text"),
        "time,count\n0,0\n1,1\n2,2\n3,40000\n4,40000\n"
    );
}
