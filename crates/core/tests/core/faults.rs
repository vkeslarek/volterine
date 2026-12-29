//! What Properties says of a transistor where the first verification of the operating point found it wrong, and what
//! gathering the models' values costs and leaves behind.

use serde_json::{Value, json};
use volterine_core::design::{Analysis, Design};
use volterine_core::model_readings::{ModelReadings, ValuesState};
use volterine_core::results::ResultFolder;
use volterine_core::results::operating::{DeviceValues, TerminalValue};

use crate::proof::Solved;
use crate::support::{Bench, Drawing, Lease};

/// The groups of the palette whose parts are transistors.
const TRANSISTORS: [&str; 5] = ["Bipolar", "MOSFET", "Power MOSFET", "SOI MOSFET", "JFET and MESFET"];

/// A transistor to hang: its part, model and params, and the voltage of each port.
type Hanging<'sheet> = (
    &'sheet str,
    &'sheet str,
    &'sheet [(&'sheet str, &'sheet str)],
    &'sheet [(&'sheet str, f64)],
);

/// Transistors whose terminals hang from sources of their own, as one operating point shows them: `X0`, `X1` and on.
struct Hung {
    application: Lease,
    folder: tempfile::TempDir,
    directory: String,
    design: Design,
    run: Value,
}

impl Hung {
    /// The operating point of one transistor whose models' values nobody has looked at.
    fn unread() -> Hung {
        let ports = [("d", 3.0), ("g", 2.0), ("s", 0.0), ("b", 0.0)];
        Hung::of("nmos4", "Mos1", &[], &ports, "27")
    }

    /// `part` of `model` with `params`, each port at its voltage, at `temperature`.
    fn of(part: &str, model: &str, params: &[(&str, &str)], ports: &[(&str, f64)], temperature: &str) -> Hung {
        Hung::together(&[(part, model, params, ports)], temperature)
    }

    /// Each of `transistors` on a sheet of one operating point at `temperature`, so that they share its compile.
    fn together(transistors: &[Hanging<'_>], temperature: &str) -> Hung {
        let mut drawing = Drawing::new();
        let mut ground = Vec::new();
        for (row, (part, model, params, ports)) in (0..).zip(transistors) {
            let name = format!("X{row}");
            drawing = drawing.part_of(&name, part, model, [0, 40 * row]);
            for (param, value) in *params {
                drawing = drawing.set(&name, param, value);
            }
            for (place, (port, volts)) in (1..).zip(*ports) {
                let source = format!("V{row}{port}");
                drawing = drawing
                    .part(&source, "voltage-dc", [20 * place, 40 * row + 20])
                    .set(&source, "dc", &volts.to_string())
                    .net(
                        &format!("n{row}{port}"),
                        &[&format!("{source}.p"), &format!("{name}.{port}")],
                    );
                ground.push(format!("{source}.n"));
            }
        }
        let ground: Vec<&str> = ground.iter().map(String::as_str).collect();
        let mut design = drawing.net("gnd", &ground).design;
        design.run.analysis = Analysis::Op;
        design.run.temperature = temperature.to_string();
        Hung::run(&design)
    }

    /// Saves and runs `design`.
    fn run(design: &Design) -> Hung {
        let application = Bench::alone_application();
        let folder = tempfile::tempdir().expect("a folder");
        let directory = Bench::project(&application, folder.path(), "p", design);
        let design = serde_json::from_value(Bench::design(&application, &directory)).expect("a design");
        let result = Bench::result(&application, &directory);
        Hung {
            application,
            folder,
            directory,
            design,
            run: result["summary"]["run"].clone(),
        }
    }

    /// The arguments that ask for the transistor `row`.
    fn asked(&self, row: usize) -> Value {
        let part = self
            .design
            .component(&format!("X{row}"))
            .expect("the transistor")
            .identity();
        json!({ "directory": self.directory, "run": self.run, "part": part })
    }

    /// What is shown of the transistor `row`, the values of its model read.
    fn shown(&self, row: usize) -> Value {
        Solved::read(&self.application, &self.asked(row))
    }

    /// The number of the line `name`.
    fn line(shown: &Value, name: &str) -> f64 {
        let lines = ["terminals", "main"]
            .into_iter()
            .filter_map(|list| shown[list].as_array());
        let found = lines.flatten().find(|line| line["name"] == name);
        found.unwrap_or_else(|| panic!("no {name} in {shown}"))["value"]
            .as_f64()
            .expect("a number")
    }

    /// What the source on `port` gives into the transistor `row`.
    fn given(&self, row: usize, port: &str) -> f64 {
        let arguments = json!({ "directory": self.directory, "run": self.run });
        let parts = Bench::call(&self.application, "operating_point", arguments);
        let source = self.design.component(&format!("V{row}{port}")).expect("a source");
        let found = parts["parts"].as_array().expect("parts");
        let found = found.iter().find(|part| part["id"] == source.identity());
        -found.expect("the source")["current"].as_f64().expect("a current")
    }

    /// Holds the current shown into each port of the transistor `row` to what its source gives.
    #[track_caller]
    fn agrees(&self, row: usize, shown: &Value, ports: &[&str]) {
        for port in ports {
            let current = Hung::line(shown, &format!("I{}", port.to_uppercase()));
            let given = self.given(row, port);
            assert!(
                (current - given).abs() <= given.abs().mul_add(1e-6, 1e-9),
                "{port}: {current} is not {given}"
            );
        }
    }
}

#[test]
fn a_channel_that_conducts_from_source_to_drain_has_a_negative_drain_current() {
    let n = [("d", -0.5), ("g", 1.0), ("s", 0.0), ("b", -0.5)];
    let p = n.map(|(port, volts)| (port, -volts));
    let hung = Hung::together(&[("nmos4", "Mos1", &[], &n), ("pmos4", "Mos1", &[], &p)], "27");
    for (row, sign) in [(0, 1.0), (1, -1.0)] {
        let shown = hung.shown(row);
        assert!(Hung::line(&shown, "ID") * sign < -1e-4, "{shown}");
        hung.agrees(row, &shown, &["d", "g", "s", "b"]);
    }
}

#[test]
fn the_output_conductance_of_a_vbic_transistor_is_positive() {
    let cases = [
        ("npn", 1.0, 3.0),
        ("npn", 1.0, 0.1),
        ("pnp", -1.0, 3.0),
        ("pnp", -1.0, 0.1),
    ];
    let ports =
        cases.map(|(_, sign, collector): (&str, f64, f64)| [("c", collector * sign), ("b", 0.7 * sign), ("e", 0.0)]);
    let hanging: Vec<Hanging<'_>> = cases
        .iter()
        .zip(&ports)
        .map(|((part, _, _), ports)| (*part, "Vbic", &[("vef", "50")][..], &ports[..]))
        .collect();
    let hung = Hung::together(&hanging, "27");
    for (row, case) in cases.iter().enumerate() {
        let shown = hung.shown(row);
        assert!(Hung::line(&shown, "go") > 0.0, "{case:?}: {shown}");
    }
}

#[test]
fn the_drain_current_of_a_mesfet_has_its_multiplier() {
    let ports = [("d", 3.0), ("g", 0.0), ("s", 0.0)];
    let one = [("vt0", "-2"), ("beta", "1m")];
    let three = [one[0], one[1], ("m", "3")];
    let hung = Hung::together(
        &[
            ("nmesfet", "Mesfet", &one, &ports),
            ("nmesfet", "Mesfet", &three, &ports),
        ],
        "27",
    );
    let (first, shown) = (hung.shown(0), hung.shown(1));
    hung.agrees(1, &shown, &["d", "g", "s"]);
    let ratio = Hung::line(&shown, "ID") / Hung::line(&first, "ID");
    assert!((ratio - 3.0).abs() < 1e-6, "{ratio}");
    for name in ["VDS", "VGS", "gm", "gds"] {
        Hung::line(&shown, name);
    }
}

#[test]
fn the_body_diode_of_a_power_mosfet_is_in_its_drain_current() {
    let hung = Hung::of("nmos-power", "Vdmos", &[], &[("d", -0.9), ("g", 0.0), ("s", 0.0)], "27");
    let shown = hung.shown(0);
    assert!(Hung::line(&shown, "ID") < -1.0, "{shown}");
    hung.agrees(0, &shown, &["d", "g", "s"]);
    assert_eq!(shown["region"]["say"], "off, conducting");
}

#[test]
fn a_bipolar_transistor_that_carries_is_not_cut_off() {
    let small = [("is", "1e-14"), ("bf", "200")];
    let power = [("is", "974.4f"), ("bf", "200")];
    let at = |collector: f64, base: f64| [("c", collector), ("b", base), ("e", 0.0)];
    let (open, shut, off) = (at(5.0, 0.49), at(0.1, 0.49), at(5.0, 0.2));
    // Each sheet: its temperature, and each transistor with the region it is in.
    let sheets: [(&str, Vec<(Hanging<'_>, &str)>); 2] = [
        (
            "125",
            vec![
                (("npn", "Bjt", &small, &open), "active"),
                (("npn", "Bjt", &power, &open), "active"),
                (("npn", "Bjt", &power, &shut), "saturation"),
            ],
        ),
        (
            "27",
            vec![
                (("npn", "Bjt", &power, &open), "active"),
                (("npn", "Bjt", &[], &off), "cut off"),
            ],
        ),
    ];
    for (temperature, cases) in sheets {
        let hanging: Vec<Hanging<'_>> = cases.iter().map(|case| case.0).collect();
        let hung = Hung::together(&hanging, temperature);
        for (row, (_, region)) in cases.iter().enumerate() {
            let shown = hung.shown(row);
            assert_eq!(shown["region"]["say"], *region, "{temperature} {row}");
            if *region != "cut off" {
                hung.agrees(row, &shown, &["c", "b", "e"]);
            }
        }
    }
}

#[test]
fn a_channel_is_cut_off_only_when_both_ends_are() {
    // The gate is under the threshold of the source, and over that of the drain: the channel is open there.
    let junction = [("d", -2.0), ("g", -3.0), ("s", 0.0)];
    let insulated = [("d", -1.0), ("g", -2.0), ("s", 0.0), ("b", -1.0)];
    let hung = Hung::together(
        &[("njfet", "Jfet", &[], &junction), ("nmos4", "Mos1", &[], &insulated)],
        "27",
    );
    let (open, off) = (hung.shown(0), hung.shown(1));
    assert_eq!(open["region"]["say"], "saturation, reversed", "{open}");
    assert_eq!(off["region"]["say"], "cut off", "{off}");
}

#[test]
fn every_transistor_of_every_model_shows_its_currents_and_voltages() {
    let readings = ModelReadings::written().expect("the entries");
    let catalog = Bench::catalog();
    for part in &catalog.palette.parts {
        if part.voltages.is_empty() {
            continue;
        }
        let terminals = part
            .ports
            .iter()
            .map(|port| TerminalValue {
                port: port.clone(),
                net: String::new(),
                current: Some(1.0),
                voltage: Some(2.0),
            })
            .collect::<Vec<_>>();
        for model in &part.models {
            let values = DeviceValues {
                name: "X1".to_string(),
                part: part.id.clone(),
                model: model.clone(),
                current: None,
                terminals: terminals.clone(),
            };
            let shown = readings.readout(part, &values, None, ValuesState::Fetching(String::new()));
            assert!(
                shown.terminals.len() > part.ports.len(),
                "{} {model}: {shown:?}",
                part.id
            );
            assert!(shown.terminals.iter().all(|line| line.value.is_some()), "{model}");
            if TRANSISTORS.contains(&part.group.as_str()) {
                assert!(readings.entry(model).is_some(), "{model} has no entry");
            }
        }
    }
}

#[test]
fn the_values_of_the_models_are_read_only_when_somebody_looks() {
    let ports = [("d", 3.0), ("g", 2.0), ("s", 0.0), ("b", 0.0)];
    let hung = Hung::of("nmos4", "Mos1", &[], &ports, "27");
    let folder = ResultFolder::of(std::path::Path::new(&hung.directory), "op");
    assert!(!ResultFolder::values(&folder).exists(), "nobody looked yet");
    let first = Bench::call(&hung.application, "device_values", hung.asked(0));
    assert_eq!(first["values"]["state"], "fetching");
    let shown = hung.shown(0);
    assert!(ResultFolder::values(&folder).exists());
    // The panel has the same lines before and after, so that nothing moves when the values arrive.
    let names = |shown: &Value| -> Vec<Value> {
        let lines = ["terminals", "main"]
            .into_iter()
            .filter_map(|list| shown[list].as_array());
        lines.flatten().map(|line| line["name"].clone()).collect()
    };
    assert_eq!(names(&first), names(&shown));
    assert_eq!(first["terminals"], shown["terminals"]);
    let limit = "Cut off: at or under the threshold with under 1 mA of drain current. With more: off, conducting.";
    assert_eq!(first["region"], json!({ "say": null, "limit": limit }));
    assert_eq!(shown["region"]["say"], "saturation");
    assert!(shown["all"].as_array().is_some_and(|all| all.len() > 20));
    let inside = shown["inside"].as_array().expect("inside");
    assert!(inside.iter().any(|value| value["name"] == "vds"), "{shown}");
    drop(hung.folder);
}

#[test]
fn a_fault_of_a_metered_circuit_names_no_meter() {
    let application = Bench::application();
    let folder = tempfile::tempdir().expect("a folder");
    // Two transistors whose gates float.
    let mut design = Drawing::new()
        .part("V1", "voltage-dc", [0, 0])
        .part("M1", "nmos", [20, 0])
        .part("M2", "nmos", [40, 0])
        .net("vdd", &["V1.p", "M1.d", "M2.d"])
        .net("g", &["M1.g", "M2.g"])
        .net("gnd", &["V1.n", "M1.s", "M2.s"])
        .design;
    design.run.analysis = Analysis::Op;
    let directory = Bench::project(&application, folder.path(), "p", &design);
    let start = Bench::call(&application, "start_run", json!({ "directory": directory }));
    let answer = Bench::finish(&application, &start);
    let said = answer.to_string();
    assert!(!said.contains("_meter"), "{said}");
    // A terminal that has its meter is still said once.
    for issue in answer["issues"].as_array().expect("issues") {
        let message = issue["message"].as_str().expect("a message");
        let listed = message.split_once(": ").map_or(message, |(_, rest)| rest);
        let listed = listed.split(". ").next().unwrap_or(listed);
        let named: Vec<&str> = listed.split("; ").collect();
        let once: std::collections::BTreeSet<&str> = named.iter().copied().collect();
        assert_eq!(named.len(), once.len(), "{message}");
    }
}

#[test]
fn a_missing_file_is_said_in_words() {
    let ports = [("d", 3.0), ("g", 2.0), ("s", 0.0), ("b", 0.0)];
    let hung = Hung::of("nmos4", "Mos1", &[], &ports, "27");
    let folder = ResultFolder::of(std::path::Path::new(&hung.directory), "op");
    std::fs::remove_file(ResultFolder::operating(&folder)).expect("the operating point's parts");
    let arguments = json!({ "directory": hung.directory, "run": hung.run });
    let refused = hung.application.call("operating_point", arguments);
    let said = refused.expect_err("nothing to read").message;
    assert!(said.ends_with("operating.json`: the file is not there"), "{said}");
}

#[test]
fn a_reading_says_what_it_does_and_can_be_stopped_and_asked_for_again() {
    let hung = Hung::unread();
    let first = Bench::call(&hung.application, "device_values", hung.asked(0));
    assert_eq!(first["values"]["state"], "fetching");
    let said = first["values"]["said"].as_str().expect("what it does");
    assert!(said.ends_with(" s"), "{said}");
    Bench::call(&hung.application, "stop_values", hung.asked(0));
    for _ in 0..3 {
        let stopped = Bench::call(&hung.application, "device_values", hung.asked(0));
        assert_eq!(stopped["values"]["state"], "stopped", "it does not start by itself");
    }
    Bench::call(&hung.application, "read_values_again", hung.asked(0));
    assert_eq!(hung.shown(0)["values"]["state"], "ready");
}

#[test]
fn closing_the_project_ends_the_reading() {
    let hung = Hung::unread();
    Bench::call(&hung.application, "device_values", hung.asked(0));
    Bench::call(&hung.application, "close_project", hung.asked(0));
    // As long as a whole reading of the same circuit takes, started after.
    assert_eq!(Hung::unread().shown(0)["values"]["state"], "ready");
    let folder = ResultFolder::of(std::path::Path::new(&hung.directory), "op");
    assert!(!ResultFolder::values(&folder).exists(), "nothing went on reading");
}

#[test]
fn a_reading_waits_for_a_run_in_course() {
    let hung = Hung::unread();
    let asked = json!({ "directory": hung.directory, "analysis": "transient" });
    let run = Bench::call(&hung.application, "start_run", asked);
    let waiting = Bench::call(&hung.application, "device_values", hung.asked(0));
    assert_eq!(
        waiting["values"],
        json!({ "state": "fetching", "said": "waiting for the run" })
    );
    Bench::finish(&hung.application, &run);
    assert_eq!(hung.shown(0)["values"]["state"], "ready");
}
