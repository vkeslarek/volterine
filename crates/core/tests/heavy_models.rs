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

use proof::Proofs;
use series::Series;

impl Series {
    /// The models that take up to a minute each to compile, one of each family that has a region.
    fn heavy() -> Vec<Series> {
        const SHEET: &[(&str, &str)] = &[("rsh", "500"), ("nrd", "1"), ("nrs", "0.2")];
        const OUTSIDE: &[(&str, &str)] = &[("d", "500"), ("s", "100")];
        let bulk = ["Bsim3", "Bsim4", "Hisim2"].map(|model| Series {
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
        bulk.into_iter().chain(insulated).collect()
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
