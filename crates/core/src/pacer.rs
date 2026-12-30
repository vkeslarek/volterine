//! Holds a transient to a pace, a time simulated in a second of the clock, and tells the pace it reaches. It waits where
//! the rows are handed over, so that the run is the same run: it asks nothing of the simulator.

use std::time::{Duration, Instant};

use crate::piperine::RunControl;

/// How late a run may be before the pace is counted anew from where it is: it never hurries to catch up.
const LATE: Duration = Duration::from_millis(200);

/// Between two tellings of the pace reached.
const TOLD_EVERY: Duration = Duration::from_millis(500);

/// The pace of one run.
pub(crate) struct Pacer {
    /// The pace asked, and the moment and simulated time it is counted from.
    from: Option<(f64, Instant, f64)>,
    /// The moment and simulated time of the last telling.
    told: Option<(Instant, f64)>,
}

/// What a row asks of the one that hands it over.
pub(crate) struct Paced {
    /// The simulated seconds in a second, when it is time to tell it.
    pub(crate) reached: Option<f64>,
    /// How long the run is to wait.
    pub(crate) wait: Option<Duration>,
}

impl Pacer {
    /// A run not yet held.
    pub(crate) const NEW: Pacer = Pacer { from: None, told: None };

    /// Takes the row at the simulated time `at`, `rate` being the pace asked now.
    pub(crate) fn row(&mut self, at: f64, rate: Option<f64>) -> Paced {
        let now = Instant::now();
        let (since, before) = *self.told.get_or_insert((now, at));
        let passed = now.duration_since(since);
        let reached = (passed >= TOLD_EVERY).then(|| {
            self.told = Some((now, at));
            (at - before) / passed.as_secs_f64()
        });
        let Some(rate) = rate else {
            self.from = None;
            return Paced { reached, wait: None };
        };
        let kept = self.from.filter(|(held, ..)| held.to_bits() == rate.to_bits());
        let (_, began, first) = kept.unwrap_or((rate, now, at));
        let due = Duration::try_from_secs_f64((at - first) / rate).unwrap_or(Duration::ZERO);
        let gone = now.duration_since(began);
        let late = gone.saturating_sub(due) > LATE;
        self.from = Some(if late { (rate, now, at) } else { (rate, began, first) });
        Paced {
            reached,
            wait: due.checked_sub(gone).filter(|wait| !wait.is_zero()),
        }
    }
}

impl RunControl {
    /// Waits `wait`, or until the run is asked anything else than to go.
    pub(crate) fn idle(&self, wait: Duration) {
        let until = Instant::now() + wait;
        while self.goes() {
            let Some(left) = until.checked_duration_since(Instant::now()) else {
                return;
            };
            std::thread::sleep(left.min(Duration::from_millis(10)));
        }
    }
}
