//! The levels a logic signal held for less than the step of a fast run: the pulses such a run gets wrong.

use std::collections::{BTreeMap, HashMap};

use crate::results::recording::PlannedSignal;

/// What is known of the logic signals of one run.
#[derive(Debug, Default)]
pub(crate) struct ShortLevels {
    /// The fast step; a precise run watches nothing.
    step: Option<f64>,
    /// The signal each stream of changes tells.
    names: HashMap<String, String>,
    /// The time of the last change of each stream and what it holds since.
    held: HashMap<String, (f64, f64)>,
    /// The shortest time each signal kept a level, where under the step.
    shortest: BTreeMap<String, f64>,
}

impl ShortLevels {
    /// The watch of the logic among `signals` of a run fast at `step`.
    pub(crate) fn of(step: Option<f64>, signals: &[PlannedSignal]) -> ShortLevels {
        let names = signals
            .iter()
            .filter_map(|signal| Some((signal.changes.clone()?, signal.name.clone())))
            .collect();
        ShortLevels {
            step,
            names,
            ..ShortLevels::default()
        }
    }

    /// Takes the change of `stream` to `value` at `time`.
    pub(crate) fn see(&mut self, time: f64, stream: &str, value: f64) {
        let (Some(step), Some(name)) = (self.step, self.names.get(stream)) else {
            return;
        };
        let before = self.held.get(stream).copied();
        if before.is_some_and(|(_, held)| held.to_bits() == value.to_bits()) {
            return;
        }
        self.held.insert(stream.to_string(), (time, value));
        let Some((since, _)) = before else {
            return;
        };
        let lasted = time - since;
        // What the circuit holds as it starts is no pulse: it was not entered by a change.
        if since > 0.0 && lasted > 0.0 && lasted < step {
            let shortest = self.shortest.entry(name.clone()).or_insert(lasted);
            *shortest = shortest.min(lasted);
        }
    }

    /// Each signal with a level shorter than the step, and the shortest time of it.
    pub(crate) fn told(&self) -> Vec<(String, f64)> {
        self.shortest.iter().map(|(name, time)| (name.clone(), *time)).collect()
    }
}
