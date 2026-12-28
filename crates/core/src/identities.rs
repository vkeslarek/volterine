//! The identities of a drawing's parts and probes, made whole at the reading of a file. A curve, and a recorded current,
//! hold an element by its identity: one that two elements carry would show one element's number under the other. This is
//! the one place that decides, and every drawing that comes from a file passes through it.

use std::collections::{HashMap, HashSet};

use crate::design::Design;

/// The identities of one drawing while they are given.
pub struct Identities {
    /// How often the file says each identity.
    said: HashMap<String, usize>,
    /// The identities no element may be given.
    taken: HashSet<String>,
}

impl Identities {
    /// Gives every part and probe of `design` an identity that no other has. One the file says once is kept. An element
    /// without one takes its name, as files written before identities mean. No element keeps one that the file says
    /// twice, for whose a recorded value was cannot be told: each takes one made of it and its name, so that the order
    /// of the file decides nothing.
    pub fn give(design: &mut Design) {
        let elements = design.components.iter().map(|part| &part.id);
        let mut said = HashMap::new();
        for id in elements.chain(design.probes.iter().map(|probe| &probe.id)) {
            *said.entry(id.clone()).or_insert(0) += 1;
        }
        let taken = said.keys().cloned().collect();
        let mut identities = Identities { said, taken };
        for part in &mut design.components {
            identities.settle(&mut part.id, &part.name);
        }
        for probe in &mut design.probes {
            identities.settle(&mut probe.id, &probe.name);
        }
    }

    /// Replaces `id`, of the element called `name`, unless it is one the file says once.
    fn settle(&mut self, id: &mut String, name: &str) {
        // A terminal is told as `identity.port`: an identity holds no point.
        let usable = !id.is_empty() && !id.contains('.');
        if usable && self.said.get(id.as_str()) == Some(&1) {
            return;
        }
        let wanted = if id.is_empty() {
            name.to_string()
        } else {
            format!("{id}~{name}")
        };
        *id = self.free(&wanted.replace('.', "_"));
    }

    /// `wanted`, or `wanted` with the first number that makes it free; it is taken from then on.
    fn free(&mut self, wanted: &str) -> String {
        let mut free = wanted.to_string();
        let mut number = 1;
        while !self.taken.insert(free.clone()) {
            number += 1;
            free = format!("{wanted}~{number}");
        }
        free
    }
}
