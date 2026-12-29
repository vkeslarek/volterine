//! One proof of each family of small-signal values against the circuit; every model is proved by the target `proofs`.

use crate::proof::{Proofs, Solved};
use crate::support::Drawing;

#[test]
fn one_model_of_each_family_agrees_with_the_difference_of_the_current() {
    let wrong: Vec<String> = Proofs::of("everyday")
        .iter()
        .flat_map(|proof| proof.disagreements())
        .collect();
    assert!(wrong.is_empty(), "\n{}", wrong.join("\n"));
}

#[test]
fn a_transistor_that_is_linear_inside_is_not_told_saturated() {
    let mut drawing = Drawing::new()
        .part("X1", "nmos4", [0, 0])
        .part("X2", "nmos-power", [0, 40]);
    for (name, params) in [
        ("X1", &[("w", "50u"), ("l", "1u"), ("kp", "110u"), ("rd", "300")][..]),
        (
            "X2",
            &[("vto", "3.5"), ("kp", "20"), ("rd", "0.05"), ("rs", "0.01")][..],
        ),
    ] {
        for (param, value) in params {
            drawing = drawing.set(name, param, value);
        }
    }
    for (place, (source, volts)) in (1..).zip([("D1", 1.5), ("G1", 2.0), ("D2", 5.0), ("G2", 8.0)]) {
        drawing = drawing
            .part(source, "voltage-dc", [20 * place, 80])
            .set(source, "dc", &format!("{volts}"));
    }
    let design = drawing
        .net("d1", &["D1.p", "X1.d"])
        .net("g1", &["G1.p", "X1.g"])
        .net("d2", &["D2.p", "X2.d"])
        .net("g2", &["G2.p", "X2.g"])
        .net("gnd", &["D1.n", "G1.n", "X1.s", "X1.b", "D2.n", "G2.n", "X2.s"])
        .design;
    let names = ["X1".to_string(), "X2".to_string()];
    let solved = Solved::of(&design, &names);
    for (place, name) in names.iter().enumerate() {
        assert_eq!(solved.readout(place)["region"]["say"], "linear", "{name}");
    }
}
