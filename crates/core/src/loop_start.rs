//! Which closed loops of a transient hold their starting level: those that do not settle by themselves, as the faults
//! of a start with none held name them.

use std::collections::BTreeSet;

use crate::diagnosis::Diagnosis;
use crate::loops::ClosedLoop;
use crate::netlist::NaturalOrder;
use crate::piperine::SimulationFault;

/// The start of a transient over the closed loops of its drawing.
pub(crate) struct LoopStart<'run> {
    /// The loops.
    loops: &'run [ClosedLoop],
    /// The places of those held.
    held: BTreeSet<usize>,
}

impl<'run> LoopStart<'run> {
    /// A start with no loop held.
    pub(crate) fn new(loops: &'run [ClosedLoop]) -> LoopStart<'run> {
        LoopStart {
            loops,
            held: BTreeSet::new(),
        }
    }

    /// The flags of the source that are to be false, such as `U1.looped`: those of the gates of the loops not held.
    pub(crate) fn released(&self) -> Vec<String> {
        let free = (0..self.loops.len()).filter(|place| !self.held.contains(place));
        let gates = free.flat_map(|place| &self.loops[place].gates);
        gates.map(|gate| format!("{}.{}", gate.part, gate.told)).collect()
    }

    /// Takes the faults of a start: whether more loops are held for them, so that it is to be tried again.
    ///
    /// Of the loops a restless fault names, those that no other of them feeds are held, for one fed by a restless loop
    /// may well settle once that one is held. A fault that names no loop has them held one by one.
    pub(crate) fn hold(&mut self, faults: &[SimulationFault]) -> bool {
        let restless: Vec<&SimulationFault> = faults.iter().filter(|fault| Diagnosis::is_restless(fault)).collect();
        if restless.is_empty() {
            return false;
        }
        let named: BTreeSet<usize> = (0..self.loops.len())
            .filter(|place| {
                restless
                    .iter()
                    .any(|fault| LoopStart::names(fault, &self.loops[*place]))
            })
            .collect();
        let free = |place: &usize| !self.held.contains(place);
        let mut more = self.unfed(&named.iter().copied().filter(free).collect());
        if named.is_empty() {
            let all = (0..self.loops.len()).filter(free).collect();
            more = self.unfed(&all).into_iter().take(1).collect();
        }
        self.held.extend(more.iter().copied());
        !more.is_empty()
    }

    /// Those of `places` that no other of them feeds.
    fn unfed(&self, places: &BTreeSet<usize>) -> Vec<usize> {
        let fed = |place: &usize| {
            let mut others = places.iter().filter(|other| *other != place);
            others.any(|other| self.loops[*other].feeds.contains(place))
        };
        places.iter().copied().filter(|place| !fed(place)).collect()
    }

    /// Whether `fault` names a part or a driven net of `round`.
    fn names(fault: &SimulationFault, round: &ClosedLoop) -> bool {
        let mut texts = fault.names.iter().chain([&fault.message]);
        texts.any(|text| {
            Diagnosis::paths(text).any(|(first, _)| round.parts.contains(first) || round.nets.contains(first))
        })
    }

    /// What is told with the result when something is held.
    pub(crate) fn note(&self) -> Option<String> {
        let gates = self.held.iter().flat_map(|place| &self.loops[*place].gates);
        let mut names: Vec<&str> = gates.map(|gate| gate.part.as_str()).collect();
        names.sort_by_key(|name| NaturalOrder::key(name));
        let held = match names.len() {
            0 => return None,
            1 => "it holds its",
            _ => "each holds its",
        };
        Some(format!(
            "{}: on a loop that does not settle by itself, so {held} starting level until its delay has passed.",
            names.join(", ")
        ))
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeSet;

    use super::LoopStart;
    use crate::loops::{ClosedLoop, Gate};
    use crate::piperine::SimulationFault;

    /// Loops made by hand.
    struct Made;

    impl Made {
        /// A loop of one gate `part` that drives the net `net` and feeds the loops `feeds`.
        fn round(part: &str, net: &str, feeds: &[usize]) -> ClosedLoop {
            ClosedLoop {
                parts: BTreeSet::from([part.to_string()]),
                gates: vec![Gate {
                    part: part.to_string(),
                    told: "looped".to_string(),
                }],
                nets: BTreeSet::from([net.to_string()]),
                feeds: feeds.iter().copied().collect(),
            }
        }

        /// The fault of an instant that does not go quiet, on `nets`.
        fn restless(nets: &str) -> [SimulationFault; 1] {
            [SimulationFault::new("solver", format!("E0501: still changing: {nets}"))]
        }
    }

    #[test]
    fn of_the_loops_named_the_one_that_feeds_the_others_is_held_first() {
        let loops = [Made::round("B", "b", &[]), Made::round("A", "a", &[0])];
        let mut start = LoopStart::new(&loops);
        assert_eq!(start.released(), ["B.looped", "A.looped"]);
        assert!(start.hold(&Made::restless("Top.a, Top.b")));
        assert_eq!(start.released(), ["B.looped"]);
        assert!(start.hold(&Made::restless("Top.b")));
        assert!(start.released().is_empty());
        assert!(!start.hold(&Made::restless("Top.b")));
    }

    #[test]
    fn a_fault_that_names_no_loop_has_them_held_one_by_one() {
        let loops = [Made::round("A", "a", &[]), Made::round("B", "b", &[])];
        let mut start = LoopStart::new(&loops);
        assert!(start.hold(&Made::restless("Top.z")));
        assert_eq!(start.released(), ["B.looped"]);
        assert!(start.hold(&Made::restless("Top.z")));
        assert!(start.released().is_empty());
        assert!(!start.hold(&Made::restless("Top.z")));
    }

    #[test]
    fn a_fault_of_another_kind_holds_nothing() {
        let loops = [Made::round("A", "a", &[])];
        let mut start = LoopStart::new(&loops);
        assert!(!start.hold(&[SimulationFault::new("solver", "E0503: Top.a is singular")]));
        assert_eq!(start.note(), None);
    }
}
