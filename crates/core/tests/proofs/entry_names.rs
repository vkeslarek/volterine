//! Every name the entries of the readings read is one its model reports, over every model of the palette.

use std::collections::BTreeSet;

use volterine_core::generator::Generator;
use volterine_core::model_readings::ModelReadings;
use volterine_core::netlist::Netlist;

use crate::support::{Bench, Drawing};

/// The sheets of this proof.
struct Entries;

impl Entries {
    /// Whether a part has a terminal of logic.
    fn has_logic(part: &str, model: &str) -> bool {
        let catalog = Bench::catalog();
        let design = Drawing::new().part_of("X", part, model, [0, 0]).design;
        let placed = design.component("X").expect("placed");
        let mut terminals = Netlist::terminals(placed, catalog).into_iter();
        terminals.any(|terminal| terminal.wire_type == "digital")
    }
}

#[test]
fn quick_every_name_the_entries_read_is_one_the_model_reports() {
    let catalog = Bench::catalog();
    let mut drawing = Drawing::new();
    let mut models = BTreeSet::new();
    let mut ground = Vec::new();
    let mut first = Vec::new();
    let mut own = Vec::new();
    let mut number = vec!["H1.y".to_string()];
    let readings = ModelReadings::written().expect("the entries");
    for part in &catalog.palette.parts {
        // A model with no entry reads no name, and a part with a logic terminal has no operating-point entry.
        for model in part.models.iter().filter(|model| readings.entry(model).is_some()) {
            if Entries::has_logic(&part.id, model) || !models.insert(model.clone()) {
                continue;
            }
            let name = format!("X{}", models.len());
            drawing = drawing.part_of(
                &name,
                &part.id,
                model,
                [20 * i32::try_from(models.len()).expect("few"), 0],
            );
            let placed = drawing.design.component(&name).expect("placed");
            let netlist = Netlist::of(&drawing.design, catalog);
            for (place, terminal) in Netlist::terminals(placed, catalog).into_iter().enumerate() {
                // A terminal that takes no current keeps a net of its own, such as a shaft; an input of a number is
                // driven by the one constant.
                if terminal.wire_type == "signal" && !terminal.drives {
                    number.push(terminal.id)
                } else if !netlist.carries_current(&terminal.id, catalog) {
                    own.push((format!("{name}_{}", terminal.port), terminal.id));
                } else if place == 0 {
                    first.push(terminal.id)
                } else {
                    ground.push(terminal.id)
                }
            }
        }
    }
    let first: Vec<&str> = first.iter().map(String::as_str).collect();
    let ground: Vec<&str> = ground.iter().map(String::as_str).collect();
    let number: Vec<&str> = number.iter().map(String::as_str).collect();
    let drawing = drawing
        .part("H1", "signal-constant", [0, -40])
        .net("number", &number)
        .net("n", &first)
        .net("gnd", &ground);
    let drawing = own
        .iter()
        .fold(drawing, |drawing, (net, terminal)| drawing.net(net, &[terminal]));
    let design = drawing.design;
    let source = Generator::new(catalog).generate(&design, "p");
    assert!(source.issues.is_empty(), "{:?}", source.issues);
    let folder = tempfile::tempdir().expect("a folder");
    let application = Bench::application();
    let directory = Bench::project(application, folder.path(), "p", &design);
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
