//! The MSL Volterine carries: parts that Piperine's standard library lacks. A design that places one gets the files it
//! needs written beside its `lib.msl`, so that the project runs without Volterine.

use std::collections::BTreeSet;

/// The first line of every carried file in a project; only a file that starts with it is Volterine's to remove.
pub const CARRIED_HEADER: &str = "// Carried by Volterine for the parts of `design.json`. A change made here is lost at the next save.\n";

/// The files of `catalog/library`, each by the name of its module in MSL.
const FILES: &[(&str, &str)] = &[
    ("and_gate", include_str!("../../../catalog/library/and_gate.msl")),
    ("buffer", include_str!("../../../catalog/library/buffer.msl")),
    ("centre_tapped_transformer", include_str!("../../../catalog/library/centre_tapped_transformer.msl")),
    ("comparator", include_str!("../../../catalog/library/comparator.msl")),
    ("counter", include_str!("../../../catalog/library/counter.msl")),
    ("d_flip_flop", include_str!("../../../catalog/library/d_flip_flop.msl")),
    ("d_latch", include_str!("../../../catalog/library/d_latch.msl")),
    ("decoder", include_str!("../../../catalog/library/decoder.msl")),
    ("full_adder", include_str!("../../../catalog/library/full_adder.msl")),
    ("inverter", include_str!("../../../catalog/library/inverter.msl")),
    ("jk_flip_flop", include_str!("../../../catalog/library/jk_flip_flop.msl")),
    ("logic_terminals", include_str!("../../../catalog/library/logic_terminals.msl")),
    ("multiplexer2", include_str!("../../../catalog/library/multiplexer2.msl")),
    ("multiplexer4", include_str!("../../../catalog/library/multiplexer4.msl")),
    ("nand_gate", include_str!("../../../catalog/library/nand_gate.msl")),
    ("nor_gate", include_str!("../../../catalog/library/nor_gate.msl")),
    ("or_gate", include_str!("../../../catalog/library/or_gate.msl")),
    ("port", include_str!("../../../catalog/library/port.msl")),
    ("schmitt_inverter", include_str!("../../../catalog/library/schmitt_inverter.msl")),
    ("shift_register", include_str!("../../../catalog/library/shift_register.msl")),
    ("sr_latch", include_str!("../../../catalog/library/sr_latch.msl")),
    ("transformer", include_str!("../../../catalog/library/transformer.msl")),
    ("tristate_buffer", include_str!("../../../catalog/library/tristate_buffer.msl")),
    ("xnor_gate", include_str!("../../../catalog/library/xnor_gate.msl")),
    ("xor_gate", include_str!("../../../catalog/library/xor_gate.msl")),
];

/// One file of the library as a project holds it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CarriedFile {
    /// The name of its module in MSL; the file is `src/<name>.msl`.
    pub name: &'static str,
    /// Its whole text, the header first.
    pub text: String,
}

/// The carried MSL.
pub struct Library;

impl Library {
    /// The names of every file.
    pub fn names() -> impl Iterator<Item = &'static str> {
        FILES.iter().map(|(name, _)| *name)
    }

    /// The files that `wanted` need, those they use included, in the order of their names.
    pub fn files<'name>(wanted: impl IntoIterator<Item = &'name str>) -> Vec<CarriedFile> {
        let mut needed = BTreeSet::new();
        for name in wanted {
            Library::need(name, &mut needed);
        }
        needed
            .into_iter()
            .filter_map(|name| {
                let (name, text) = FILES.iter().find(|(each, _)| *each == name)?;
                Some(CarriedFile {
                    name,
                    text: format!("{CARRIED_HEADER}\n{text}"),
                })
            })
            .collect()
    }

    /// Adds `name` to `needed`, and the files its `use crate::` lines name.
    fn need(name: &str, needed: &mut BTreeSet<&'static str>) {
        let Some((name, text)) = FILES.iter().find(|(each, _)| *each == name) else {
            return;
        };
        if !needed.insert(name) {
            return;
        }
        let used = text.lines().filter_map(|line| line.strip_prefix("use crate::"));
        for other in used.filter_map(|rest| rest.split("::").next()) {
            Library::need(other, needed);
        }
    }
}
