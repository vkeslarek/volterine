//! The titles of params: what `catalog/titles/` names exists, and every param shown first reads as words with its unit.

use volterine_core::catalog_files::CatalogFiles;
use volterine_core::param_title::{ParamTitle, ParamTitles};

use crate::support::Bench;

#[test]
fn the_titles_name_what_piperine_has() {
    let catalog = Bench::catalog();
    for group in CatalogFiles::embedded().titles().expect("the titles are read").groups {
        for module in &group.modules {
            assert!(catalog.module(module).is_some(), "Piperine has no `{module}`");
        }
        for name in group.params.keys() {
            let every: Vec<&String> = catalog.modules.keys().collect();
            let modules = if group.modules.is_empty() {
                every
            } else {
                group.modules.iter().collect()
            };
            let known = modules
                .iter()
                .any(|module| catalog.module(module).is_some_and(|found| found.param(name).is_some()));
            assert!(known, "no module of {:?} has a param `{name}`", group.modules);
        }
    }
}

#[test]
fn every_param_shown_first_has_a_title() {
    let catalog = Bench::catalog();
    let mut plain = Vec::new();
    for part in &catalog.palette.parts {
        for model in &part.models {
            let module = catalog.module(model).expect("the model exists");
            let first = module.params.iter().filter(|param| {
                part.common.contains(&param.name) || param.required || part.sets.contains_key(&param.name)
            });
            for param in first.filter(|param| param.title == param.name) {
                plain.push(format!("{model}.{}", param.name));
            }
        }
    }
    for model in &catalog.palette.waveforms.models {
        let module = catalog.module(model).expect("the waveform exists");
        let unnamed = module.params.iter().filter(|param| param.title == param.name);
        plain.extend(unnamed.map(|param| format!("{model}.{}", param.name)));
    }
    plain.sort();
    plain.dedup();
    assert_eq!(
        plain,
        Vec::<String>::new(),
        "these params show their simulator name as title"
    );
}

#[test]
fn titles_carry_units_from_the_data_or_the_doc() {
    let catalog = Bench::catalog();
    let read = |module: &str, name: &str| {
        let param = catalog
            .module(module)
            .and_then(|found| found.param(name))
            .expect("the param exists");
        (param.title.clone(), param.unit.clone())
    };
    let expected = |title: &str, unit: &str| (title.to_string(), unit.to_string());
    assert_eq!(read("Resistor", "r"), expected("Resistance", "Ω"));
    assert_eq!(read("VoltageSource", "dc"), expected("DC voltage", "V"));
    assert_eq!(read("VoltageSource", "acmag"), expected("AC magnitude", "V"));
    assert_eq!(read("CurrentSource", "dc"), expected("DC current", "A"));
    assert_eq!(read("Bsim4", "w"), expected("Channel width", "m"));
    assert_eq!(read("Mos1", "vto"), expected("Threshold voltage", "V"));
    assert_eq!(read("Bjt", "bf"), expected("Forward current gain (beta)", ""));
}

#[test]
fn a_param_with_nothing_written_takes_the_first_phrase_of_its_doc() {
    let titles = ParamTitles { groups: Vec::new() };
    let title = |doc: &str| titles.title("Any", "xq", doc);
    let expected = |title: &str, unit: &str| ParamTitle {
        title: title.to_string(),
        unit: unit.to_string(),
    };
    assert_eq!(title("(Emitter) Area factor."), expected("Area factor", ""));
    assert_eq!(
        title("drain resistance per square [ohm]; left out, 0."),
        expected("Drain resistance per square", "Ω")
    );
    assert_eq!(title(""), expected("xq", ""));
}

#[test]
fn every_caption_names_params_its_models_have() {
    let catalog = Bench::catalog();
    let params = |phrase: &str| -> Vec<String> {
        phrase
            .split('{')
            .skip(1)
            .filter_map(|rest| rest.split_once(':'))
            .map(|(name, _)| name.trim_end_matches('?').to_string())
            .collect()
    };
    let parts = catalog
        .palette
        .parts
        .iter()
        .map(|part| (Some(part), &part.models[0], &part.caption));
    let waveforms = catalog.palette.waveforms.captions.iter();
    for (part, model, caption) in parts.chain(waveforms.map(|(model, caption)| (None, model, caption))) {
        let module = catalog.module(model).expect("a module");
        for name in caption.iter().flat_map(|phrase| params(phrase)) {
            // A part's caption may name what shapes it, such as the bits of its bus.
            let shapes = part.is_some_and(|part| part.shapes(&name));
            assert!(shapes || module.param(&name).is_some(), "{model} has no {name}");
        }
    }
}
