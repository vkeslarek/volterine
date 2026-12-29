//! The nets of a drawing and the faults of its connections.

use std::collections::BTreeMap;

use crate::support::{Bench, Drawing};
use serde::Deserialize;
use volterine_core::design::{Design, Label, Measures, Probe};
use volterine_core::netlist::{Net, Netlist};

/// The names of the nets of `drawing` with the terminals of each.
struct Nets;

impl Nets {
    /// Each net as `name: terminals`.
    fn of(drawing: &Drawing) -> Vec<String> {
        let netlist = Netlist::of(&drawing.design, Bench::catalog());
        netlist
            .nets
            .iter()
            .map(|net| format!("{}: {}", net.name, net.terminals.join(" ")))
            .collect()
    }

    /// The messages of the faults.
    fn faults(drawing: &Drawing) -> Vec<String> {
        let netlist = Netlist::of(&drawing.design, Bench::catalog());
        netlist.issues.into_iter().map(|issue| issue.message).collect()
    }
}

#[test]
fn a_crossing_joins_only_where_an_end_lies() {
    // R1.n at (3,0) and R2.p at (7,0) are joined by a straight wire; R3 and R4 hang above and below its middle.
    let drawing = Drawing::new()
        .part("R1", "resistor", [0, 0])
        .part("R2", "resistor", [10, 0])
        .part("R3", "resistor", [8, -3])
        .part("R4", "resistor", [8, 3])
        .wire([3, 0, 7, 0])
        .wire([5, -3, 5, 3]);
    assert_eq!(
        Nets::of(&drawing),
        [
            "n1: R1.p",
            "n2: R1.n R2.p",
            "n3: R2.n",
            "n4: R3.p R4.p",
            "n5: R3.n",
            "n6: R4.n"
        ],
        "two wires that only cross are two nets"
    );
    let joined = Drawing::new()
        .part("R1", "resistor", [0, 0])
        .part("R2", "resistor", [10, 0])
        .part("R3", "resistor", [8, -3])
        .wire([3, 0, 7, 0])
        .wire([5, -3, 5, 0]);
    assert!(
        Nets::of(&joined).contains(&"n2: R1.n R2.p R3.p".to_string()),
        "{:?}",
        Nets::of(&joined)
    );
    // A terminal that lies on the middle of a wire joins it.
    let lying = Drawing::new()
        .part("R1", "resistor", [0, 0])
        .part("R2", "resistor", [8, 0])
        .wire([1, 0, 12, 0]);
    assert_eq!(
        Nets::of(&lying),
        ["n1: R1.p", "n2: R1.n R2.p R2.n"],
        "R1.p is off the wire; the other three terminals lie on it"
    );
}

/// A drawing with two wires that only cross at (5,0): the level one between R1 and R2, the upright between R3 and R4.
struct Crossed;

impl Crossed {
    /// The drawing, with a voltage probe at each of `probes`.
    fn probed(probes: &[(&str, [i32; 2])]) -> Drawing {
        let mut drawing = Drawing::new()
            .part("R1", "resistor", [0, 0])
            .part("R2", "resistor", [10, 0])
            .part("R3", "resistor", [8, -3])
            .part("R4", "resistor", [8, 3])
            .wire([3, 0, 7, 0])
            .wire([5, -3, 5, 3]);
        for (name, at) in probes {
            drawing.design.probes.push(Probe {
                id: String::new(),
                name: (*name).to_string(),
                measures: Measures::Voltage,
                terminal: None,
                at: Some(*at),
            });
        }
        drawing
    }
}

#[test]
fn a_probe_on_a_crossing_joins_nothing_and_reads_the_upright_wire() {
    let drawing = Crossed::probed(&[("cross", [5, 0]), ("level", [4, 0]), ("upright", [5, 1])]);
    assert_eq!(
        Nets::of(&drawing),
        Nets::of(&Crossed::probed(&[])),
        "a probe only looks"
    );
    let netlist = Netlist::of(&drawing.design, Bench::catalog());
    let read = |name: &str| netlist.probe_nets.get(name).map(String::as_str);
    assert_eq!(read("upright"), Some("n4"));
    assert_eq!(read("cross"), Some("n4"));
    assert_eq!(read("level"), Some("n2"));
}

#[test]
fn a_probe_on_a_crossing_reads_nothing_where_the_upright_wire_has_no_terminal() {
    let mut drawing = Crossed::probed(&[("cross", [5, 0])]);
    drawing.design.components.truncate(2);
    assert!(
        Nets::faults(&drawing).contains(&"Probe `cross` reads nothing".to_string()),
        "{:?}",
        Nets::faults(&drawing)
    );
}

/// The nets of one case as both halves tell them.
#[derive(Debug, PartialEq, Deserialize)]
struct Told {
    /// The ids of the terminals of the net.
    terminals: Vec<String>,
    /// The places of its wires.
    wires: Vec<usize>,
    /// `gnd`, its label, or nothing.
    name: String,
}

/// One drawing of `designs/nets.json` with what the front end reads in it.
#[derive(Deserialize)]
struct Case {
    /// The drawing.
    design: Design,
    /// Its nets.
    nets: Vec<Told>,
    /// The terminals of the net each probe reads.
    probes: BTreeMap<String, Option<Vec<String>>>,
}

impl Case {
    /// The nets and probes of the core, told as the front end tells them.
    fn core(&self) -> (Vec<Told>, BTreeMap<String, Option<Vec<String>>>) {
        let netlist = Netlist::of(&self.design, Bench::catalog());
        let sorted = |terminals: &[String]| {
            let mut terminals = terminals.to_vec();
            terminals.sort();
            terminals
        };
        let mut nets: Vec<Told> = netlist
            .nets
            .iter()
            .map(|net| Told {
                terminals: sorted(&net.terminals),
                wires: net.wires.clone(),
                name: if net.made { String::new() } else { net.name.clone() },
            })
            .collect();
        nets.sort_by(|left, right| left.terminals.cmp(&right.terminals));
        let probes = self.design.probes.iter().map(|probe| {
            let name = netlist.probe_nets.get(&probe.name);
            let net = name.and_then(|name| netlist.nets.iter().find(|net| &net.name == name));
            (probe.name.clone(), net.map(|net| sorted(&net.terminals)))
        });
        (nets, probes.collect())
    }
}

#[test]
fn the_nets_of_random_drawings_are_those_the_front_end_reads() {
    let cases: Vec<Case> = serde_json::from_str(&Bench::fixture("nets.json")).expect("the cases are read");
    assert!(cases.len() >= 100);
    for (place, mut case) in cases.into_iter().enumerate() {
        case.nets.sort_by(|left, right| left.terminals.cmp(&right.terminals));
        let (nets, probes) = case.core();
        assert_eq!((nets, probes), (case.nets, case.probes), "case {place}");
    }
}

#[test]
fn labels_and_grounds_name_their_nets() {
    let drawing = Drawing::new()
        .part("R1", "resistor", [0, 0])
        .part("R2", "resistor", [20, 0])
        .net("vin", &["R1.p", "R2.p"])
        .net("gnd", &["R1.n", "R2.n"]);
    assert_eq!(Nets::of(&drawing), ["vin: R1.p R2.p", "gnd: R1.n R2.n"]);
    assert_eq!(Nets::faults(&drawing), Vec::<String>::new());
}

#[test]
fn each_row_of_the_table_of_cases_is_a_fault_or_allowed() {
    let base = || {
        Drawing::new()
            .part("R1", "resistor", [0, 0])
            .part("R2", "resistor", [20, 0])
            .net("a", &["R1.p", "R2.p"])
    };
    let alone = base().net("gnd", &["R2.n"]);
    assert_eq!(Nets::faults(&alone), ["R1: terminal `n` is not connected"]);
    let unearthed = base().net("b", &["R1.n", "R2.n"]);
    assert_eq!(Nets::faults(&unearthed), ["The design has no ground"]);
    let grounded = base().net("gnd", &["R1.n", "R2.n"]).net("c", &["R1.n"]);
    assert_eq!(
        Nets::faults(&grounded),
        ["Label `c` is on the ground net, which is `gnd`"]
    );
    let twice = base().net("gnd", &["R1.n", "R2.n"]).net("d", &["R1.p"]);
    assert_eq!(Nets::faults(&twice), ["Label `d`: the net is already named `a`"]);
    let mut loose = base().net("gnd", &["R1.n", "R2.n"]).wire([40, 40, 45, 40]);
    assert_eq!(
        Nets::faults(&loose),
        Vec::<String>::new(),
        "a free wire end is no fault"
    );
    loose.design.labels.push(Label {
        name: "far".to_string(),
        at: [50, 50],
    });
    assert_eq!(Nets::faults(&loose), ["Label `far` is on no wire or terminal"]);
    let mut adrift = base().net("b", &["R1.n", "R2.n"]);
    adrift.design.grounds.push([60, 60]);
    assert_eq!(
        Nets::faults(&adrift),
        ["The design has no ground", "Ground is on no wire or terminal"]
    );
    let shorted = Drawing::new()
        .part("R1", "resistor", [0, 0])
        .net("gnd", &["R1.p", "R1.n"]);
    assert_eq!(
        Nets::faults(&shorted),
        Vec::<String>::new(),
        "both terminals on one net"
    );
}

#[test]
fn a_net_nobody_named_is_called_by_what_drives_it() {
    let drawing = Drawing::new()
        .part("X1", "opamp", [0, 0])
        .part("C1", "capacitor", [20, 0])
        .part("K1", "signal-constant", [0, 20])
        .part("B1", "signal-gain", [20, 20]);
    let mut design = drawing.design.clone();
    // Each pair joined by two legs, the reader of the net first.
    for [one, other] in [["C1.p", "X1.p"], ["B1.u", "K1.y"]] {
        let [from, to] = [one, other].map(|id| drawing.terminal(id).at);
        design.wires.push([from[0], from[1], from[0], to[1]]);
        design.wires.push([from[0], to[1], to[0], to[1]]);
    }
    let netlist = Netlist::of(&design, Bench::catalog());
    let called: Vec<String> = netlist.nets.iter().map(Net::called).collect();
    assert!(
        ["X1.p", "K1.y"]
            .iter()
            .all(|name| called.iter().any(|each| each == name)),
        "{called:?}"
    );
}
