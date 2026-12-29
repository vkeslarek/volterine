//! The proofs over many models and random sheets: every part with each model passes the check, every name an entry
//! reads is reported, random sheets of logic start at their operating point, and every model's small-signal values and
//! regions agree with the circuit on whole grids: those that compile in seconds (`quick`) and BSIM, HiSIM and SOI, which
//! take up to a minute each (`heavy`). `quick` takes minutes and `heavy` hours, so it is run by name, not by
//! `cargo test`: `cargo test --release -p volterine-core --test proofs -- --nocapture`, with `quick` or `heavy` after
//! `--` for one half.
#![cfg(test)]

#[path = "core/checked.rs"]
mod checked;
#[path = "proofs/entry_names.rs"]
mod entry_names;
#[path = "core/proof.rs"]
mod proof;
#[path = "proofs/random_sheets.rs"]
mod random_sheets;
#[path = "core/series.rs"]
mod series;
#[path = "core/support.rs"]
mod support;

use checked::Checked;
use proof::{Proofs, Solved};
use series::Series;
use support::{Bench, Drawing};

#[test]
fn quick_every_part_with_each_model_passes_the_check() {
    Checked::every_part(usize::MAX);
}

impl Series {
    /// The models that compile in seconds, one of each family that has a region.
    fn quick() -> Vec<Series> {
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
                points: Series::grid(["d", "g"], &[-0.3, 1.5], &[0.0, 2.0, 3.5], &[("s", 0.0), ("b", -0.2)]),
            },
            Series {
                parts: ["nmos-power", "pmos-power"],
                model: "Vdmos",
                params: &[("kp", "20"), ("vto", "3.5")],
                inside: POWER,
                outside: POWER_OUTSIDE,
                together: usize::MAX,
                points: Series::grid(["d", "g"], &[0.2, 5.0], &[3.0, 8.0], &power),
            },
            Series {
                parts: ["njfet", "pjfet"],
                model: "Jfet",
                params: &[("beta", "1m")],
                inside: FIELD,
                outside: FIELD_OUTSIDE,
                together: usize::MAX,
                points: Series::grid(["d", "g"], &[-0.3, 2.0], &[-3.0, 0.0], &power),
            },
            Series {
                parts: ["npn", "pnp"],
                model: "Bjt",
                params: &[("bf", "100")],
                inside: &[("rc", "200"), ("re", "10"), ("rb", "10k")],
                outside: &[("c", "200"), ("e", "10"), ("b", "10k")],
                together: usize::MAX,
                points: Series::grid(["c", "b"], &[0.3, 5.0], &[0.3, 0.75], &[("e", 0.0)]),
            },
        ];
        series.extend(["Hfet1", "Hfet2"].map(|model| Series {
            parts: ["nmesfet", "pmesfet"],
            model,
            params: &[],
            inside: &[("rd", "50"), ("rs", "20")],
            outside: &[("d", "50"), ("s", "20")],
            together: usize::MAX,
            points: Series::grid(["d", "g"], &[0.1, 2.0], &[-0.5, 0.3], &power),
        }));
        series
    }
}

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
fn heavy_small_signal_values_agree() {
    // One at a time: the values of a large model take gigabytes to gather.
    Proofs::hold("heavy", 1);
}

#[test]
fn quick_small_signal_values_agree() {
    Proofs::hold("light", 4);
}

impl Proofs {
    /// Proves every model of the list called `list`, `together` of them at a time, saying each one's count as it goes.
    fn hold(list: &str, together: usize) {
        let mut wrong = Vec::new();
        for some in Proofs::of(list).chunks(together) {
            std::thread::scope(|scope| {
                let proving: Vec<_> = some
                    .iter()
                    .map(|proof| (proof, scope.spawn(|| proof.disagreements())))
                    .collect();
                for (proof, found) in proving {
                    let found = found.join().expect("the proof ends");
                    println!("{}: {} disagreements", proof.model, found.len());
                    for one in &found {
                        println!("  {one}");
                    }
                    wrong.extend(found);
                }
            });
        }
        assert!(wrong.is_empty(), "\n{}", wrong.join("\n"));
    }
}

#[test]
fn heavy_regions_are_judged_inside_the_series_resistances() {
    Series::hold(Series::heavy());
}

#[test]
fn quick_regions_are_judged_inside_the_series_resistances() {
    Series::hold(Series::quick());
}

impl Series {
    /// Holds each of `all` to the same transistor with its resistances outside.
    fn hold(all: Vec<Series>) {
        let mut wrong = Vec::new();
        for series in all {
            let found = series.disagreements();
            println!("{}: {} disagreements", series.model, found.len());
            for one in &found {
                println!("  {one}");
            }
            wrong.extend(found);
        }
        assert!(wrong.is_empty(), "\n{}", wrong.join("\n"));
    }
}

#[test]
fn heavy_model_that_keeps_its_resistances_in_its_equations_has_no_region() {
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
