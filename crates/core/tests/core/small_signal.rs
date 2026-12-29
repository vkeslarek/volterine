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
    let cases = [
        (
            "nmos4",
            "Mos1",
            &[("w", "50u"), ("l", "1u"), ("kp", "110u"), ("rd", "300")][..],
            1.5,
            2.0,
        ),
        (
            "nmos-power",
            "Vdmos",
            &[("vto", "3.5"), ("kp", "20"), ("rd", "0.05"), ("rs", "0.01")][..],
            5.0,
            8.0,
        ),
    ];
    for (part, model, params, drain, gate) in cases {
        let mut drawing = Drawing::new().part_of("X", part, model, [0, 0]);
        for (param, value) in params {
            drawing = drawing.set("X", param, value);
        }
        let mut ground = vec!["D.n".to_string(), "G.n".to_string(), "X.s".to_string()];
        if part == "nmos4" {
            ground.push("X.b".to_string());
        }
        for (place, (source, volts)) in (1..).zip([("D", drain), ("G", gate)]) {
            drawing = drawing
                .part(source, "voltage-dc", [20 * place, 20])
                .set(source, "dc", &format!("{volts}"));
        }
        let ground: Vec<&str> = ground.iter().map(String::as_str).collect();
        let design = drawing
            .net("d", &["D.p", "X.d"])
            .net("g", &["G.p", "X.g"])
            .net("gnd", &ground)
            .design;
        let solved = Solved::of(&design, &["X".to_string()]);
        assert_eq!(solved.readout(0)["region"]["say"], "linear", "{model}");
    }
}
