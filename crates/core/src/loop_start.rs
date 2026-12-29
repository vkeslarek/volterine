//! What is held at the start of a run over the closed loops of its drawing: every gate starts settled, and where the
//! faults of a start name a loop that does not settle, one gate of it is held at a level and the start is tried again.

use std::collections::{BTreeMap, BTreeSet};

use crate::diagnosis::Diagnosis;
use crate::loops::{Hold, Loops};
use crate::netlist::NaturalOrder;
use crate::piperine::SimulationFault;

/// How many starts are tried. Loops apart from one another are started together, so that only many loops that feed one
/// another, or share gates, ask for more than a few.
pub(crate) const MOST_STARTS: usize = 50;

/// The start of a run.
pub(crate) struct LoopStart<'run> {
    /// The ways of the drawing.
    loops: &'run Loops,
    /// The gates held.
    held: BTreeSet<usize>,
    /// The levels of those that hold another one than they are declared with.
    levels: BTreeMap<usize, bool>,
    /// Those of a loop that rests at the levels held, which moves nothing.
    resting: BTreeSet<usize>,
    /// The places of the loops that do not rest, of which no more gates are held than the start needs.
    rings: BTreeSet<usize>,
    /// The starts that failed for a loop.
    failed: usize,
}

impl<'run> LoopStart<'run> {
    /// A start with no gate held.
    pub(crate) fn new(loops: &'run Loops) -> LoopStart<'run> {
        LoopStart {
            loops,
            held: BTreeSet::new(),
            levels: BTreeMap::new(),
            resting: BTreeSet::new(),
            rings: BTreeSet::new(),
            failed: 0,
        }
    }

    /// The flags of the source that are to be true, such as `U1.looped`: those of the gates held.
    pub(crate) fn flags(&self) -> Vec<String> {
        let holds = self.held.iter().filter_map(|gate| self.hold_of(*gate));
        holds.map(|hold| hold.flag.clone()).collect()
    }

    /// The params that are the levels held, such as `U1.starts`, where these are not the ones declared.
    pub(crate) fn levels(&self) -> BTreeMap<String, bool> {
        let levels = self.levels.iter();
        levels
            .filter_map(|(gate, level)| Some((self.hold_of(*gate)?.level.clone(), *level)))
            .collect()
    }

    /// The signals of the levels that the inputs of the gates held call for, in the order of the gates.
    pub(crate) fn signals(&self) -> Vec<String> {
        let holds = self.held.iter().filter_map(|gate| self.hold_of(*gate));
        holds.map(|hold| hold.signal.clone()).collect()
    }

    /// How `gate` holds a level.
    fn hold_of(&self, gate: usize) -> Option<&'run Hold> {
        self.loops.place(gate).hold.as_ref()
    }

    /// The gates held.
    pub(crate) fn held(&self) -> &BTreeSet<usize> {
        &self.held
    }

    /// The level `gate` holds.
    pub(crate) fn level(&self, gate: usize) -> bool {
        let declared = || self.hold_of(gate).is_some_and(|hold| hold.declared);
        self.levels.get(&gate).copied().unwrap_or_else(declared)
    }

    /// Has `gate` hold the other level.
    pub(crate) fn turn(&mut self, gate: usize) {
        if self.levels.remove(&gate).is_none() {
            self.levels.insert(gate, !self.level(gate));
        }
    }

    /// Takes `round` as one that does not rest: of it only the gate that starts it is held, at the level it is declared
    /// with. Whether that changes anything.
    pub(crate) fn ring(&mut self, round: &BTreeSet<usize>) -> bool {
        self.rings.extend(round);
        let before = (self.held.len(), self.levels.len());
        let starter = self.loops.starter(round);
        self.held.retain(|gate| Some(*gate) == starter || !round.contains(gate));
        self.levels.retain(|gate, _| !round.contains(gate));
        before != (self.held.len(), self.levels.len())
    }

    /// Takes the gates of `round` as resting at the levels they hold.
    pub(crate) fn rest(&mut self, round: &BTreeSet<usize>) {
        self.resting.extend(round.intersection(&self.held));
    }

    /// Whether a gate is held on a loop that does not rest.
    pub(crate) fn is_restless(&self) -> bool {
        !self.held.is_subset(&self.resting)
    }

    /// Takes the faults of a start: whether more gates are held for them, so that it is to be tried again.
    pub(crate) fn hold(&mut self, faults: &[SimulationFault]) -> bool {
        let restless: Vec<&SimulationFault> = faults.iter().filter(|fault| Diagnosis::is_restless(fault)).collect();
        if restless.is_empty() {
            return false;
        }
        self.failed += 1;
        let more = self.more(&restless);
        if more.is_empty() || self.is_given_up() {
            return false;
        }
        self.held.extend(more);
        true
    }

    /// The gates to hold for `restless`: of a loop at fault that may rest, as many as leave no loop of it; of one that
    /// does not, a single gate, and only when no other such loop feeds it, for it may well settle once that is started.
    fn more(&self, restless: &[&SimulationFault]) -> Vec<usize> {
        let rounds = self.loops.rounds(&self.held);
        let suspects = self.suspects(&rounds, restless);
        let is_ring = |round: &&BTreeSet<usize>| !round.is_disjoint(&self.rings);
        let (suspects, open): (Vec<_>, Vec<_>) = suspects.into_iter().partition(is_ring);
        let fed = |round: &BTreeSet<usize>| {
            let mut others = suspects.iter().filter(|other| **other != round);
            others.any(|other| !self.loops.beyond(other, &self.held).is_disjoint(round))
        };
        let first = suspects.iter().filter(|round| !fed(round));
        let mut more: Vec<usize> = first.filter_map(|round| self.loops.starter(round)).collect();
        more.extend(open.iter().flat_map(|round| self.loops.cut(round)));
        more
    }

    /// Those of `rounds` that `restless` names a part or a net of; when it names none of any, those whose values get to
    /// what it names. A loop with no gate to hold is no suspect.
    fn suspects<'round>(
        &self,
        rounds: &'round [BTreeSet<usize>],
        restless: &[&SimulationFault],
    ) -> Vec<&'round BTreeSet<usize>> {
        let named = Diagnosis::places(self.loops, restless);
        let mut found: Vec<&BTreeSet<usize>> = rounds.iter().filter(|round| !round.is_disjoint(&named)).collect();
        if found.is_empty() {
            let gets_there = |round: &&BTreeSet<usize>| !self.loops.beyond(round, &self.held).is_disjoint(&named);
            found = rounds.iter().filter(gets_there).collect();
        }
        found.retain(|round| self.loops.starter(round).is_some());
        found
    }

    /// Whether the starts are used up.
    fn is_given_up(&self) -> bool {
        self.failed >= MOST_STARTS
    }

    /// What is told, before the faults of the last start, when the starts are used up.
    pub(crate) fn given_up(&self) -> Option<SimulationFault> {
        self.is_given_up().then(|| {
            let message = format!(
                "The loops of this sheet did not settle in {MOST_STARTS} starts, each with one more gate held ({}). \
                 Set the start yourself: give a loop an input that holds it at a level at time 0.",
                self.names()
            );
            SimulationFault::new("start", message)
        })
    }

    /// The names of the gates held on loops that do not rest.
    fn names(&self) -> String {
        let mut names: Vec<&str> = self
            .held
            .difference(&self.resting)
            .map(|gate| self.loops.place(*gate).name.as_str())
            .collect();
        names.sort_by_key(|name| NaturalOrder::key(name));
        names.join(", ")
    }

    /// What is told with the result when a loop is started that does not rest.
    pub(crate) fn note(&self) -> Option<String> {
        let held = match self.held.difference(&self.resting).count() {
            0 => return None,
            1 => "it holds its",
            _ => "each holds its",
        };
        Some(format!(
            "{}: on a loop that does not settle by itself, so {held} starting level until its delay has passed.",
            self.names()
        ))
    }
}

#[cfg(test)]
pub(crate) use tests::Made;

#[cfg(test)]
mod tests {
    use super::{LoopStart, MOST_STARTS};
    use crate::loops::Loops;
    use crate::piperine::SimulationFault;
    use serde_json::{Value, json};

    /// Loops made by hand.
    pub(crate) struct Made;

    impl Made {
        /// The ways through gates, each given by its name, its delay, the net it reads and the one it drives.
        pub(crate) fn gates(gates: &[(&str, f64, &str, &str)]) -> Loops {
            let place = |(name, delay, _, drives): &(&str, f64, &str, &str)| -> Value {
                let readers = gates.iter().enumerate().filter(|(_, gate)| gate.2 == *drives);
                json!({
                    "name": name,
                    "kind": "gate",
                    "delay": delay,
                    "takes_delay": *delay > 0.0,
                    "hold": (*delay > 0.0).then(|| json!({
                        "flag": format!("{name}.looped"),
                        "level": format!("{name}.starts"),
                        "declared": true,
                        "signal": format!("Top.{name}.value"),
                    })),
                    "nets": [drives],
                    "next": readers.map(|(reader, _)| reader).collect::<Vec<_>>(),
                })
            };
            let places: Vec<Value> = gates.iter().map(place).collect();
            let reads = |place: usize| {
                let readers = gates
                    .iter()
                    .enumerate()
                    .filter(move |(_, gate)| gate.2 == gates[place].3);
                readers.map(move |(reader, _)| (place, reader))
            };
            let logic: Vec<(usize, usize)> = (0..gates.len()).flat_map(reads).collect();
            serde_json::from_value(json!({ "places": places, "logic": logic })).expect("the ways")
        }

        /// The fault of an instant that does not go quiet, on `nets`.
        pub(crate) fn restless(nets: &str) -> [SimulationFault; 1] {
            [SimulationFault::new("solver", format!("E0501: still changing: {nets}"))]
        }
    }

    #[test]
    fn one_gate_of_a_loop_is_held_and_no_more_while_nothing_else_is_at_fault() {
        let loops = Made::gates(&[("A", 1e-6, "c", "a"), ("B", 2e-6, "a", "b"), ("C", 1e-6, "b", "c")]);
        let mut start = LoopStart::new(&loops);
        assert!(start.flags().is_empty() && start.note().is_none());
        assert!(start.hold(&Made::restless("Top.b")));
        assert_eq!(start.flags().len(), 1);
        assert!(!start.hold(&Made::restless("Top.b")), "the loop is cut");
    }

    #[test]
    fn a_gate_with_no_delay_starts_nothing() {
        let loops = Made::gates(&[("A", 0.0, "b", "a"), ("B", 1e-6, "a", "b")]);
        let mut start = LoopStart::new(&loops);
        assert!(start.hold(&Made::restless("Top.a")));
        assert_eq!(start.flags(), ["B.looped"]);
        let loops = Made::gates(&[("A", 0.0, "a", "a")]);
        assert!(!LoopStart::new(&loops).hold(&Made::restless("Top.a")));
    }

    #[test]
    fn a_fault_away_from_every_loop_holds_nothing() {
        let loops = Made::gates(&[("A", 1e-6, "a", "a"), ("B", 1e-6, "x", "y"), ("C", 1e-6, "a", "z")]);
        let mut start = LoopStart::new(&loops);
        assert!(!start.hold(&[SimulationFault::new("solver", "E0503: Top.a is singular")]));
        assert!(!start.hold(&Made::restless("Top.y")), "no loop gets to B");
        assert!(start.hold(&Made::restless("Top.z")), "the loop of A gets to C");
        assert_eq!(start.flags(), ["A.looped"]);
    }

    #[test]
    fn the_starts_are_bounded_and_the_bound_is_told() {
        let names: Vec<[String; 3]> = (0..MOST_STARTS + 1)
            .map(|place| [format!("A{place}"), format!("a{place}"), format!("Top.a{place}")])
            .collect();
        let gates: Vec<(&str, f64, &str, &str)> = names
            .iter()
            .map(|[gate, net, _]| (gate.as_str(), 1e-6, net.as_str(), net.as_str()))
            .collect();
        let loops = Made::gates(&gates);
        let mut start = LoopStart::new(&loops);
        for [_, _, path] in &names[..MOST_STARTS - 1] {
            assert!(start.hold(&Made::restless(path)));
            assert!(start.given_up().is_none());
        }
        assert!(!start.hold(&Made::restless(&names[MOST_STARTS - 1][2])));
        let told = start.given_up().expect("the bound is told").message;
        assert!(
            told.starts_with("The loops of this sheet did not settle in 50 starts"),
            "{told}"
        );
    }
}
