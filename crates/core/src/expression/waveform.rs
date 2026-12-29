//! Measurements of a real curve over a range: averages, crossings and edges, each on the computed points with straight
//! lines between them.
//!
//! The levels of a curve are where it dwells: of each half of its values, the band it spends most time in, when that band
//! holds a clear share of the range and is not the outermost one; else the extreme. The troughs of a ringing are passed
//! through too quickly to count. A square wave that overshoots keeps
//! its flat levels, and a sine or a ramp keeps its extremes. An edge is a whole passage from 10 % to 90 % of the step
//! between the levels, or back; a falling edge is a rising one of the curve turned upside down.

/// The bands of a curve's values that its levels are looked for in.
const BANDS: usize = 256;
/// The share of the time of the range that a band must hold to be a level.
const DWELL: f64 = 0.05;
/// The least swing that counts as one, as a share of the distance between the least and the greatest value, so that
/// noise makes none.
const SWING: f64 = 0.05;
/// What is said of a duty whose swings pass their middle at times further apart than periods that are alike.
const TORN: &str = "The curve rings through the middle of its swings: the duty may be of the ring, not of the wave.";
/// A swing inside two others is ringing or noise on them when it is under this share of the larger one,
const INNER: f64 = 0.5;
/// and under this share of the smaller one: a pulse, whose two swings are alike, is none.
const UNLIKE: f64 = 0.9;
/// The whole periods it takes to say that a curve repeats,
const REPEATS: usize = 3;
/// and how far from their mean, as a share of it, each may be.
const ALIKE: f64 = 0.01;
/// How far a curve that repeats is from itself one period later, on the mean, as a share of the distance between its least
/// and its greatest value.
const ANOTHER: f64 = 0.25;
/// How many more periods, as a share, the swings count than the passes of the middle when they count cycles inside one.
const APART: f64 = 0.5;
/// How far past its middle, as a share of the step between its levels, a curve goes for a pass of it to count.
const HYSTERESIS: f64 = 0.05;
/// The last part of a range that a settled curve keeps within its band.
const TAIL: f64 = 0.1;

/// The rows of a curve in a range, the scale growing.
#[derive(Debug, Clone, PartialEq)]
pub struct Points {
    /// The scale.
    pub x: Vec<f64>,
    /// The curve.
    pub y: Vec<f64>,
}

/// One whole edge: when it passes 10 %, half and 90 % of its step.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Edge {
    /// Where it leaves the level it came from.
    pub start: f64,
    /// Where it is half way.
    pub middle: f64,
    /// Where it arrives.
    pub end: f64,
}

/// What whole periods give: a number, and what is to be said of periods that differ.
#[derive(Debug, Clone, PartialEq)]
pub struct Periodic {
    /// The number.
    pub number: f64,
    /// What a mean over uneven periods hides.
    pub note: Option<String>,
}

/// Where a curve turns from rising to falling or back.
#[derive(Debug, Clone, Copy)]
struct Turn {
    /// Its row.
    row: usize,
    /// Whether it is a top.
    top: bool,
    /// Whether the curve is seen on both sides of it: an end of the range is not, and times no rise or fall.
    real: bool,
}

/// When the rises and the falls of a curve are, and how far each goes when it is told.
#[derive(Default)]
struct Passes {
    /// The rises.
    up: Vec<f64>,
    /// The falls.
    down: Vec<f64>,
    /// How far each rise goes.
    rises: Vec<f64>,
    /// How far each fall goes.
    falls: Vec<f64>,
    /// The longest that a swing took from its first pass of its middle to its last: within it, where the swing is half
    /// way cannot be told.
    loose: f64,
}

/// The whole periods of one way of counting them.
struct Periods {
    /// Where each starts, and the last ends.
    starts: Vec<f64>,
    /// The passes the other way.
    back: Vec<f64>,
    /// How far the passes that start them go, when it is told.
    sizes: Vec<f64>,
    /// Whether they are counted from one fall to the next.
    falling: bool,
    /// The longest time within which one of their passes could not be told.
    loose: f64,
}

impl Periods {
    /// The periods of `passes`, from rise to rise when there are two rises, else from fall to fall; none without a
    /// whole one.
    fn of(passes: Passes) -> Option<Periods> {
        let (falling, loose) = (passes.up.len() < 2, passes.loose);
        let (starts, back, sizes) = if falling {
            (passes.down, passes.up, passes.falls)
        } else {
            (passes.up, passes.down, passes.rises)
        };
        (starts.len() >= 2).then_some(Periods {
            starts,
            back,
            sizes,
            falling,
            loose,
        })
    }

    /// The mean period: the time of the whole ones over their count.
    fn mean(&self) -> f64 {
        let span = self.starts.last().copied().unwrap_or(0.0) - self.starts.first().copied().unwrap_or(0.0);
        span / (self.starts.len() - 1) as f64
    }

    /// The length of each.
    fn lengths(&self) -> impl Iterator<Item = f64> + '_ {
        self.starts.windows(2).map(|pair| pair[1] - pair[0])
    }

    /// The share of them that the curve is high.
    fn share(&self) -> Result<f64, String> {
        let (mut first, mut whole) = (0.0, 0.0);
        for pair in self.starts.windows(2) {
            let turn = self.back.get(self.back.partition_point(|at| *at <= pair[0]));
            let turn = turn.ok_or_else(|| "A period has no pass back.".to_string())?;
            first += turn - pair[0];
            whole += pair[1] - pair[0];
        }
        let share = first / whole;
        Ok(if self.falling { 1.0 - share } else { share })
    }

    /// Whether there are enough of them, all alike, for the curve to repeat.
    fn repeat(&self) -> bool {
        let mean = self.mean();
        self.starts.len() > REPEATS && self.lengths().all(|length| (length - mean).abs() <= ALIKE * mean)
    }

    /// Whether the passes that start them are of one size, or die away.
    fn steady(&self) -> bool {
        let least = self.sizes.iter().copied().fold(f64::INFINITY, f64::min);
        let greatest = self.sizes.iter().copied().fold(0.0, f64::max);
        greatest <= 2.0 * least || self.sizes.windows(2).all(|pair| pair[1] <= pair[0])
    }

    /// What is said of a mean that nothing bears out.
    fn note(&self) -> String {
        let shortest = self.lengths().fold(f64::INFINITY, f64::min);
        let longest = self.lengths().fold(0.0, f64::max);
        let said = if self.starts.len() > REPEATS {
            "The curve does not repeat evenly"
        } else {
            "There are too few periods to tell whether the curve repeats"
        };
        let (shortest, longest) = (format!("{shortest:.3e}"), format!("{longest:.3e}"));
        if shortest == longest {
            return format!("{said}, about {shortest} s each: this is the mean over the whole ones.");
        }
        format!("{said}, from {shortest} s to {longest} s: this is the mean over the whole ones.")
    }
}

/// The two levels of a curve.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Levels {
    /// The lower.
    pub low: f64,
    /// The higher.
    pub high: f64,
}

/// What is said beside a total of noise whose spectrum is too coarsely sampled to be trusted.
pub const COARSE_NOISE: &str = "A peak may lie between the points of the spectrum: raise the points per decade.";

impl Points {
    /// The rows of `y` on `x` between `range`, its ends on the straight line between rows; all rows without a range. A
    /// scale that falls is turned round.
    pub fn over(x: &[f64], y: &[f64], range: Option<[f64; 2]>) -> Result<Points, String> {
        let mut x = x.to_vec();
        let mut y = y.to_vec();
        if x.first() > x.last() {
            x.reverse();
            y.reverse();
        }
        let (Some(&first), Some(&last)) = (x.first(), x.last()) else {
            return Err("The result has no rows.".to_string());
        };
        let [from, to] = range.map_or([first, last], |[one, two]| [one.min(two), one.max(two)]);
        let (from, to) = (from.max(first), to.min(last));
        if from > to {
            return Err("The cursors are outside the curve.".to_string());
        }
        let start = x.partition_point(|at| *at < from);
        let stop = x.partition_point(|at| *at <= to);
        let mut points = Points {
            x: Vec::with_capacity(stop - start + 2),
            y: Vec::with_capacity(stop - start + 2),
        };
        let mut push = |at: f64, value: f64| {
            points.x.push(at);
            points.y.push(value);
        };
        let between = |place: usize, at: f64| {
            let share = (at - x[place - 1]) / (x[place] - x[place - 1]);
            y[place - 1] + (y[place] - y[place - 1]) * share
        };
        if start > 0 && x.get(start).is_some_and(|at| *at > from) {
            push(from, between(start, from));
        }
        for place in start..stop {
            push(x[place], y[place]);
        }
        if stop < x.len() && stop > 0 && x[stop - 1] < to {
            push(to, between(stop, to));
        }
        if let Some(place) = points.y.iter().position(|value| !value.is_finite()) {
            return Err(format!("The curve has no finite value at {:.3e}.", points.x[place]));
        }
        Ok(points)
    }

    /// The least value.
    pub fn minimum(&self) -> f64 {
        self.y.iter().copied().fold(f64::INFINITY, f64::min)
    }

    /// The greatest value.
    pub fn maximum(&self) -> f64 {
        self.y.iter().copied().fold(f64::NEG_INFINITY, f64::max)
    }

    /// The length of the range.
    fn width(&self) -> f64 {
        self.x.last().copied().unwrap_or(0.0) - self.x.first().copied().unwrap_or(0.0)
    }

    /// The segments as `(length, value at the start, value at the end)`.
    fn segments(&self) -> impl Iterator<Item = (f64, f64, f64)> + '_ {
        let pairs = self.x.windows(2).zip(self.y.windows(2));
        pairs.map(|(x, y)| (x[1] - x[0], y[0], y[1]))
    }

    /// The mean over the range, each row weighted by the length it stands for.
    pub fn mean(&self) -> Result<f64, String> {
        let sum: f64 = self
            .segments()
            .map(|(length, one, two)| length * (one + two) / 2.0)
            .sum();
        self.averaged(sum)
    }

    /// The root of the mean of the square, exact for straight lines between rows.
    pub fn rms(&self) -> Result<f64, String> {
        let square = |(length, one, two): (f64, f64, f64)| length * (one * one + one * two + two * two) / 3.0;
        let sum: f64 = self.segments().map(square).sum();
        self.averaged(sum).map(f64::sqrt)
    }

    /// `sum` over the length of the range.
    fn averaged(&self, sum: f64) -> Result<f64, String> {
        if self.width() > 0.0 {
            Ok(sum / self.width())
        } else {
            Err("The range has no length to take a mean over.".to_string())
        }
    }

    /// The value at `at`.
    pub fn value_at(&self, at: f64) -> Result<f64, String> {
        let after = self.x.partition_point(|each| *each < at);
        match (after, self.x.get(after)) {
            (_, Some(&here)) if here == at => Ok(self.y[after]),
            (0, _) | (_, None) => Err(format!("{at:e} is outside the curve.")),
            (_, Some(&here)) => {
                let share = (at - self.x[after - 1]) / (here - self.x[after - 1]);
                Ok(self.y[after - 1] + (self.y[after] - self.y[after - 1]) * share)
            }
        }
    }

    /// Where the curve passes `level`, either way, in order. A row on the level counts when the curve goes on across.
    pub fn crossings(&self, level: f64) -> Vec<f64> {
        let mut found = Vec::new();
        let mut last: Option<(f64, f64)> = None;
        let mut touched: Option<f64> = None;
        for (&at, &value) in self.x.iter().zip(&self.y) {
            let over = value - level;
            if over == 0.0 {
                touched.get_or_insert(at);
                continue;
            }
            if let Some((before, was)) = last
                && (was > 0.0) != (over > 0.0)
            {
                found.push(touched.unwrap_or_else(|| before + (at - before) * was / (was - over)));
            }
            last = Some((at, over));
            touched = None;
        }
        found
    }

    /// The least value and the distance to the greatest, refused for a curve that does not move.
    fn span(&self) -> Result<(f64, f64), String> {
        let (least, greatest) = (self.minimum(), self.maximum());
        let span = greatest - least;
        if span <= 1e-9 * greatest.abs().max(least.abs()) || span <= 0.0 {
            return Err("The curve is flat in this range: it has no edges.".to_string());
        }
        Ok((least, span))
    }

    /// The time the curve spends in each band of its values, and that time by the value.
    fn bands(&self, least: f64, span: f64) -> ([f64; BANDS], [f64; BANDS]) {
        let mut time = [0.0; BANDS];
        let mut held = [0.0; BANDS];
        let band = |value: f64| (((value - least) / span * BANDS as f64) as usize).min(BANDS - 1);
        for (length, one, two) in self.segments() {
            // A segment's time goes to the bands it passes, in equal shares.
            let (from, to) = (band(one.min(two)), band(one.max(two)));
            let share = length / (to - from + 1) as f64;
            for place in from..=to {
                time[place] += share;
                held[place] +=
                    share * (least + span * (place as f64 + 0.5) / BANDS as f64).clamp(one.min(two), one.max(two));
            }
        }
        (time, held)
    }

    /// The values the curve rests about: it is above each for half the time it spends in that half of its range.
    fn rests(&self) -> Result<Levels, String> {
        let (least, span) = self.span()?;
        let (time, _) = self.bands(least, span);
        let rest = |from: usize, to: usize| {
            let half = time[from..to].iter().sum::<f64>() / 2.0;
            let mut sum = 0.0;
            let under = time[from..to].iter().take_while(|time| {
                sum += **time;
                sum < half
            });
            least + span * ((from + under.count()) as f64 + 0.5) / BANDS as f64
        };
        Ok(Levels {
            low: rest(0, BANDS / 2),
            high: rest(BANDS / 2, BANDS),
        })
    }

    /// The levels the curve dwells at.
    pub fn levels(&self) -> Result<Levels, String> {
        let (least, span) = self.span()?;
        let greatest = self.maximum();
        let (time, held) = self.bands(least, span);
        let level = |from: usize, to: usize, extreme: f64| {
            let fullest = (from..to)
                .max_by(|one, two| time[*one].total_cmp(&time[*two]))
                .unwrap_or(from);
            let outermost = fullest == 0 || fullest == BANDS - 1;
            if outermost || time[fullest] <= DWELL * self.width() {
                extreme
            } else {
                held[fullest] / time[fullest]
            }
        };
        Ok(Levels {
            low: level(0, BANDS / 2, least),
            high: level(BANDS / 2, BANDS, greatest),
        })
    }

    /// The whole rising edges between `levels`.
    pub fn rises(&self, levels: Levels) -> Vec<Edge> {
        Points::rising(&self.x, self.y.iter().copied(), levels.low, levels.high)
    }

    /// The whole falling edges between `levels`: the rising ones of the curve turned upside down.
    pub fn falls(&self, levels: Levels) -> Vec<Edge> {
        Points::rising(&self.x, self.y.iter().map(|value| -value), -levels.high, -levels.low)
    }

    /// The rising edges of `y` on `x` from `low` to `high`.
    fn rising(x: &[f64], mut y: impl Iterator<Item = f64>, low: f64, high: f64) -> Vec<Edge> {
        let step = high - low;
        let marks = [low + 0.1 * step, low + 0.5 * step, low + 0.9 * step];
        let mut edges = Vec::new();
        let (mut start, mut middle) = (None, None);
        let Some(mut was) = y.next() else {
            return edges;
        };
        let pairs = x.windows(2).zip(y);
        for (at, value) in pairs {
            let passes = |mark: f64| was <= mark && value > mark;
            let place = |mark: f64| at[0] + (at[1] - at[0]) * (mark - was) / (value - was);
            if passes(marks[0]) {
                start = Some(place(marks[0]));
                middle = None;
            }
            if passes(marks[1]) && middle.is_none() {
                middle = start.map(|_| place(marks[1]));
            }
            if value >= marks[2]
                && was < marks[2]
                && let (Some(from), Some(half)) = (start, middle)
            {
                edges.push(Edge {
                    start: from,
                    middle: half,
                    end: place(marks[2]),
                });
                start = None;
                middle = None;
            }
            was = value;
        }
        edges
    }

    /// Every change of a curve that holds its value between changes.
    pub fn changes(&self) -> Vec<Edge> {
        let pairs = self.y.windows(2).zip(self.x.iter().skip(1));
        let changed = pairs.filter(|(values, _)| values[0].to_bits() != values[1].to_bits());
        changed
            .map(|(_, &at)| Edge {
                start: at,
                middle: at,
                end: at,
            })
            .collect()
    }

    /// The first whole edge either way, by where it is half way.
    pub fn edges(&self) -> Result<Vec<Edge>, String> {
        let levels = self.levels()?;
        let mut edges = self.rises(levels);
        edges.extend(self.falls(levels));
        edges.sort_by(|one, two| one.middle.total_cmp(&two.middle));
        Ok(edges)
    }

    /// The length of the first rise, or of the first fall.
    pub fn transition(&self, falling: bool) -> Result<f64, String> {
        let levels = self.levels()?;
        let edges = if falling {
            self.falls(levels)
        } else {
            self.rises(levels)
        };
        let first = edges.first().ok_or_else(|| {
            let (way, from, to) = if falling { ("falls", 90, 10) } else { ("rises", 10, 90) };
            format!("The curve never {way} all the way from {from} % to {to} % of its levels in this range.")
        })?;
        Ok(first.end - first.start)
    }

    /// The turns of the curve, from one end of the range to the other: between the ends, where it has moved by `swing`
    /// or more to an extreme and then as much back.
    fn turns(&self, swing: f64) -> Vec<Turn> {
        let mut turns = Vec::new();
        let (mut low, mut high) = (0, 0);
        let mut rising = None;
        let turn = |row, top, real| Turn { row, top, real };
        for (row, &value) in self.y.iter().enumerate() {
            if value < self.y[low] {
                low = row;
            }
            if value > self.y[high] {
                high = row;
            }
            let (up, down) = (value - self.y[low] >= swing, self.y[high] - value >= swing);
            if up && rising != Some(true) {
                turns.push(turn(low, false, rising.is_some()));
                (rising, high) = (Some(true), row);
            } else if down && rising != Some(false) {
                turns.push(turn(high, true, rising.is_some()));
                (rising, low) = (Some(false), row);
            }
        }
        if let Some(rising) = rising {
            turns.push(turn(if rising { high } else { low }, rising, false));
        }
        turns
    }

    /// How far the curve goes between two turns.
    fn swing(&self, from: Turn, to: Turn) -> f64 {
        (self.y[to.row] - self.y[from.row]).abs()
    }

    /// `turns` without the swings inside larger ones: ringing after an edge and noise. The swings of a dying ring, each
    /// between a larger and a smaller one, stay. One pass, each turn taken up and out once at most.
    fn outer(&self, turns: &[Turn]) -> Vec<Turn> {
        let mut kept: Vec<Turn> = Vec::with_capacity(turns.len());
        for &turn in turns {
            kept.push(turn);
            while let [.., one, two, three, four] = kept[..] {
                let (before, inside, after) = (self.swing(one, two), self.swing(two, three), self.swing(three, four));
                if inside >= INNER * before.max(after) || inside >= UNLIKE * before.min(after) {
                    break;
                }
                kept.truncate(kept.len() - 3);
                kept.push(four);
            }
        }
        kept
    }

    /// When the curve is half way from the turn `from` to the turn `to`: the middle of the first and the last time it
    /// passes there, and how far apart those lie, as where a ring of one level goes through the middle of the swing.
    fn halfway(&self, from: Turn, to: Turn) -> Option<(f64, f64)> {
        let middle = (self.y[from.row] + self.y[to.row]) / 2.0;
        let passes = |row: &usize| (self.y[*row] <= middle) != (self.y[row + 1] <= middle);
        let place = |row: usize| {
            let (one, two) = (self.y[row], self.y[row + 1]);
            self.x[row] + (self.x[row + 1] - self.x[row]) * (middle - one) / (two - one)
        };
        let first = place((from.row..to.row).find(passes)?);
        let last = place((from.row..to.row).rfind(passes)?);
        Some(((first + last) / 2.0, last - first))
    }

    /// Each rise and each fall between two turns, timed where it is half way.
    fn swings(&self) -> Result<Passes, String> {
        let (_, span) = self.span()?;
        let mut passes = Passes::default();
        let turns = self.outer(&self.turns(SWING * span));
        for pair in turns.windows(2).filter(|pair| pair[0].real && pair[1].real) {
            let Some((at, loose)) = self.halfway(pair[0], pair[1]) else {
                continue;
            };
            passes.loose = passes.loose.max(loose);
            let (way, sizes) = if pair[1].top {
                (&mut passes.up, &mut passes.rises)
            } else {
                (&mut passes.down, &mut passes.falls)
            };
            way.push(at);
            sizes.push(self.swing(pair[0], pair[1]));
        }
        Ok(passes)
    }

    /// Where the curve passes the middle of `levels`: a pass counts once the curve has gone a little beyond, so that
    /// noise on the middle makes none.
    fn passes(&self, levels: Levels) -> Passes {
        let middle = (levels.low + levels.high) / 2.0;
        let beyond = HYSTERESIS * (levels.high - levels.low);
        let mut passes = Passes::default();
        let (mut high, mut rose, mut fell) = (None, None, None);
        for (at, value) in self.x.windows(2).zip(self.y.windows(2)) {
            let place = || at[0] + (at[1] - at[0]) * (middle - value[0]) / (value[1] - value[0]);
            if value[0] <= middle && value[1] > middle {
                rose = Some(place());
            }
            if value[0] >= middle && value[1] < middle {
                fell = Some(place());
            }
            if value[1] > middle + beyond && high != Some(true) {
                passes.up.extend(rose.take());
                high = Some(true);
            }
            if value[1] < middle - beyond && high != Some(false) {
                passes.down.extend(fell.take());
                high = Some(false);
            }
        }
        passes
    }

    /// Whether the curve is near itself one `period` later: evenly spaced passes alone do not show it, a ripple on a
    /// slower wave passing the middle as evenly on its way down as on its way up.
    fn comes_back(&self, period: f64) -> bool {
        let Ok((_, span)) = self.span() else {
            return false;
        };
        let (mut apart, mut whole) = (0.0, 0.0);
        for (x, y) in self.x.windows(2).zip(&self.y) {
            if let Ok(later) = self.value_at(x[0] + period) {
                apart += (x[1] - x[0]) * (later - y).abs();
                whole += x[1] - x[0];
            }
        }
        apart <= ANOTHER * span * whole
    }

    /// The periods of the curve, with what is to be said of them. A count stands when the curve repeats by it, its
    /// periods alike and the curve near itself one later: the passes of the middle of its levels, or the swings, which
    /// are of one size or die away. Where both do, the swings stand, a slope moving the passes of a level; unless they
    /// count half as many again, which are cycles inside the period. Where neither does, the passes of the middle are
    /// given with a note.
    fn periods(&self) -> Result<(Periods, Option<String>), String> {
        let middle = Periods::of(self.passes(self.levels()?));
        let repeats = |found: &Periods| found.repeat() && self.comes_back(found.mean());
        let swings = Periods::of(self.swings()?).filter(|found| found.steady() && repeats(found));
        let found = match (middle, swings) {
            (Some(middle), Some(swings)) if repeats(&middle) => {
                let near = (middle.mean() / swings.mean() - 1.0).abs() < APART;
                (if near { swings } else { middle }, None)
            }
            (Some(middle), _) if repeats(&middle) => (middle, None),
            (_, Some(swings)) => (swings, None),
            (Some(middle), None) => {
                let note = middle.note();
                (middle, Some(note))
            }
            (None, None) => {
                return Err(
                    "Less than one period in this range: it needs two passes of the middle the same way.".to_string(),
                );
            }
        };
        Ok(found)
    }

    /// The mean period.
    pub fn period(&self) -> Result<Periodic, String> {
        let (periods, note) = self.periods()?;
        Ok(Periodic {
            number: periods.mean(),
            note,
        })
    }

    /// The share of the whole periods that the curve is high, in percent.
    pub fn duty(&self) -> Result<Periodic, String> {
        let (periods, note) = self.periods()?;
        let share = periods.share()?;
        let rings = periods.loose > ALIKE * periods.mean() || self.rings_through(&periods, share)?;
        Ok(Periodic {
            number: 100.0 * share,
            note: note.or_else(|| rings.then(|| TORN.to_string())),
        })
    }

    /// Whether a curve that rings, turning more than twice a period, is high for another share of its `periods` than
    /// `share` when that is told from the values it rests about, which how far the ring goes does not move.
    fn rings_through(&self, periods: &Periods, share: f64) -> Result<bool, String> {
        let (_, span) = self.span()?;
        if self.turns(SWING * span).len() <= 2 * (periods.starts.len() + 1) {
            return Ok(false);
        }
        let rest = Periods::of(self.passes(self.rests()?)).map(|found| found.share());
        Ok(!matches!(rest, Some(Ok(rest)) if (rest - share).abs() <= ALIKE))
    }

    /// The value the curve ends at, the mean of its last tenth, with the step from where it began; refused unless that
    /// tenth stays within `band` of the step around it.
    fn settled(&self, band: f64) -> Result<(f64, f64), String> {
        let begun = self.y.first().copied().unwrap_or(0.0);
        let end = self.x.last().copied().unwrap_or(0.0);
        let from = end - TAIL * self.width();
        let tail = Points::over(&self.x, &self.y, Some([from, end]))?;
        let last = tail.mean()?;
        let step = last - begun;
        if step.abs() <= 1e-9 * last.abs().max(begun.abs()) {
            return Err("There is no step: the curve ends where it starts.".to_string());
        }
        let allowed = band * step.abs();
        if tail.y.iter().any(|value| (value - last).abs() > allowed) {
            return Err("The curve has not settled by the end of this range: run for longer.".to_string());
        }
        Ok((last, step))
    }

    /// How far beyond its final value the curve goes, in percent of the step.
    pub fn overshoot(&self) -> Result<f64, String> {
        let (last, step) = self.settled(0.02)?;
        let beyond = self
            .y
            .iter()
            .map(|value| (value - last) * step.signum())
            .fold(0.0, f64::max);
        Ok(100.0 * beyond / step.abs())
    }

    /// How long after the start the curve stays within `percent` of the step around its final value.
    pub fn settling(&self, percent: f64) -> Result<f64, String> {
        if !(percent > 0.0 && percent < 100.0) {
            return Err("The band is a percentage between 0 and 100.".to_string());
        }
        let (last, step) = self.settled(percent / 100.0)?;
        let allowed = percent / 100.0 * step.abs();
        let outside = self.y.iter().rposition(|value| (value - last).abs() > allowed);
        let Some(place) = outside else {
            return Ok(0.0);
        };
        let (one, two) = (self.y[place], self.y.get(place + 1).copied().unwrap_or(last));
        let edge = last + allowed * (one - last).signum();
        let share = if two == one {
            1.0
        } else {
            ((edge - one) / (two - one)).clamp(0.0, 1.0)
        };
        let entered = self.x[place] + (self.x.get(place + 1).copied().unwrap_or(self.x[place]) - self.x[place]) * share;
        Ok(entered - self.x.first().copied().unwrap_or(0.0))
    }

    /// Whether the powers of a noise spectrum are too far apart to be integrated: two neighbours more than ten times
    /// one another, or a top more than twice one of the points beside it, over which the sweep may have stepped.
    pub fn may_hide_a_peak(powers: impl Iterator<Item = f64>) -> bool {
        /// How many times one of two neighbouring powers may be the other.
        const APART: f64 = 10.0;
        /// How many times a top may be the lower of the two beside it.
        const SHARP: f64 = 2.0;
        let powers: Vec<f64> = powers.collect();
        let apart = |low: f64, high: f64, times: f64| low > 0.0 && high > times * low;
        let steps = powers
            .windows(2)
            .any(|pair| apart(pair[0].min(pair[1]), pair[0].max(pair[1]), APART));
        let tops = powers.windows(3).any(|three| {
            let top = three[1] >= three[0] && three[1] >= three[2];
            top && apart(three[0].min(three[2]), three[1], SHARP)
        });
        steps || tops
    }

    /// Whether these densities are too coarsely sampled for their total.
    pub fn coarse_density(&self) -> bool {
        Points::may_hide_a_peak(self.y.iter().map(|density| density * density))
    }

    /// The root of the integral of the square of a noise density, a power law between rows, as white and 1/f noise
    /// are: exact on a logarithmic sweep.
    pub fn total_of_density(&self) -> f64 {
        let rows = self.x.windows(2).zip(self.y.windows(2));
        let power = rows.map(|(x, y)| {
            let (one, two) = (y[0] * y[0], y[1] * y[1]);
            let straight = (x[1] - x[0]) * (one + two) / 2.0;
            if !(x[0] > 0.0 && one > 0.0 && two > 0.0 && x[1] > x[0]) {
                return straight;
            }
            let slope = (two / one).ln() / (x[1] / x[0]).ln();
            if (slope + 1.0).abs() < 1e-9 {
                one * x[0] * (x[1] / x[0]).ln()
            } else {
                (two * x[1] - one * x[0]) / (slope + 1.0)
            }
        });
        power.sum::<f64>().sqrt()
    }
}
