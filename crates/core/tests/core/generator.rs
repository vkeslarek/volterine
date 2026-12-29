//! The catalog and the generated source: the three designs, every part, and every fault on its element.

use crate::support::{Bench, Drawing};
use volterine_core::catalog::Catalog;
use volterine_core::design_file::DesignFile;
use volterine_core::generator::{GeneratedSource, Generator};
use volterine_core::netlist::Netlist;
use volterine_core::piperine::{ParamKind, Piperine};

/// A source written to a project and checked by Piperine.
struct Checked;

impl Checked {
    /// The faults Piperine finds in `source`.
    fn faults(source: &GeneratedSource, package: &str) -> Vec<String> {
        let folder = tempfile::tempdir().expect("a folder");
        std::fs::create_dir(folder.path().join("src")).expect("a folder");
        let manifest = format!(
            "[package]\nname = \"{package}\"\nversion = \"0.1.0\"\n\n[run.main]\ntop = \"Top\"\nanalysis = \"op\"\n"
        );
        std::fs::write(folder.path().join("Piperine.toml"), manifest).expect("written");
        std::fs::write(folder.path().join("src/lib.msl"), &source.text).expect("written");
        for file in &source.carried {
            let path = folder.path().join(format!("src/{}.msl", file.name));
            std::fs::write(path, &file.text).expect("written");
        }
        let found = Piperine::check(folder.path()).err().unwrap_or_default();
        found
            .into_iter()
            .map(|fault| {
                let element = fault.line.and_then(|line| source.line_elements.get(line - 1)?.clone());
                format!("{}: {}", element.unwrap_or_default(), fault.message)
            })
            .collect()
    }
}

#[test]
fn the_palette_names_what_piperine_has() {
    let catalog: &Catalog = Bench::catalog();
    for name in catalog.palette.namespaces.keys().chain(catalog.palette.carried.keys()) {
        assert!(catalog.module(name).is_some(), "Piperine has no `{name}`");
    }
    for part in &catalog.palette.parts {
        let symbol = catalog.symbols.get(&part.symbol).expect("the symbol exists");
        assert_eq!(symbol.pins.len(), part.ports.len(), "{}", part.id);
        for model in &part.models {
            let module = catalog.module(model).expect("the model exists");
            for port in &module.ports {
                assert!(
                    part.ports.contains(&port.name)
                        || part.ties.contains_key(&port.name)
                        || part.settled_port.as_ref() == Some(&port.name),
                    "{}: port `{}` of {model} has no pin and no tie",
                    part.id,
                    port.name
                );
            }
            for port in part.ports.iter().chain(part.ties.keys()) {
                assert!(module.port(port).is_some(), "{}: {model} has no port `{port}`", part.id);
            }
            for name in part.sets.keys() {
                assert!(
                    module.param(name).is_some(),
                    "{}: {model} has no param `{name}`",
                    part.id
                );
            }
        }
        let known = |name: &String| {
            part.models
                .iter()
                .any(|model| catalog.module(model).is_some_and(|module| module.param(name).is_some()))
        };
        let counted = part.repeats.as_ref().map(|repeats| &repeats.param);
        for name in part.starts.keys().chain(&part.common) {
            assert!(
                known(name) || counted == Some(name) || part.shapes(name),
                "{}: no model has a param `{name}`",
                part.id
            );
        }
    }
    for (name, params) in &catalog.palette.waveforms.starts {
        let module = catalog.module(name).expect("the waveform exists");
        for param in params.keys() {
            assert!(module.param(param).is_some(), "{name} has no param `{param}`");
        }
    }
    for supply in &catalog.palette.supplies {
        assert!(catalog.symbols.contains_key(&supply.symbol));
    }
    let silent: Vec<String> = catalog
        .modules
        .values()
        .flat_map(|module| module.params.iter().map(move |param| (module, param)))
        .filter(|(_, param)| param.description.is_empty())
        .map(|(module, param)| format!("{}.{}", module.name, param.name))
        .collect();
    assert_eq!(silent, Vec::<String>::new(), "every param has a description");
    let waveform = catalog
        .module("VoltageSource")
        .and_then(|module| module.param("waveform"));
    assert_eq!(waveform.map(|param| param.kind), Some(ParamKind::Waveform));
}

#[test]
fn the_designs_give_their_sources() {
    for name in ["low_pass", "amplifier", "inverter", "logic", "mixed"] {
        let design = DesignFile::read(&Bench::fixture(&format!("{name}.json"))).expect("a design");
        let source = Generator::new(Bench::catalog()).generate(&design, name);
        assert_eq!(source.issues, [], "{name}");
        assert_eq!(source.text, Bench::fixture(&format!("{name}.msl")), "{name}");
        assert_eq!(Checked::faults(&source, name), Vec::<String>::new(), "{name}");
    }
}

#[test]
fn every_part_with_each_model_passes_the_check() {
    let catalog = Bench::catalog();
    // One constant of each width drives every input that carries no current; every output keeps a net of its own.
    let mut drawing = Drawing::new()
        .part("H1", "logic-constant", [0, -40])
        .net("level", &["H1.q"]);
    let mut number = 0;
    let mut widths = std::collections::BTreeSet::new();
    for part in &catalog.palette.parts {
        for model in &part.models {
            number += 1;
            let name = format!("X{number}");
            drawing = drawing.part_of(&name, &part.id, model, [number * 20, 0]);
            let placed = drawing.design.component(&name).expect("placed");
            for terminal in Netlist::terminals(placed, catalog) {
                let own = format!("{name}_{}", terminal.port.replace(['[', ']'], ""));
                let net = match terminal.wire_type.as_str() {
                    "electrical" => "gnd",
                    _ if terminal.drives => own.as_str(),
                    _ if terminal.width == 1 => "level",
                    _ => {
                        widths.insert(terminal.width);
                        &format!("level{}", terminal.width)
                    }
                };
                drawing = drawing.net(net, &[&terminal.id]);
            }
        }
    }
    for width in widths {
        let name = format!("H{width}");
        drawing = drawing
            .part(&name, "bus-constant", [width as i32 * 20, -80])
            .set(&name, "bits", &width.to_string())
            .net(&format!("level{width}"), &[&format!("{name}.q")]);
    }
    for (place, waveform) in catalog.palette.waveforms.models.iter().enumerate() {
        let name = format!("W{place}");
        drawing = drawing
            .part(&name, "voltage-dc", [place as i32 * 20, 40])
            .net("gnd", &[&format!("{name}.p"), &format!("{name}.n")]);
        let params = catalog.palette.waveforms.starts[waveform].clone();
        let source = drawing.design.components.last_mut().expect("a source");
        source.waveform = Some(volterine_core::design::Waveform {
            model: waveform.clone(),
            params,
        });
    }
    let source = Generator::new(catalog).generate(&drawing.design, "all");
    assert_eq!(source.issues, []);
    assert_eq!(Checked::faults(&source, "all"), Vec::<String>::new());
}

#[test]
fn each_fault_is_on_its_element() {
    let generator = Generator::new(Bench::catalog());
    let base = || {
        Drawing::new()
            .part("R1", "resistor", [0, 0])
            .part("R2", "resistor", [20, 0])
            .net("a", &["R1.p", "R2.p"])
            .net("gnd", &["R1.n", "R2.n"])
    };
    let cases: [(Drawing, &str, &str); 7] = [
        (base().set("R1", "r", "1meg"), "R1", "R1: `1meg` is not a value for `r`"),
        (base().set("R1", "q", "3"), "R1", "R1: `Resistor` has no param `q`"),
        (
            base().voltage("on", "R1.p"),
            "on",
            "`on` is not a name MSL accepts: letters, digits and `_`, not a reserved word",
        ),
        (
            base().voltage("x", "R1.p").voltage("x", "R2.p"),
            "x",
            "Two probes are named `x`",
        ),
        (
            base().part("R1", "resistor", [40, 0]).net("gnd", &["R1.p", "R1.n"]),
            "R1",
            "Two parts are named `R1`",
        ),
        (base().current("i", "R9.p"), "i", "Probe `i` reads nothing"),
        (
            base()
                .part("Resistor", "resistor", [40, 0])
                .net("gnd", &["Resistor.p", "Resistor.n"]),
            "Resistor",
            "`Resistor` is not a name MSL accepts: letters, digits and `_`, not a reserved word",
        ),
    ];
    for (drawing, element, message) in cases {
        let source = generator.generate(&drawing.design, "faulty");
        let found: Vec<(Option<&str>, &str)> = source
            .issues
            .iter()
            .map(|issue| (issue.element.as_deref(), issue.message.as_str()))
            .collect();
        assert!(found.contains(&(Some(element), message)), "{found:?}");
        assert!(source.text.contains("// Not generated: "), "{}", source.text);
        assert!(!source.text.contains("module Top"));
    }
    let mut missing = base();
    missing.design.components[0].params.clear();
    let source = generator.generate(&missing.design, "faulty");
    assert_eq!(source.issues[0].message, "R1: `r` is required");
}

#[test]
fn two_points_at_one_time_are_named_with_what_to_change() {
    let cases = [
        ("0 0, 1m 1, 1m 0", "two points are at 1m: give the second a later time"),
        ("0 0, 2m 1, 1m 0", "the point at 1m comes after the one at 2m"),
    ];
    for (points, told) in cases {
        let mut design = Drawing::new()
            .part("V1", "voltage-pulse", [0, 0])
            .part("R1", "resistor", [10, 0])
            .net("a", &["V1.p", "R1.p"])
            .net("gnd", &["V1.n", "R1.n"])
            .design;
        let waveform = design.components[0].waveform.as_mut().expect("a waveform");
        waveform.model = "piecewise_linear".to_string();
        waveform.params = [("points".to_string(), points.to_string())].into_iter().collect();
        let issues = Generator::new(Bench::catalog()).generate(&design, "points").issues;
        let messages: Vec<&str> = issues.iter().map(|issue| issue.message.as_str()).collect();
        assert!(messages.iter().any(|message| message.contains(told)), "{messages:?}");
        assert_eq!(issues[0].element.as_deref(), Some("V1"));
    }
}

#[test]
fn a_name_the_simulator_keeps_is_refused_where_it_would_not_run() {
    let generator = Generator::new(Bench::catalog());
    let faults = |drawing: &Drawing| -> Vec<String> {
        let source = generator.generate(&drawing.design, "kept");
        source.issues.into_iter().map(|issue| issue.message).collect()
    };
    let part = |name: &str| {
        let ids = [format!("{name}.p"), format!("{name}.n")];
        Drawing::new()
            .part(name, "resistor", [0, 0])
            .net("gnd", &[&ids[0], &ids[1]])
    };
    let net = |name: &str| {
        Drawing::new()
            .part("R1", "resistor", [0, 0])
            .part("R2", "resistor", [0, 10])
            .net(name, &["R1.p", "R2.p"])
            .net("gnd", &["R1.n", "R2.n"])
    };
    let kept =
        |name: &str| format!("`{name}` is a name the simulator keeps for itself: choose another, such as `{name}1`");
    assert_eq!(
        faults(&part("H")),
        Vec::<String>::new(),
        "a constant of a type is no name of its own"
    );
    for name in [
        "PI",
        "BOLTZMANN_CONSTANT",
        "inf",
        "None",
        "Current",
        "bool",
        "UInt",
        "Power",
        "Electrical",
        "Bit",
        "v",
        "i",
        "emit",
        "settle",
    ] {
        assert_eq!(faults(&part(name)), [kept(name)], "a part");
    }
    for name in ["Electrical", "Bit", "v", "i", "emit", "settle"] {
        assert_eq!(
            faults(&net(name)),
            [kept(name), kept(name)],
            "a net, at each of its labels"
        );
    }
    // A net may take the name of a constant or of a unit: the source never reads them.
    for name in ["PI", "Power", "Current", "analysis"] {
        assert_eq!(faults(&net(name)), Vec::<String>::new(), "a net {name}");
    }
}

#[test]
fn a_word_of_the_language_names_nothing_drawn() {
    let kept = &Bench::catalog().kept_names;
    for name in ["_", "if", "let", "out", "Top", "gnd", "Resistor", "Analysis"] {
        assert!(kept.words.contains(name), "{name} is refused as it is typed");
    }
    for name in ["Clock", "AndGate", "R1", "v"] {
        assert!(!kept.words.contains(name), "{name}");
    }
}

#[test]
fn only_a_sheet_with_a_closed_loop_of_gates_carries_the_event_of_the_start() {
    let write = |drawing: Drawing| Generator::new(Bench::catalog()).generate(&drawing.design, "gates");
    let gates = || {
        Drawing::new()
            .part("A", "inverter", [0, 0])
            .part("B", "inverter", [20, 0])
            .net("one", &["A.y", "B.a"])
    };
    let chain = write(
        gates()
            .part("H", "logic-constant", [0, 20])
            .net("first", &["H.q", "A.a"])
            .net("last", &["B.y"]),
    );
    assert_eq!(chain.issues, []);
    assert_eq!(
        chain.text,
        "//! Generated by Volterine from `design.json`. A change made here is lost at the next save.

mod logic;

/// The design `gates`.
pub module Top() {
    signal first: Bit;
    signal last: Bit;
    signal one: Bit;
    signal settled: Bit = false;
    let A = crate::logic::Inverter(first, one, settled) { delay: 0.0 };
    let B = crate::logic::Inverter(one, last, settled) { delay: 0.0 };
    let H = crate::logic::LogicConstant(first) { level: crate::logic::LogicLevel::Low };
}

digital for Top {
    on first.changed() { emit(\"level_first\", value: first); }
    on last.changed() { emit(\"level_last\", value: last); }
    on one.changed() { emit(\"level_one\", value: one); }
}
"
    );
    let latch = write(gates().net("two", &["B.y", "A.a"]));
    assert_eq!(latch.issues, []);
    assert_eq!(
        latch.text,
        "//! Generated by Volterine from `design.json`. A change made here is lost at the next save.

mod logic;

/// The design `gates`.
pub module Top() {
    signal one: Bit;
    signal two: Bit;
    signal settled: Bit;
    let A = crate::logic::Inverter(two, one, settled) { delay: 0.0 };
    let B = crate::logic::Inverter(one, two, settled) { delay: 0.0 };
    let settled_start = crate::logic::Settled(settled);
}

digital for Top {
    on one.changed() { emit(\"level_one\", value: one); }
    on two.changed() { emit(\"level_two\", value: two); }
}
"
    );
    assert_eq!(Checked::faults(&chain, "gates"), Vec::<String>::new());
    assert_eq!(Checked::faults(&latch, "gates"), Vec::<String>::new());
}
