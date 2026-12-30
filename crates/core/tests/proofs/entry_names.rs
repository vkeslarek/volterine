//! Every name the entries of the readings read is one its model reports, over every model of the palette.

use std::collections::BTreeSet;

use volterine_core::generator::Generator;
use volterine_core::model_readings::ModelReadings;
use volterine_core::netlist::Netlist;

use crate::support::{Bench, Drawing};

/// The sheets of this proof.
struct Entries;

impl Entries {
    /// The ports of a part that take or give a signal, with no current.
    fn signals(part: &str, model: &str) -> BTreeSet<String> {
        let catalog = Bench::catalog();
        let design = Drawing::new().part_of("X", part, model, [0, 0]).design;
        let netlist = Netlist::of(&design, catalog);
        let terminals = netlist.terminal_nets.keys();
        terminals
            .filter(|terminal| !netlist.carries_current(terminal, catalog))
            .filter_map(|terminal| terminal.strip_prefix("X."))
            .map(str::to_string)
            .collect()
    }
}

#[test]
fn quick_every_name_the_entries_read_is_one_the_model_reports() {
    let catalog = Bench::catalog();
    // The signals the parts take are a constant's.
    let mut drawing = Drawing::new().part_of("K", "signal-constant", "Constant", [0, 0]);
    let mut taken = vec!["K.y".to_string()];
    let mut models = BTreeSet::new();
    let mut ground = Vec::new();
    let mut first = Vec::new();
    let readings = ModelReadings::written().expect("the entries");
    for part in &catalog.palette.parts {
        // A model with no entry reads no name.
        for model in part.models.iter().filter(|model| readings.entry(model).is_some()) {
            if !models.insert(model.clone()) {
                continue;
            }
            let signals = Entries::signals(&part.id, model);
            let name = format!("X{}", models.len());
            drawing = drawing.part_of(
                &name,
                &part.id,
                model,
                [20 * i32::try_from(models.len()).expect("few"), 0],
            );
            for (place, port) in part.ports.iter().enumerate() {
                let terminal = format!("{name}.{port}");
                if part.outputs.contains(port) {
                    continue;
                } else if signals.contains(port) {
                    taken.push(terminal)
                } else if place == 0 {
                    first.push(terminal)
                } else {
                    ground.push(terminal)
                }
            }
        }
    }
    let first: Vec<&str> = first.iter().map(String::as_str).collect();
    let ground: Vec<&str> = ground.iter().map(String::as_str).collect();
    let taken: Vec<&str> = taken.iter().map(String::as_str).collect();
    let design = drawing
        .net("n", &first)
        .net("gnd", &ground)
        .net("constant", &taken)
        .design;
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
