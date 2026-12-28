//! The small-signal values and regions of the models that compile in seconds, against the circuit.

use crate::proof::{Proofs, Solved};
use crate::series::Series;
use crate::support::Drawing;

impl Series {
    /// The models that compile in seconds, one of each family.
    fn light() -> Vec<Series> {
        const MOS: &[(&str, &str)] = &[("rd", "300"), ("rs", "100")];
        const MOS_OUTSIDE: &[(&str, &str)] = &[("d", "300"), ("s", "100")];
        const POWER: &[(&str, &str)] = &[("rd", "0.05"), ("rs", "0.01")];
        const POWER_OUTSIDE: &[(&str, &str)] = &[("d", "0.05"), ("s", "0.01")];
        const FIELD: &[(&str, &str)] = &[("rd", "500"), ("rs", "100")];
        const FIELD_OUTSIDE: &[(&str, &str)] = &[("d", "500"), ("s", "100")];
        let power = [("s", 0.0)];
        let mut series = vec![
            Series {
                parts: ["nmos4", "pmos4"],
                model: "Mos1",
                params: &[("w", "50u")],
                inside: MOS,
                outside: MOS_OUTSIDE,
                together: usize::MAX,
                points: Series::grid(
                    ["d", "g"],
                    &[-0.3, 0.2, 1.5, 3.0],
                    &[0.0, 2.0, 3.5],
                    &[("s", 0.0), ("b", -0.2)],
                ),
            },
            Series {
                parts: ["nmos-power", "pmos-power"],
                model: "Vdmos",
                params: &[("kp", "20"), ("vto", "3.5")],
                inside: POWER,
                outside: POWER_OUTSIDE,
                together: usize::MAX,
                points: Series::grid(["d", "g"], &[0.2, 2.0, 5.0], &[3.0, 5.0, 8.0], &power),
            },
            Series {
                parts: ["njfet", "pjfet"],
                model: "Jfet",
                params: &[("beta", "1m")],
                inside: FIELD,
                outside: FIELD_OUTSIDE,
                together: usize::MAX,
                points: Series::grid(["d", "g"], &[-0.3, 0.5, 2.0, 4.0], &[-3.0, -1.0, 0.0], &power),
            },
            Series {
                parts: ["npn", "pnp"],
                model: "Bjt",
                params: &[("bf", "100")],
                inside: &[("rc", "200"), ("re", "10"), ("rb", "10k")],
                outside: &[("c", "200"), ("e", "10"), ("b", "10k")],
                together: usize::MAX,
                points: Series::grid(["c", "b"], &[0.3, 1.0, 5.0], &[0.3, 0.75, 1.5], &[("e", 0.0)]),
            },
        ];
        series.extend(["Hfet1", "Hfet2"].map(|model| Series {
            parts: ["nmesfet", "pmesfet"],
            model,
            params: &[],
            inside: &[("rd", "50"), ("rs", "20")],
            outside: &[("d", "50"), ("s", "20")],
            together: usize::MAX,
            points: Series::grid(["d", "g"], &[0.1, 0.8, 2.0], &[-0.5, 0.0, 0.3], &power),
        }));
        series
    }
}

#[test]
fn every_small_signal_value_agrees_with_the_difference_of_the_current() {
    let wrong: Vec<String> = Proofs::of("light")
        .iter()
        .flat_map(|proof| proof.disagreements())
        .collect();
    assert!(wrong.is_empty(), "\n{}", wrong.join("\n"));
}

#[test]
fn a_region_is_judged_inside_the_series_resistances() {
    let wrong: Vec<String> = Series::light().iter().flat_map(Series::disagreements).collect();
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
