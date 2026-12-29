//! How a run of logic starts, by simulation: every gate with a delay starts settled, and only on a loop that does not
//! settle one gate is held, so that rings turn at their own period and latches rest; clocks set to meet do meet; and on
//! random sheets a transient starts at the operating point.

use std::collections::{BTreeMap, BTreeSet};
use std::ops::ControlFlow;

use serde_json::Value;
use volterine_core::design::{Analysis, Design};
use volterine_core::netlist::Netlist;
use volterine_core::piperine::{OutputColumn, Piperine, PortDirection, RowSink, RunOrder};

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

    /// Inverters in a ring, one for each of `delays`, their outputs on `r0`, `r1`...
    fn ring(delays: &[&str]) -> Drawing {
        let count = delays.len();
        let mut drawing = Drawing::new();
        for (place, delay) in delays.iter().enumerate() {
            let name = format!("U{}", place + 1);
            drawing = drawing
                .part(&name, "inverter", [10 * place as i32, 0])
                .set(&name, "delay", delay);
        }
        for place in 0..count {
            let from = format!("U{}.y", place + 1);
            let to = format!("U{}.a", (place + 1) % count + 1);
            drawing = drawing.net(&format!("r{place}"), &[&from, &to]);
        }
        drawing.voltage("R", "U1.y")
    }

    /// Whether some gate `U1`, `U2`... of `design` can be reached from its own output.
    fn closes(design: &Design) -> bool {
        let nets = Netlist::of(design, Bench::catalog()).terminal_nets;
        let gates: Vec<&str> = design.components.iter().map(|each| each.name.as_str()).collect();
        let gates: Vec<&str> = gates.into_iter().filter(|name| name.starts_with('U')).collect();
        let reads = |gate: &str, net: &String| {
            let inputs = format!("{gate}.a");
            nets.iter().any(|(id, found)| id.starts_with(&inputs) && found == net)
        };
        gates.iter().any(|start| {
            let (mut seen, mut open) = (BTreeSet::new(), vec![*start]);
            while let Some(gate) = open.pop() {
                let net = &nets[&format!("{gate}.y")];
                open.extend(gates.iter().filter(|next| reads(next, net) && seen.insert(**next)));
            }
            seen.contains(start)
        })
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
fn a_ring_turns_in_twice_the_sum_of_its_delays() {
    let equal = ["1u"; 7];
    let unequal = ["1u", "1.1u", "1.2u", "0.7u", "2u", "0.3u", "1.9u"];
    for (delays, half) in [
        (&equal[..3], 3e-6),
        (&equal[..5], 5e-6),
        (&equal[..7], 7e-6),
        (&unequal[..3], 3.3e-6),
        (&unequal[..5], 6e-6),
        (&unequal[..7], 8.2e-6),
    ] {
        let curves = Curves::of(Sheets::ring(delays).design, "100u");
        curves.assert_turns("R", half);
        assert_eq!(curves.notes.len(), 1, "{delays:?}");
        assert!(curves.notes[0].contains(": on a loop that does not settle by itself, so it holds its"));
    }
}

#[test]
fn a_ring_of_an_even_number_of_inverters_rests() {
    for count in [2, 4] {
        let curves = Curves::of(Sheets::ring(&["1u"; 4][..count]).design, "40u");
        assert!(curves.edges("R").is_empty(), "{count}: {:?}", curves.edges("R"));
    }
}

#[test]
fn the_same_ring_under_other_names_and_drawn_in_another_order_gives_the_same_curve() {
    let drawing = Sheets::ring(&["1u", "1.1u", "1.2u"]);
    let expected = Curves::of(drawing.design.clone(), "40u").edges("R");
    let mut other = drawing.design;
    for (component, name) in other.components.iter_mut().zip(["Z9", "M1", "A4"]) {
        component.name = name.to_string();
    }
    other.components.reverse();
    assert_eq!(Curves::of(other, "40u").edges("R"), expected);
}

#[test]
fn loops_that_share_gates_are_started_by_one_of_them() {
    // y = !y after 2 us AND !y after 3 us: up for 2 us, down for 3.
    let shared = Drawing::new()
        .part("A", "and", [0, 0])
        .set("A", "delay", "1u")
        .part("I1", "inverter", [10, 0])
        .set("I1", "delay", "1u")
        .part("I2", "inverter", [10, 10])
        .set("I2", "delay", "2u")
        .net("both", &["A.y", "I1.a", "I2.a"])
        .net("one", &["I1.y", "A.a[0]"])
        .net("two", &["I2.y", "A.a[1]"])
        .voltage("Q", "A.y");
    let curves = Curves::of(shared.design, "50u");
    assert_eq!(curves.notes, Loops::held("A"));
    let rises: Vec<f64> = curves
        .edges("Q")
        .iter()
        .filter(|edge| edge.1)
        .map(|edge| edge.0)
        .collect();
    assert!(rises.len() > 8, "{rises:?}");
    for pair in rises.windows(2) {
        assert!((pair[1] - pair[0] - 5e-6).abs() < 1e-10, "{rises:?}");
    }
}

#[test]
fn a_ring_inside_a_ring_has_one_gate_held() {
    // The short way round is U1, U2, U3; the long one goes on through I1 and I2.
    let mut drawing = Drawing::new().part("U1", "and", [0, 0]).set("U1", "delay", "1u");
    for (name, part, x) in [
        ("U2", "buffer", 10),
        ("U3", "inverter", 20),
        ("I1", "inverter", 30),
        ("I2", "inverter", 40),
    ] {
        drawing = drawing.part(name, part, [x, 0]).set(name, "delay", "1u");
    }
    let drawing = drawing
        .net("a", &["U1.y", "U2.a"])
        .net("b", &["U2.y", "U3.a"])
        .net("c", &["U3.y", "U1.a[0]", "I1.a"])
        .net("d", &["I1.y", "I2.a"])
        .net("e", &["I2.y", "U1.a[1]"])
        .voltage("Q", "U1.y");
    let curves = Curves::of(drawing.design, "80u");
    assert_eq!(curves.notes, Loops::held("U1"));
    // Both ways open the AND 5 us after its fall, the long one being the later; the short one closes it after 3.
    let edges = curves.edges("Q");
    assert!(edges.len() > 15, "{edges:?}");
    for pair in edges.windows(2) {
        let lasts = if pair[0].1 { 3e-6 } else { 5e-6 };
        assert!((pair[1].0 - pair[0].0 - lasts).abs() < 1e-10, "{edges:?}");
    }
}

#[test]
fn a_latch_with_nothing_pressed_rests_and_clocks_nothing() {
    let mut design = Loops::latched_button(Drawing::new()).design;
    for source in design.components.iter_mut().filter(|each| each.name.starts_with('V')) {
        let params = &mut source.waveform.as_mut().expect("a pulse").params;
        params.insert("v1".to_string(), "0".to_string());
        // The first presses at 1 ms and the second at 2 ms, for 0.2 ms.
        params.insert("v2".to_string(), "5".to_string());
        params.insert(
            "td".to_string(),
            if source.name == "V1" { "2m" } else { "1m" }.to_string(),
        );
        params.insert("pw".to_string(), "0.2m".to_string());
        params.insert("per".to_string(), "10m".to_string());
    }
    let curves = Curves::of(design, "4m");
    assert_eq!(curves.at("Q0", 0.9e-3), 0.0, "{:?}", curves.edges("Q0"));
    assert!(curves.edges("Q0").len() <= 2, "{:?}", curves.edges("Q0"));
    assert_eq!(curves.notes, Vec::<String>::new(), "it rests, so nothing is told");
}

#[test]
fn the_saved_project_alone_rests_a_latch_and_refuses_a_ring_until_it_is_told() {
    // The latch is let go at 1.5 ms, once in each 2 ms.
    let latch = Loops::latched_button(Drawing::new()).design;
    let edges = Alone::edges(&latch, "latched", 4e-3, &[]).expect("the latch settles");
    let rises: Vec<f64> = edges.iter().filter(|edge| edge.1).map(|edge| edge.0).collect();
    assert_eq!(rises.len(), 2, "{edges:?}");
    let ring = Sheets::ring(&["1u"; 3]).design;
    assert!(!Sheets::source(&ring).contains("looped"));
    let fault = Alone::edges(&ring, "r0", 20e-6, &[]).expect_err("a ring has no rest");
    assert!(fault.contains("E0501"), "{fault}");
    let edges = Alone::edges(&ring, "r0", 20e-6, &["U1.looped"]).expect("the ring starts");
    let spans: Vec<f64> = edges.windows(2).map(|pair| pair[1].0 - pair[0].0).collect();
    assert!(
        spans.len() > 3 && spans.iter().all(|span| (span - 3e-6).abs() < 1e-10),
        "{edges:?}"
    );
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
    let curves = Curves::of(drawing.design, "1m");
    assert!(curves.edges("Q").len() > 10, "{:?}", curves.edges("Q"));
    assert_eq!(curves.notes.len(), 1);
    assert!(
        curves.notes[0].starts_with("I: on a loop that does not settle by itself, so it holds"),
        "{:?}",
        curves.notes
    );
}

#[test]
fn a_comparator_closes_a_loop_with_gates_that_starts_and_turns_at_its_thresholds() {
    // A relaxation oscillator: the capacitor is read by a logic input with 2 V of hysteresis, and charged through two
    // gates that together invert.
    let drawing = Drawing::new()
        .part("X1", "logic-input", [0, 0])
        .set("X1", "hysteresis", "2")
        .part("H", "logic-constant", [0, 10])
        .set("H", "level", "High")
        .part("U1", "and", [10, 0])
        .set("U1", "delay", "10n")
        .part("I", "inverter", [20, 0])
        .set("I", "delay", "10n")
        .part("X2", "logic-output", [30, 0])
        .part("R", "resistor", [40, 0])
        .set("R", "r", "1k")
        .part("C", "capacitor", [50, 0])
        .set("C", "c", "100n")
        .net("seen", &["C.p", "R.n", "X1.a"])
        .net("got", &["X1.d", "U1.a[0]"])
        .net("enable", &["H.q", "U1.a[1]"])
        .net("both", &["U1.y", "I.a"])
        .net("said", &["I.y", "X2.d"])
        .net("push", &["X2.y", "R.p"])
        .net("gnd", &["C.n"])
        .voltage("Q", "I.y");
    let curves = Curves::of(drawing.design, "1.2m");
    // From 1.5 V to 3.5 V and back through 1 kohm, the output's 50 ohm and 100 nF, each takes 105 us times ln(7 / 3).
    let half = 1.05e3 * 100e-9 * (3.5_f64 / 1.5).ln();
    let edges = curves.edges("Q");
    let spans: Vec<f64> = edges.windows(2).skip(1).map(|pair| pair[1].0 - pair[0].0).collect();
    assert!(
        spans.len() > 8 && spans.iter().all(|span| (span - half).abs() < 0.03 * half),
        "{half} {edges:?}"
    );
}

#[test]
fn gates_beside_a_ring_and_behind_it_are_not_held() {
    // A ring of three, a buffer that reads it and an inverter of a constant: neither is on the loop.
    let drawing = Sheets::ring(&["1u"; 3])
        .part("B", "buffer", [0, 20])
        .set("B", "delay", "1u")
        .part("H", "logic-constant", [0, 30])
        .set("H", "level", "High")
        .part("I", "inverter", [10, 30])
        .set("I", "delay", "1u")
        .net("r0", &["B.a"])
        .net("high", &["H.q", "I.a"])
        .voltage("Y", "I.y");
    let curves = Curves::of(drawing.design, "3u");
    assert!(curves.values("Y").iter().all(|each| *each == 0.0));
    assert_eq!(curves.notes, Loops::held("U1"));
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
        assert!(!Sheets::closes(&design), "seed {seed}");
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
fn a_largest_step_above_a_hundredth_of_the_run_is_told() {
    let drawing = Drawing::new()
        .part("K", "clock", [0, 0])
        .net("a", &["K.q"])
        .voltage("Q", "K.q");
    for (step, told) in [("10", true), ("51u", true), ("50u", false), ("", false)] {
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
                .is_some_and(|text| text.starts_with("The largest step is more than a 100th"))
        });
        assert_eq!(said, told, "{step}: {notes:?}");
    }
}

/// A saved project run by Piperine with none of this application's care for its start.
#[derive(Default)]
struct Alone {
    /// The changes after time 0: the net, the time, and whether it rises.
    changes: Vec<(String, f64, bool)>,
}

impl RowSink for Alone {
    fn columns(&mut self, _columns: &[OutputColumn]) {}

    fn row(&mut self, _values: &[f64]) -> ControlFlow<()> {
        ControlFlow::Continue(())
    }

    fn change(&mut self, time: f64, stream: &str, value: f64) -> ControlFlow<()> {
        if time > 0.0 {
            self.changes.push((stream.to_string(), time, value >= 0.5));
        }
        ControlFlow::Continue(())
    }
}

impl Alone {
    /// The changes of `net` in a transient of the saved `design` up to `stop` with the flags `held` set, or the text
    /// of the first fault.
    fn edges(design: &Design, net: &str, stop: f64, held: &[&str]) -> Result<Vec<(f64, bool)>, String> {
        let folder = tempfile::tempdir().expect("a folder");
        let directory = Bench::project(&Bench::application(), folder.path(), "alone", design);
        let order = RunOrder {
            analysis: "transient".to_string(),
            stop: Some(stop),
            held: held.iter().map(ToString::to_string).collect(),
            ..RunOrder::default()
        };
        let mut found = Alone::default();
        match Piperine::run(directory.as_ref(), &order, &mut |_| {}, &mut found) {
            Ok(_) => {
                let of_net = found.changes.into_iter().filter(|change| change.0.ends_with(net));
                Ok(of_net.map(|(_, time, rises)| (time, rises)).collect())
            }
            Err(faults) => Err(faults[0].message.clone()),
        }
    }
}

/// Sheets that close a loop or clock a flip-flop through gates.
struct Loops;

impl Loops {
    /// Sets the waveform of the pulse source `name`.
    fn pulse(mut drawing: Drawing, name: &str, values: [&str; 5]) -> Drawing {
        let source = drawing.design.components.iter_mut().find(|placed| placed.name == name);
        let params = &mut source.expect("the source").waveform.as_mut().expect("a pulse").params;
        for (param, value) in ["v1", "v2", "td", "pw", "per"].into_iter().zip(values) {
            params.insert(param.to_string(), value.to_string());
        }
        drawing
    }

    /// The note of a run whose gates `names` were held.
    fn held(names: &str) -> Vec<String> {
        let holds = if names.contains(',') { "each holds" } else { "it holds" };
        vec![format!(
            "{names}: on a loop that does not settle by itself, so {holds} its starting level until its delay has \
             passed."
        )]
    }

    /// A switch to ground, closed from 1 ms for 0.5 ms each 2 ms, pulled up from a 5 V source on a plain wire, through
    /// a logic input and a buffer of 10 ns into a divider; the buffer also lights a lamp back to the same wire.
    fn lamp_on_a_supply_wire() -> Drawing {
        let drawing = Drawing::new()
            .part("V1", "voltage-dc", [0, 0])
            .set("V1", "dc", "5")
            .part("R1", "resistor", [10, 0])
            .set("R1", "r", "10k")
            .part("S1", "switch-voltage", [20, 0])
            .set("S1", "ron", "1")
            .set("S1", "roff", "1e6")
            .set("S1", "vt", "2.5")
            .part("V2", "voltage-pulse", [30, 0])
            .part("X1", "logic-input", [40, 0])
            .part("B", "buffer", [50, 0])
            .set("B", "delay", "10n")
            .part("F", "d-flip-flop", [60, 0])
            .part("Z", "logic-constant", [0, 20])
            .part("X2", "logic-output", [70, 0])
            .part("R2", "resistor", [80, 0])
            .set("R2", "r", "1k")
            .net("rail", &["V1.p", "R1.p", "R2.p"])
            .net("pushed", &["R1.n", "S1.p", "X1.a"])
            .net("gate", &["V2.p", "S1.cp"])
            .net("gnd", &["V1.n", "V2.n", "S1.n", "S1.cn"])
            .net("seen", &["X1.d", "B.a"])
            .net("late", &["B.y", "F.clk", "X2.d"])
            .net("fd", &["F.q_bar", "F.d"])
            .net("low", &["Z.q", "F.reset"])
            .net("lamp", &["X2.y", "R2.n"])
            .voltage("Q", "F.q");
        Loops::pulse(drawing, "V2", ["0", "5", "1m", "0.5m", "2m"])
    }

    /// A button of two contacts that rests on one and is down on the other from 1 ms for 0.5 ms each 2 ms, a latch of
    /// two gates made of an OR and an inverter of 10 ns, and two flip-flops that count its rises.
    fn latched_button(mut drawing: Drawing) -> Drawing {
        drawing = drawing
            .part("V1", "voltage-pulse", [0, 100])
            .part("V2", "voltage-pulse", [10, 100])
            .part("XS", "logic-input", [20, 100])
            .part("XR", "logic-input", [30, 100])
            .part("O1", "or", [40, 100])
            .part("N1", "inverter", [50, 100])
            .set("N1", "delay", "10n")
            .part("O2", "or", [60, 100])
            .part("N2", "inverter", [70, 100])
            .set("N2", "delay", "10n")
            .part("F", "d-flip-flop", [80, 100])
            .part("G", "d-flip-flop", [90, 100])
            .part("Z", "logic-constant", [0, 120])
            .net("press", &["V1.p", "XS.a"])
            .net("rest", &["V2.p", "XR.a"])
            .net("gnd", &["V1.n", "V2.n"])
            .net("s", &["XS.d", "O1.a[0]"])
            .net("r", &["XR.d", "O2.a[0]"])
            .net("o1", &["O1.y", "N1.a"])
            .net("o2", &["O2.y", "N2.a"])
            .net("latched", &["N1.y", "O2.a[1]", "F.clk"])
            .net("other", &["N2.y", "O1.a[1]"])
            .net("fd", &["F.q_bar", "F.d", "G.clk"])
            .net("gd", &["G.q_bar", "G.d"])
            .net("low", &["Z.q", "F.reset", "G.reset"])
            .voltage("Q0", "F.q")
            .voltage("Q1", "G.q");
        drawing = Loops::pulse(drawing, "V1", ["0", "5", "1m", "0.5m", "2m"]);
        Loops::pulse(drawing, "V2", ["5", "0", "1m", "0.5m", "2m"])
    }

    /// The count of the latched button's flip-flops at rest before the first press and after each of four.
    fn count(curves: &Curves) -> [f64; 5] {
        [0.5e-3, 2e-3, 4e-3, 6e-3, 7.8e-3].map(|time| curves.at("Q0", time) + 2.0 * curves.at("Q1", time))
    }

    /// A clock of 1 kHz and a pulse of 1 ms on the data of the first of three flip-flops in a row, `delay` typed on each
    /// of them when given. The clock of each goes through gates with no delay.
    fn shift_register(delay: Option<&str>) -> Drawing {
        let mut drawing = Drawing::new()
            .part("K", "clock", [0, 0])
            .part("V1", "voltage-pulse", [0, 10])
            .part("X1", "logic-input", [10, 10])
            .part("H", "logic-constant", [0, 20])
            .set("H", "level", "High")
            .part("Z", "logic-constant", [0, 30])
            .part("O", "or", [10, 0])
            .part("A", "and", [10, 40])
            .part("B1", "buffer", [20, 40])
            .part("B2", "buffer", [10, 50])
            .part("B3", "buffer", [20, 50])
            .part("B4", "buffer", [30, 50])
            .part("F", "d-flip-flop", [40, 0])
            .part("G", "d-flip-flop", [40, 20])
            .part("J", "d-flip-flop", [40, 40])
            .net("clk", &["K.q", "O.a[0]", "A.a[0]", "B2.a"])
            .net("push", &["V1.p", "X1.a"])
            .net("gnd", &["V1.n"])
            .net("data", &["X1.d", "F.d"])
            .net("high", &["H.q", "A.a[1]"])
            .net("low", &["Z.q", "O.a[1]", "F.reset", "G.reset", "J.reset"])
            .net("c1", &["O.y", "F.clk"])
            .net("a1", &["A.y", "B1.a"])
            .net("c2", &["B1.y", "G.clk"])
            .net("b1", &["B2.y", "B3.a"])
            .net("b2", &["B3.y", "B4.a"])
            .net("c3", &["B4.y", "J.clk"])
            .net("q1", &["F.q", "G.d"])
            .net("q2", &["G.q", "J.d"])
            .voltage("Q1", "F.q")
            .voltage("Q2", "G.q")
            .voltage("Q3", "J.q");
        if let Some(delay) = delay {
            for name in ["F", "G", "J"] {
                drawing = drawing.set(name, "delay", delay);
            }
        }
        Loops::pulse(drawing, "V1", ["0", "5", "0.5m", "1m", "100m"])
    }

    /// Asserts that each stage of the shift register takes the pulse one period after the one before it.
    fn assert_shifts(drawing: Drawing) {
        let curves = Curves::of(drawing.design, "5m");
        for (name, rise) in [("Q1", 1e-3), ("Q2", 2e-3), ("Q3", 3e-3)] {
            let edges = curves.edges(name);
            assert_eq!(edges.len(), 2, "{name}: {edges:?}");
            assert!(edges[0].1 && (edges[0].0 - rise).abs() < 1e-8, "{name}: {edges:?}");
        }
    }

    /// Gates of one or two inputs fed by constants and by any gate, itself and those after it too, so that loops close,
    /// each with a delay or none, and a flip-flop that halves the output of each of three, all drawn from `seed`.
    fn knotted(seed: u64, gates: usize) -> Drawing {
        let mut state = seed;
        let mut next = move |below: usize| {
            state = state.wrapping_mul(6_364_136_223_846_793_005).wrapping_add(1);
            (state >> 33) as usize % below
        };
        let mut drawing = Drawing::new()
            .part("H0", "logic-constant", [0, 0])
            .set("H0", "level", "High")
            .part("H1", "logic-constant", [0, 10]);
        let mut given = vec!["h0".to_string(), "h1".to_string()];
        given.extend((0..gates).map(|place| format!("g{place}")));
        let mut read: Vec<Vec<String>> = vec![Vec::new(); given.len()];
        read[0].push("H0.q".to_string());
        read[1].push("H1.q".to_string());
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
                read[next(given.len())].push(format!("{name}.{port}"));
            }
            read[place + 2].push(format!("{name}.y"));
        }
        for place in 0..3 {
            let name = format!("F{place}");
            drawing = drawing
                .part(&name, "d-flip-flop", [20 + 10 * place, 40])
                .net(&format!("d{place}"), &[&format!("{name}.q_bar"), &format!("{name}.d")]);
            read[2 + place as usize].push(format!("{name}.clk"));
            read[1].push(format!("{name}.reset"));
        }
        for (net, ids) in given.iter().zip(&read) {
            let ids: Vec<&str> = ids.iter().map(String::as_str).collect();
            drawing = drawing.net(net, &ids);
        }
        for place in 0..gates {
            drawing = drawing.voltage(&format!("P{place}"), &format!("U{}.y", place + 1));
        }
        for place in 0..3 {
            drawing = drawing.voltage(&format!("Q{place}"), &format!("F{place}.q"));
        }
        drawing
    }

    /// What is told with the result of `design`.
    fn notes(design: &Design) -> Vec<String> {
        let folder = tempfile::tempdir().expect("a folder");
        let application = Bench::application();
        let directory = Bench::project(&application, folder.path(), "told", design);
        let result = Bench::result(&application, &directory);
        let notes = result["summary"]["notes"].as_array().expect("notes").iter();
        notes.map(|note| note.as_str().expect("a note").to_string()).collect()
    }

    /// The values at rest of `design`, when it has them.
    fn settled(mut design: Design) -> Option<BTreeMap<String, f64>> {
        design.run.analysis = Analysis::Op;
        let folder = tempfile::tempdir().expect("a folder");
        let application = Bench::application();
        let directory = Bench::project(&application, folder.path(), "knot", &design);
        let start = Bench::call(&application, "start_run", serde_json::json!({ "directory": directory }));
        let answer = Bench::finish(&application, &start);
        (answer["state"] == "done").then(|| Sheets::at_rest(design))
    }
}

#[test]
fn a_supply_drawn_as_a_wire_makes_no_false_edge() {
    let curves = Curves::of(Loops::lamp_on_a_supply_wire().design, "6m");
    let first = curves.edges("Q").first().copied().expect("an edge");
    assert!(first.1 && (first.0 - 1.5015e-3).abs() < 2e-6, "{first:?}");
    assert_eq!(curves.notes, Vec::<String>::new());
}

#[test]
fn a_supply_wire_behind_a_resistor_makes_a_loop_that_settles_and_holds_nothing() {
    // No ideal source holds the wire here: the loop through it is there, and its operating point settles.
    let drawing = Loops::lamp_on_a_supply_wire()
        .part("R3", "resistor", [90, 0])
        .set("R3", "r", "10");
    let mut design = drawing.design.clone();
    let source = drawing.terminal("V1.p").at;
    design.labels.retain(|label| label.at != source);
    let drawing = Drawing { design }
        .net("source", &["V1.p", "R3.p"])
        .net("rail", &["R3.n"]);
    let curves = Curves::of(drawing.design, "6m");
    let first = curves.edges("Q").first().copied().expect("an edge");
    assert!(first.1 && (first.0 - 1.5015e-3).abs() < 2e-6, "{first:?}");
    assert_eq!(curves.notes, Vec::<String>::new());
}

#[test]
fn a_latch_with_a_resting_state_counts_no_start() {
    let curves = Curves::of(Loops::latched_button(Drawing::new()).design, "7.9m");
    assert_eq!(Loops::count(&curves), [0.0, 1.0, 2.0, 3.0, 0.0]);
    assert_eq!(curves.notes, Vec::<String>::new());
}

#[test]
fn beside_a_ring_only_the_ring_is_held() {
    let curves = Curves::of(Loops::latched_button(Sheets::ring(&["1u"; 3])).design, "7.9m");
    assert_eq!(Loops::count(&curves), [0.0, 1.0, 2.0, 3.0, 0.0]);
    curves.assert_turns("R", 3e-6);
    assert_eq!(curves.notes, Loops::held("U1"));
}

#[test]
fn a_ring_that_waits_for_its_enable_is_not_held() {
    // An AND and an inverter in a ring: at rest while the AND's other input is low, turning once it is high.
    let drawing = Drawing::new()
        .part("K", "clock", [0, 0])
        .set("K", "frequency", "10k")
        .set("K", "delay", "100u")
        .part("U1", "and", [10, 0])
        .set("U1", "delay", "1u")
        .part("U2", "inverter", [20, 0])
        .set("U2", "delay", "1u")
        .net("enable", &["K.q", "U1.a[0]"])
        .net("back", &["U2.y", "U1.a[1]"])
        .net("gated", &["U1.y", "U2.a"])
        .voltage("Q", "U1.y");
    let curves = Curves::of(drawing.design, "140u");
    let edges = curves.edges("Q");
    assert!(edges.len() > 10 && edges[0].0 > 100e-6, "{edges:?}");
    assert_eq!(curves.notes, Vec::<String>::new());
}

#[test]
fn a_ring_that_another_ring_clocks_is_held_as_well() {
    // The second ring is an AND and an inverter, the AND open while the first ring's output starts high: it is held
    // at the second start, the first already being so.
    let drawing = Sheets::ring(&["1u"; 3])
        .part("I", "inverter", [0, 20])
        .set("I", "delay", "1u")
        .part("A", "and", [10, 20])
        .set("A", "delay", "1u")
        .net("own", &["I.y", "A.a[0]"])
        .net("both", &["A.y", "I.a"])
        .net("r0", &["A.a[1]"])
        .voltage("S", "I.y");
    let curves = Curves::of(drawing.design, "40u");
    curves.assert_turns("R", 3e-6);
    assert!(!curves.edges("S").is_empty());
    assert_eq!(curves.notes, Loops::held("A, U1"));
}

#[test]
fn a_shift_register_with_gates_in_its_clocks_skips_no_stage() {
    Loops::assert_shifts(Loops::shift_register(None));
}

#[test]
fn a_flip_flop_saved_with_no_delay_keeps_it_and_waits_a_picosecond() {
    let design = Loops::shift_register(Some("0")).design;
    let source = Sheets::source(&design);
    let flip_flops = source.lines().filter(|line| line.contains("DFlipFlop("));
    assert_eq!(flip_flops.filter(|line| line.contains("delay: 0.0 };")).count(), 3);
    Loops::assert_shifts(Drawing { design });
}

#[test]
fn every_part_that_keeps_a_value_has_a_delay_of_its_own() {
    let catalog = Bench::catalog();
    let memories: Vec<_> = catalog.palette.parts.iter().filter(|part| part.memory).collect();
    assert!(!memories.is_empty());
    for part in memories {
        assert_eq!(part.starts.get("delay").map(String::as_str), Some("1n"), "{}", part.id);
        for model in &part.models {
            let param = catalog.module(model).and_then(|module| module.param("delay"));
            let param = param.unwrap_or_else(|| panic!("{model} has no delay"));
            assert_eq!(param.default.as_deref(), Some("1n"), "{model}");
            assert!(param.description.contains("A 0 acts as 1 ps."), "{model}");
        }
    }
}

#[test]
fn a_divider_feeding_a_divider_counts_down() {
    let drawing = Drawing::new()
        .part("K", "clock", [0, 0])
        .part("B", "buffer", [10, 0])
        .part("F", "d-flip-flop", [20, 0])
        .part("G", "d-flip-flop", [30, 0])
        .part("Z", "logic-constant", [0, 20])
        .net("clk", &["K.q", "F.clk"])
        .net("fd", &["F.q_bar", "F.d"])
        .net("half", &["F.q", "B.a"])
        .net("late", &["B.y", "G.clk"])
        .net("gd", &["G.q_bar", "G.d"])
        .net("low", &["Z.q", "F.reset", "G.reset"])
        .voltage("Q0", "F.q")
        .voltage("Q1", "G.q");
    let curves = Curves::of(drawing.design, "4.9m");
    let count = [0.5e-3, 1.5e-3, 2.5e-3, 3.5e-3, 4.5e-3];
    let count = count.map(|time| curves.at("Q0", time) + 2.0 * curves.at("Q1", time));
    assert_eq!(count, [3.0, 2.0, 1.0, 0.0, 3.0]);
}

#[test]
fn a_synchronous_counter_with_gates_in_its_data_counts() {
    // The second bit takes q0 XOR q1, and its clock comes through a buffer.
    let drawing = Drawing::new()
        .part("K", "clock", [0, 0])
        .part("B", "buffer", [10, 0])
        .part("A1", "and", [20, 0])
        .part("A2", "and", [20, 20])
        .part("O", "or", [30, 0])
        .part("F", "d-flip-flop", [40, 0])
        .part("G", "d-flip-flop", [50, 0])
        .part("Z", "logic-constant", [0, 20])
        .net("clk", &["K.q", "F.clk", "B.a"])
        .net("late", &["B.y", "G.clk"])
        .net("q0", &["F.q", "A1.a[0]"])
        .net("n0", &["F.q_bar", "F.d", "A2.a[0]"])
        .net("q1", &["G.q", "A2.a[1]"])
        .net("n1", &["G.q_bar", "A1.a[1]"])
        .net("one", &["A1.y", "O.a[0]"])
        .net("two", &["A2.y", "O.a[1]"])
        .net("next", &["O.y", "G.d"])
        .net("low", &["Z.q", "F.reset", "G.reset"])
        .voltage("Q0", "F.q")
        .voltage("Q1", "G.q");
    let curves = Curves::of(drawing.design, "4.9m");
    let count = [0.5e-3, 1.5e-3, 2.5e-3, 3.5e-3, 4.5e-3];
    let count = count.map(|time| curves.at("Q0", time) + 2.0 * curves.at("Q1", time));
    assert_eq!(count, [1.0, 2.0, 3.0, 0.0, 1.0]);
}

#[test]
fn on_random_sheets_with_loops_that_settle_nothing_moves_from_the_operating_point() {
    let (mut judged, mut closed) = (0, 0);
    for seed in 1..=24 {
        let design = Loops::knotted(seed, 6).design;
        let Some(rest) = Loops::settled(design.clone()) else {
            continue;
        };
        judged += 1;
        closed += usize::from(Sheets::closes(&design));
        let curves = Curves::of(design, "20u");
        assert_eq!(curves.notes, Vec::<String>::new(), "seed {seed}");
        for place in 0..6 {
            let name = format!("P{place}");
            let expected = rest[&name];
            assert!(
                curves.values(&name).iter().all(|each| *each == expected),
                "seed {seed}, {name}: at rest {expected}, {:?}",
                curves.values(&name)
            );
        }
        for place in 0..3 {
            let name = format!("Q{place}");
            assert!(
                curves.values(&name).iter().all(|each| *each == 0.0),
                "seed {seed}, {name} counts: {:?}",
                curves.values(&name)
            );
        }
    }
    assert!(judged >= 12 && closed >= 8, "{judged} settle, {closed} with a loop");
}

#[test]
fn random_knots_that_do_not_settle_start_with_few_gates_held() {
    let (mut started, mut most) = (0, 0);
    for seed in 1..=10 {
        let mut design = Loops::knotted(seed, 6).design;
        if Loops::settled(design.clone()).is_some() {
            continue;
        }
        for gate in design.components.iter_mut().filter(|each| each.name.starts_with('U')) {
            gate.params.insert("delay".to_string(), "1u".to_string());
        }
        let curves = Curves::of(design, "20u");
        let held = curves.notes.first().map_or(0, |note| note.matches(',').count());
        started += 1;
        most = most.max(held);
    }
    assert!(started >= 3 && most <= 3, "{started} started, at most {most} held");
}

#[test]
fn a_long_chain_with_no_loop_is_not_called_one() {
    let mut drawing = Drawing::new().part("H", "logic-constant", [0, 0]);
    let mut from = "H.q".to_string();
    for place in 0..24 {
        let (out, input, load) = (format!("Y{place}"), format!("X{place}"), format!("R{place}"));
        let y = 20 * (place + 1);
        drawing = drawing
            .part(&out, "logic-output", [0, y])
            .part(&load, "resistor", [20, y])
            .part(&input, "logic-input", [40, y])
            .net(&format!("d{place}"), &[&from, &format!("{out}.d")])
            .net(
                &format!("a{place}"),
                &[&format!("{out}.y"), &format!("{load}.p"), &format!("{input}.a")],
            )
            .net("gnd", &[&format!("{load}.n")]);
        from = format!("{input}.d");
    }
    let mut design = drawing.voltage("Q", &from).set("H", "level", "High").design;
    design.run.analysis = Analysis::Op;
    let folder = tempfile::tempdir().expect("a folder");
    let application = Bench::application();
    let directory = Bench::project(&application, folder.path(), "chain", &design);
    let start = Bench::call(&application, "start_run", serde_json::json!({ "directory": directory }));
    let answer = Bench::finish(&application, &start);
    let message = answer["issues"][0]["message"].as_str().expect("a fault");
    assert!(
        message.starts_with("The simulator gave up before the values settled"),
        "{message}"
    );
    assert!(message.contains("There is no loop here"), "{message}");
    assert!(answer["issues"][0]["element"].is_string(), "{answer}");
}

#[test]
fn a_sweep_of_parts_that_keep_a_value_says_that_no_delay_acts() {
    let drawing = Drawing::new()
        .part("V1", "voltage-dc", [0, 0])
        .part("X1", "logic-input", [10, 0])
        .part("Z", "logic-constant", [0, 20])
        .net("a", &["V1.p", "X1.a"])
        .net("gnd", &["V1.n"])
        .net("clk", &["X1.d"])
        .voltage("Q", "X1.d");
    let clocked = Drawing {
        design: drawing.design.clone(),
    }
    .part("F", "d-flip-flop", [20, 0])
    .net("clk", &["F.clk"])
    .net("fd", &["F.q_bar", "F.d"])
    .net("low", &["Z.q", "F.reset"]);
    for (mut design, told) in [(drawing.design, false), (clocked.design, true)] {
        design.run.analysis = Analysis::Dc;
        design.run.dc.sweep = "V1.dc".to_string();
        design.run.dc.step = "1".to_string();
        let notes = Loops::notes(&design);
        let said = "No delay acts in a DC sweep: F may take a new value a step early when a gate stands in its clock.";
        assert_eq!(notes, if told { vec![said.to_string()] } else { Vec::new() });
    }
}

#[test]
fn a_flip_flop_too_slow_for_its_clock_is_told() {
    let said = "F: its delay is not below half the period of its clock, so it may miss edges. Make the delay smaller.";
    for (frequency, delay, told) in [
        ("1G", "1n", true),
        ("500M", "1n", true),
        ("400M", "1n", false),
        ("1G", "0.1n", false),
    ] {
        let drawing = Drawing::new()
            .part("K", "clock", [0, 0])
            .set("K", "frequency", frequency)
            .part("B", "buffer", [10, 0])
            .part("F", "d-flip-flop", [20, 0])
            .set("F", "delay", delay)
            .part("Z", "logic-constant", [0, 20])
            .net("k", &["K.q", "B.a"])
            .net("clk", &["B.y", "F.clk"])
            .net("fd", &["F.q_bar", "F.d"])
            .net("low", &["Z.q", "F.reset"])
            .voltage("Q", "F.q");
        let curves = Curves::of(drawing.design, "10n");
        let expected = if told { vec![said.to_string()] } else { Vec::new() };
        assert_eq!(curves.notes, expected, "{frequency} {delay}");
    }
}
