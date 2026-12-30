//! The smallest detail of a fast run: the fast step Piperine is given. It is the time of one pixel of the widest plot
//! unless the person types one, and never longer than the largest step of the run.

use serde::Serialize;

use crate::catalog::{Catalog, EdgeRule};
use crate::design::{Component, Design};
use crate::edges::Edge;
use crate::netlist::NaturalOrder;
use crate::quantity::Quantity;
use crate::time_step::{Fastest, RUN_PARTS, TimeStep};

/// The fewest and the most columns of a plot that a run is made for.
const COLUMNS: (usize, usize) = (500, 4000);

/// The fast steps to the shortest set period of a drawing: with fewer, a switching circuit ends at a wrong mean.
const PERIOD_STEPS: f64 = 10.0;

/// The columns where no plot of the transient is laid out.
const UNPLOTTED: usize = 1000;

/// The smallest detail a fast run is given.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct FastDetail {
    /// In seconds.
    pub step: f64,
    /// What the field says of it: the value and where it comes from.
    pub shown: String,
    /// The sources with a pulse, or a gap between two, that is shorter than the detail.
    pub warnings: Vec<String>,
    /// Why what is typed in the field cannot be the detail.
    pub problem: Option<String>,
}

/// The largest step of a run, and what says so.
struct Largest {
    /// In seconds.
    step: f64,
    /// What holds the run to it.
    from: String,
}

impl Largest {
    /// The largest step of a run of `stop` seconds over `design`: the one typed, else the one the drawing asks for,
    /// else a part of the run.
    fn of(design: &Design, catalog: &Catalog, stop: f64) -> Largest {
        let typed = Quantity::read(&design.run.transient.max_step).map(|quantity| quantity.value());
        if let Some(step) = typed {
            let from = "the largest step".to_string();
            return Largest { step, from };
        }
        let automatic = TimeStep::of(design, catalog, stop).step;
        match (automatic, Fastest::of(design, catalog)) {
            (Some(step), Some(fastest)) => Largest {
                step,
                from: fastest.from,
            },
            _ => Largest {
                step: stop / RUN_PARTS,
                from: "a hundredth of the run".to_string(),
            },
        }
    }
}

impl FastDetail {
    /// The detail of a run of `stop` seconds over `design`: `asked` when the person typed one, else one pixel of a plot
    /// `columns` device pixels wide, or the pixel of the screen of a live run when that is finer, and never more than a
    /// tenth of the shortest set period of the drawing.
    pub fn of(design: &Design, catalog: &Catalog, stop: f64, asked: Option<f64>, columns: Option<usize>) -> FastDetail {
        let asked = asked.filter(|step| *step > 0.0);
        let wide = columns.map_or(UNPLOTTED, |count| count.clamp(COLUMNS.0, COLUMNS.1));
        let wide = f64::from(u32::try_from(wide).unwrap_or(u32::MAX));
        let pixel = FastDetail::two_digits(stop / wide);
        let (wanted, origin) = match asked {
            Some(step) => (step, "as typed".to_string()),
            None => FastDetail::automatic(design, catalog, pixel, columns.is_some()),
        };
        let largest = Largest::of(design, catalog, stop);
        if wanted > largest.step {
            let step = largest.step;
            let shown = format!("held at {} by {}", Quantity::said(step, "s"), largest.from);
            let warnings = FastDetail::short(design, catalog, step);
            return FastDetail {
                step,
                shown,
                warnings,
                problem: None,
            };
        }
        let shown = format!("{}: {origin}", Quantity::said(wanted, "s"));
        let warnings = FastDetail::short(design, catalog, wanted);
        FastDetail {
            step: wanted,
            shown,
            warnings,
            problem: None,
        }
    }

    /// The detail of a drawing where none is typed, and where it comes from: the finest of `pixel`, the one of a plot
    /// when one is laid out, the screen of a live run, and a tenth of a set period.
    fn automatic(design: &Design, catalog: &Catalog, pixel: f64, plotted: bool) -> (f64, String) {
        let origin = if plotted {
            "one pixel of the widest plot"
        } else {
            "a thousandth of the run"
        };
        let screen = design.run.transient.screen_pixel;
        let screen = screen.map(|step| (FastDetail::two_digits(step), "one pixel of the scope".to_string()));
        let period = FastDetail::repeating(design, catalog).map(|(period, name)| {
            let step = FastDetail::two_digits(period / PERIOD_STEPS);
            (step, format!("a tenth of the period of {name}"))
        });
        let finer = screen.into_iter().chain(period);
        finer.fold(
            (pixel, origin.to_string()),
            |held, each| {
                if each.0 < held.0 { each } else { held }
            },
        )
    }

    /// The shortest set period of the drawing and the source or part that has it: of a part that repeats, and of a
    /// waveform that is a train of pulses. A period that a signal or a file gives is not guessed.
    fn repeating(design: &Design, catalog: &Catalog) -> Option<(f64, String)> {
        let mut components: Vec<&Component> = design.components.iter().collect();
        components.sort_by_key(|component| NaturalOrder::key(&component.name));
        let periods = components.into_iter().flat_map(|component| {
            let part = catalog.part(&component.part);
            let own = part.and_then(|part| part.set_period.as_ref()?.paced(&component.params, &part.starts));
            let train = component.waveform.as_ref().and_then(|waveform| {
                let rule = catalog.palette.waveforms.edges.get(&waveform.model)?;
                matches!(rule, EdgeRule::Train(_)).then(|| Edge::of(rule, &waveform.params))
            });
            let train = train.into_iter().flatten().filter(|edge| edge.count != 1);
            let found = own
                .map(|paced| paced.time)
                .into_iter()
                .chain(train.map(|edge| edge.period));
            let shortest = found
                .filter(|period| *period > 0.0 && period.is_finite())
                .min_by(f64::total_cmp);
            shortest.map(|period| (period, component.name.clone()))
        });
        periods.min_by(|one, other| one.0.total_cmp(&other.0))
    }

    /// The same, told why `typed`, when something is, cannot be the detail.
    pub fn refusing(self, typed: &str) -> FastDetail {
        let typed = typed.trim();
        let time = Quantity::read(typed).is_some_and(|quantity| quantity.value() > 0.0);
        let problem = (!typed.is_empty() && !time).then(|| format!("`{typed}` is not a time longer than nothing"));
        FastDetail { problem, ..self }
    }

    /// What is told of each source of `design` two of whose edges lie, start of the one to end of the next, within less
    /// than `step`: a pulse or a gap a fast run cannot keep.
    fn short(design: &Design, catalog: &Catalog, step: f64) -> Vec<String> {
        let mut sources: Vec<&Component> = design.components.iter().collect();
        sources.sort_by_key(|source| NaturalOrder::key(&source.name));
        sources
            .into_iter()
            .filter_map(|source| {
                let waveform = source.waveform.as_ref()?;
                let rule = catalog.palette.waveforms.edges.get(&waveform.model)?;
                let shortest = FastDetail::shortest(Edge::of(rule, &waveform.params))?;
                (shortest < step).then(|| {
                    format!(
                        "{}: its pulse or gap of {} is shorter than {}. A fast run gives it the wrong energy: type a \
                         smallest detail under {}, or run precisely.",
                        source.name,
                        Quantity::said(shortest, "s"),
                        Quantity::said(step, "s"),
                        Quantity::said(shortest / 2.0, "s"),
                    )
                })
            })
            .collect()
    }

    /// The least time from the start of an edge to the end of the one after it, the first of a next period included.
    fn shortest(mut edges: Vec<Edge>) -> Option<f64> {
        edges.sort_by(|one, other| one.start.total_cmp(&other.start));
        let again = edges
            .first()
            .filter(|first| first.period > 0.0 && first.count != 1)
            .map(|first| Edge {
                start: first.start + first.period,
                ..*first
            });
        edges.extend(again);
        edges
            .windows(2)
            .filter_map(|pair| match pair {
                [one, next] => Some(next.start + next.length - one.start),
                _ => None,
            })
            .filter(|span| *span > 0.0)
            .min_by(f64::total_cmp)
    }

    /// `value` written with two digits.
    fn two_digits(value: f64) -> f64 {
        format!("{value:.1e}").parse().unwrap_or(value)
    }
}
