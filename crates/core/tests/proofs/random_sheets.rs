//! Random sheets of logic, drawn from a seed, and what every one of them must do: a transient starts at the operating
//! point, and a knot that does not settle holds few gates.

use std::collections::{BTreeMap, BTreeSet};

use serde_json::Value;
use volterine_core::design::{Analysis, Design};
use volterine_core::netlist::Netlist;

use crate::support::{Bench, Drawing};

/// What a transient of a sheet gave.
struct Run {
    /// The curves, as the window reads them.
    result: Value,
    /// What the result tells besides its values.
    notes: Vec<String>,
}

impl Run {
    /// Runs `design` for `stop` of time.
    fn of(mut design: Design, stop: &str) -> Run {
        design.run.analysis = Analysis::Transient;
        design.run.transient.stop = stop.to_string();
        let folder = tempfile::tempdir().expect("a folder");
        let application = Bench::application();
        let directory = Bench::project(application, folder.path(), "sheet", &design);
        let result = Bench::result(application, &directory);
        let notes = result["summary"]["notes"].as_array().expect("notes").iter();
        let notes = notes.map(|note| note.as_str().expect("a note").to_string()).collect();
        Run { result, notes }
    }

    /// The values of the probe `name`.
    fn values(&self, name: &str) -> Vec<f64> {
        let traces = self.result["traces"].as_array().expect("traces");
        let trace = traces.iter().find(|trace| trace["name"] == name).expect("the curve");
        let values = trace["values"].as_array().expect("values").iter();
        values.map(|value| value.as_f64().expect("a number")).collect()
    }
}

/// Sheets with no loop.
struct Sheets;

impl Sheets {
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

/// Sheets that close loops.
struct Loops;

impl Loops {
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

    /// The values at rest of `design`, when it has them.
    fn settled(mut design: Design) -> Option<BTreeMap<String, f64>> {
        design.run.analysis = Analysis::Op;
        let folder = tempfile::tempdir().expect("a folder");
        let application = Bench::application();
        let directory = Bench::project(application, folder.path(), "knot", &design);
        let start = Bench::call(application, "start_run", serde_json::json!({ "directory": directory }));
        let answer = Bench::finish(application, &start);
        (answer["state"] == "done").then(|| Bench::at_rest(design))
    }
}

#[test]
fn quick_on_random_sheets_with_no_loop_a_transient_starts_at_the_operating_point() {
    for seed in 1..=8 {
        let design = Sheets::acyclic(seed, 7).design;
        assert!(!Sheets::closes(&design), "seed {seed}");
        let rest = Bench::at_rest(design.clone());
        let curves = Run::of(design, "20u");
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
fn quick_on_random_sheets_with_loops_that_settle_nothing_moves_from_the_operating_point() {
    let (mut judged, mut closed) = (0, 0);
    for seed in 1..=24 {
        let design = Loops::knotted(seed, 6).design;
        let Some(rest) = Loops::settled(design.clone()) else {
            continue;
        };
        judged += 1;
        closed += usize::from(Sheets::closes(&design));
        let curves = Run::of(design, "20u");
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
fn quick_random_knots_that_do_not_settle_start_with_few_gates_held() {
    let (mut started, mut most) = (0, 0);
    for seed in 1..=10 {
        let mut design = Loops::knotted(seed, 6).design;
        if Loops::settled(design.clone()).is_some() {
            continue;
        }
        for gate in design.components.iter_mut().filter(|each| each.name.starts_with('U')) {
            gate.params.insert("delay".to_string(), "1u".to_string());
        }
        let curves = Run::of(design, "20u");
        let held = curves.notes.first().map_or(0, |note| note.matches(',').count());
        started += 1;
        most = most.max(held);
    }
    assert!(started >= 3 && most <= 3, "{started} started, at most {most} held");
}
