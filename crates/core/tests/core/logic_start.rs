//! How a run of logic starts, by simulation: a gate with a delay gives its settled output at time 0 unless it is on a
//! closed loop, which the drawing tells it; rings, latches and a relaxation oscillator still start; clocks set to meet
//! do meet; and on random sheets with no loop a transient starts at the operating point.

use std::collections::BTreeMap;

use serde_json::Value;
use volterine_core::design::{Analysis, Design};
use volterine_core::piperine::PortDirection;

use crate::logic::Curves;
use crate::support::{Bench, Drawing};

/// The sheets of these tests.
struct Sheets;

impl Sheets {
    /// The values at rest of the probes of `design`, by name.
    fn at_rest(mut design: Design) -> BTreeMap<String, f64> {
        design.run.analysis = Analysis::Op;
        let folder = tempfile::tempdir().expect("a folder");
        let application = Bench::application();
        let directory = Bench::project(&application, folder.path(), "rest", &design);
        let result = Bench::result(&application, &directory);
        let readings = result["readings"].as_array().expect("readings");
        let value = |reading: &Value| {
            let name = reading["name"].as_str().expect("a name").to_string();
            (name, reading["value"].as_f64().expect("a number"))
        };
        readings.iter().map(value).collect()
    }

    /// The source that is written for `design`.
    fn source(design: &Design) -> String {
        let folder = tempfile::tempdir().expect("a folder");
        let application = Bench::application();
        let directory = Bench::project(&application, folder.path(), "told", design);
        std::fs::read_to_string(format!("{directory}/src/lib.msl")).expect("the source")
    }

    /// A button that rests at 5 V and is down from 1 ms for 0.5 ms each 2 ms, through a logic input and an AND into two
    /// flip-flops that count by four.
    fn counted_button(delay: &str) -> Drawing {
        let mut drawing = Drawing::new()
            .part("V1", "voltage-pulse", [0, 0])
            .part("X1", "logic-input", [10, 0])
            .part("H", "logic-constant", [0, 10])
            .set("H", "level", "High")
            .part("U1", "and", [20, 0])
            .set("U1", "delay", delay)
            .part("F", "d-flip-flop", [30, 0])
            .part("G", "d-flip-flop", [40, 0])
            .part("Z", "logic-constant", [0, 20])
            .net("push", &["V1.p", "X1.a"])
            .net("gnd", &["V1.n"])
            .net("in0", &["X1.d", "U1.a[0]"])
            .net("in1", &["H.q", "U1.a[1]"])
            .net("clk", &["U1.y", "F.clk"])
            .net("fd", &["F.q_bar", "F.d", "G.clk"])
            .net("gd", &["G.q_bar", "G.d"])
            .net("low", &["Z.q", "F.reset", "G.reset"])
            .voltage("Q0", "F.q")
            .voltage("Q1", "G.q");
        let source = drawing.design.components.iter_mut().find(|placed| placed.name == "V1");
        let params = &mut source.expect("V1").waveform.as_mut().expect("a pulse").params;
        for (name, value) in [("v1", "5"), ("v2", "0"), ("td", "1m"), ("pw", "0.5m"), ("per", "2m")] {
            params.insert(name.to_string(), value.to_string());
        }
        drawing
    }

    /// `count` inverters of 1 us in a ring, their outputs on `r0`, `r1`...
    fn ring(count: usize) -> Drawing {
        let mut drawing = Drawing::new();
        for place in 0..count {
            let name = format!("U{}", place + 1);
            drawing = drawing
                .part(&name, "inverter", [10 * place as i32, 0])
                .set(&name, "delay", "1u");
        }
        for place in 0..count {
            let from = format!("U{}.y", place + 1);
            let to = format!("U{}.a", (place + 1) % count + 1);
            drawing = drawing.net(&format!("r{place}"), &[&from, &to]);
        }
        drawing.voltage("R", "U1.y")
    }

    /// A sheet with no loop: constants, then `gates` gates of one or two inputs, each fed by what is before it, with
    /// a delay or none, all drawn from `seed`.
    fn acyclic(seed: u64, gates: usize) -> Drawing {
        let mut state = seed;
        let mut next = move |below: usize| {
            state = state.wrapping_mul(6_364_136_223_846_793_005).wrapping_add(1);
            (state >> 33) as usize % below
        };
        let mut drawing = Drawing::new();
        let mut given = Vec::new();
        for place in 0..3 {
            let name = format!("H{place}");
            drawing =
                drawing
                    .part(&name, "logic-constant", [0, 10 * place])
                    .set(&name, "level", ["Low", "High"][next(2)]);
            let net = format!("h{place}");
            drawing = drawing.net(&net, &[&format!("{name}.q")]);
            given.push(net);
        }
        for place in 0..gates {
            let name = format!("U{}", place + 1);
            let part = ["buffer", "inverter", "and", "or"][next(4)];
            drawing =
                drawing
                    .part(&name, part, [20 + 10 * place as i32, 0])
                    .set(&name, "delay", ["0", "1u", "2u"][next(3)]);
            let inputs: &[&str] = if part == "and" || part == "or" {
                &["a[0]", "a[1]"]
            } else {
                &["a"]
            };
            for port in inputs {
                let net = given[next(given.len())].clone();
                drawing = drawing.net(&net, &[&format!("{name}.{port}")]);
            }
            let net = format!("g{place}");
            drawing = drawing
                .net(&net, &[&format!("{name}.y")])
                .voltage(&format!("P{place}"), &format!("{name}.y"));
            given.push(net);
        }
        drawing
    }
}

#[test]
fn a_delay_of_nanoseconds_changes_no_count_of_a_button() {
    for delay in ["0", "10n"] {
        let curves = Curves::of(Sheets::counted_button(delay).design, "7.8m");
        let counted =
            [0.5e-3, 2e-3, 4e-3, 6e-3, 7.7e-3].map(|time| curves.at("Q0", time) + 2.0 * curves.at("Q1", time));
        assert_eq!(counted, [0.0, 1.0, 2.0, 3.0, 0.0], "delay {delay}");
    }
}

#[test]
fn a_gate_with_a_delay_makes_no_edge_at_the_start() {
    // A clock at rest high through a buffer into a divider, and a constant through an inverter into a falling edge.
    let drawing = Drawing::new()
        .part("K", "clock", [0, 0])
        .set("K", "starts", "High")
        .set("K", "delay", "200u")
        .part("B", "buffer", [10, 0])
        .set("B", "delay", "1u")
        .part("F", "d-flip-flop", [20, 0])
        .part("H", "logic-constant", [0, 20])
        .set("H", "level", "High")
        .part("I", "inverter", [10, 20])
        .set("I", "delay", "1u")
        .part("G", "d-flip-flop", [20, 20])
        .set("G", "edge", "Falling")
        .part("Z", "logic-constant", [0, 30])
        .net("clk", &["K.q", "B.a"])
        .net("late", &["B.y", "F.clk"])
        .net("fd", &["F.q_bar", "F.d"])
        .net("high", &["H.q", "I.a"])
        .net("quiet", &["I.y", "G.clk"])
        .net("gd", &["G.q_bar", "G.d"])
        .net("low", &["Z.q", "F.reset", "G.reset"])
        .voltage("FQ", "F.q")
        .voltage("GQ", "G.q");
    let curves = Curves::of(drawing.design, "1m");
    assert_eq!(curves.at("FQ", 0.1e-3), 0.0, "{:?}", curves.edges("FQ"));
    let first = curves.edges("FQ")[0];
    assert!(first.1 && (first.0 - 701e-6).abs() < 1e-7, "{first:?}");
    assert!(curves.edges("GQ").is_empty(), "{:?}", curves.edges("GQ"));
}

#[test]
fn a_delayed_inverter_starts_a_load_at_its_operating_point() {
    let drawing = Drawing::new()
        .part("H", "logic-constant", [0, 0])
        .set("H", "level", "High")
        .part("I", "inverter", [10, 0])
        .set("I", "delay", "1u")
        .part("X", "logic-output", [20, 0])
        .part("R", "resistor", [30, 0])
        .set("R", "r", "1k")
        .net("high", &["H.q", "I.a"])
        .net("said", &["I.y", "X.d"])
        .net("loaded", &["X.y", "R.p"])
        .net("gnd", &["R.n"])
        .voltage("V", "R.p");
    assert!(Sheets::at_rest(drawing.design.clone())["V"].abs() < 1e-9);
    let curves = Curves::of(drawing.design, "3u");
    assert!(
        curves.values("V").iter().all(|each| each.abs() < 1e-6),
        "{:?}",
        curves.values("V")
    );
}

#[test]
fn rings_of_delayed_inverters_still_turn() {
    for count in [3, 5] {
        let design = Sheets::ring(count).design;
        assert_eq!(Sheets::source(&design).matches("looped: true").count(), count);
        let curves = Curves::of(design, "40u");
        let edges = curves.edges("R");
        assert!(edges.len() >= 40 / count - 2, "{count}: {edges:?}");
    }
}

#[test]
fn a_latch_of_two_delayed_gates_sets_and_keeps() {
    let drawing = Drawing::new()
        .part("K", "clock", [0, 0])
        .set("K", "frequency", "100")
        .set("K", "duty", "10")
        .set("K", "delay", "1m")
        .part("H", "logic-constant", [0, 10])
        .set("H", "level", "High")
        .part("U1", "or", [10, 0])
        .set("U1", "delay", "1u")
        .part("U2", "and", [20, 0])
        .set("U2", "delay", "1u")
        .net("set", &["K.q", "U1.a[0]"])
        .net("kept", &["U2.y", "U1.a[1]"])
        .net("either", &["U1.y", "U2.a[0]"])
        .net("hold", &["H.q", "U2.a[1]"])
        .voltage("Q", "U2.y");
    assert_eq!(Sheets::source(&drawing.design).matches("looped: true").count(), 2);
    let curves = Curves::of(drawing.design, "5m");
    assert_eq!(curves.at("Q", 0.5e-3), 0.0);
    assert_eq!(curves.at("Q", 4e-3), 1.0, "{:?}", curves.edges("Q"));
    assert_eq!(curves.edges("Q").len(), 1);
}

#[test]
fn a_loop_through_the_circuit_is_a_loop_and_starts() {
    let drawing = Drawing::new()
        .part("X1", "logic-input", [0, 0])
        .part("I", "inverter", [10, 0])
        .set("I", "delay", "1u")
        .part("X2", "logic-output", [20, 0])
        .part("R", "resistor", [30, 0])
        .set("R", "r", "1k")
        .part("C", "capacitor", [40, 0])
        .set("C", "c", "100n")
        .net("seen", &["C.p", "R.n", "X1.a"])
        .net("got", &["X1.d", "I.a"])
        .net("said", &["I.y", "X2.d"])
        .net("push", &["X2.y", "R.p"])
        .net("gnd", &["C.n"])
        .voltage("Q", "I.y");
    assert_eq!(Sheets::source(&drawing.design).matches("looped: true").count(), 1);
    let curves = Curves::of(drawing.design, "1m");
    assert!(curves.edges("Q").len() > 10, "{:?}", curves.edges("Q"));
}

#[test]
fn only_the_gates_on_a_loop_are_told_so() {
    // A ring of three, a buffer that reads it and an inverter of a constant: neither is on the loop.
    let drawing = Sheets::ring(3)
        .part("B", "buffer", [0, 20])
        .set("B", "delay", "1u")
        .part("H", "logic-constant", [0, 30])
        .set("H", "level", "High")
        .part("I", "inverter", [10, 30])
        .set("I", "delay", "1u")
        .net("r0", &["B.a"])
        .net("high", &["H.q", "I.a"])
        .voltage("Y", "I.y");
    let source = Sheets::source(&drawing.design);
    for line in source.lines().filter(|line| line.trim_start().starts_with("let ")) {
        let ring = ["let U1 ", "let U2 ", "let U3 "].iter().any(|name| line.contains(name));
        assert_eq!(line.contains("looped: true"), ring, "{line}");
    }
    let curves = Curves::of(drawing.design, "3u");
    assert!(curves.values("Y").iter().all(|each| *each == 0.0));
}

#[test]
fn clocks_set_to_meet_do_meet() {
    // B waits one whole period, so from then on A and B rise and fall together: there is no instant between.
    let drawing = Drawing::new()
        .part("A", "clock", [0, 0])
        .part("B", "clock", [0, 10])
        .set("B", "delay", "1m")
        .net("a", &["A.q"])
        .net("b", &["B.q"])
        .voltage("QA", "A.q")
        .voltage("QB", "B.q");
    let curves = Curves::of(drawing.design, "10m");
    let later = |name: &str| {
        let edges = curves.edges(name);
        edges.into_iter().filter(|edge| edge.0 > 0.9e-3).collect::<Vec<_>>()
    };
    assert_eq!(later("QA"), later("QB"));
    assert_eq!(later("QA").len(), 18);
}

#[test]
fn on_random_sheets_with_no_loop_a_transient_starts_at_the_operating_point() {
    for seed in 1..=8 {
        let design = Sheets::acyclic(seed, 7).design;
        assert!(!Sheets::source(&design).contains("looped: true"), "seed {seed}");
        let rest = Sheets::at_rest(design.clone());
        let curves = Curves::of(design, "20u");
        for place in 0..7 {
            let name = format!("P{place}");
            let expected = rest[&name];
            assert!(
                curves.values(&name).iter().all(|each| *each == expected),
                "seed {seed}, {name}: at rest {expected}, {:?}",
                curves.values(&name)
            );
        }
    }
}

#[test]
fn every_gate_with_a_delay_is_told_of_a_loop_or_keeps_its_memory() {
    let catalog = Bench::catalog();
    let digital = |module: &str, out: bool| {
        let ports = catalog.module(module).into_iter().flat_map(|found| &found.ports);
        ports
            .into_iter()
            .any(|port| port.nature == "Bit" && (port.direction == Some(PortDirection::Out)) == out)
    };
    for part in &catalog.palette.parts {
        let model = &part.models[0];
        let delayed = catalog
            .module(model)
            .is_some_and(|found| found.param("delay").is_some());
        if delayed && digital(model, false) && digital(model, true) {
            assert!(part.memory != part.loop_param.is_some(), "{}", part.id);
        }
    }
}

#[test]
fn a_largest_step_above_a_fiftieth_of_the_run_is_told() {
    let drawing = Drawing::new()
        .part("K", "clock", [0, 0])
        .net("a", &["K.q"])
        .voltage("Q", "K.q");
    for (step, told) in [("10", true), ("101u", true), ("100u", false), ("", false)] {
        let mut design = drawing.design.clone();
        design.run.analysis = Analysis::Transient;
        design.run.transient.stop = "5m".to_string();
        design.run.transient.max_step = step.to_string();
        let folder = tempfile::tempdir().expect("a folder");
        let application = Bench::application();
        let directory = Bench::project(&application, folder.path(), "coarse", &design);
        let result = Bench::result(&application, &directory);
        let notes = result["summary"]["notes"].as_array().expect("notes");
        let said = notes.iter().any(|note| {
            note.as_str()
                .is_some_and(|text| text.starts_with("The largest step is more than a 50th"))
        });
        assert_eq!(said, told, "{step}: {notes:?}");
    }
}
