//! Flip-flops and latches made of gates, by simulation: they rest at the start of every analysis, what they clock counts
//! nothing before a clock comes, and from then on they count right.

use volterine_core::design::{Analysis, Design};

use crate::logic::Curves;
use crate::support::{Bench, Drawing};

/// Which part of a NAND or a NOR has the delay: the AND or OR, the inverter after it, or both.
#[derive(Clone, Copy, Debug)]
enum Delayed {
    /// The AND or OR.
    First,
    /// The inverter.
    Second,
    /// Both.
    Both,
}

/// The ways to make a flip-flop that divides its clock by two.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Made {
    /// The 7474: six NAND gates.
    SixNand,
    /// The same of six NOR gates.
    SixNor,
    /// A master and a slave latch, both data high.
    MasterSlaveJk,
    /// A master and a slave latch, the data inverted for the second side.
    MasterSlaveD,
}

/// A sheet of them.
struct Gates {
    /// The sheet.
    drawing: Drawing,
    /// The rows used.
    rows: i32,
}

impl Gates {
    /// A sheet with a level low and a clock of 1 MHz that rests low, `ck0`, and one that rests high, `ck1`, both with
    /// their first edge at 3 us.
    fn new() -> Gates {
        let mut drawing = Drawing::new()
            .part("Z", "logic-constant", [0, -40])
            .net("low", &["Z.q"]);
        for (place, starts) in ["Low", "High"].into_iter().enumerate() {
            let name = format!("K{place}");
            drawing = drawing
                .part(&name, "clock", [0, -30 + 10 * place as i32])
                .set(&name, "frequency", "1M")
                .set(&name, "delay", "3u")
                .set(&name, "starts", starts)
                .net(&format!("ck{place}"), &[&format!("{name}.q")]);
        }
        Gates { drawing, rows: 0 }
    }

    /// Adds a part, and gives its name.
    fn add(&mut self, name: &str, part: &str) {
        self.rows += 1;
        let drawing = std::mem::replace(&mut self.drawing, Drawing::new());
        self.drawing = drawing.part(name, part, [100 + 20 * (self.rows % 20), 20 * (self.rows / 20)]);
    }

    /// Joins the terminal `id` to `net`.
    fn join(&mut self, net: &str, id: &str) {
        let drawing = std::mem::replace(&mut self.drawing, Drawing::new());
        self.drawing = drawing.net(net, &[id]);
    }

    /// Sets the delay of `name`.
    fn delay(&mut self, name: &str, delay: &str) {
        let drawing = std::mem::replace(&mut self.drawing, Drawing::new());
        self.drawing = drawing.set(name, "delay", delay);
    }

    /// An inverter of 5 ns.
    fn inverter(&mut self, name: &str, from: &str, to: &str) {
        self.add(name, "inverter");
        self.delay(name, "5n");
        self.join(from, &format!("{name}.a"));
        self.join(to, &format!("{name}.y"));
    }

    /// An AND or OR, `part`, and an inverter after it: what is `delayed` has 5 ns.
    fn inverting(&mut self, name: &str, part: &str, delayed: Delayed, inputs: &[&str], output: &str) {
        let (first, second, between) = (format!("{name}g"), format!("{name}i"), format!("{output}_x"));
        self.add(&first, part);
        let drawing = std::mem::replace(&mut self.drawing, Drawing::new());
        self.drawing = drawing.set(&first, "inputs", &inputs.len().to_string());
        for (place, input) in inputs.iter().enumerate() {
            self.join(input, &format!("{first}.a[{place}]"));
        }
        self.join(&between, &format!("{first}.y"));
        self.inverter(&second, &between, output);
        match delayed {
            Delayed::First => {
                self.delay(&first, "5n");
                self.delay(&second, "0");
            }
            Delayed::Second => {}
            Delayed::Both => self.delay(&first, "5n"),
        }
    }

    /// Several of them, each by its name, its inputs and its output, all these after `prefix` but the clocks.
    fn all(&mut self, prefix: &str, part: &str, delayed: Delayed, gates: &[(&str, &[&str], &str)]) {
        let own = |net: &str| match net.starts_with("ck") {
            true => net.to_string(),
            false => format!("{prefix}{net}"),
        };
        for (name, inputs, output) in gates {
            let inputs: Vec<String> = inputs.iter().map(|net| own(net)).collect();
            let inputs: Vec<&str> = inputs.iter().map(String::as_str).collect();
            self.inverting(&own(name), part, delayed, &inputs, &own(output));
        }
    }

    /// A flip-flop on the clock `clock`, its outputs on the nets `q` and `qb` after `prefix`.
    fn flip_flop(&mut self, prefix: &str, made: Made, delayed: Delayed, clock: &str) {
        let own = |net: &str| format!("{prefix}{net}");
        let clock_bar = "kb";
        if matches!(made, Made::MasterSlaveJk | Made::MasterSlaveD) {
            self.inverter(&own("N"), clock, &own(clock_bar));
        }
        if made == Made::MasterSlaveD {
            self.inverter(&own("M"), &own("qb"), &own("db"));
        }
        let part = if made == Made::SixNor { "or" } else { "and" };
        let slave = |gated| -> [(&str, &[&str], &str); 2] {
            match gated {
                true => [("E", &["m", "kb"], "s2"), ("F", &["mb", "kb"], "r2")],
                false => [("E", &["m", "k"], "s2"), ("F", &["mb", "k"], "r2")],
            }
        };
        // The clock is joined under a name of the flip-flop's own, through a buffer with no delay.
        self.add(&own("K"), "buffer");
        self.join(clock, &own("K.a"));
        self.join(&own("k"), &own("K.y"));
        let master: [(&str, &[&str], &str); 2] = [("C", &["s1", "mb"], "m"), ("D", &["r1", "m"], "mb")];
        let output: [(&str, &[&str], &str); 2] = [("Q", &["s2", "qb"], "q"), ("R", &["r2", "q"], "qb")];
        match made {
            Made::SixNand | Made::SixNor => {
                let gates: [(&str, &[&str], &str); 6] = [
                    ("A", &["b4", "b2"], "b1"),
                    ("B", &["b1", "k"], "b2"),
                    ("C", &["b2", "k", "b4"], "b3"),
                    ("D", &["b3", "qb"], "b4"),
                    ("Q", &["b2", "qb"], "q"),
                    ("R", &["q", "b3"], "qb"),
                ];
                self.all(prefix, part, delayed, &gates);
            }
            Made::MasterSlaveJk => {
                let gates: [(&str, &[&str], &str); 2] = [("A", &["qb", "k"], "s1"), ("B", &["q", "k"], "r1")];
                self.all(prefix, part, delayed, &[gates, master, slave(true), output].concat());
            }
            Made::MasterSlaveD => {
                let gates: [(&str, &[&str], &str); 2] = [("A", &["qb", "kb"], "s1"), ("B", &["db", "kb"], "r1")];
                self.all(prefix, part, delayed, &[gates, master, slave(false), output].concat());
            }
        }
    }

    /// A flip-flop of the palette that changes at each rise of `net`, read by the probe `name`, with a probe on `net`.
    fn counted(&mut self, net: &str, name: &str) {
        self.add(name, "d-flip-flop");
        self.join(net, &format!("{name}.clk"));
        self.join("low", &format!("{name}.reset"));
        self.join(&format!("{name}_d"), &format!("{name}.d"));
        self.join(&format!("{name}_d"), &format!("{name}.q_bar"));
        let drawing = std::mem::replace(&mut self.drawing, Drawing::new());
        self.drawing = drawing
            .voltage(name, &format!("{name}.q"))
            .voltage(&format!("P{net}"), &format!("{name}.clk"));
    }

    /// Two NOR gates of 10 ns with nothing pressed, on `a` and `b`, both read.
    fn latch(&mut self) {
        for (name, input, output) in [("A", "b", "a"), ("B", "a", "b")] {
            self.inverting(name, "or", Delayed::Second, &["low", input], output);
            self.delay(&format!("{name}i"), "10n");
        }
        let drawing = std::mem::replace(&mut self.drawing, Drawing::new());
        self.drawing = drawing.voltage("QA", "Ai.y").voltage("QB", "Bi.y");
    }

    /// The rises of `name`.
    fn rises(curves: &Curves, name: &str) -> usize {
        curves.edges(name).iter().filter(|edge| edge.1).count()
    }
}

#[test]
fn every_form_of_flip_flop_rests_until_its_clock_and_then_divides_by_two() {
    let mut gates = Gates::new();
    let mut forms = Vec::new();
    for made in [Made::SixNand, Made::SixNor, Made::MasterSlaveJk, Made::MasterSlaveD] {
        for delayed in [Delayed::First, Delayed::Second, Delayed::Both] {
            for clock in ["ck0", "ck1"] {
                let prefix = format!("f{}_", forms.len());
                gates.flip_flop(&prefix, made, delayed, clock);
                gates.counted(&format!("{prefix}q"), &format!("{prefix}T"));
                gates.counted(&format!("{prefix}qb"), &format!("{prefix}U"));
                forms.push((prefix, made, delayed, clock));
            }
        }
    }
    let curves = Curves::of(gates.drawing.design, "11.4u");
    assert_eq!(forms.len(), 24);
    let mut wrong = Vec::new();
    for (prefix, made, delayed, clock) in forms {
        for (output, counter) in [("q", "T"), ("qb", "U")] {
            let output = format!("P{prefix}{output}");
            let edges = curves.edges(&output);
            let early = edges.first().is_none_or(|edge| edge.0 < 3e-6);
            let steady = edges
                .windows(2)
                .all(|pair| (pair[1].0 - pair[0].0 - 1e-6).abs() < 20e-9);
            let counted = curves.edges(&format!("{prefix}{counter}"));
            let count = counted.len() == Gates::rises(&curves, &output) && counted.iter().all(|edge| edge.0 > 3e-6);
            if early || !steady || !(8..=9).contains(&edges.len()) || !count {
                wrong.push(format!(
                    "{made:?} {delayed:?} {clock} {output}: {edges:?} counted {counted:?}"
                ));
            }
        }
    }
    assert!(wrong.is_empty(), "{}", wrong.join("\n"));
    assert_eq!(curves.notes, Vec::<String>::new());
}

#[test]
fn a_ripple_counter_of_three_flip_flops_of_gates_starts_and_counts() {
    let mut gates = Gates::new();
    for (place, clock) in ["ck1", "c0_qb", "c1_qb"].into_iter().enumerate() {
        gates.flip_flop(&format!("c{place}_"), Made::SixNand, Delayed::Both, clock);
    }
    let mut drawing = gates.drawing;
    for place in 0..3 {
        drawing = drawing.voltage(&format!("Q{place}"), &format!("c{place}_Qi.y"));
    }
    let curves = Curves::of(drawing.design, "12.9u");
    let count = |time: f64| {
        (0..3)
            .map(|bit| curves.at(&format!("Q{bit}"), time) as usize * (1 << bit))
            .sum::<usize>()
    };
    let first = count(0.0);
    for time in [0.05e-6, 1e-6, 2.9e-6] {
        assert_eq!(count(time), first, "at rest at {time}");
    }
    // The clock rests high and falls at 3 us; its rises are at 3.5 us and each 1 us after.
    let counted: Vec<usize> = (0..10).map(|rise| count(3.9e-6 + 1e-6 * f64::from(rise))).collect();
    let expected: Vec<usize> = (1..=9).map(|rises| (first + rises) % 8).collect();
    assert_eq!(counted[..9], expected, "from {first}");
}

#[test]
fn a_latch_at_rest_runs_in_every_analysis() {
    let mut gates = Gates::new();
    gates.latch();
    let mut design: Design = gates
        .drawing
        .part("V1", "voltage-dc", [0, 0])
        .set("V1", "acmag", "1")
        .part("R1", "resistor", [10, 0])
        .net("vin", &["V1.p", "R1.p"])
        .net("gnd", &["V1.n", "R1.n"])
        .voltage("VIN", "R1.p")
        .design;
    design.run.dc.sweep = "V1.dc".to_string();
    design.run.dc.step = "1".to_string();
    let curves = Curves::of(design.clone(), "1u");
    assert_eq!((curves.at("QA", 1e-6), curves.at("QB", 1e-6)), (1.0, 0.0));
    assert!(curves.edges("QA").is_empty() && curves.edges("QB").is_empty());
    assert_eq!(curves.notes, Vec::<String>::new());
    let folder = tempfile::tempdir().expect("a folder");
    let application = Bench::application();
    for (analysis, name) in [(Analysis::Op, "op"), (Analysis::Dc, "dc"), (Analysis::Ac, "ac")] {
        design.run.analysis = analysis;
        let directory = Bench::project(&application, folder.path(), name, &design);
        let result = Bench::result(&application, &directory);
        let level = |probe: &str| -> Vec<f64> {
            let list = result[if name == "op" { "readings" } else { "traces" }]
                .as_array()
                .expect("a list");
            let found = list.iter().find(|each| each["name"] == probe).expect("the probe");
            match found["values"].as_array() {
                Some(values) => values.iter().filter_map(serde_json::Value::as_f64).collect(),
                None => vec![found["value"].as_f64().expect("a level")],
            }
        };
        match analysis {
            Analysis::Op => assert_eq!((level("QA"), level("QB")), (vec![1.0], vec![0.0])),
            Analysis::Dc => assert_eq!((level("QA"), level("QB")), (vec![1.0; 6], vec![0.0; 6])),
            Analysis::Ac | Analysis::Transient => assert!(level("VIN").len() > 10, "{result}"),
            Analysis::Noise | Analysis::Sp | Analysis::Pz | Analysis::Tf | Analysis::Sens | Analysis::Pss => {
                unreachable!("{analysis:?} is not run here")
            }
        }
    }
}

#[test]
fn a_flip_flop_of_gates_takes_its_clock_from_a_swept_source() {
    // The clock is a voltage swept up over the threshold: the latch behind it is set by it and keeps it.
    let mut gates = Gates::new();
    for (name, input, output) in [("A", ["set", "b"], "a"), ("B", ["low", "a"], "b")] {
        gates.inverting(name, "or", Delayed::Second, &input, output);
    }
    let mut design = gates
        .drawing
        .part("V1", "voltage-dc", [0, 0])
        .part("X1", "logic-input", [10, 0])
        .net("vin", &["V1.p", "X1.a"])
        .net("gnd", &["V1.n"])
        .net("set", &["X1.d"])
        .voltage("QA", "Ai.y")
        .voltage("QB", "Bi.y")
        .design;
    design.run.analysis = Analysis::Dc;
    design.run.dc.sweep = "V1.dc".to_string();
    design.run.dc.step = "1".to_string();
    let folder = tempfile::tempdir().expect("a folder");
    let application = Bench::application();
    let directory = Bench::project(&application, folder.path(), "swept", &design);
    let result = Bench::result(&application, &directory);
    let curves = result["traces"].as_array().expect("traces");
    let of = |name: &str| curves.iter().find(|each| each["name"] == name).expect("the probe")["values"].clone();
    assert_eq!(of("QA"), serde_json::json!([1.0, 1.0, 1.0, 0.0, 0.0, 0.0]));
    assert_eq!(of("QB"), serde_json::json!([0.0, 0.0, 0.0, 1.0, 1.0, 1.0]));
}

#[test]
fn an_oscillator_whose_only_delay_is_that_of_the_logic_output_runs() {
    // An inverter with hysteresis over an RC of 10.05 kohm and 1 nF, 2 V to 3 V of 5 V.
    let mut drawing = Drawing::new()
        .part("X1", "logic-input", [0, 0])
        .set("X1", "hysteresis", "1")
        .part("N1", "inverter", [10, 0])
        .part("Y1", "logic-output", [20, 0])
        .set("Y1", "delay", "2n")
        .part("R1", "resistor", [30, 0])
        .set("R1", "r", "10k")
        .part("C1", "capacitor", [40, 0])
        .set("C1", "c", "1n")
        .net("d", &["X1.d", "N1.a"])
        .net("n", &["N1.y", "Y1.d"])
        .net("y", &["Y1.y", "R1.p"])
        .net("c", &["R1.n", "C1.p", "X1.a"])
        .net("gnd", &["C1.n"])
        .voltage("Q", "N1.y");
    let curves = Curves::of(drawing.design.clone(), "60u");
    let edges = curves.edges("Q");
    // Each way takes RC ln(3/2) and the delay.
    let half = 10.05e-6 * 1.5_f64.ln() + 2e-9;
    assert!(edges.len() > 10, "{edges:?}");
    for pair in edges[2..].windows(2) {
        assert!((pair[1].0 - pair[0].0 - half).abs() < 0.01 * half, "{half}: {edges:?}");
    }
    assert!(curves.notes[0].starts_with("Y1: on a loop"), "{:?}", curves.notes);
    // With no delay at all the fault asks for one; with one, an operating point asks for a transient.
    for (delay, analysis, said) in [
        (
            "0",
            Analysis::Transient,
            "No part of this loop has a delay: type one, such as 10n, in one of them.",
        ),
        (
            "2n",
            Analysis::Op,
            "This loop was found no resting state: run it as a transient, which starts it.",
        ),
    ] {
        drawing = drawing.set("Y1", "delay", delay);
        drawing.design.run.analysis = analysis;
        let folder = tempfile::tempdir().expect("a folder");
        let application = Bench::application();
        let directory = Bench::project(&application, folder.path(), "still", &drawing.design);
        let start = Bench::call(&application, "start_run", serde_json::json!({ "directory": directory }));
        let answer = Bench::finish(&application, &start);
        let message = answer["issues"][0]["message"].as_str().expect("a fault");
        assert!(message.contains(said), "{message}");
        if analysis == Analysis::Op {
            let stage = answer["stage"].as_str().expect("a stage");
            assert!(stage.starts_with("looking for a start, try "), "{stage}");
        }
    }
}

#[test]
fn a_flip_flop_of_gates_divides_the_pulses_of_a_width_modulated_source() {
    // Pulses of 5 V, 300 ns wide each 1 us, the first at 3 us, read by a logic input: the clock of six NAND gates.
    let mut gates = Gates::new();
    gates.flip_flop("", Made::SixNand, Delayed::Both, "pwm");
    let mut drawing = gates
        .drawing
        .part("V1", "voltage-pulse", [0, 0])
        .part("X1", "logic-input", [10, 0])
        .net("wave", &["V1.p", "X1.a"])
        .net("gnd", &["V1.n"])
        .net("pwm", &["X1.d"])
        .voltage("CK", "X1.d")
        .voltage("Q", "Qi.y");
    let source = drawing.design.components.iter_mut().find(|placed| placed.name == "V1");
    let params = &mut source.expect("V1").waveform.as_mut().expect("a pulse").params;
    for (name, value) in [
        ("v1", "0"),
        ("v2", "5"),
        ("td", "3u"),
        ("tr", "1n"),
        ("tf", "1n"),
        ("pw", "0.3u"),
        ("per", "1u"),
    ] {
        params.insert(name.to_string(), value.to_string());
    }
    let curves = Curves::of(drawing.design, "11.4u");
    let clocks = Gates::rises(&curves, "CK");
    let edges = curves.edges("Q");
    assert_eq!((clocks, edges.len()), (9, 9), "{edges:?}");
    assert!(edges.first().is_some_and(|edge| edge.0 > 3e-6), "{edges:?}");
    assert!(
        edges
            .windows(2)
            .all(|pair| (pair[1].0 - pair[0].0 - 1e-6).abs() < 20e-9),
        "{edges:?}"
    );
    assert_eq!(curves.notes, Vec::<String>::new());
}
