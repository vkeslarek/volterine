//! The small-signal values of the models that take up to a minute each to compile (BSIM, HiSIM, SOI), against the
//! circuit. Outside the gate, because no test of it compiles one; run by name, in release:
//! `cargo test --release -p volterine-core --test heavy_models -- --nocapture`.

#![cfg(test)]

#[path = "core/proof.rs"]
mod proof;
#[path = "core/series.rs"]
mod series;
#[path = "core/support.rs"]
mod support;

use proof::{Proofs, Solved};
use series::Series;
use support::{Bench, Drawing};

impl Series {
    /// The models that take up to a minute each to compile, one of each family that has a region.
    fn heavy() -> Vec<Series> {
        const SHEET: &[(&str, &str)] = &[("rsh", "500"), ("nrd", "1"), ("nrs", "0.2")];
        const OUTSIDE: &[(&str, &str)] = &[("d", "500"), ("s", "100")];
        let bulk = ["Bsim3", "Bsim4"].map(|model| Series {
            parts: ["nmos4", "pmos4"],
            model,
            params: &[("w", "50u")],
            inside: SHEET,
            outside: OUTSIDE,
            together: 3,
            points: Series::grid(
                ["d", "g"],
                &[-0.3, 0.2, 1.5],
                &[0.0, 2.0, 3.5],
                &[("s", 0.0), ("b", -0.2)],
            ),
        });
        let insulated = ["Bsim3SoiPd", "Bsim3SoiFd", "Bsim3SoiDd"].map(|model| Series {
            parts: ["nmos-soi", "pmos-soi"],
            model,
            params: &[("w", "50u")],
            inside: SHEET,
            outside: OUTSIDE,
            together: 1,
            points: Series::grid(["d", "g"], &[0.2, 1.5], &[2.0, 3.0], &[("s", 0.0), ("e", 0.0)]),
        });
        // HiSIM HV v2 takes gigabytes to read: one point a sheet.
        let high_voltage = [("HisimHv1", 3), ("HisimHv2", 1)].map(|(model, together)| Series {
            parts: ["nmos4", "pmos4"],
            model,
            params: &[("w", "50u"), ("l", "5u")],
            inside: SHEET,
            outside: OUTSIDE,
            together,
            points: Series::grid(["d", "g"], &[0.2, 1.5], &[2.0, 3.5], &[("s", 0.0), ("b", -0.2)]),
        });
        bulk.into_iter().chain(insulated).chain(high_voltage).collect()
    }
}

#[test]
fn every_small_signal_value_of_the_heavy_models_agrees() {
    let mut wrong = Vec::new();
    for proof in Proofs::of("heavy") {
        let found = proof.disagreements();
        println!("{}: {} disagreements", proof.model, found.len());
        for one in &found {
            println!("  {one}");
        }
        wrong.extend(found);
    }
    assert!(wrong.is_empty(), "\n{}", wrong.join("\n"));
}

#[test]
fn a_region_of_the_heavy_models_is_judged_inside_the_series_resistances() {
    let mut wrong = Vec::new();
    for series in Series::heavy() {
        let found = series.disagreements();
        println!("{}: {} disagreements", series.model, found.len());
        for one in &found {
            println!("  {one}");
        }
        wrong.extend(found);
    }
    assert!(wrong.is_empty(), "\n{}", wrong.join("\n"));
}

#[test]
fn a_model_that_keeps_its_resistances_in_its_equations_has_no_region() {
    let catalog = Bench::catalog();
    let mut drawing = Drawing::new();
    for (place, (name, setting)) in [("X0", "0"), ("X1", "1")].into_iter().enumerate() {
        let at = [i32::try_from(place).expect("two") * 120, 0];
        assert!(catalog.module("Hisim2").expect("a model").param("corsrd").is_some());
        drawing = drawing
            .part_of(name, "nmos4", "Hisim2", at)
            .set(name, "corsrd", setting)
            .set(name, "rsh", "500")
            .set(name, "nrd", "1");
    }
    drawing = drawing
        .part("V1", "voltage-dc", [0, 60])
        .set("V1", "dc", "1.5")
        .net("d", &["V1.p", "X0.d", "X0.g", "X1.d", "X1.g"])
        .net("gnd", &["V1.n", "X0.s", "X0.b", "X1.s", "X1.b"]);
    let solved = Solved::of(&drawing.design, &["X0".to_string(), "X1".to_string()]);
    assert!(solved.readout(0)["region"]["say"].is_string(), "{}", solved.readout(0));
    assert!(solved.readout(1)["region"]["say"].is_null(), "{}", solved.readout(1));
}
