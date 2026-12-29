//! The rows of the changes of levels, which may fall between two rows of the solver: a level holds from one change to
//! the next, so each change is drawn by a row just before it and one just after it at the same time, the other values
//! of those rows being read on the straight line between the solver's rows.

use std::collections::{HashMap, VecDeque};

use crate::results::recording::PlannedSignal;

/// One change waiting for the row after it.
#[derive(Debug, Clone, Copy)]
struct Change {
    /// When.
    time: f64,
    /// The place of its value in a row.
    place: usize,
    /// The new value.
    value: f64,
}

/// The changes of one run.
#[derive(Debug, Default)]
pub(crate) struct LevelChanges {
    /// The place in a row of the value each stream changes.
    places: HashMap<String, usize>,
    /// The changes not yet in the rows, in the order told, which is that of time.
    pending: VecDeque<Change>,
    /// The last row written, with the levels as they are after it.
    last: Vec<f64>,
    /// Whether every value of a row but its time is a level, so that no change waits for a row.
    all_levels: bool,
    /// The time the scale has in a row.
    scale: usize,
}

impl LevelChanges {
    /// The changes of `signals`, `place` giving where a printed signal is in a row of `width` values.
    pub(crate) fn of(signals: &[PlannedSignal], place: impl Fn(usize) -> Option<usize>, width: usize) -> LevelChanges {
        let places: HashMap<String, usize> = signals
            .iter()
            .filter_map(|signal| Some((signal.changes.clone()?, place(signal.print)?)))
            .collect();
        let mut changing: Vec<usize> = places.values().copied().collect();
        changing.sort_unstable();
        changing.dedup();
        LevelChanges {
            all_levels: changing.len() + 1 >= width,
            places,
            ..LevelChanges::default()
        }
    }

    /// Takes a change, and answers the rows that no later one can touch: with levels alone, those before its time.
    pub(crate) fn take(&mut self, time: f64, stream: &str, value: f64) -> Vec<Vec<f64>> {
        let Some(place) = self.places.get(stream).copied() else {
            return Vec::new();
        };
        let waiting = self.pending.back().map(|change| change.time);
        let rows = match waiting {
            Some(earlier) if self.all_levels && time > earlier => {
                let next = self.last.clone();
                self.drain(&next, time, false)
            }
            _ => Vec::new(),
        };
        self.pending.push_back(Change { time, place, value });
        rows
    }

    /// The rows to write before the solver's `row`, whose time is at `scale`.
    pub(crate) fn before(&mut self, row: &[f64], scale: usize) -> Vec<Vec<f64>> {
        self.scale = scale;
        let time = row.get(scale).copied().unwrap_or(f64::NAN);
        let rows = if self.last.is_empty() {
            // The first row holds the start: what changed before it is in it.
            self.pending.retain(|change| change.time > time);
            Vec::new()
        } else {
            self.drain(row, time, true)
        };
        self.last.clone_from(&row.to_vec());
        rows
    }

    /// The rows of the changes still waiting when the run ends.
    pub(crate) fn rest(&mut self) -> Vec<Vec<f64>> {
        let next = self.last.clone();
        self.drain(&next, f64::INFINITY, true)
    }

    /// The rows of the changes up to `until`, `next` being the solver's row at `until`; `through` takes those at
    /// `until` too, of which only the row before is needed, `next` itself being the one after.
    fn drain(&mut self, next: &[f64], until: f64, through: bool) -> Vec<Vec<f64>> {
        let mut rows = Vec::new();
        while let Some(time) = self.pending.front().map(|change| change.time) {
            if self.last.is_empty() || time > until || (!through && time >= until) {
                break;
            }
            let before = self.between(next, time);
            let mut after = before.clone();
            // A level that changes again at this instant leaves a row of what it was between.
            let (mut passed, mut changed) = (Vec::new(), Vec::new());
            while let Some(change) = self.pending.front().copied().filter(|change| change.time <= time) {
                let held = after.get(change.place).copied();
                if changed.contains(&change.place) && held.is_some_and(|held| held.to_bits() != change.value.to_bits())
                {
                    passed.push(after.clone());
                    changed.clear();
                }
                if let Some(value) = after.get_mut(change.place) {
                    *value = change.value;
                }
                changed.push(change.place);
                self.pending.pop_front();
            }
            if after != before || !passed.is_empty() {
                rows.push(before);
                rows.append(&mut passed);
                if time < until {
                    rows.push(after.clone());
                }
                self.last = after;
            }
        }
        rows
    }

    /// The row at `time`, between the last one and `next`: levels as they are, the rest on the straight line.
    fn between(&self, next: &[f64], time: f64) -> Vec<f64> {
        let low = self.last.get(self.scale).copied().unwrap_or(time);
        let high = next.get(self.scale).copied().unwrap_or(time);
        let share = if high > low {
            ((time - low) / (high - low)).clamp(0.0, 1.0)
        } else {
            0.0
        };
        let level = |place: usize| self.places.values().any(|each| *each == place);
        let mut row: Vec<f64> = self
            .last
            .iter()
            .enumerate()
            .map(|(place, left)| {
                let right = next.get(place).copied().unwrap_or(*left);
                if level(place) {
                    *left
                } else {
                    left + (right - left) * share
                }
            })
            .collect();
        if let Some(value) = row.get_mut(self.scale) {
            *value = time;
        }
        row
    }
}
