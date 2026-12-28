//! The nets of a drawing and the faults of its connections.

use crate::support::{Bench, Drawing};
use volterine_core::design::Label;
use volterine_core::netlist::Netlist;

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
