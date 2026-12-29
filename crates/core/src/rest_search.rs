//! The search for a state that the closed loops of a drawing rest in, when the start does not come to one by itself: the
//! simulator changes all gates at once, and a flip-flop made of gates then goes round for ever. Here one gate of a loop
//! changes at a time. Every level is one that Piperine gives, by the start of the run itself; no table of the parts is
//! kept here.

use std::collections::BTreeSet;

use crate::loop_start::{LoopStart, MOST_STARTS};
use crate::loops::Loops;
use crate::piperine::SimulationFault;

/// Asks Piperine for a start with what is held, and gives the level the inputs of each gate held call for, in the order
/// of the gates; or the faults of a start that does not settle.
pub(crate) type Probe<'probe> = dyn FnMut(&LoopStart<'_>) -> Result<Vec<bool>, Vec<SimulationFault>> + 'probe;

/// The levels held of what acts on a loop, by gate, and the place in the order of its gates from which one is changed.
type State = (Vec<(usize, bool)>, usize);

/// How the search of one loop ended.
#[derive(Clone, Copy, PartialEq, Eq)]
enum End {
    /// It rests at the levels held.
    Rests,
    /// It came back to a state it had left: it goes round.
    Restless,
}

/// One closed loop, or several that share gates.
struct Round {
    /// Its places.
    places: BTreeSet<usize>,
    /// The other loops whose values get to it.
    feeds: Vec<usize>,
    /// The states it was changed from.
    left: BTreeSet<State>,
    /// The gate changed last.
    last: Option<usize>,
    /// How its search ended, when it has.
    end: Option<End>,
}

/// The search.
pub(crate) struct RestSearch<'run> {
    /// The ways of the drawing.
    loops: &'run Loops,
    /// What is held.
    start: LoopStart<'run>,
    /// The loops, those that feed others first.
    rounds: Vec<Round>,
}

impl<'run> RestSearch<'run> {
    /// The start of `loops` after one with nothing held ended in `faults`: the faults to tell when no gate held makes
    /// it settle.
    pub(crate) fn run(
        loops: &'run Loops,
        faults: Vec<SimulationFault>,
        probe: &mut Probe<'_>,
    ) -> Result<LoopStart<'run>, Vec<SimulationFault>> {
        let mut search = RestSearch {
            loops,
            start: LoopStart::new(loops),
            rounds: RestSearch::rounds(loops),
        };
        search.hold(faults)?;
        let mut called = search.settle(probe)?;
        let mut tries = 1;
        while search.change(&called) {
            tries += 1;
            if tries > MOST_STARTS {
                search.stop();
            }
            called = search.settle(probe)?;
        }
        for round in search.rounds.iter().filter(|round| round.end == Some(End::Rests)) {
            search.start.rest(&round.places);
        }
        Ok(search.start)
    }

    /// The closed loops of `loops`, each with those that feed it, in an order in which these come first.
    fn rounds(loops: &Loops) -> Vec<Round> {
        let nothing = BTreeSet::new();
        let found = loops.rounds(&nothing);
        let beyond: Vec<BTreeSet<usize>> = found.iter().map(|round| loops.beyond(round, &nothing)).collect();
        let (found, beyond) = (&found, &beyond);
        let feeding = |fed: usize| {
            let others = (0..found.len()).filter(move |other| *other != fed);
            others.filter(move |other| !beyond[*other].is_disjoint(&found[fed]))
        };
        let mut order: Vec<usize> = (0..found.len()).collect();
        order.sort_by_key(|round| feeding(*round).count());
        let of_old = |old: usize| order.iter().position(|each| *each == old);
        order
            .iter()
            .map(|round| Round {
                places: found[*round].clone(),
                feeds: feeding(*round).filter_map(of_old).collect(),
                left: BTreeSet::new(),
                last: None,
                end: None,
            })
            .collect()
    }

    /// Changes one gate of each loop that is not at rest, given the levels `called` for: whether anything changed.
    fn change(&mut self, called: &[bool]) -> bool {
        let called: Vec<(usize, bool)> = self.start.held().iter().copied().zip(called.iter().copied()).collect();
        let mut changed = BTreeSet::new();
        for place in 0..self.rounds.len() {
            if self.rounds[place].end.is_some() {
                continue;
            }
            let feeds = &self.rounds[place].feeds;
            let is_fixed = feeds
                .iter()
                .all(|each| self.rounds[*each].end.is_some() && !changed.contains(each));
            let (from, next) = self.next(place, &called);
            let state = (self.levels(place), from);
            let moves = match next {
                Some(gate) if self.rounds[place].left.insert(state) => {
                    self.start.turn(gate);
                    self.rounds[place].last = Some(gate);
                    true
                }
                Some(_) if is_fixed => self.give_up(place),
                None if is_fixed => {
                    self.rounds[place].end = Some(End::Rests);
                    false
                }
                _ => false,
            };
            if moves {
                changed.insert(place);
            }
        }
        !changed.is_empty()
    }

    /// The levels held of all that acts on the loop at `place`, its own among them.
    fn levels(&self, place: usize) -> Vec<(usize, bool)> {
        let acts = |gate: &usize| {
            let mut rounds = self.rounds[place].feeds.iter().chain([&place]);
            rounds.any(|round| self.rounds[*round].places.contains(gate))
        };
        let gates = self.start.held().iter().copied().filter(acts);
        gates.map(|gate| (gate, self.start.level(gate))).collect()
    }

    /// The gate of the loop at `place` to change: the first after the one changed last that holds another level than
    /// the one `called` for; and before it the place in the order it was looked for from.
    fn next(&self, place: usize, called: &[(usize, bool)]) -> (usize, Option<usize>) {
        let round = &self.rounds[place];
        let mut gates = self.loops.in_turn(&round.places, self.start.held());
        let last = gates.iter().position(|gate| Some(*gate) == round.last);
        let from = last.map_or(0, |last| (last + 1) % gates.len());
        gates.rotate_left(from);
        let mut moving = gates.into_iter();
        (
            from,
            moving.find(|gate| called.contains(&(*gate, !self.start.level(*gate)))),
        )
    }

    /// Ends the search of the loop at `place`, which does not rest: whether that changes what is held.
    fn give_up(&mut self, place: usize) -> bool {
        self.rounds[place].end = Some(End::Restless);
        self.start.ring(&self.rounds[place].places)
    }

    /// Ends the search of every loop not done with.
    fn stop(&mut self) {
        for place in 0..self.rounds.len() {
            if self.rounds[place].end.is_none() {
                self.give_up(place);
            }
        }
    }

    /// The levels called for, more gates being held for as long as the start does not settle.
    fn settle(&mut self, probe: &mut Probe<'_>) -> Result<Vec<bool>, Vec<SimulationFault>> {
        loop {
            match probe(&self.start) {
                Ok(called) => return Ok(called),
                Err(faults) => self.hold(faults)?,
            }
        }
    }

    /// Holds more gates for `faults`, and takes up again the search of the loops they act on; or the faults to tell when
    /// there are none to hold.
    fn hold(&mut self, faults: Vec<SimulationFault>) -> Result<(), Vec<SimulationFault>> {
        let before = self.start.held().clone();
        if !self.start.hold(&faults) {
            return Err(self.start.given_up().into_iter().chain(faults).collect());
        }
        let more: BTreeSet<usize> = self.start.held().difference(&before).copied().collect();
        let mut taken_up = BTreeSet::new();
        for (place, round) in self.rounds.iter_mut().enumerate() {
            let is_acted_on =
                !round.places.is_disjoint(&more) || round.feeds.iter().any(|each| taken_up.contains(each));
            if is_acted_on {
                taken_up.insert(place);
                if round.end == Some(End::Rests) {
                    round.end = None;
                }
                round.left.clear();
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::RestSearch;
    use crate::loop_start::{LoopStart, Made};
    use crate::loops::Loops;

    /// Loops of inverters with a delay, each given by the net it reads and the one it drives.
    struct Inverters<'gates> {
        /// The gates.
        gates: &'gates [(&'gates str, f64, &'gates str, &'gates str)],
    }

    impl Inverters<'_> {
        /// The start found for them, the simulator being played by hand, and how many starts that took.
        fn start<'run>(&self, loops: &'run Loops, faults: &str) -> (LoopStart<'run>, usize) {
            let mut starts = 0;
            let found = RestSearch::run(loops, Made::restless(faults).to_vec(), &mut |start| {
                starts += 1;
                let level = |net: &str| {
                    let driver = self.gates.iter().position(|gate| gate.3 == net).expect("a driver");
                    start.held().contains(&driver).then(|| start.level(driver))
                };
                // Every net is driven by a gate held, or by one that reads one that is.
                let value = |net: &str| {
                    level(net).unwrap_or_else(|| {
                        let driver = self.gates.iter().find(|gate| gate.3 == net).expect("a driver");
                        !level(driver.2).expect("a level")
                    })
                };
                Ok(start.held().iter().map(|gate| !value(self.gates[*gate].2)).collect())
            });
            (found.expect("a start"), starts)
        }
    }

    #[test]
    fn two_inverters_rest_and_three_do_not() {
        let gates = [("A", 1e-6, "b", "a"), ("B", 1e-6, "a", "b")];
        let loops = Made::gates(&gates);
        let (start, starts) = Inverters { gates: &gates }.start(&loops, "Top.a, Top.b");
        assert_eq!((start.is_restless(), start.note(), starts), (false, None, 1));
        assert_eq!(start.flags().len(), 1);

        let gates = [("A", 1e-6, "a", "a")];
        let loops = Made::gates(&gates);
        let (start, starts) = Inverters { gates: &gates }.start(&loops, "Top.a");
        assert!(start.is_restless() && start.note().is_some());
        assert!(start.levels().is_empty(), "started from the level declared");
        assert!(starts <= 3, "{starts}");
    }
}
