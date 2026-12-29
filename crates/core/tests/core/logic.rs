//! The logic parts and the two converters, by simulation: truth tables, the flip-flop's sequence, the thresholds of the
//! logic input, the levels and the output resistance of the logic output, a mixed sheet and a sheet with no ground.

use serde_json::Value;
use volterine_core::design::{Analysis, Design, RecordChoice};

use crate::support::{Bench, Drawing};

/// The curves of a run, by the name of what they read.
pub struct Curves {
    /// The times of the rows.
    time: Vec<f64>,
    /// The values of each probe.
    traces: Vec<(String, Vec<f64>)>,
    /// What the result tells besides its values.
    pub notes: Vec<String>,
    /// The value of each signal at the end, with the terminals of its net.
    readings: Vec<Value>,
}

impl Curves {
    /// Runs `drawing` for `stop` of time.
    pub fn of(mut design: Design, stop: &str) -> Curves {
        design.run.analysis = Analysis::Transient;
        design.run.transient.stop = stop.to_string();
        let folder = tempfile::tempdir().expect("a folder");
        let application = Bench::application();
        let directory = Bench::project(application, folder.path(), "logic", &design);
        Curves::read(&Bench::result(application, &directory))
    }

    /// The curves of the run `result` tells.
    pub fn read(result: &Value) -> Curves {
        let numbers = |list: &Value| -> Vec<f64> {
            let values = list.as_array().expect("a list").iter();
            values.map(|value| value.as_f64().unwrap_or(f64::NAN)).collect()
        };
        let traces = result["traces"].as_array().expect("traces");
        let notes = result["summary"]["notes"].as_array().expect("notes").iter();
        let curves = Curves {
            notes: notes.map(|note| note.as_str().expect("a note").to_string()).collect(),
            readings: result["summary"]["readings"].as_array().expect("readings").clone(),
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

    /// The times and values of the rows of `name` inside a span.
    pub fn rows(&self, name: &str, from: f64, to: f64) -> impl Iterator<Item = (f64, f64)> + '_ {
        let rows = self.time.iter().copied().zip(self.values(name).iter().copied());
        rows.filter(move |row| row.0 > from && row.0 < to)
    }

    /// The value the run ended at on the net of the terminal `id`.
    pub fn ended(&self, id: &str) -> Option<f64> {
        let reads = |reading: &&Value| {
            let terminals = reading["signal"]["terminals"].as_array();
            terminals.is_some_and(|terminals| terminals.iter().any(|each| each == id))
        };
        self.readings.iter().find(reads)?["value"].as_f64()
    }

    /// The time of the last row.
    pub fn last(&self) -> f64 {
        self.time.last().copied().unwrap_or_default()
    }

    /// The values of the probe `name`.
    pub fn values(&self, name: &str) -> &[f64] {
        let found = self.traces.iter().find(|trace| trace.0 == name);
        &found.unwrap_or_else(|| panic!("no curve {name}")).1
    }

    /// The value of `name` at `time`: that of the last row not after it.
    pub fn at(&self, name: &str, time: f64) -> f64 {
        let row = self.time.partition_point(|each| *each <= time);
        self.values(name)[row.saturating_sub(1)]
    }

    /// The value of `name` at `time`, on the line between the rows around it.
    pub fn between(&self, name: &str, time: f64) -> f64 {
        let row = self
            .time
            .partition_point(|each| *each <= time)
            .clamp(1, self.time.len() - 1);
        let (from, to) = (self.time[row - 1], self.time[row]);
        let values = self.values(name);
        let along = if to > from { (time - from) / (to - from) } else { 1.0 };
        values[row - 1] + (values[row] - values[row - 1]) * along.clamp(0.0, 1.0)
    }

    /// The times at which `name` jumps: by more than 0.4 within 2 us.
    pub fn jumps(&self, name: &str) -> Vec<f64> {
        let values = self.values(name);
        let jumps = (1..values.len())
            .filter(|row| (values[*row] - values[row - 1]).abs() > 0.4 && self.time[*row] - self.time[row - 1] < 2e-6);
        jumps.map(|row| self.time[row]).collect()
    }

    /// Whether a row is within `close` of `time`.
    pub fn has_row(&self, time: f64, close: f64) -> bool {
        self.time.iter().any(|each| (each - time).abs() < close)
    }

    /// Asserts that `name` changes every `half` of time and at no other moment, to a tenth of a nanosecond.
    pub fn assert_turns(&self, name: &str, half: f64) {
        let edges = self.edges(name);
        assert!(edges.len() > 3, "{name}: {edges:?}");
        for pair in edges.windows(2) {
            assert!(
                (pair[1].0 - pair[0].0 - half).abs() < 1e-10,
                "{name}, {half}: {edges:?}"
            );
        }
    }

    /// The times at which `name` crosses the middle between 0 and 1, and whether it rises there.
    pub fn edges(&self, name: &str) -> Vec<(f64, bool)> {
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

/// The drawings that several tests run.
struct Circuits;

impl Circuits {
    /// A clock that starts high with its first edge at 0.2 ms, into the clock of a divider, directly or through a buffer
    /// with no delay.
    fn divider(buffered: bool) -> Drawing {
        let drawing = Drawing::new()
            .part("K", "clock", [0, 0])
            .set("K", "starts", "High")
            .set("K", "delay", "200u")
            .part("F", "d-flip-flop", [20, 0])
            .part("H", "logic-constant", [0, 20])
            .net("dat", &["F.q_bar", "F.d"])
            .net("low", &["H.q", "F.reset"])
            .voltage("Q", "F.q");
        if buffered {
            drawing
                .part("B", "buffer", [10, 0])
                .net("clk", &["K.q", "B.a"])
                .net("late", &["B.y", "F.clk"])
        } else {
            drawing.net("clk", &["K.q", "F.clk"])
        }
    }

    /// A constant high into the four gates, each with a delay of 1 us, and a swept source into an inverter of 1 us.
    fn delayed_gates() -> Drawing {
        Drawing::new()
            .part("H", "logic-constant", [0, 0])
            .set("H", "level", "High")
            .part("U1", "buffer", [10, 0])
            .part("U2", "inverter", [10, 10])
            .part("U3", "and", [10, 20])
            .part("U4", "or", [10, 30])
            .set("U1", "delay", "1u")
            .set("U2", "delay", "1u")
            .set("U3", "delay", "1u")
            .set("U4", "delay", "1u")
            .part("V1", "voltage-dc", [0, 50])
            .set("V1", "dc", "0")
            .part("X1", "logic-input", [10, 50])
            .part("U5", "inverter", [20, 50])
            .set("U5", "delay", "1u")
            .part("X2", "logic-output", [30, 50])
            .part("R1", "resistor", [40, 50])
            .set("R1", "r", "50")
            .net(
                "h",
                &["H.q", "U1.a", "U2.a", "U3.a[0]", "U3.a[1]", "U4.a[0]", "U4.a[1]"],
            )
            .net("y1", &["U1.y"])
            .net("y2", &["U2.y"])
            .net("y3", &["U3.y"])
            .net("y4", &["U4.y"])
            .net("swept", &["V1.p", "X1.a"])
            .net("said", &["X1.d", "U5.a"])
            .net("back", &["U5.y", "X2.d"])
            .net("loaded", &["X2.y", "R1.p"])
            .net("gnd", &["V1.n", "R1.n"])
            .voltage("Y1", "U1.y")
            .voltage("Y2", "U2.y")
            .voltage("Y3", "U3.y")
            .voltage("Y4", "U4.y")
            .voltage("OUT", "R1.p")
    }

    /// A source with a small signal through a low pass into a logic input, whose level a logic output drives into 50 ohm.
    fn small_signal_beside_logic() -> Drawing {
        Drawing::new()
            .part("V1", "voltage-ac", [0, 0])
            .part("R1", "resistor", [10, 0])
            .set("R1", "r", "1k")
            .part("C1", "capacitor", [20, 0])
            .set("C1", "c", "1u")
            .part("X1", "logic-input", [30, 0])
            .part("X2", "logic-output", [40, 0])
            .part("R2", "resistor", [50, 0])
            .set("R2", "r", "50")
            .net("fed", &["V1.p", "R1.p"])
            .net("filtered", &["R1.n", "C1.p", "X1.a"])
            .net("said", &["X1.d", "X2.d"])
            .net("loaded", &["X2.y", "R2.p"])
            .net("gnd", &["V1.n", "C1.n", "R2.n"])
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

#[test]
fn a_clock_with_no_delay_is_low_at_the_start_or_high_as_set_and_charges_from_nought() {
    let drawing = |starts: &str| {
        Drawing::new()
            .part("K", "clock", [0, 0])
            .set("K", "starts", starts)
            .part("X1", "logic-output", [10, 0])
            .part("R1", "resistor", [20, 0])
            .set("R1", "r", "1k")
            .part("C1", "capacitor", [30, 0])
            .set("C1", "c", "0.1u")
            .net("d", &["K.q", "X1.d"])
            .net("drive", &["X1.y", "R1.p"])
            .net("charged", &["R1.n", "C1.p"])
            .net("gnd", &["C1.n"])
            .voltage("K", "K.q")
            .voltage("OUT", "R1.n")
    };
    let low = Curves::of(drawing("Low").design, "0.3m");
    assert_eq!(low.values("OUT")[0], 0.0, "at t = 0");
    assert_eq!(low.values("K")[0], 0.0);
    // 50 ohm and 1 kohm into 0.1 uF: 5 (1 - exp(-100 / 105)).
    let charged = low.at("OUT", 0.1e-3);
    assert!((charged - 3.07).abs() < 0.03, "{charged}");
    let high = Curves::of(drawing("High").design, "0.3m");
    assert_eq!(high.values("K")[0], 1.0, "a clock that starts high is high at t = 0");
    assert!(
        (high.values("OUT")[0] - 5.0).abs() < 1e-6,
        "{:?}",
        &high.values("OUT")[..3]
    );
    assert_eq!(high.at("K", 10e-6), 0.0);
}

#[test]
fn settling_at_the_start_is_no_edge_so_a_buffer_on_the_clock_changes_nothing() {
    let direct = Curves::of(Circuits::divider(false).design, "3m");
    let buffered = Curves::of(Circuits::divider(true).design, "3m");
    for curves in [&direct, &buffered] {
        assert_eq!(curves.values("Q")[0], 0.0);
        assert_eq!(curves.at("Q", 0.6e-3), 0.0);
        assert_eq!(curves.at("Q", 0.8e-3), 1.0);
    }
    assert_eq!(direct.edges("Q"), buffered.edges("Q"));
}

#[test]
fn a_level_at_rest_clocks_nothing_through_inverters_or_a_logic_input() {
    // A constant low through two inverters into a falling edge, and a source resting at 5 V through a logic input.
    let drawing = Drawing::new()
        .part("H", "logic-constant", [0, 0])
        .part("I1", "inverter", [10, 0])
        .part("I2", "inverter", [20, 0])
        .part("F", "d-flip-flop", [30, 0])
        .set("F", "edge", "Falling")
        .part("V1", "voltage-dc", [0, 20])
        .set("V1", "dc", "5")
        .part("X1", "logic-input", [10, 20])
        .part("G", "d-flip-flop", [30, 20])
        .part("Z", "logic-constant", [0, 30])
        .net("a", &["H.q", "I1.a"])
        .net("b", &["I1.y", "I2.a"])
        .net("c", &["I2.y", "F.clk"])
        .net("fd", &["F.q_bar", "F.d"])
        .net("push", &["V1.p", "X1.a"])
        .net("gnd", &["V1.n"])
        .net("g", &["X1.d", "G.clk"])
        .net("gd", &["G.q_bar", "G.d"])
        .net("low", &["Z.q", "F.reset", "G.reset"])
        .voltage("FQ", "F.q")
        .voltage("GQ", "G.q");
    let curves = Curves::of(drawing.design, "1m");
    assert!(
        curves.values("FQ").iter().all(|each| *each == 0.0),
        "{:?}",
        curves.edges("FQ")
    );
    assert!(
        curves.values("GQ").iter().all(|each| *each == 0.0),
        "{:?}",
        curves.edges("GQ")
    );
}

#[test]
fn a_gate_with_a_delay_shows_its_settled_output_in_an_operating_point() {
    let folder = tempfile::tempdir().expect("a folder");
    let application = Bench::application();
    let mut design = Circuits::delayed_gates().design;
    design.run.analysis = Analysis::Op;
    let directory = Bench::project(application, folder.path(), "rest", &design);
    let result = Bench::result(application, &directory);
    let value = |name: &str| {
        let readings = result["readings"].as_array().expect("readings");
        let found = readings.iter().find(|reading| reading["name"] == name);
        found.unwrap_or_else(|| panic!("no {name} in {result}"))["value"]
            .as_f64()
            .expect("a number")
    };
    assert_eq!(
        ["Y1", "Y2", "Y3", "Y4"].map(value),
        [1.0, 0.0, 1.0, 1.0],
        "buffer, inverter, AND, OR"
    );
    assert!(
        (value("OUT") - 2.5).abs() < 1e-6,
        "a low input gives a high inverter output"
    );
}

#[test]
fn a_gate_with_a_delay_follows_its_input_in_a_dc_sweep() {
    let folder = tempfile::tempdir().expect("a folder");
    let application = Bench::application();
    // Beside them a number written to a bus, read, added to the input and written again, and a sample and hold.
    let drawing = Circuits::delayed_gates()
        .part("BF", "bus-from-number", [0, 70])
        .part("NT", "number-from-bus", [10, 70])
        .part("SU", "sum", [20, 70])
        .set("SU", "signs", "++")
        .part("BG", "bus-from-number", [30, 70])
        .part("SH", "sample-hold", [40, 70])
        .part("CK", "logic-constant", [0, 80])
        .net("swept", &["BF.u", "SU.u[1]", "SH.u"])
        .net("once", &["BF.q", "NT.bus"])
        .net("number", &["NT.y", "SU.u[0]"])
        .net("twice", &["SU.y", "BG.u"])
        .net("still", &["CK.q", "SH.clk"])
        .voltage("TWICE", "BG.q")
        .voltage("HELD", "SH.y");
    let mut design = drawing.design;
    design.run.analysis = Analysis::Dc;
    design.run.dc.sweep = "V1.dc".to_string();
    design.run.dc.from = "0".to_string();
    design.run.dc.to = "5".to_string();
    design.run.dc.step = "1".to_string();
    let directory = Bench::project(application, folder.path(), "sweep", &design);
    let result = Bench::result(application, &directory);
    let traces = result["traces"].as_array().expect("traces");
    let read = |name: &str| -> Vec<f64> {
        let found = traces.iter().find(|trace| trace["name"] == name).expect("a curve");
        let values = found["values"].as_array().expect("values").iter();
        values.map(|value| value.as_f64().expect("a number")).collect()
    };
    assert_eq!(read("TWICE"), [0.0, 2.0, 4.0, 6.0, 8.0, 10.0]);
    assert_eq!(read("HELD"), [0.0, 1.0, 2.0, 3.0, 4.0, 5.0]);
    let values = read("OUT");
    // 50 ohm into 50 ohm: the inverter is high below the threshold and low above it.
    for (place, expected) in [2.5, 2.5, 2.5, 0.0, 0.0, 0.0].into_iter().enumerate() {
        assert!((values[place] - expected).abs() < 1e-6, "{values:?}");
    }
}

#[test]
fn no_edge_is_lost_at_time_nought_or_in_a_dc_sweep() {
    // The first rise of a clock with no delay is taken.
    let drawing = Drawing::new()
        .part("K", "clock", [0, 0])
        .part("F", "d-flip-flop", [20, 0])
        .part("H", "logic-constant", [0, 20])
        .net("clk", &["K.q", "F.clk"])
        .net("dat", &["F.q_bar", "F.d"])
        .net("low", &["H.q", "F.reset"])
        .voltage("Q", "F.q");
    let curves = Curves::of(drawing.design, "0.3m");
    assert_eq!(curves.values("Q")[0], 0.0);
    assert_eq!(curves.at("Q", 10e-6), 1.0);
    // A source swept up through a logic input clocks the divider once, as a ramp in time would.
    let swept = Drawing::new()
        .part("V1", "voltage-dc", [0, 0])
        .part("X1", "logic-input", [10, 0])
        .part("F", "d-flip-flop", [20, 0])
        .part("H", "logic-constant", [0, 20])
        .net("swept", &["V1.p", "X1.a"])
        .net("gnd", &["V1.n"])
        .net("clk", &["X1.d", "F.clk"])
        .net("dat", &["F.q_bar", "F.d"])
        .net("low", &["H.q", "F.reset"])
        .voltage("Q", "F.q");
    let mut design = swept.design;
    design.run.analysis = Analysis::Dc;
    design.run.dc.sweep = "V1.dc".to_string();
    design.run.dc.from = "0".to_string();
    design.run.dc.to = "5".to_string();
    design.run.dc.step = "1".to_string();
    let folder = tempfile::tempdir().expect("a folder");
    let application = Bench::application();
    let directory = Bench::project(application, folder.path(), "counted", &design);
    let result = Bench::result(application, &directory);
    let traces = result["traces"].as_array().expect("traces");
    let found = traces.iter().find(|trace| trace["name"] == "Q").expect("Q");
    let values: Vec<f64> = found["values"]
        .as_array()
        .expect("values")
        .iter()
        .map(|value| value.as_f64().expect("a number"))
        .collect();
    assert_eq!(values, [0.0, 0.0, 0.0, 1.0, 1.0, 1.0]);
}

#[test]
fn an_ac_run_leaves_logic_out_of_its_curves_and_says_so_of_a_probe_on_it() {
    for record in [None, Some(RecordChoice::Probes)] {
        let drawing = Circuits::small_signal_beside_logic()
            .voltage("tap", "C1.p")
            .voltage("level", "X1.d");
        let only_digital = record.is_some();
        let mut design = drawing.design;
        design.run.analysis = Analysis::Ac;
        design.run.record = record;
        let folder = tempfile::tempdir().expect("a folder");
        let application = Bench::application();
        let directory = Bench::project(application, folder.path(), "small", &design);
        let result = Bench::result(application, &directory);
        let traces = result["traces"].as_array().expect("traces");
        let names: Vec<&str> = traces.iter().filter_map(|trace| trace["name"].as_str()).collect();
        assert!(
            names.contains(&"tap") && !names.contains(&"level") && !names.contains(&"said"),
            "{names:?}"
        );
        let notes = result["summary"]["notes"].as_array().expect("notes");
        let said = "No curve for `level`: an AC run holds a digital wire at its operating point.";
        assert!(notes.iter().any(|note| note == said), "{notes:?}, {only_digital}");
    }
}

#[test]
fn a_digital_probe_alone_does_not_fail_an_ac_run() {
    let mut design = Circuits::small_signal_beside_logic().voltage("level", "X1.d").design;
    design.run.analysis = Analysis::Ac;
    design.run.record = Some(RecordChoice::Probes);
    let folder = tempfile::tempdir().expect("a folder");
    let application = Bench::application();
    let directory = Bench::project(application, folder.path(), "alone", &design);
    let result = Bench::result(application, &directory);
    let traces = result["traces"].as_array().expect("traces");
    assert!(!traces.is_empty(), "the circuit is shown in its place");
}

#[test]
fn a_largest_step_lets_a_logic_input_see_every_edge_of_a_fast_sine() {
    let drawing = Drawing::new()
        .part("V1", "voltage-sine", [0, 0])
        .part("X1", "logic-input", [10, 0])
        .net("wave", &["V1.p", "X1.a"])
        .net("gnd", &["V1.n"])
        .net("said", &["X1.d"])
        .voltage("D", "X1.d");
    let mut design = drawing.design;
    let source = design
        .components
        .iter_mut()
        .find(|placed| placed.name == "V1")
        .expect("V1");
    let params = &mut source.waveform.as_mut().expect("a sine").params;
    for (name, value) in [("vo", "2.5"), ("va", "2.5"), ("freq", "20k")] {
        params.insert(name.to_string(), value.to_string());
    }
    design.run.transient.max_step = "2u".to_string();
    let curves = Curves::of(design, "1m");
    // Twenty periods: a rise and a fall in each.
    assert_eq!(curves.edges("D").len(), 40);
}

#[test]
fn a_loop_with_no_delay_is_told_in_plain_words_with_its_parts() {
    let drawing = Drawing::new()
        .part("U1", "inverter", [0, 0])
        .part("U2", "inverter", [20, 0])
        .part("U3", "inverter", [40, 0])
        .net("a", &["U1.y", "U2.a"])
        .net("b", &["U2.y", "U3.a"])
        .net("c", &["U3.y", "U1.a"]);
    // The same through the parts between signals and buses: the number on a bus, taken from 3, written back to it.
    let turned = Drawing::new()
        .part("NT", "number-from-bus", [0, 0])
        .set("NT", "bits", "4")
        .part("K", "signal-constant", [0, 20])
        .set("K", "value", "3")
        .part("SU", "sum", [20, 0])
        .set("SU", "signs", "+-")
        .part("BF", "bus-from-number", [40, 0])
        .set("BF", "bits", "4")
        .net("three", &["K.y", "SU.u[0]"])
        .net("number", &["NT.y", "SU.u[1]"])
        .net("rest", &["SU.y", "BF.u"])
        .net("back", &["BF.q", "NT.bus"]);
    // And through a comparator on the circuit, whose own output it reads back.
    let fed_back = Drawing::new()
        .part("CP", "comparator", [0, 0])
        .part("LO", "logic-output", [20, 0])
        .set("LO", "low", "-5")
        .part("R1", "resistor", [40, 0])
        .net("said", &["CP.d", "LO.d"])
        .net("back", &["LO.y", "CP.minus", "R1.p"])
        .net("gnd", &["CP.plus", "R1.n"]);
    let both = [Analysis::Transient, Analysis::Op];
    for (drawing, named, analyses) in [
        (drawing, 3, &both[..]),
        (turned, 3, &both[..1]),
        (fed_back, 2, &both[..1]),
    ] {
        for analysis in analyses.iter().cloned() {
            let mut design = drawing.design.clone();
            design.run.analysis = analysis;
            let folder = tempfile::tempdir().expect("a folder");
            let application = Bench::application();
            let directory = Bench::project(application, folder.path(), "ring", &design);
            let start = Bench::call(application, "start_run", serde_json::json!({ "directory": directory }));
            let answer = Bench::finish(application, &start);
            let issue = &answer["issues"][0];
            let message = issue["message"].as_str().expect("a message");
            assert!(
                message.contains("changing without time passing") && message.contains("a delay"),
                "{message}"
            );
            assert_eq!(issue["parts"].as_array().map(Vec::len), Some(named), "{issue}");
        }
    }
    // Parts with no delay to type: what has one is put in the loop. A part written as one instance to each element of a
    // port, on itself or with another, is named as any other.
    let mux = || {
        Drawing::new()
            .part("H", "logic-constant", [0, 0])
            .part("M", "multiplexer", [20, 0])
    };
    let alone = mux()
        .net("low", &["H.q", "M.a[1]", "M.select"])
        .net("round", &["M.y", "M.a[0]"]);
    let demultiplexer = Drawing::new()
        .part("H", "logic-constant", [0, 0])
        .part("D", "demultiplexer", [20, 0])
        .net("low", &["H.q", "D.select"])
        .net("round", &["D.y[0]", "D.a"]);
    let decoder = Drawing::new()
        .part("E", "decoder", [20, 0])
        .set("E", "bits", "1")
        .net("round", &["E.y[0]", "E.a"]);
    let both = mux()
        .part("D", "demultiplexer", [40, 0])
        .net("low", &["H.q", "M.a[1]", "M.select", "D.select"])
        .net("there", &["M.y", "D.a"])
        .net("back", &["D.y[0]", "M.a[0]"]);
    let cases = [(alone, "M"), (demultiplexer, "D"), (decoder, "E"), (both, "D M")];
    let application = Bench::application();
    for (drawing, parts) in cases {
        let folder = tempfile::tempdir().expect("a folder");
        let directory = Bench::project(application, folder.path(), "round", &drawing.design);
        let start = Bench::call(
            application,
            "start_check",
            serde_json::json!({ "directory": directory }),
        );
        let answer = Bench::finish(application, &start);
        let issue = &answer["issues"][0];
        let message = issue["message"].as_str().expect("a message");
        assert!(message.contains("put a buffer with a delay"), "{parts}: {answer}");
        let mut named: Vec<&str> = issue["parts"]
            .as_array()
            .expect("the parts")
            .iter()
            .filter_map(serde_json::Value::as_str)
            .collect();
        named.sort_unstable();
        assert_eq!(named.join(" "), parts, "{message}");
    }
}

#[test]
fn a_level_that_changes_twice_at_one_instant_leaves_both_changes() {
    // A clock into a gate that says whether its two inputs differ, once directly and once through a buffer with no delay.
    let drawing = Drawing::new()
        .part("K", "clock", [0, 0])
        .part("B", "buffer", [10, 10])
        .set("B", "delay", "0")
        .part("X", "xor", [20, 0])
        .set("X", "delay", "0")
        .net("clk", &["K.q", "B.a", "X.a[0]"])
        .net("late", &["B.y", "X.a[1]"])
        .voltage("Q", "X.y");
    let curves = Curves::of(drawing.design, "3m");
    // At an edge of the clock the gate is high for no time: three rows at one instant keep that it was.
    let edge: Vec<(f64, f64)> = curves.rows("Q", 4e-4, 6e-4).collect();
    let time = edge.first().map_or(0.0, |row| row.0);
    assert_eq!(edge, [(time, 0.0), (time, 1.0), (time, 0.0)]);
}
