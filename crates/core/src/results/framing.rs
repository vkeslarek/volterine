//! What of a column a scope frames: the values the signal spends its time at. The least and the greatest alone would let
//! one spike set the scale and flatten what is looked for.

/// The share of the time left out at each end to find where the signal spends it.
const SLIVER: f64 = 0.02;

/// How far past that, in its own size, a value may stand and still be framed.
const REACH: f64 = 0.5;

/// Below this share of all the values reach, the signal rests at one level and what leaves it is what there is to see.
const AT_REST: f64 = 0.05;

/// The times a resting signal must leave its level one way for that to be the signal and no accident.
const REPEATS: usize = 2;

/// By how much of the usual gap between its returns a peak that comes at a period may be early or late.
const REGULAR: f64 = 0.25;

/// Departures closer than this share of the longest gap are one return, as the swings of one ringing are.
const ONE_RETURN: f64 = 0.25;

/// By how much of the frame the two halves of the time may differ in a signal that has settled.
const SETTLED: f64 = 0.1;

/// The frame of a column.
#[derive(Debug, Clone, Copy, PartialEq)]
pub(crate) struct Framing {
    /// The least and the greatest value to be on the screen.
    pub(crate) span: [f64; 2],
    /// Whether the two halves of the time measured have the same frame.
    pub(crate) settled: bool,
}

/// One value and the time it was held.
#[derive(Debug, Clone, Copy)]
struct Held {
    /// When.
    at: f64,
    /// The value.
    value: f64,
    /// For how long.
    time: f64,
    /// Whether in the later half of the time measured.
    late: bool,
}

/// Where a signal spends its time, and all it reaches.
#[derive(Debug, Clone, Copy)]
struct Spent {
    /// Under this it is a sliver of the time.
    low: f64,
    /// Over this too.
    high: f64,
    /// From the least value to the greatest.
    whole: f64,
}

/// A side of a signal: over what it mostly is, or under it. Values are turned so that further out is greater.
#[derive(Debug, Clone, Copy)]
struct Side {
    /// What a value is multiplied by, so that further out is greater.
    turn: f64,
}

impl Side {
    /// Over what the signal mostly is.
    const UPPER: Side = Side { turn: 1.0 };
    /// Under it.
    const LOWER: Side = Side { turn: -1.0 };

    /// The end of the frame on this side, of `sorted` by value, in the `rows` in order, that spend their time as
    /// `spent` says.
    fn end(self, sorted: &[Held], rows: &[Held], spent: Spent) -> f64 {
        let turned = |value: f64| value * self.turn;
        let edge = turned(spent.low).max(turned(spent.high));
        let all = sorted.iter().map(|held| turned(held.value));
        let extreme = all.clone().fold(edge, f64::max);
        let core = spent.high - spent.low;
        let near = edge + REACH * core;
        if extreme <= near {
            return self.turn * extreme;
        }
        let halfway = f64::midpoint(edge, extreme);
        let beyond = |held: &Held| turned(held.value) > halfway;
        // A level just taken is no accident, however short yet.
        let stays = rows.last().is_some_and(beyond);
        let rests = core <= AT_REST * spent.whole;
        // What comes back at a period is the signal; only what does not repeat is a rare peak.
        let departures = Side::departures(rows, beyond);
        if stays || (rests && departures.len() >= REPEATS) || Side::periodic(&departures) {
            return self.turn * extreme;
        }
        self.turn * all.filter(|value| *value <= near).fold(edge, f64::max)
    }

    /// The instants at which the rows went beyond.
    fn departures(rows: &[Held], beyond: impl Fn(&Held) -> bool) -> Vec<f64> {
        let mut out = false;
        let mut departures = Vec::new();
        for held in rows {
            let now = beyond(held);
            if now && !out {
                departures.push(held.at);
            }
            out = now;
        }
        departures
    }

    /// Whether three returns or more came at a regular period.
    fn periodic(departures: &[f64]) -> bool {
        let gaps = departures
            .windows(2)
            .filter_map(|pair| Some(pair.get(1)? - pair.first()?));
        let longest = gaps.fold(0.0_f64, f64::max);
        let mut returns: Vec<f64> = Vec::new();
        let mut before = f64::NEG_INFINITY;
        for at in departures {
            if at - before > ONE_RETURN * longest {
                returns.push(*at);
            }
            before = *at;
        }
        let mut gaps: Vec<f64> = returns
            .windows(2)
            .filter_map(|pair| Some(pair.get(1)? - pair.first()?))
            .collect();
        gaps.sort_by(f64::total_cmp);
        let usual = gaps.get(gaps.len() / 2).copied().unwrap_or_default();
        gaps.len() >= 2 && gaps.iter().all(|gap| (gap - usual).abs() <= REGULAR * usual)
    }
}

impl Framing {
    /// The frame of `values` at `places`; none where no value is a number.
    pub(crate) fn of(places: &[f64], values: &[f64]) -> Option<Framing> {
        let rows = Framing::held(places, values);
        let mut sorted = rows.clone();
        sorted.sort_by(|one, other| one.value.total_cmp(&other.value));
        let span = Framing::frame(&sorted, &rows)?;
        let [early, late] = [false, true].map(|late| {
            let half = |held: &&Held| held.late == late;
            let sorted: Vec<Held> = sorted.iter().filter(half).copied().collect();
            let rows: Vec<Held> = rows.iter().filter(half).copied().collect();
            Framing::frame(&sorted, &rows)
        });
        let room = SETTLED * (span[1] - span[0]);
        let settled = early
            .zip(late)
            .is_none_or(|(early, late)| (0..2).all(|end| (early[end] - late[end]).abs() <= room));
        Some(Framing { span, settled })
    }

    /// Each finite value with the time it was held: half of the way to the rows on both sides of it.
    fn held(places: &[f64], values: &[f64]) -> Vec<Held> {
        let last = places.len().saturating_sub(1);
        let half = places
            .first()
            .zip(places.last())
            .map(|(from, to)| f64::midpoint(*from, *to));
        places
            .iter()
            .enumerate()
            .zip(values)
            .filter(|(_, value)| value.is_finite())
            .map(|((row, at), value)| Held {
                at: *at,
                value: *value,
                time: (places[(row + 1).min(last)] - places[row.saturating_sub(1)]) / 2.0,
                late: half.is_some_and(|half| *at >= half),
            })
            .collect()
    }

    /// The frame of the `rows`, which `sorted` has by value.
    fn frame(sorted: &[Held], rows: &[Held]) -> Option<[f64; 2]> {
        let (least, greatest) = (sorted.first()?.value, sorted.last()?.value);
        let all: f64 = sorted.iter().map(|held| held.time).sum();
        let after = |share: f64| {
            let mut time = 0.0;
            let found = sorted.iter().find(|held| {
                time += held.time;
                time > share * all
            });
            found.map_or(greatest, |held| held.value)
        };
        let spent = Spent {
            low: after(SLIVER),
            high: after(1.0 - SLIVER),
            whole: greatest - least,
        };
        Some([
            Side::LOWER.end(sorted, rows, spent),
            Side::UPPER.end(sorted, rows, spent),
        ])
    }
}

#[cfg(test)]
mod tests {
    use super::Framing;

    /// Ten thousand rows of one second, each what `signal` is at its share of it.
    struct Made;

    impl Made {
        fn framed(signal: impl Fn(u32) -> f64) -> Framing {
            let places: Vec<f64> = (0..10_000).map(|row| f64::from(row) * 1e-4).collect();
            let values: Vec<f64> = (0..10_000).map(signal).collect();
            Framing::of(&places, &values).expect("numbers")
        }

        fn near(framing: Framing, least: f64, greatest: f64) {
            let [low, high] = framing.span;
            let room = 0.05 * (greatest - least).max(0.1);
            assert!(
                (low - least).abs() <= room && (high - greatest).abs() <= room,
                "{framing:?}"
            );
        }
    }

    #[test]
    fn a_rare_peak_is_left_out_and_a_signal_made_of_slivers_is_framed_whole() {
        let sine = |row: u32| (f64::from(row) * std::f64::consts::TAU / 1000.0).sin();
        // A start-up spike on a sine, and one on a level at rest.
        Made::near(
            Made::framed(|row| if (10..14).contains(&row) { 48.0 } else { sine(row) }),
            -1.0,
            1.0,
        );
        Made::near(
            Made::framed(|row| if (10..14).contains(&row) { 48.0 } else { 5.0 }),
            5.0,
            5.0,
        );
        // A PWM of 12 V with a ring to 48 V at each rise: it comes back at every period, so it is the signal.
        let pwm = |row: u32| match (row % 1000, (row % 1000) < 400) {
            (0..3, _) => 48.0,
            (_, true) => 12.0,
            (_, false) => 0.0,
        };
        Made::near(Made::framed(pwm), 0.0, 48.0);
        // A pulse of one in a hundred on a ripple of noise, and two strays that keep no time.
        let noise = |row: u32| f64::from(row.wrapping_mul(2_654_435_761) >> 16) / 32768.0 - 1.0;
        let pulsed = |row: u32| 0.2 * noise(row) + if row % 2000 < 20 { 5.0 } else { 0.0 };
        Made::near(Made::framed(pulsed), -0.2, 5.2);
        let strays = |row: u32| {
            0.2 * noise(row)
                + if [100, 300, 8000].contains(&(row / 10 * 10)) {
                    5.0
                } else {
                    0.0
                }
        };
        Made::near(Made::framed(strays), -0.2, 0.2);
        // A pulse of one in a hundred, a burst in a long quiet, a square wave, a ramp, a sine and a flat line.
        Made::near(Made::framed(|row| if row % 1000 < 10 { 5.0 } else { 0.0 }), 0.0, 5.0);
        let burst = |row: u32| {
            if (5000..5100).contains(&row) {
                sine(row * 50)
            } else {
                0.0
            }
        };
        Made::near(Made::framed(burst), -1.0, 1.0);
        Made::near(Made::framed(|row| if row % 1000 < 500 { 5.0 } else { -5.0 }), -5.0, 5.0);
        Made::near(Made::framed(|row| f64::from(row) * 1e-4), 0.0, 1.0);
        Made::near(Made::framed(sine), -1.0, 1.0);
        Made::near(Made::framed(|_| 3.3), 3.3, 3.3);
        // A step late in the time: the level taken is framed though it is a sliver yet.
        Made::near(Made::framed(|row| if row < 9900 { 0.0 } else { 5.0 }), 0.0, 5.0);
    }

    #[test]
    fn a_signal_still_moving_is_told_as_not_settled() {
        let slow = Made::framed(|row| 5.0 * (1.0 - (-f64::from(row) / 5000.0).exp()));
        assert!(!slow.settled, "{slow:?}");
        assert!(Made::framed(|row| f64::from(row % 100)).settled);
    }
}
