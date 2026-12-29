//! What a result says of the nets that hold one of a few things: each time one held something a person is to be told of,
//! such as a shared wire that nothing drove, the result's notes say what and when.

use crate::quantity::Quantity;
use crate::wire_types::State;

/// The longest a state may last and not be told on a scale of time: the run tells its instants apart to 1 ps, and what
/// a net holds before its first drive settles, or between two changes of one instant, lasts no longer than that.
const SHORTEST_TOLD: f64 = 1.5e-12;

/// One thing to tell that a net was seen to hold.
#[derive(Debug)]
struct Seen {
    /// The number that says it.
    code: usize,
    /// Where on the scale it was first seen for longer than `SHORTEST_TOLD`.
    lasting: Option<f64>,
    /// How long it was so held, on the scale of a run in time.
    held: f64,
}

/// How long a state has been held by a net, on one of its wires or more.
#[derive(Debug, Clone, Copy)]
struct Stretch {
    /// The number that says the state.
    code: usize,
    /// Where on the scale it began.
    since: f64,
    /// How much of it is in `Seen::held` already.
    counted: f64,
}

/// One net watched.
#[derive(Debug)]
struct Watched {
    /// What it is called.
    name: String,
    /// The column of its values.
    column: usize,
    /// What each of its wires can hold.
    states: Vec<State>,
    /// Its wires.
    bits: u32,
    /// What was seen of those to tell of.
    seen: Vec<Seen>,
    /// What it holds.
    stretches: Vec<Stretch>,
}

impl Watched {
    /// Takes `codes`, the state of each wire, as what the net holds at `at`; what it held lasts until then.
    fn take(&mut self, at: f64, codes: &[usize]) {
        for stretch in &mut self.stretches {
            let lasted = at - stretch.since;
            if lasted > SHORTEST_TOLD
                && let Some(seen) = self.seen.iter_mut().find(|seen| seen.code == stretch.code)
            {
                seen.held += lasted - stretch.counted;
                seen.lasting.get_or_insert(stretch.since);
                stretch.counted = lasted;
            }
        }
        self.stretches.retain(|stretch| codes.contains(&stretch.code));
        for &code in codes {
            if self.states.get(code).is_none_or(|state| state.means.is_none()) {
                continue;
            }
            if !self.stretches.iter().any(|stretch| stretch.code == code) {
                self.stretches.push(Stretch {
                    code,
                    since: at,
                    counted: 0.0,
                });
            }
            if !self.seen.iter().any(|seen| seen.code == code) {
                self.seen.push(Seen {
                    code,
                    lasting: None,
                    held: 0.0,
                });
            }
        }
    }
}

/// The watch of a run.
#[derive(Debug, Default)]
pub(crate) struct StateNotes {
    /// The nets.
    watched: Vec<Watched>,
}

impl StateNotes {
    /// The watch of `nets`, each as its name, its column, what its wires can hold and how many they are; one with
    /// nothing to tell of is left out.
    pub(crate) fn of(nets: impl IntoIterator<Item = (String, usize, Vec<State>, u32)>) -> StateNotes {
        let watched = nets
            .into_iter()
            .filter(|(_, _, states, _)| states.iter().any(|state| state.means.is_some()))
            .map(|(name, column, states, bits)| Watched {
                name,
                column,
                states,
                bits,
                seen: Vec::new(),
                stretches: Vec::new(),
            })
            .collect();
        StateNotes { watched }
    }

    /// Takes the row `values`, which stands at `at` on the scale.
    pub(crate) fn see(&mut self, at: f64, values: &[f64]) {
        for net in &mut self.watched {
            let value = values.get(net.column).copied();
            let codes = value.and_then(|value| State::digits(net.states.len(), net.bits, value));
            if let Some(codes) = codes {
                net.take(at, &codes);
            }
        }
    }

    /// One note for each thing seen; `time` says that the scale is time, so that how long is told too.
    pub(crate) fn notes(&self, time: bool) -> Vec<String> {
        let notes = self.watched.iter().flat_map(|net| {
            net.seen.iter().filter_map(move |seen| {
                let state = net.states.get(seen.code)?;
                let means = state.means.as_ref()?;
                let when = if time {
                    let (held, first) = (Quantity::said(seen.held, "s"), Quantity::said(seen.lasting?, "s"));
                    format!(" for {held}, first at {first}")
                } else {
                    String::new()
                };
                let held = if net.bits > 1 {
                    format!("has {} bits", state.text)
                } else {
                    format!("is {}", state.text)
                };
                Some(format!("`{}` {held}{when}: {means}", net.name))
            })
        });
        notes.collect()
    }
}
