//! What a result says of the nets that hold one of a few things: each time one held something a person is to be told of,
//! such as a shared wire that nothing drove, the result's notes say what and when.

use crate::quantity::Quantity;
use crate::wire_types::State;

/// One thing to tell that a net was seen to hold.
#[derive(Debug)]
struct Seen {
    /// The number that says it.
    code: usize,
    /// Where on the scale it was first seen.
    first: f64,
    /// How long it was held, on the scale of a run in time.
    held: f64,
}

/// One net watched.
#[derive(Debug)]
struct Watched {
    /// What it is called.
    name: String,
    /// The column of its values.
    column: usize,
    /// What it can hold.
    states: Vec<State>,
    /// What was seen of those to tell of.
    seen: Vec<Seen>,
    /// The last row: where it stood and what the net held.
    last: Option<(f64, usize)>,
}

/// The watch of a run.
#[derive(Debug, Default)]
pub(crate) struct StateNotes {
    /// The nets.
    watched: Vec<Watched>,
}

impl StateNotes {
    /// The watch of `nets`, each as its name, its column and what it can hold; one with nothing to tell of is left out.
    pub(crate) fn of(nets: impl IntoIterator<Item = (String, usize, Vec<State>)>) -> StateNotes {
        let watched = nets
            .into_iter()
            .filter(|(_, _, states)| states.iter().any(|state| state.means.is_some()))
            .map(|(name, column, states)| Watched {
                name,
                column,
                states,
                seen: Vec::new(),
                last: None,
            })
            .collect();
        StateNotes { watched }
    }

    /// Takes the row `values`, which stands at `at` on the scale.
    pub(crate) fn see(&mut self, at: f64, values: &[f64]) {
        for net in &mut self.watched {
            let Some(value) = values.get(net.column).copied() else {
                continue;
            };
            let code =
                (0..net.states.len()).find(|code| (value - f64::from(u32::try_from(*code).unwrap_or(0))).abs() < 0.5);
            let Some(code) = code else {
                continue;
            };
            // A level holds from one row to the next.
            if let Some((before, held)) = net.last
                && let Some(seen) = net.seen.iter_mut().find(|seen| seen.code == held)
            {
                seen.held += (at - before).max(0.0);
            }
            net.last = Some((at, code));
            if net.states[code].means.is_some() && !net.seen.iter().any(|seen| seen.code == code) {
                net.seen.push(Seen {
                    code,
                    first: at,
                    held: 0.0,
                });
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
                    let (held, first) = (Quantity::said(seen.held, "s"), Quantity::said(seen.first, "s"));
                    format!(" for {held}, first at {first}")
                } else {
                    String::new()
                };
                Some(format!("`{}` is {}{when}: {means}", net.name, state.text))
            })
        });
        notes.collect()
    }
}
