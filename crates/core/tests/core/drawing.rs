//! What only the tests of the core's own program use of the drawings and fixtures.

use std::path::Path;

use volterine_core::design::{Measures, Probe};

use crate::support::{Bench, Drawing};

impl Bench {
    /// A file of `tests/designs`.
    pub fn fixture(name: &str) -> String {
        let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/designs").join(name);
        std::fs::read_to_string(path).expect("the fixture is read")
    }
}

impl Drawing {
    /// Draws a wire.
    pub fn wire(mut self, wire: [i32; 4]) -> Drawing {
        self.design.wires.push(wire);
        self
    }

    /// Puts a ground at a point.
    pub fn ground(mut self, at: [i32; 2]) -> Drawing {
        self.design.grounds.push(at);
        self
    }

    /// Probes the voltage of the point of a terminal.
    pub fn voltage(mut self, name: &str, id: &str) -> Drawing {
        let at = self.terminal(id).at;
        self.design.probes.push(Probe {
            id: String::new(),
            name: name.to_string(),
            measures: Measures::Voltage,
            terminal: None,
            at: Some(at),
        });
        self
    }

    /// Probes the current into a terminal.
    pub fn current(mut self, name: &str, id: &str) -> Drawing {
        self.design.probes.push(Probe {
            id: String::new(),
            name: name.to_string(),
            measures: Measures::Current,
            terminal: Some(id.to_string()),
            at: None,
        });
        self
    }
}
