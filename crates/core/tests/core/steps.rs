//! The largest step of a run in time when the person sets none: taken from the fastest thing the drawing says about
//! time, so that no edge or period is stepped over.

use serde_json::{Value, json};
use volterine_core::design::{Analysis, Design, Measures, Probe};
use volterine_core::time_step::TimeStep;

use crate::support::{Bench, Drawing};

/// A transient of a drawing with a probe.
struct Timed {
    /// The design that ran.
    design: Design,
}

impl Timed {
    /// A transient to `stop` of `drawing`, with a voltage probe at `output`.
    fn of(drawing: Drawing, output: &str, stop: &str) -> Timed {
        let at = drawing.terminal(output).at;
        let mut design = drawing.design;
        design.probes.push(Probe {
            id: String::new(),
            name: "vout".to_string(),
            measures: Measures::Voltage,
            terminal: None,
            at: Some(at),
        });
        design.run.analysis = Analysis::Transient;
        design.run.transient.stop = stop.to_string();
        Timed { design }
    }

    /// Sets params of the waveform of the source.
    fn waveform(mut self, params: &[(&str, &str)]) -> Timed {
        let waveform = self.design.components[0].waveform.as_mut().expect("a waveform");
        for (name, value) in params {
            waveform.params.insert((*name).to_string(), (*value).to_string());
        }
        self
    }

    /// Runs it, and answers the times and the values of the probe.
    fn run(&self) -> (Vec<f64>, Vec<f64>) {
        let application = Bench::application();
        let parent = tempfile::tempdir().expect("a folder");
        let directory = Bench::project(&application, parent.path(), "timed", &self.design);
        let start = Bench::call(&application, "start_run", json!({ "directory": directory }));
        let answer = Bench::finish(&application, &start);
        assert_eq!(answer["state"], "done", "{answer}");
        let summary = Bench::summary(&application, &directory, "transient");
        let signals = summary["signals"].as_array().expect("signals");
        let found = signals.iter().find(|signal| signal["name"] == "vout");
        let column = found.expect("the probe")["column"].as_u64().expect("a column");
        // A window holds some rows at a time.
        let (mut times, mut values) = (Vec::new(), Vec::new());
        loop {
            let arguments = json!({
                "directory": directory, "analysis": "transient", "run": summary["run"], "columns": [column],
                "first": times.len(), "count": 100_000,
            });
            let answer = Bench::numbers(&application, "table", arguments);
            let rows = answer[0] as usize;
            if rows == 0 {
                return (times, values);
            }
            times.extend_from_slice(&answer[1..=rows]);
            values.extend_from_slice(&answer[1 + rows..=2 * rows]);
        }
    }

    /// What the run dialog says of the step.
    fn said(&self) -> Value {
        let application = Bench::application();
        let answer = Bench::call(&application, "analysis_forms", json!({ "design": self.design }));
        answer["step"].clone()
    }

    /// The step a run to `span` seconds gets.
    fn step(&self, span: f64) -> TimeStep {
        TimeStep::of(&self.design, Bench::application().catalog().expect("a catalog"), span)
    }

    /// How often `values` go from below `level` to above it.
    fn rises(values: &[f64], level: f64) -> usize {
        values
            .windows(2)
            .filter(|pair| pair[0] < level && pair[1] > level)
            .count()
    }

    /// A source of `part`, a diode, and a load with a capacitor.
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

    /// A source of the part `source` over a resistor and a capacitor.
    fn loaded(source: &str) -> Drawing {
        Drawing::new()
            .part("V1", source, [0, 0])
            .part("R1", "resistor", [10, 0])
            .part("C1", "capacitor", [20, 0])
            .net("a", &["V1.p", "R1.p"])
            .net("vo", &["R1.n", "C1.p"])
            .net("gnd", &["V1.n", "C1.n"])
    }
}

#[test]
fn a_rectifier_is_right_with_the_field_empty() {
    let timed = Timed::of(Timed::rectifier(), "R1.p", "100m").waveform(&[("va", "5")]);
    assert_eq!(timed.said()["shown"], "20 µs, from V1");
    let (times, values) = timed.run();
    let least = times
        .iter()
        .zip(&values)
        .filter(|(time, _)| **time >= 99e-3)
        .fold(f64::INFINITY, |least, (_, value)| least.min(*value));
    assert!((least - 3.91).abs() < 0.01, "the least is {least}");
}

#[test]
fn every_edge_of_a_fast_sine_reaches_a_logic_input() {
    let drawing = Drawing::new()
        .part("V1", "voltage-sine", [0, 0])
        .part("U1", "logic-input", [10, 0])
        .part("R1", "resistor", [20, 0])
        .net("a", &["V1.p", "U1.a"])
        .net("q", &["U1.d"])
        .net("gnd", &["V1.n"])
        .net("a", &["R1.p"])
        .net("gnd", &["R1.n"]);
    let timed = Timed::of(drawing, "U1.d", "5m").waveform(&[("vo", "2.5"), ("va", "2.5"), ("freq", "20k")]);
    let (_, values) = timed.run();
    assert_eq!(Timed::rises(&values, 0.5), 100);
}

#[test]
fn a_very_short_pulse_is_not_stepped_over() {
    let timed = Timed::of(Timed::loaded("voltage-pulse"), "V1.p", "5m").waveform(&[("pw", "1u"), ("td", "0.5m")]);
    assert_eq!(timed.said()["shown"], "20 ns, from V1");
    let (_, values) = timed.run();
    assert_eq!(Timed::rises(&values, 0.5), 5);
}

#[test]
fn a_circuit_with_no_waveform_keeps_the_simulators_own_step() {
    let timed = Timed::of(Timed::loaded("voltage-dc"), "R1.n", "10m");
    let found = timed.step(10e-3);
    assert_eq!(found.step, None);
    assert_eq!(found.shown, "100 µs, a hundredth of the run");
    assert!(found.hint.contains("oscillator"), "{}", found.hint);
    // A sine slower than the run changes nothing either.
    let slow = Timed::of(Timed::loaded("voltage-sine"), "R1.n", "10m").waveform(&[("freq", "10")]);
    assert_eq!(slow.step(10e-3).step, None);
}

#[test]
fn a_step_that_asks_for_too_many_points_is_left_to_the_person() {
    let timed = Timed::of(Timed::loaded("voltage-pulse"), "R1.n", "100m").waveform(&[("pw", "1n")]);
    let problem = timed.step(0.1).problem.expect("a problem");
    assert!(
        problem.contains("V1") && problem.contains("million points"),
        "{problem}"
    );
    let application = Bench::application();
    let parent = tempfile::tempdir().expect("a folder");
    let directory = Bench::project(&application, parent.path(), "timed", &timed.design);
    let start = Bench::call(&application, "start_run", json!({ "directory": directory }));
    let refused = Bench::finish(&application, &start);
    assert_eq!(refused["state"], "failed", "{refused}");
    assert!(refused.to_string().contains("million points"), "{refused}");
    // A step of the person's own is taken as it is.
    let mut chosen = timed.design.clone();
    chosen.run.transient.max_step = "1u".to_string();
    Timed { design: chosen }.run();
}
