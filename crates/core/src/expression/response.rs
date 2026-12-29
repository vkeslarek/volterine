//! Measurements of a frequency response: its greatest gain, its -3 dB width, where it crosses unity and its margins.
//! Between rows the gain in decibels and the phase are straight lines over the scale, logarithmic when it is.

use crate::expression::value::Complex;

/// A response over frequencies that grow.
#[derive(Debug, Clone, PartialEq)]
pub struct Response {
    /// The frequencies.
    frequency: Vec<f64>,
    /// The gain of each in decibels.
    decibels: Vec<f64>,
    /// The phase of each in degrees, without jumps of a turn.
    degrees: Vec<f64>,
    /// Whether the straight lines are over the logarithm of the frequency.
    logarithmic: bool,
}

impl Response {
    /// The response of `values` at `frequency`, within `range` when one is given.
    pub fn over(
        frequency: &[f64],
        values: &[Complex],
        logarithmic: bool,
        range: Option<[f64; 2]>,
    ) -> Result<Response, String> {
        let [from, to] = range.map_or([f64::NEG_INFINITY, f64::INFINITY], |[one, two]| {
            [one.min(two), one.max(two)]
        });
        let mut rows: Vec<(f64, Complex)> = frequency.iter().copied().zip(values.iter().copied()).collect();
        rows.sort_by(|one, two| one.0.total_cmp(&two.0));
        rows.retain(|row| row.0 >= from && row.0 <= to);
        if rows.len() < 2 {
            return Err("There are fewer than two frequencies in this range.".to_string());
        }
        if rows.iter().any(|row| !row.1.magnitude().is_finite()) {
            return Err("The response is not finite everywhere in this range.".to_string());
        }
        let mut degrees = Vec::with_capacity(rows.len());
        let mut last = 0.0;
        for (place, row) in rows.iter().enumerate() {
            let phase = row.1.degrees();
            let turned = if place == 0 {
                phase
            } else {
                phase + 360.0 * ((last - phase) / 360.0).round()
            };
            degrees.push(turned);
            last = turned;
        }
        Ok(Response {
            frequency: rows.iter().map(|row| row.0).collect(),
            decibels: rows.iter().map(|row| 20.0 * row.1.magnitude().log10()).collect(),
            degrees,
            logarithmic: logarithmic && rows.first().is_some_and(|row| row.0 > 0.0),
        })
    }

    /// The greatest gain in decibels.
    pub fn gain(&self) -> f64 {
        self.decibels.iter().copied().fold(f64::NEG_INFINITY, f64::max)
    }

    /// The frequency at `share` of the way from row `place` to the next.
    fn between(&self, place: usize, share: f64) -> f64 {
        let (one, two) = (self.frequency[place], self.frequency[place + 1]);
        if self.logarithmic {
            one * (two / one).powf(share)
        } else {
            one + (two - one) * share
        }
    }

    /// Where `values` first passes `level` going through the pairs of rows `places`: the row and the share of the way.
    fn passing(values: &[f64], level: f64, places: impl Iterator<Item = usize>) -> Option<(usize, f64)> {
        let mut places = places;
        places.find_map(|place| {
            let (one, two) = (values[place] - level, values[place + 1] - level);
            let across = (one > 0.0 && two <= 0.0) || (one < 0.0 && two >= 0.0);
            let share = if one.is_finite() && two.is_finite() {
                one / (one - two)
            } else if one.is_finite() {
                0.0
            } else {
                1.0
            };
            across.then_some((place, share))
        })
    }

    /// The width between the frequencies 3 dB under the greatest gain, around it.
    pub fn bandwidth(&self) -> Result<f64, String> {
        let gain = self.gain();
        if !gain.is_finite() {
            return Err("The response is nought everywhere.".to_string());
        }
        // Half the power.
        let level = gain - 10.0 * 2.0_f64.log10();
        let peak = self.decibels.iter().position(|value| *value == gain).unwrap_or(0);
        let last = self.decibels.len() - 1;
        let upper =
            Response::passing(&self.decibels, level, peak..last).map(|(place, share)| self.between(place, share));
        let lower =
            Response::passing(&self.decibels, level, (0..peak).rev()).map(|(place, share)| self.between(place, share));
        match (lower, upper) {
            (lower, Some(upper)) => Ok(upper - lower.unwrap_or(0.0)),
            (Some(lower), None) => Err(format!(
                "The gain falls 3 dB only below its greatest, at {lower:.4e} Hz: there is no upper -3 dB point."
            )),
            (None, None) => Err("There is no -3 dB point: the gain never falls 3 dB below its greatest.".to_string()),
        }
    }

    /// The row and share where the gain first falls through 0 dB.
    fn unity(&self) -> Result<(usize, f64), String> {
        let last = self.decibels.len() - 1;
        let falls = (0..last).filter(|place| self.decibels[*place] >= 0.0 && self.decibels[*place + 1] < 0.0);
        let found =
            Response::passing(&self.decibels, 0.0, falls).or_else(|| Response::passing(&self.decibels, 0.0, 0..last));
        found.ok_or_else(|| "The gain never crosses 0 dB in this range.".to_string())
    }

    /// The frequency where the gain is one.
    pub fn unity_gain_frequency(&self) -> Result<f64, String> {
        self.unity().map(|(place, share)| self.between(place, share))
    }

    /// 180 degrees and the phase where the gain is one, within half a turn.
    pub fn phase_margin(&self) -> Result<f64, String> {
        let (place, share) = self.unity()?;
        let phase = self.degrees[place] + (self.degrees[place + 1] - self.degrees[place]) * share;
        let margin = (180.0 + phase).rem_euclid(360.0);
        Ok(if margin > 180.0 { margin - 360.0 } else { margin })
    }

    /// The gain below one where the phase first reaches -180 degrees, in decibels.
    pub fn gain_margin(&self) -> Result<f64, String> {
        // Turns past the first -180: the same direction of feedback.
        let turns: Vec<f64> = self
            .degrees
            .iter()
            .map(|phase| ((phase + 180.0) / 360.0).floor())
            .collect();
        let place = (0..turns.len() - 1)
            .find(|place| turns[*place] != turns[*place + 1])
            .ok_or_else(|| "The phase never reaches -180 degrees in this range.".to_string())?;
        let level = turns[place].max(turns[place + 1]) * 360.0 - 180.0;
        let share = (level - self.degrees[place]) / (self.degrees[place + 1] - self.degrees[place]);
        let gain = self.decibels[place] + (self.decibels[place + 1] - self.decibels[place]) * share;
        Ok(-gain)
    }
}
