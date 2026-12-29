//! What an operating point gives for the sheet and the panel: the voltage of each net and the current of each part of two
//! terminals against hand-worked numbers, the values each model reports and the ones shown first, the signs of P devices,
//! identities, a later failure, and damaged files.

use std::collections::BTreeSet;

use serde_json::{Value, json};
use volterine_core::application::Application;
use volterine_core::design::{Analysis, Design};
use volterine_core::generator::Generator;
use volterine_core::model_readings::ModelReadings;
use volterine_core::netlist::Netlist;
use volterine_core::results::ResultFolder;

use crate::proof::Solved;
use crate::support::{Bench, Drawing};

/// The thermal voltage at 27 °C.
const THERMAL: f64 = 0.025_864_9;

/// An operating point that was run, as the page asks about it.
struct Operating {
    application: Application,
    folder: tempfile::TempDir,
    directory: String,
    summary: Value,
    parts: Value,
    design: Design,
}

impl Operating {
    /// Whether a current flows into every terminal of a part.
    fn all_carry_current(part: &str, model: &str) -> bool {
        let catalog = Bench::catalog();
        let design = Drawing::new().part_of("X", part, model, [0, 0]).design;
        let netlist = Netlist::of(&design, catalog);
        let mut terminals = netlist.terminal_nets.keys();
        terminals.all(|terminal| netlist.carries_current(terminal, catalog))
    }

    /// Runs the operating point of `design`.
    fn of(design: &Design) -> Operating {
        let application = Bench::application();
        let folder = tempfile::tempdir().expect("a folder");
        let mut design = design.clone();
        design.run.analysis = Analysis::Op;
        let directory = Bench::project(&application, folder.path(), "p", &design);
        let design = serde_json::from_value(Bench::design(&application, &directory)).expect("a design");
        let mut operating = Operating {
            application,
            folder,
            directory,
            summary: Value::Null,
            parts: Value::Null,
            design,
        };
        operating.run();
        operating
    }

    /// Runs the saved design again and reads what it gave.
    fn run(&mut self) {
        let result = Bench::result(&self.application, &self.directory);
        self.summary = result["summary"].clone();
        self.parts = Bench::call(
            &self.application,
            "operating_point",
            json!({ "directory": self.directory, "run": self.summary["run"] }),
        );
    }

    /// The identity of the part `name`.
    fn id(&self, name: &str) -> String {
        self.design.component(name).expect("the part").identity().to_string()
    }

    /// The voltage of the net that holds the terminal `terminal`, ground being 0.
    fn volts(&self, terminal: &str) -> f64 {
        let lasting = self.design.lasting_terminal(terminal);
        let holds = |list: &Value| {
            list.as_array()
                .is_some_and(|list| list.iter().any(|each| *each == lasting.as_str()))
        };
        if holds(&self.parts["grounded"]) {
            return 0.0;
        }
        let readings = self.summary["readings"].as_array().expect("readings");
        let found = readings
            .iter()
            .find(|reading| reading["signal"]["kind"] == "net" && holds(&reading["signal"]["terminals"]));
        let value = found.unwrap_or_else(|| panic!("no net of {terminal}"))["value"].as_f64();
        value.expect("a number")
    }

    /// What enters the first terminal of the part `name`.
    fn current(&self, name: &str) -> f64 {
        let id = self.id(name);
        let parts = self.parts["parts"].as_array().expect("parts");
        let found = parts.iter().find(|part| part["id"] == id.as_str()).expect("the part");
        found["current"].as_f64().expect("a current")
    }

    /// What the panel is told of the part `name`, once the values of its model are read.
    fn device(&self, name: &str) -> Value {
        Solved::read(&self.application, &self.asked(name))
    }

    /// The arguments that ask for the part `name`.
    fn asked(&self, name: &str) -> Value {
        json!({ "directory": self.directory, "run": self.summary["run"], "part": self.id(name) })
    }

    /// The value shown under the name `value` of the part `name`: a current, a voltage or one of its model's.
    fn main(&self, name: &str, value: &str) -> f64 {
        let device = self.device(name);
        let lines = ["terminals", "main"]
            .into_iter()
            .filter_map(|list| device[list].as_array());
        let found = lines.flatten().find(|each| each["name"] == value);
        found.unwrap_or_else(|| panic!("no {value} of {name}: {device}"))["value"]
            .as_f64()
            .expect("a number")
    }

    /// The region said of the part `name`.
    fn region(&self, name: &str) -> String {
        let device = self.device(name);
        device["region"]["say"].as_str().unwrap_or("none").to_string()
    }
}

/// A number beside the one expected of it.
struct Near;

impl Near {
    /// Holds `value` to `expected` within a share `tolerance` of it, and within `1e-12` of nought.
    #[track_caller]
    fn holds(value: f64, expected: f64, tolerance: f64) {
        let allowed = expected.abs().mul_add(tolerance, 1e-12);
        assert!((value - expected).abs() <= allowed, "{value} is not {expected}");
    }
}

/// The circuits of these tests.
struct Circuit;

impl Circuit {
    /// A common-emitter stage of ten parts, its P-type mirror when `sign` is -1.
    fn stage(part: &str, sign: f64) -> Design {
        let supply = format!("{}", 12.0 * sign);
        Drawing::new()
            .part("V1", "voltage-dc", [0, 0])
            .set("V1", "dc", &supply)
            .part("R1", "resistor", [10, 0])
            .set("R1", "r", "47k")
            .part("R2", "resistor", [20, 0])
            .set("R2", "r", "10k")
            .part("R3", "resistor", [30, 0])
            .set("R3", "r", "2.2k")
            .part("R4", "resistor", [40, 0])
            .set("R4", "r", "470")
            .part("Q1", part, [50, 0])
            .set("Q1", "is", "1e-15")
            .set("Q1", "bf", "200")
            .set("Q1", "vaf", "100")
            .part("C1", "capacitor", [60, 0])
            .part("C2", "capacitor", [70, 0])
            .part("R5", "resistor", [80, 0])
            .set("R5", "r", "100k")
            .part("V2", "voltage-dc", [90, 0])
            .set("V2", "dc", "0")
            .net("vcc", &["V1.p", "R1.p", "R3.p"])
            .net("base", &["R1.n", "R2.p", "Q1.b", "C1.n"])
            .net("collector", &["R3.n", "Q1.c", "C2.p"])
            .net("emitter", &["R4.p", "Q1.e"])
            .net("vin", &["C1.p", "V2.p"])
            .net("vout", &["C2.n", "R5.p"])
            .net("gnd", &["V1.n", "R2.n", "R4.n", "R5.n", "V2.n"])
            .design
    }
}

/// The bias of the stage worked by hand: the base-emitter voltage at which the currents of the divider, of the
/// transistor's level 1 model (`is`, `bf`, `vaf`) and of the emitter resistor agree.
struct Bias {
    vbe: f64,
    ib: f64,
    ic: f64,
    base: f64,
    collector: f64,
    emitter: f64,
}

impl Bias {
    fn of_the_stage() -> Bias {
        let thevenin = 12.0 * 10.0 / 57.0;
        let resistance = 47_000.0 * 10_000.0 / 57_000.0;
        let at = |vbe: f64| {
            let diode = 1e-15 * ((vbe / THERMAL).exp() - 1.0);
            let ib = diode / 200.0;
            let base = thevenin - resistance * ib;
            let emitter = base - vbe;
            // ic = diode (1 - vbc / vaf), vbc = base - (12 - 2200 ic): solved for ic.
            let ic = diode * (1.0 - (base - 12.0) / 100.0) / (1.0 + diode * 2200.0 / 100.0);
            (ib, ic, base, emitter)
        };
        let (mut low, mut high) = (0.3, 0.9);
        for _ in 0..200 {
            let middle = f64::midpoint(low, high);
            let (ib, ic, _, emitter) = at(middle);
            if emitter / 470.0 > ib + ic {
                low = middle;
            } else {
                high = middle;
            }
        }
        let (ib, ic, base, emitter) = at(low);
        Bias {
            vbe: low,
            ib,
            ic,
            base,
            collector: 12.0 - 2200.0 * ic,
            emitter,
        }
    }
}

#[test]
fn the_values_of_a_latch_are_read_from_the_state_it_was_started_in() {
    // Two inverters in a loop beside a stage: the run finds a start, and the values asked for later begin from it.
    let drawing = Drawing::new()
        .part("A", "inverter", [0, 0])
        .part("B", "inverter", [20, 0])
        .part("X1", "logic-output", [40, 0])
        .part("R1", "resistor", [60, 0])
        .set("A", "delay", "10n")
        .set("B", "delay", "10n")
        .set("R1", "r", "450")
        .net("la", &["A.y", "B.a", "X1.d"])
        .net("lb", &["B.y", "A.a"])
        .net("held", &["X1.y", "R1.p"])
        .net("gnd", &["R1.n"]);
    let operating = Operating::of(&drawing.design);
    let level = operating.volts("R1.p");
    assert!(level.abs() < 1e-9 || (level - 4.5).abs() < 1e-9, "{level}");
    Near::holds(operating.current("R1"), level / 450.0, 1e-9);
    operating.device("R1");
}

#[test]
fn a_stage_of_ten_parts_reads_as_worked_by_hand() {
    let bias = Bias::of_the_stage();
    for (part, sign) in [("npn", 1.0), ("pnp", -1.0)] {
        let operating = Operating::of(&Circuit::stage(part, sign));
        for (terminal, expected) in [
            ("V1.p", 12.0),
            ("Q1.b", bias.base),
            ("Q1.c", bias.collector),
            ("Q1.e", bias.emitter),
            ("C1.p", 0.0),
            ("R5.p", 0.0),
            ("R5.n", 0.0),
        ] {
            Near::holds(operating.volts(terminal), sign * expected, 1e-4);
        }
        let divider = (12.0 - bias.base) / 47_000.0;
        let lower = bias.base / 10_000.0;
        let load = (12.0 - bias.collector) / 2200.0;
        for (name, expected) in [
            ("R1", divider),
            ("R2", lower),
            ("R3", load),
            ("R4", bias.emitter / 470.0),
            ("V1", -(divider + load)),
            ("R5", 0.0),
            ("C1", 0.0),
            ("C2", 0.0),
            ("V2", 0.0),
        ] {
            Near::holds(operating.current(name), sign * expected, 1e-4);
        }
        Near::holds(operating.main("Q1", "IC"), sign * bias.ic, 1e-4);
        Near::holds(operating.main("Q1", "IB"), sign * bias.ib, 1e-4);
        Near::holds(operating.main("Q1", "IE"), -sign * (bias.ic + bias.ib), 1e-4);
        Near::holds(operating.main("Q1", "VBE"), sign * bias.vbe, 1e-4);
        Near::holds(
            operating.main("Q1", "VCE"),
            sign * (bias.collector - bias.emitter),
            1e-4,
        );
        Near::holds(operating.main("Q1", "gm"), bias.ic / THERMAL, 1e-3);
        Near::holds(
            operating.main("Q1", "go"),
            bias.ic / (100.0 - (bias.base - bias.collector)),
            1e-3,
        );
        let device = operating.device("Q1");
        assert_eq!(device["region"]["say"], "active");
        assert!(device["all"].as_array().is_some_and(|all| all.len() > 50));
        assert_eq!(operating.device("R1")["main"][0]["name"], "power");
        Near::holds(operating.main("R1", "power"), divider * divider * 47_000.0, 1e-4);
    }
}

impl Circuit {
    /// A MOSFET of level 1 (`vto` 1 V, `kp` 100 µA/V², W/L 10, λ 0.02) with its drain through 1 kΩ to `supply`, P when `sign`
    /// is -1.
    fn mosfet(sign: f64, gate: f64, supply: f64) -> Design {
        let part = if sign > 0.0 { "nmos" } else { "pmos" };
        Drawing::new()
            .part("V1", "voltage-dc", [0, 0])
            .set("V1", "dc", &format!("{}", sign * supply))
            .part("V2", "voltage-dc", [10, 0])
            .set("V2", "dc", &format!("{}", sign * gate))
            .part("R1", "resistor", [20, 0])
            .part("M1", part, [30, 0])
            .set("M1", "vto", &format!("{sign}"))
            .set("M1", "kp", "100u")
            .set("M1", "w", "10u")
            .set("M1", "l", "1u")
            .set("M1", "lambda", "0.02")
            .net("vdd", &["V1.p", "R1.p"])
            .net("g", &["V2.p", "M1.g"])
            .net("d", &["R1.n", "M1.d"])
            .net("gnd", &["V1.n", "V2.n", "M1.s"])
            .design
    }
}

#[test]
fn a_mosfet_of_each_type_has_its_physical_signs_and_its_region() {
    // kp W / L = 1 mA/V².
    for sign in [1.0, -1.0] {
        for (gate, supply, region) in [(0.5, 5.0, "cut off"), (2.0, 5.0, "saturation"), (5.0, 2.0, "linear")] {
            let operating = Operating::of(&Circuit::mosfet(sign, gate, supply));
            let drain = operating.volts("M1.d");
            let current = operating.current("R1");
            // The drain current enters the device where the resistor's leaves it.
            Near::holds(operating.main("M1", "ID"), current, 1e-6);
            Near::holds(operating.main("M1", "VDS"), drain, 1e-6);
            Near::holds(operating.main("M1", "VGS"), sign * gate, 1e-6);
            Near::holds(operating.main("M1", "von"), sign, 1e-6);
            let magnitude = drain.abs();
            let modulation = 1.0 + 0.02 * magnitude;
            let law = match region {
                "cut off" => 0.0,
                "saturation" => 0.5e-3 * (gate - 1.0) * (gate - 1.0) * modulation,
                _ => 1e-3 * ((gate - 1.0) - magnitude / 2.0) * magnitude * modulation,
            };
            assert!((current.abs() - law).abs() < 1e-8, "{region}: {current} is not {law}");
            assert_eq!(operating.region("M1"), region, "sign {sign}");
        }
    }
}

#[test]
fn a_jfet_has_its_region() {
    for (gate, supply, region) in [("-3", "5", "cut off"), ("0", "5", "saturation"), ("0", "0.5", "linear")] {
        let design = Drawing::new()
            .part("V1", "voltage-dc", [0, 0])
            .set("V1", "dc", supply)
            .part("V2", "voltage-dc", [10, 0])
            .set("V2", "dc", gate)
            .part("R1", "resistor", [20, 0])
            .set("R1", "r", "100")
            .part("J1", "njfet", [30, 0])
            .net("vdd", &["V1.p", "R1.p"])
            .net("g", &["V2.p", "J1.g"])
            .net("d", &["R1.n", "J1.d"])
            .net("gnd", &["V1.n", "V2.n", "J1.s"])
            .design;
        let operating = Operating::of(&design);
        assert_eq!(operating.region("J1"), region);
        Near::holds(operating.main("J1", "VDS"), operating.volts("J1.d"), 1e-6);
        Near::holds(operating.main("J1", "ID"), operating.current("R1"), 1e-6);
    }
}

#[test]
fn every_light_part_of_two_terminals_gives_its_current() {
    let two = [
        ("R1", "resistor", "Resistor"),
        ("R2", "resistor", "SemiconductorResistor"),
        ("C1", "capacitor", "Capacitor"),
        ("C2", "capacitor", "SemiconductorCapacitor"),
        ("L1", "inductor", "Inductor"),
        ("L2", "inductor", "GeometricInductor"),
        ("D1", "diode", "Diode"),
        ("D2", "diode", "GeometricDiode"),
        ("I1", "current-dc", "CurrentSource"),
    ];
    // Each part from its own 1 kΩ, all fed by one source of 1 V.
    let mut drawing = Drawing::new().part("V1", "voltage-dc", [0, 0]).set("V1", "dc", "1");
    let mut ground = vec!["V1.n".to_string()];
    let mut supply = vec!["V1.p".to_string()];
    for (place, (name, part, model)) in (1..).zip(two) {
        let feed = format!("F{place}");
        let [first, second] = &Bench::catalog().part(part).expect("the part").ports[..] else {
            panic!("{part} has two ports");
        };
        drawing = drawing
            .part(&feed, "resistor", [20 * place, 10])
            .part_of(name, part, model, [20 * place, 0]);
        supply.push(format!("{feed}.p"));
        drawing = drawing.net(
            &format!("n{place}"),
            &[&format!("{feed}.n"), &format!("{name}.{first}")],
        );
        ground.push(format!("{name}.{second}"));
    }
    let supply: Vec<&str> = supply.iter().map(String::as_str).collect();
    let ground: Vec<&str> = ground.iter().map(String::as_str).collect();
    let operating = Operating::of(&drawing.net("vcc", &supply).net("gnd", &ground).design);
    for (place, (name, ..)) in (1..).zip(two) {
        Near::holds(operating.current(name), operating.current(&format!("F{place}")), 1e-9);
    }
    Near::holds(operating.current("L1"), 1e-3, 1e-6);
    assert!(operating.current("C1").abs() < 1e-12);
}

#[test]
fn every_name_the_entries_read_is_one_the_model_reports() {
    let catalog = Bench::catalog();
    let mut drawing = Drawing::new();
    let mut models = BTreeSet::new();
    let mut ground = Vec::new();
    let mut first = Vec::new();
    let readings = ModelReadings::written().expect("the entries");
    for part in &catalog.palette.parts {
        // A model with no entry reads no name, and a part with a logic terminal has no operating-point entry.
        for model in part.models.iter().filter(|model| readings.entry(model).is_some()) {
            if !Operating::all_carry_current(&part.id, model) || !models.insert(model.clone()) {
                continue;
            }
            let name = format!("X{}", models.len());
            drawing = drawing.part_of(
                &name,
                &part.id,
                model,
                [20 * i32::try_from(models.len()).expect("few"), 0],
            );
            for (place, port) in part.ports.iter().enumerate() {
                let terminal = format!("{name}.{port}");
                if place == 0 {
                    first.push(terminal)
                } else {
                    ground.push(terminal)
                }
            }
        }
    }
    let first: Vec<&str> = first.iter().map(String::as_str).collect();
    let ground: Vec<&str> = ground.iter().map(String::as_str).collect();
    let design = drawing.net("n", &first).net("gnd", &ground).design;
    let source = Generator::new(catalog).generate(&design, "p");
    assert!(source.issues.is_empty(), "{:?}", source.issues);
    let folder = tempfile::tempdir().expect("a folder");
    let application = Bench::application();
    let directory = Bench::project(&application, folder.path(), "p", &design);
    let order = volterine_core::piperine::RunOrder {
        analysis: "op".to_string(),
        ..Default::default()
    };
    let variables =
        volterine_core::piperine::Piperine::model_variables(std::path::Path::new(&directory), &order).expect("listed");
    let mut read = BTreeSet::new();
    let mut missing = BTreeSet::new();
    for component in &design.components {
        let reported: BTreeSet<&str> = variables
            .iter()
            .filter(|variable| variable.instance == component.name)
            .map(|variable| {
                let name = variable.name.as_str();
                let bare = name.strip_prefix("device.").or_else(|| name.strip_prefix("analog."));
                bare.unwrap_or(name)
            })
            .collect();
        for name in readings.names(&component.model) {
            if !reported.contains(name.as_str()) {
                missing.insert(format!("{} has no `{name}`", component.model));
            }
            read.insert(component.model.clone());
        }
    }
    assert!(missing.is_empty(), "{missing:#?}");
    for entry in &readings.entries {
        for module in &entry.modules {
            assert!(read.contains(module), "`{module}` is no model of the palette");
        }
    }
}

#[test]
fn a_later_failure_marks_the_operating_point_and_a_good_run_takes_the_mark_away() {
    let good = Circuit::mosfet(1.0, 2.0, 5.0);
    let mut operating = Operating::of(&good);
    assert_eq!(operating.summary["superseded"], false);
    let mut shorted = good.clone();
    // Two sources of different voltages across one net: no solution.
    let loose = Drawing {
        design: shorted.clone(),
    }
    .part("V3", "voltage-dc", [60, 0])
    .net("vdd", &["V3.p"])
    .net("gnd", &["V3.n"]);
    shorted = loose.design;
    let application = &operating.application;
    let directory = operating.directory.clone();
    Bench::call(
        application,
        "save_project",
        json!({ "directory": directory, "design": shorted }),
    );
    let start = Bench::call(application, "start_run", json!({ "directory": directory }));
    assert_eq!(Bench::finish(application, &start)["state"], "failed");
    let after = Bench::summary(application, &directory, "op");
    assert_eq!(
        (after["superseded"].clone(), after["stale"].clone()),
        (json!(true), json!(true))
    );
    assert_eq!(after["run"], operating.summary["run"], "the earlier result stays");
    Bench::call(
        application,
        "save_project",
        json!({ "directory": directory, "design": good }),
    );
    // A check of a good drawing says nothing of the operating point that failed.
    let check = Bench::call(application, "start_check", json!({ "directory": directory }));
    Bench::finish(application, &check);
    assert_eq!(Bench::summary(application, &directory, "op")["superseded"], true);
    operating.run();
    assert_eq!(operating.summary["superseded"], false);
}

#[test]
fn a_drawing_refused_before_the_run_marks_the_operating_point_too() {
    let good = Circuit::mosfet(1.0, 2.0, 5.0);
    let operating = Operating::of(&good);
    let mut floating = good.clone();
    floating.components.retain(|component| component.name != "R1");
    let application = &operating.application;
    let directory = &operating.directory;
    Bench::call(
        application,
        "save_project",
        json!({ "directory": directory, "design": floating }),
    );
    let start = Bench::call(application, "start_run", json!({ "directory": directory }));
    assert_eq!(Bench::finish(application, &start)["state"], "failed");
    assert_eq!(Bench::summary(application, directory, "op")["superseded"], true);
}

#[test]
fn a_renamed_part_keeps_its_values_and_a_damaged_file_is_named() {
    let operating = Operating::of(&Circuit::mosfet(1.0, 2.0, 5.0));
    let id = operating.id("M1");
    let mut renamed = operating.design.clone();
    for component in &mut renamed.components {
        if component.name == "M1" {
            component.name = "Mout".to_string();
        }
    }
    assert_eq!(renamed.component("Mout").expect("renamed").identity(), id);
    let file = ResultFolder::of(std::path::Path::new(&operating.directory), "op").join("operating.json");
    let arguments = json!({ "directory": operating.directory, "run": operating.summary["run"] });
    std::fs::write(&file, "{").expect("written");
    let refused = operating.application.call("operating_point", arguments.clone());
    let message = refused.expect_err("damaged").message;
    assert!(
        message.contains("operating.json") && message.contains("damaged"),
        "{message}"
    );
    assert!(
        !message.contains(&operating.folder.path().display().to_string()),
        "{message}"
    );
    std::fs::remove_file(&file).expect("removed");
    let refused = operating.application.call("operating_point", arguments);
    assert!(refused.expect_err("missing").message.contains("operating.json"));
}
