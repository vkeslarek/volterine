//! The smallest detail of a fast run: the fast step Piperine is given. It is the time of one pixel of the widest plot
//! unless the person types one, and never longer than the largest step of the run.

use serde::Serialize;

use crate::catalog::Catalog;
use crate::design::Design;
use crate::quantity::Quantity;
use crate::time_step::{Fastest, RUN_PARTS, TimeStep};

/// The fewest and the most columns of a plot that a run is made for.
const COLUMNS: (usize, usize) = (500, 4000);

/// The columns where no plot of the transient is laid out.
const UNPLOTTED: usize = 1000;

/// The smallest detail a fast run is given.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct FastDetail {
    /// In seconds.
    pub step: f64,
    /// What the field says of it: the value and where it comes from.
    pub shown: String,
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
    /// `columns` device pixels wide.
    pub fn of(design: &Design, catalog: &Catalog, stop: f64, asked: Option<f64>, columns: Option<usize>) -> FastDetail {
        let asked = asked.filter(|step| *step > 0.0);
        let wide = columns.map_or(UNPLOTTED, |count| count.clamp(COLUMNS.0, COLUMNS.1));
        let wide = f64::from(u32::try_from(wide).unwrap_or(u32::MAX));
        let pixel = FastDetail::two_digits(stop / wide);
        let wanted = asked.unwrap_or(pixel);
        let largest = Largest::of(design, catalog, stop);
        if wanted > largest.step {
            let step = largest.step;
            let shown = format!("held at {} by {}", Quantity::said(step, "s"), largest.from);
            return FastDetail { step, shown };
        }
        let origin = match (asked, columns) {
            (Some(_), _) => "as typed",
            (None, Some(_)) => "one pixel of the widest plot",
            (None, None) => "a thousandth of the run",
        };
        let shown = format!("{}: {origin}", Quantity::said(wanted, "s"));
        FastDetail { step: wanted, shown }
    }

    /// `value` written with two digits.
    fn two_digits(value: f64) -> f64 {
        format!("{value:.1e}").parse().unwrap_or(value)
    }
}
