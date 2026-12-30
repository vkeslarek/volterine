//! What a small-signal analysis lacks before it runs: no source has a size to move by, so it would show nothing. Said in
//! the dialog, with the sources that could be given one.

use serde::Serialize;

use crate::catalog::Catalog;
use crate::design::{Component, Design};
use crate::netlist::NaturalOrder;
use crate::quantity::Quantity;

/// The param that gives a source its small-signal size.
const SIZE: &str = "acmag";

/// The size offered.
const OFFERED: &str = "1";

/// A source that could be given the size.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct StimulusOffer {
    /// Its name.
    pub component: String,
    /// The param to set.
    pub param: &'static str,
    /// What to set it to.
    pub value: &'static str,
    /// What the button says.
    pub title: String,
}

/// That no source of a drawing has a small-signal size.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Stimulus {
    /// What follows from it.
    pub message: String,
    /// The sources that could be given one, by name.
    pub offers: Vec<StimulusOffer>,
}

impl Stimulus {
    /// What `design` lacks; none when some part has a size.
    pub fn missing(design: &Design, catalog: &Catalog) -> Option<Stimulus> {
        // A size of nought moves nothing; one that is no number is said on its own field.
        let moves = |text: &String| Quantity::read(text).is_none_or(|size| size.value() != 0.0);
        if design
            .components
            .iter()
            .any(|each| each.params.get(SIZE).is_some_and(moves))
        {
            return None;
        }
        let mut sources: Vec<&Component> = design
            .components
            .iter()
            .filter(|each| catalog.part(&each.part).is_some_and(|part| part.has_waveform))
            .collect();
        sources.sort_by_key(|each| NaturalOrder::key(&each.name));
        let offers: Vec<StimulusOffer> = sources
            .into_iter()
            .filter_map(|source| Stimulus::offer(source, catalog))
            .collect();
        let lack = "No source has a small-signal size (`acmag`): AC would read zero everywhere, and noise would be \
                    referred to no input.";
        let message = match offers.is_empty() {
            true => format!("{lack} Place a source to move the circuit by."),
            false => lack.to_string(),
        };
        Some(Stimulus { message, offers })
    }

    /// The offer for `source`; none for one whose model takes no size.
    fn offer(source: &Component, catalog: &Catalog) -> Option<StimulusOffer> {
        let size = catalog.module(&source.model)?.param(SIZE)?;
        let unit = match size.unit.as_str() {
            "" => String::new(),
            unit => format!(" {unit}"),
        };
        Some(StimulusOffer {
            component: source.name.clone(),
            param: SIZE,
            value: OFFERED,
            title: format!("Use {} as the stimulus, {OFFERED}{unit}", source.name),
        })
    }
}
