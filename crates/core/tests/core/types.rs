//! The types of wires: what a net of each pair is, the faults of joins and of drive, and a type the catalog does not
//! have yet, which the rules hold for as they stand.

use volterine_core::catalog::Catalog;
use volterine_core::netlist::Netlist;
use volterine_core::wire_types::{Drivers, WireType};

use crate::support::{Bench, Drawing};

/// The messages of the faults of a drawing.
struct Said;

impl Said {
    /// The faults of `drawing` read with `catalog`.
    fn with(drawing: &Drawing, catalog: &Catalog) -> Vec<String> {
        let netlist = Netlist::of(&drawing.design, catalog);
        netlist.issues.into_iter().map(|issue| issue.message).collect()
    }

    /// The faults of `drawing`.
    fn of(drawing: &Drawing) -> Vec<String> {
        Said::with(drawing, Bench::catalog())
    }

    /// An inverter fed by a constant, its output on `net` with whatever else is put there.
    fn inverted() -> Drawing {
        Drawing::new()
            .part("H1", "logic-constant", [0, 0])
            .part("U1", "inverter", [20, 0])
            .net("fed", &["H1.q", "U1.a"])
    }
}

#[test]
fn a_net_takes_the_type_of_what_is_on_it() {
    let drawing = Said::inverted()
        .part("R1", "resistor", [40, 0])
        .net("gnd", &["R1.p", "R1.n"]);
    let netlist = Netlist::of(&drawing.design, Bench::catalog());
    let types: Vec<(&str, &str)> = netlist
        .nets
        .iter()
        .map(|net| (net.name.as_str(), net.wire_type.as_str()))
        .collect();
    assert!(types.contains(&("fed", "digital")), "{types:?}");
    assert!(types.contains(&("gnd", "electrical")), "{types:?}");
}

#[test]
fn types_that_do_not_join_are_named_with_the_way_out() {
    // R1's pins are at (37, 0) and (43, 0); the inverter's at (17, 0) and (23, 0).
    let from = Said::inverted()
        .part("R1", "resistor", [40, 0])
        .net("gnd", &["R1.n"])
        .wire([23, 0, 37, 0]);
    let faults = Said::of(&from);
    let expected = "`U1.y` is a digital output and `R1.p` is electrical: a wire cannot join them; put Logic output \
                    between them";
    assert!(faults.iter().any(|fault| fault == expected), "{faults:?}");

    let into = Drawing::new()
        .part("U1", "inverter", [20, 0])
        .part("R1", "resistor", [0, 0])
        .net("gnd", &["R1.p"])
        .wire([3, 0, 17, 0]);
    let faults = Said::of(&into);
    assert!(
        faults
            .iter()
            .any(|fault| fault.contains("put Logic input between them")),
        "{faults:?}"
    );

    let grounded = Drawing::new().part("U1", "inverter", [20, 0]).net("gnd", &["U1.a"]);
    let faults = Said::of(&grounded);
    assert!(
        faults
            .iter()
            .any(|fault| fault.contains("a ground symbol") && fault.contains("Logic constant")),
        "{faults:?}"
    );
}

#[test]
fn an_undriven_and_a_doubly_driven_net_are_faults_while_drawing() {
    let undriven = Drawing::new()
        .part("U1", "inverter", [0, 0])
        .part("U2", "inverter", [20, 0])
        .net("x", &["U1.a", "U2.a"]);
    let netlist = Netlist::of(&undriven.design, Bench::catalog());
    let fault = netlist
        .issues
        .iter()
        .find(|issue| issue.message == "Nothing drives this net: `U1.a`, `U2.a`")
        .unwrap_or_else(|| panic!("{:?}", netlist.issues));
    let offer = fault.offer.as_ref().expect("a constant is offered");
    assert_eq!(
        (offer.part.as_str(), offer.terminal.as_str()),
        ("logic-constant", "U1.a")
    );

    let alone = Drawing::new().part("U1", "inverter", [0, 0]);
    assert_eq!(
        Said::of(&alone),
        ["U1: terminal `a` is not connected: nothing drives it"],
        "an output left open is no fault, and a logic sheet needs no ground"
    );

    let counter = Drawing::new().part("U1", "counter", [0, 0]);
    let said = Said::of(&counter);
    let reset = "U1: terminal `R` (`reset`) is not connected: nothing drives it".to_string();
    assert!(said.contains(&reset), "{said:?}");

    let double = Drawing::new()
        .part("H1", "logic-constant", [0, 0])
        .part("H2", "logic-constant", [20, 0])
        .net("x", &["H1.q", "H2.q"]);
    assert_eq!(
        Said::of(&double),
        ["`H1.q` and `H2.q` drive one net: only one output may"]
    );
}

#[test]
fn an_empty_sheet_still_says_it_has_no_ground() {
    assert_eq!(Said::of(&Drawing::new()), ["The design has no ground"]);
}

#[test]
fn one_name_on_two_types_is_said_on_both_labels() {
    let drawing = Said::inverted()
        .net("x", &["U1.y"])
        .part("R1", "resistor", [40, 0])
        .net("x", &["R1.p"])
        .net("gnd", &["R1.n"]);
    let faults = Said::of(&drawing);
    let named = faults
        .iter()
        .filter(|fault| fault.as_str() == "Label `x` names an electrical net and a digital net")
        .count();
    assert_eq!(named, 2, "{faults:?}");
}

#[test]
fn a_current_probe_reads_no_digital_wire() {
    let faults = Said::of(&Said::inverted().current("i", "U1.a"));
    assert_eq!(faults, ["Probe `i`: no current flows in a digital wire"]);
}

#[test]
fn a_third_type_joins_drives_and_refuses_as_its_data_say() {
    // A type made up here, that the ports named `Bit` have; it joins only itself and outranks the digital one.
    let mut catalog = Catalog::load().expect("the catalog is read");
    let digital = catalog.wire_types.of("digital").expect("digital").clone();
    let made = WireType {
        id: "made".to_string(),
        title: "Made".to_string(),
        rank: 1,
        joins: vec!["made".to_string()],
        drivers: Drivers::Any,
        converters: Default::default(),
        ..digital
    };
    for found in &mut catalog.wire_types.types {
        if found.id == "digital" {
            *found = made.clone();
        }
    }
    let drawing = Drawing::new()
        .part("U1", "inverter", [0, 0])
        .part("R1", "resistor", [20, 0])
        .net("gnd", &["R1.n"])
        .wire([3, 0, 17, 0]);
    let faults = Said::with(&drawing, &catalog);
    assert!(
        faults
            .iter()
            .any(|fault| fault == "`U1.y` is made and `R1.p` is electrical: a wire cannot join them"),
        "{faults:?}"
    );
    assert!(!faults.iter().any(|fault| fault.contains("drives")), "{faults:?}");
}

#[test]
fn a_ground_on_a_digital_wire_is_named_and_not_a_part_another_ground_joins_to_it() {
    let drawing = Said::inverted()
        .part("R1", "resistor", [40, 0])
        .net("gnd", &["R1.n"])
        .net("gnd", &["U1.y"]);
    let faults = Said::of(&drawing);
    let expected = "`U1.y` is a digital output and a ground symbol is electrical: a wire cannot join them; take the \
                    ground symbol away";
    assert!(faults.iter().any(|fault| fault == expected), "{faults:?}");
}

#[test]
fn a_ground_on_an_undriven_input_offers_the_constant_and_on_a_driven_one_its_removal() {
    let driven = Said::inverted()
        .part("U2", "inverter", [40, 0])
        .net("gnd", &["U1.y"])
        .wire([23, 0, 37, 0]);
    let faults = Said::of(&driven);
    assert!(
        faults
            .iter()
            .any(|fault| fault.ends_with("take the ground symbol away")),
        "{faults:?}"
    );
    assert!(
        !faults.iter().any(|fault| fault.contains("Logic constant")),
        "{faults:?}"
    );
}

#[test]
fn an_input_on_a_supply_that_an_output_names_is_told_to_take_the_supply_away() {
    let drawing = Drawing::new()
        .part("U1", "inverter", [0, 0])
        .part("U2", "inverter", [40, 0])
        .net("VCC", &["U1.a", "U2.y"]);
    let faults = Said::of(&drawing);
    assert!(
        faults
            .iter()
            .any(|fault| fault.starts_with("`U1.a`") && fault.ends_with("take the supply away")),
        "{faults:?}"
    );
}
