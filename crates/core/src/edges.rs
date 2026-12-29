//! The edges of the waveform of a source, on which a run in time takes more than their two corners: no step moves the
//! source by more than a part of its whole swing, so a small segment costs little and a flat one nothing. Which params
//! of a waveform say its edges is data of the catalog; no waveform is named here.

use crate::catalog::EdgeRule;
use crate::design::Params;
use crate::quantity::Quantity;

/// The steps of the whole swing of a source.
const SWING_PARTS: f64 = 200.0;

/// A ramp of a source, which may repeat.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Edge {
    /// When it first starts, in seconds.
    pub start: f64,
    /// How long it lasts.
    pub length: f64,
    /// The time between one and the next; 0 for an edge that comes once.
    pub period: f64,
    /// How many come; 0 for no end of them.
    pub count: u64,
    /// The largest step while it lasts.
    pub step: f64,
}

impl Edge {
    /// The edges `rule` finds in `params`; none where a param is left out or is no number, which other checks tell.
    pub fn of(rule: &EdgeRule, params: &Params) -> Vec<Edge> {
        let number = |name: &String| {
            let text = params.get(name)?;
            Quantity::read(text).map(|quantity| quantity.value())
        };
        match rule {
            EdgeRule::Train([delay, rise, width, fall, period, count]) => {
                let delay = number(delay).unwrap_or(0.0);
                let period = number(period).unwrap_or(0.0);
                let count = number(count).map_or(0, Edge::counted);
                let rising = number(rise).map(|length| (delay, length));
                let falling = number(rise)
                    .zip(number(width))
                    .zip(number(fall))
                    .map(|((rise, width), length)| (delay + rise + width, length));
                rising
                    .into_iter()
                    .chain(falling)
                    .map(|(start, length)| Edge {
                        start,
                        length,
                        period,
                        count,
                        step: length / SWING_PARTS,
                    })
                    .filter(|edge| edge.length > 0.0)
                    .collect()
            }
            EdgeRule::Points([points, delay, repeat]) => {
                let delay = number(delay).unwrap_or(0.0);
                let points = params.get(points).map(|text| Edge::points(text)).unwrap_or_default();
                Edge::between(&points, delay, number(repeat))
            }
        }
    }

    /// The segments of `points` whose value changes; those from the time `repeat` on come again and again.
    fn between(points: &[(f64, f64)], delay: f64, repeat: Option<f64>) -> Vec<Edge> {
        let last = points.last().map_or(0.0, |point| point.0);
        let (least, most) = points
            .iter()
            .fold((f64::INFINITY, f64::NEG_INFINITY), |(least, most), point| {
                (least.min(point.1), most.max(point.1))
            });
        points
            .windows(2)
            .filter_map(|pair| {
                let [(from, low), (to, high)] = pair else {
                    return None;
                };
                let again = repeat
                    .filter(|repeat| from >= repeat)
                    .map_or(0.0, |repeat| last - repeat);
                // A segment that moves the source by no more than one step's part needs no step of its own.
                let steps = SWING_PARTS * (high - low).abs() / (most - least);
                (steps > 1.0 && to > from).then_some(Edge {
                    start: delay + from,
                    length: to - from,
                    period: again,
                    count: 0,
                    step: (to - from) / steps,
                })
            })
            .collect()
    }

    /// The times and values of `t v, t v, ...`.
    fn points(text: &str) -> Vec<(f64, f64)> {
        text.split(',')
            .filter_map(|pair| {
                let mut numbers = pair.split_whitespace().filter_map(Quantity::read);
                Some((numbers.next()?.value(), numbers.next()?.value()))
            })
            .collect()
    }

    /// A count as a whole number.
    fn counted(value: f64) -> u64 {
        format!("{:.0}", value.max(0.0)).parse().unwrap_or_default()
    }
}
