//! A source checked by Piperine: the everyday tests check each part with its first model, the target `proofs` each model.

use volterine_core::generator::{GeneratedSource, Generator};
use volterine_core::netlist::Netlist;
use volterine_core::piperine::Piperine;

use crate::support::{Bench, Drawing};

/// A source written to a project and checked by Piperine.
pub struct Checked;

impl Checked {
    /// The faults Piperine finds in `source`.
    pub fn faults(source: &GeneratedSource, package: &str) -> Vec<String> {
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

    /// `drawing` with `terminal` on the net `net`, a resistor taking that net to the ground.
    fn loaded(drawing: Drawing, net: &str, terminal: &str) -> Drawing {
        let load = format!("Z{}", drawing.design.components.len());
        let at = i32::try_from(drawing.design.components.len()).unwrap_or(i32::MAX);
        drawing
            .part(&load, "resistor", [at * 20, 80])
            .net(net, &[terminal, &format!("{load}.p")])
            .net("gnd", &[&format!("{load}.n")])
    }

    /// One sheet with every part of the palette under each of its first `models` models, and every waveform, which
    /// must be written with no issue and pass the check.
    pub fn every_part(models: usize) {
        let catalog = Bench::catalog();
        // One constant of each kind drives every input that carries no current; every output keeps a net of its own.
        let mut drawing = Drawing::new()
            .part("H1", "logic-constant", [0, -40])
            .net("level", &["H1.q"])
            .part("H2", "signal-constant", [0, -60])
            .net("number", &["H2.y"]);
        let mut number = 0;
        let mut widths = std::collections::BTreeSet::new();
        for part in &catalog.palette.parts {
            for model in part.models.iter().take(models) {
                number += 1;
                let name = format!("X{number}");
                drawing = drawing.part_of(&name, &part.id, model, [number * 20, 0]);
                let placed = drawing.design.component(&name).expect("placed");
                for terminal in Netlist::terminals(placed, catalog) {
                    let own = format!("{name}_{}", terminal.port.replace(['[', ']'], ""));
                    // An electrical terminal keeps a net of its own too: a source with both on one net is a loop of
                    // itself, which Piperine refuses.
                    if terminal.wire_type == "electrical" {
                        drawing = Checked::loaded(drawing, &own, &terminal.id);
                        continue;
                    }
                    let net = match terminal.wire_type.as_str() {
                        _ if terminal.drives => own.as_str(),
                        "shared" => "bus",
                        "thermal" => "heat",
                        "digital" if terminal.width == 1 => "level",
                        "digital" => {
                            widths.insert(terminal.width);
                            &format!("level{}", terminal.width)
                        }
                        _ => "number",
                    };
                    drawing = drawing.net(net, &[&terminal.id]);
                }
            }
        }
        // And one of each width of a bus.
        for width in widths {
            let name = format!("H{width}0");
            drawing = drawing
                .part(&name, "bus-constant", [width as i32 * 20, -80])
                .set(&name, "bits", &width.to_string())
                .net(&format!("level{width}"), &[&format!("{name}.q")]);
        }
        for (place, waveform) in catalog.palette.waveforms.models.iter().enumerate() {
            let name = format!("W{place}");
            drawing = drawing
                .part(&name, "voltage-dc", [place as i32 * 20, 40])
                .net("gnd", &[&format!("{name}.n")]);
            let params = catalog.palette.waveforms.starts[waveform].clone();
            let source = drawing.design.components.last_mut().expect("a source");
            source.waveform = Some(volterine_core::design::Waveform {
                model: waveform.clone(),
                params,
            });
            drawing = Checked::loaded(drawing, &format!("{name}_p"), &format!("{name}.p"));
        }
        let source = Generator::new(catalog).generate(&drawing.design, "all");
        assert_eq!(source.issues, []);
        assert_eq!(Checked::faults(&source, "all"), Vec::<String>::new());
    }
}
