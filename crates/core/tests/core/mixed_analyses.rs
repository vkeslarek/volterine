//! The analyses of the catalog over a sheet that has logic and a circuit: logic is held where it is, its wires are
//! offered as no output, and a periodic steady state is refused where logic switches.

use serde_json::{Value, json};
use volterine_core::design::{Analysis, Design, Measures, Probe};

use crate::support::{Bench, Drawing};

/// A clock at 1 kHz into a logic output of 0 to 5 V, its resistance, a resistor and a capacitor.
struct Mixed;

impl Mixed {
    fn design(analysis: Analysis) -> Design {
        let drawing = Drawing::new()
            .part("U1", "clock", [0, 0])
            .part("U2", "logic-output", [10, 0])
            .part("R1", "resistor", [20, 0])
            .part("C1", "capacitor", [30, 0])
            .part("V1", "voltage-ac", [0, 20])
            .part("R2", "resistor", [10, 20])
            .net("q", &["U1.q", "U2.d"])
            .net("vin", &["U2.y", "R1.p"])
            .net("vo", &["R1.n", "C1.p", "R2.n"])
            .net("drive", &["V1.p", "R2.p"])
            .net("gnd", &["C1.n", "V1.n"]);
        let (logic, out) = (drawing.terminal("U1.q").at, drawing.terminal("R1.n").at);
        let mut design = drawing.design;
        for (name, at) in [("q", logic), ("vout", out)] {
            design.probes.push(Probe {
                id: String::new(),
                name: name.to_string(),
                measures: Measures::Voltage,
                terminal: None,
                at: Some(at),
            });
        }
        design.run.analysis = analysis;
        design
    }

    /// The answer of a run of `analysis`, and its summary.
    fn ran(analysis: Analysis) -> (Value, Value) {
        let application = Bench::application();
        let parent = tempfile::tempdir().expect("a folder");
        let directory = Bench::project(application, parent.path(), "mixed", &Mixed::design(analysis));
        let start = Bench::call(application, "start_run", json!({ "directory": directory }));
        let answer = Bench::finish(application, &start);
        let design = Bench::design(application, &directory);
        let listed = Bench::call(
            application,
            "results",
            json!({ "directory": directory, "design": design }),
        );
        let summary = listed["results"][0].clone();
        (answer, summary)
    }
}

#[test]
fn a_logic_wire_is_offered_as_no_output() {
    let application = Bench::application();
    let design = Mixed::design(Analysis::Noise);
    let answer = Bench::call(application, "analysis_forms", json!({ "design": design }));
    for form in answer["forms"].as_array().expect("forms") {
        let fields = form["fields"].as_array().expect("fields");
        for field in fields.iter().filter(|field| field["kind"] == "output") {
            let choices = field["choices"].to_string();
            assert!(!choices.contains("probe q") && !choices.contains("net q"), "{choices}");
            assert!(choices.contains("probe vout"), "{choices}");
        }
    }
}

#[test]
fn the_small_signal_analyses_hold_logic_and_say_so() {
    for analysis in [Analysis::Noise, Analysis::Pz, Analysis::Tf, Analysis::Sens] {
        let (answer, summary) = Mixed::ran(analysis);
        assert_eq!(answer["state"], "done", "{analysis:?}: {answer}");
        let notes = summary["notes"].to_string();
        assert!(notes.contains("digital wire is held"), "{analysis:?}: {notes}");
    }
}

#[test]
fn a_periodic_steady_state_names_the_logic_that_switches() {
    let application = Bench::application();
    let folder = tempfile::tempdir().expect("a folder");
    let mut design = Mixed::design(Analysis::Pss);
    let period = [("period".to_string(), "1m".to_string())];
    design.run.fields.insert(Analysis::Pss, period.into_iter().collect());
    let directory = Bench::project(application, folder.path(), "switching", &design);
    let start = Bench::call(application, "start_run", json!({ "directory": directory }));
    let answer = Bench::finish(application, &start);
    assert_eq!(answer["state"], "failed", "{answer}");
    let issue = &answer["issues"][0];
    assert_eq!(issue["element"], "U1", "{answer}");
    let message = issue["message"].as_str().expect("a message");
    assert!(message.contains("U1 (a Clock) switches by itself"), "{message}");
}
