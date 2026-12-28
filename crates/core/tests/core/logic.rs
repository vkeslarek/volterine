//! The logic parts and the two converters, by simulation: truth tables, the flip-flop's sequence, the thresholds of the
//! logic input, the levels and the output resistance of the logic output, a mixed sheet and a sheet with no ground.

use serde_json::Value;
use volterine_core::design::{Analysis, Design};

use crate::support::{Bench, Drawing};

/// The curves of a run, by the name of what they read.
struct Curves {
    /// The times of the rows.
    time: Vec<f64>,
    /// The values of each probe.
    traces: Vec<(String, Vec<f64>)>,
}

impl Curves {
    /// Runs `drawing` for `stop` of time.
    fn of(mut design: Design, stop: &str) -> Curves {
        design.run.analysis = Analysis::Transient;
        design.run.transient.stop = stop.to_string();
        let folder = tempfile::tempdir().expect("a folder");
        let application = Bench::application();
        let directory = Bench::project(&application, folder.path(), "logic", &design);
        let result = Bench::result(&application, &directory);
        let numbers = |list: &Value| -> Vec<f64> {
            let values = list.as_array().expect("a list").iter();
            values.map(|value| value.as_f64().expect("a number")).collect()
        };
        let traces = result["traces"].as_array().expect("traces");
        let curves = Curves {
            time: numbers(&result["scale"]["values"]),
            traces: traces
                .iter()
                .map(|trace| {
                    (
                        trace["name"].as_str().expect("a name").to_string(),
                        numbers(&trace["values"]),
                    )
                })
                .collect(),
        };
        assert!(curves.time.is_sorted(), "time never goes back");
        curves
    }

    /// The values of the probe `name`.
    fn values(&self, name: &str) -> &[f64] {
        let found = self.traces.iter().find(|trace| trace.0 == name);
        &found.unwrap_or_else(|| panic!("no curve {name}")).1
    }

    /// The value of `name` at `time`: that of the last row not after it.
    fn at(&self, name: &str, time: f64) -> f64 {
        let row = self.time.partition_point(|each| *each <= time);
        self.values(name)[row.saturating_sub(1)]
    }

    /// The times at which `name` crosses the middle between 0 and 1, and whether it rises there.
    fn edges(&self, name: &str) -> Vec<(f64, bool)> {
        let values = self.values(name);
        (1..values.len())
            .filter(|row| (values[row - 1] < 0.5) != (values[*row] < 0.5))
            .map(|row| (self.time[row], values[row] >= 0.5))
            .collect()
    }
}

/// Three clocks of halving rate, so that every pattern of three inputs comes by within 2 ms.
struct Patterns;

impl Patterns {
    /// The clocks `A`, `B` and `C`, their nets `a`, `b` and `c`.
    fn clocks() -> Drawing {
        Drawing::new()
            .part("A", "clock", [0, 0])
            .set("A", "frequency", "4k")
            .part("B", "clock", [0, 10])
            .set("B", "frequency", "2k")
            .part("C", "clock", [0, 20])
            .set("C", "frequency", "1k")
            .net("a", &["A.q"])
            .net("b", &["B.q"])
            .net("c", &["C.q"])
    }
}

#[test]
fn the_gates_give_their_truth_tables_with_no_ground() {
    let drawing = Patterns::clocks()
        .part("U1", "and", [20, 0])
        .set("U1", "inputs", "3")
        .part("U2", "or", [20, 20])
        .set("U2", "inputs", "3")
        .part("U3", "buffer", [20, 40])
        .part("U4", "inverter", [20, 50])
        .net("a", &["U1.a[0]", "U2.a[0]", "U3.a", "U4.a"])
        .net("b", &["U1.a[1]", "U2.a[1]"])
        .net("c", &["U1.a[2]", "U2.a[2]"])
        .net("all", &["U1.y"])
        .net("any", &["U2.y"])
        .net("same", &["U3.y"])
        .net("not", &["U4.y"])
        .voltage("A", "A.q")
        .voltage("B", "B.q")
        .voltage("C", "C.q")
        .voltage("ALL", "U1.y")
        .voltage("ANY", "U2.y")
        .voltage("SAME", "U3.y")
        .voltage("NOT", "U4.y");
    assert!(drawing.design.grounds.is_empty());
    let curves = Curves::of(drawing.design, "2m");
    let mut seen = std::collections::BTreeSet::new();
    // A quarter of the period of `A` is 62.5 us: the middle of each stretch in which nothing changes.
    for place in 0..16 {
        let time = 62.5e-6 + f64::from(place) * 125e-6;
        let [a, b, c] = ["A", "B", "C"].map(|name| curves.at(name, time) >= 0.5);
        seen.insert([a, b, c]);
        let said = |name: &str| curves.at(name, time) >= 0.5;
        assert_eq!(said("ALL"), a && b && c, "AND at {time}");
        assert_eq!(said("ANY"), a || b || c, "OR at {time}");
        assert_eq!(said("SAME"), a, "buffer at {time}");
        assert_eq!(said("NOT"), !a, "inverter at {time}");
    }
    assert_eq!(seen.len(), 8, "every row of the table");
    // Every change of the clock of 4 kHz has its rows: 4 periods are 2 rises and falls each.
    let edges = curves.edges("A");
    assert!(edges.len() >= 15, "{edges:?}");
}

#[test]
fn a_clock_keeps_its_frequency_duty_delay_and_start() {
    let drawing = Drawing::new()
        .part("K", "clock", [0, 0])
        .set("K", "frequency", "1k")
        .set("K", "duty", "25")
        .set("K", "delay", "100u")
        .part("H", "clock", [0, 10])
        .set("H", "starts", "High")
        .net("k", &["K.q"])
        .net("h", &["H.q"])
        .voltage("K", "K.q")
        .voltage("H", "H.q");
    let curves = Curves::of(drawing.design, "3m");
    let edges = curves.edges("K");
    let rises: Vec<f64> = edges.iter().filter(|edge| edge.1).map(|edge| edge.0).collect();
    let falls: Vec<f64> = edges.iter().filter(|edge| !edge.1).map(|edge| edge.0).collect();
    assert!(rises.len() >= 2 && falls.len() >= 2, "{edges:?}");
    assert!((rises[1] - rises[0] - 1e-3).abs() < 1e-9, "{rises:?}");
    let high = falls.iter().find(|fall| **fall > rises[0]).expect("a fall") - rises[0];
    assert!((high - 250e-6).abs() < 1e-9, "{high}");
    assert!(rises[0] >= 100e-6 - 1e-9, "{rises:?}");
    // Its first edge is at once, so a clock that starts high is low in its first half period.
    assert_eq!(curves.at("H", 10e-6), 0.0);
    assert_eq!(curves.at("H", 600e-6), 1.0);
}

#[test]
fn the_flip_flop_divides_takes_its_edge_and_resets() {
    // Clock of 1 kHz; reset is high from 3.2 ms to 3.7 ms through a logic input.
    let drawing = Drawing::new()
        .part("K", "clock", [0, 0])
        .part("F", "d-flip-flop", [20, 0])
        .part("G", "d-flip-flop", [20, 20])
        .set("G", "edge", "Falling")
        .part("V1", "voltage-pulse", [0, 30])
        .part("X1", "logic-input", [10, 30])
        .net("clk", &["K.q", "F.clk", "G.clk"])
        .net("dat", &["F.q_bar", "F.d"])
        .net("gdat", &["G.q_bar", "G.d"])
        .net("push", &["V1.p", "X1.a"])
        .net("gnd", &["V1.n"])
        .net("rst", &["X1.d", "F.reset", "G.reset"])
        .voltage("CLK", "K.q")
        .voltage("Q", "F.q")
        .voltage("NQ", "F.q_bar")
        .voltage("GQ", "G.q");
    let mut design = drawing.design;
    let source = design
        .components
        .iter_mut()
        .find(|placed| placed.name == "V1")
        .expect("V1");
    let params = &mut source.waveform.as_mut().expect("a pulse").params;
    for (name, value) in [
        ("v1", "0"),
        ("v2", "5"),
        ("td", "3.2m"),
        ("tr", "1u"),
        ("tf", "1u"),
        ("pw", "0.5m"),
        ("per", "100m"),
    ] {
        params.insert(name.to_string(), value.to_string());
    }
    let curves = Curves::of(design, "6m");
    let clock = curves.edges("CLK");
    for (name, rising) in [("Q", true), ("GQ", false)] {
        let taken: Vec<f64> = clock
            .iter()
            .filter(|edge| edge.1 == rising)
            .map(|edge| edge.0)
            .collect();
        assert!(taken.len() >= 5, "{taken:?}");
        for time in taken.into_iter().filter(|time| *time > 1e-9 && *time < 5.9e-3) {
            let before = curves.at(name, time - 10e-6) >= 0.5;
            let held = (3.2e-3..3.71e-3).contains(&time);
            let after = curves.at(name, time + 10e-6) >= 0.5;
            assert_eq!(after, !held && !before, "{name} after the edge at {time}");
        }
        // Between its edges it holds what it took: two changes in each two periods of the clock.
        assert!(curves.edges(name).len() >= 4, "{:?}", curves.edges(name));
    }
    // The reset acts at once, between two edges.
    assert_eq!(curves.at("Q", 3.25e-3), 0.0);
    assert_eq!(curves.at("NQ", 3.25e-3), 1.0);
}

#[test]
fn the_logic_input_switches_at_its_thresholds_on_a_slow_ramp() {
    let drawing = Drawing::new()
        .part("V1", "voltage-pulse", [0, 0])
        .part("X1", "logic-input", [10, 0])
        .net("ramp", &["V1.p", "X1.a"])
        .net("gnd", &["V1.n"])
        .net("said", &["X1.d"])
        .voltage("D", "X1.d");
    let mut design = drawing.design;
    let source = design
        .components
        .iter_mut()
        .find(|placed| placed.name == "V1")
        .expect("V1");
    let params = &mut source.waveform.as_mut().expect("a pulse").params;
    for (name, value) in [
        ("v1", "0"),
        ("v2", "5"),
        ("td", "0"),
        ("tr", "1m"),
        ("tf", "1m"),
        ("pw", "1m"),
        ("per", "10m"),
    ] {
        params.insert(name.to_string(), value.to_string());
    }
    let curves = Curves::of(design, "3m");
    let edges = curves.edges("D");
    assert_eq!(edges.len(), 2, "{edges:?}");
    // 2.5 V and half of 0.1 V: up at 2.55 V of a ramp of 5 V per ms, down at 2.45 V of the way back from 2 ms.
    assert!(edges[0].1 && (edges[0].0 - 0.51e-3).abs() < 2e-6, "{edges:?}");
    assert!(!edges[1].1 && (edges[1].0 - 2.51e-3).abs() < 2e-6, "{edges:?}");
}

#[test]
fn the_logic_output_gives_its_levels_behind_its_resistance() {
    for (level, expected) in [("High", 3.3 * 1000.0 / 1050.0), ("Low", 0.2 * 1000.0 / 1050.0)] {
        let drawing = Drawing::new()
            .part("H", "logic-constant", [0, 0])
            .set("H", "level", level)
            .part("X1", "logic-output", [10, 0])
            .set("X1", "high", "3.3")
            .set("X1", "low", "0.2")
            .part("R1", "resistor", [20, 0])
            .net("d", &["H.q", "X1.d"])
            .net("load", &["X1.y", "R1.p"])
            .net("gnd", &["R1.n"])
            .voltage("OUT", "R1.p");
        let curves = Curves::of(drawing.design, "1m");
        let value = curves.at("OUT", 0.5e-3);
        assert!((value - expected).abs() < 1e-4, "{level}: {value}");
    }
}

#[test]
fn a_clock_and_a_flip_flop_drive_a_resistor_and_a_transistor() {
    let drawing = Drawing::new()
        .part("K", "clock", [0, 0])
        .part("F", "d-flip-flop", [20, 0])
        .part("H", "logic-constant", [0, 20])
        .part("X1", "logic-output", [40, 0])
        .part("R1", "resistor", [50, 0])
        .part("Q1", "npn", [60, 0])
        .part("R2", "resistor", [70, 0])
        .part("V1", "voltage-dc", [80, 0])
        .set("V1", "dc", "5")
        .set("R1", "r", "10k")
        .set("R2", "r", "1k")
        .net("clk", &["K.q", "F.clk"])
        .net("dat", &["F.q_bar", "F.d"])
        .net("low", &["H.q", "F.reset"])
        .net("q", &["F.q", "X1.d"])
        .net("drive", &["X1.y", "R1.p"])
        .net("base", &["R1.n", "Q1.b"])
        .net("col", &["Q1.c", "R2.n"])
        .net("vcc", &["R2.p", "V1.p"])
        .net("gnd", &["Q1.e", "V1.n"])
        .voltage("Q", "F.q")
        .voltage("DRIVE", "X1.y")
        .voltage("COLLECTOR", "Q1.c");
    let curves = Curves::of(drawing.design, "4m");
    let edges = curves.edges("Q");
    assert!(edges.len() >= 3, "{edges:?}");
    for pair in edges.windows(2) {
        let middle = (pair[0].0 + pair[1].0) / 2.0;
        let (drive, collector) = (curves.at("DRIVE", middle), curves.at("COLLECTOR", middle));
        if pair[0].1 {
            assert!(drive > 4.5 && collector < 0.5, "on at {middle}: {drive} {collector}");
        } else {
            assert!(drive < 0.1 && collector > 4.5, "off at {middle}: {drive} {collector}");
        }
    }
}
