//! The walk of an expression's tree: names to columns, operators and functions to curves and numbers, each with its
//! unit. A measurement reads the rows of its range and gives one number, or says why the curve does not hold it.

use crate::expression::Fault;
use crate::expression::function::{Function, Needs};
use crate::expression::names::Names;
use crate::expression::response::Response;
use crate::expression::syntax::{Node, Operator, Span, Term};
use crate::expression::unit::Unit;
use crate::expression::value::{Complex, Data, Held, Steps, Value};
use crate::expression::waveform::{COARSE_NOISE, Edge, Periodic, Points};

/// Why an expression gave no value.
#[derive(Debug, Clone, PartialEq)]
pub enum Stop {
    /// The text is wrong.
    Wrong(Fault),
    /// The text is right and the curve does not hold what it asks.
    Missing(String),
}

/// One evaluation.
pub struct Evaluation<'result> {
    /// The names.
    pub names: Names<'result>,
    /// The range a measurement is over; all of the result without one.
    pub range: Option<[f64; 2]>,
}

/// The values of the arguments of a call, each with where it stands.
struct Arguments {
    /// The name of the function.
    function: &'static Function,
    /// Where the call stands.
    span: Span,
    /// The values.
    values: Vec<(Value, Span)>,
}

impl Arguments {
    /// A fault of argument `place`.
    fn wrong(&self, place: usize, message: impl std::fmt::Display) -> Stop {
        let span = self.values.get(place).map_or(self.span, |value| value.1);
        Stop::Wrong(Fault::at(span, format!("`{}` {message}", self.function.name)))
    }

    /// Argument `place`.
    fn value(&self, place: usize) -> Result<&Value, Stop> {
        let value = self.values.get(place).map(|value| &value.0);
        value.ok_or_else(|| self.wrong(place, "needs more arguments."))
    }

    /// Argument `place`, a real number or curve.
    fn real(&self, place: usize) -> Result<&Value, Stop> {
        let value = self.value(place)?;
        if value.is_complex() {
            return Err(self.wrong(place, "needs a real value: take `mag()` or `db20()` of this one."));
        }
        Ok(value)
    }

    /// The number at argument `place`, in `unit` or without one; `fallback` when it is not given.
    fn number(&self, place: usize, unit: Unit, fallback: f64) -> Result<f64, Stop> {
        let Some((value, _)) = self.values.get(place) else {
            return Ok(fallback);
        };
        if value.is_curve() || value.is_complex() {
            return Err(self.wrong(place, "needs one number here."));
        }
        if !value.bare && value.unit != unit {
            let message = format!(
                "needs a number in `{}` here, not in `{}`.",
                unit.written(),
                value.unit.written()
            );
            return Err(self.wrong(place, message));
        }
        Ok(value.at(0).real)
    }
}

impl Evaluation<'_> {
    /// The value of the tree at `node`.
    pub fn value(&self, node: &Node) -> Result<Value, Stop> {
        let wrong = |message: String| Stop::Wrong(Fault::at(node.span, message));
        match &node.term {
            Term::Number(number) => Ok(Value::typed(*number)),
            Term::Name(name) => self.names.bare(name).map_err(wrong),
            Term::Negated(inner) => {
                let value = self.value(inner)?;
                let zero = Complex::default();
                Ok(value.mapped(value.unit, value.is_complex(), |number| zero.minus(number)))
            }
            Term::Joined(operator, left, right) => {
                let (one, two) = (self.value(left)?, self.value(right)?);
                Evaluation::joined(*operator, &one, &two).map_err(wrong)
            }
            Term::Call(name, arguments) => self.call(node, name, arguments),
        }
    }

    /// The unit of a sum of `one` and `two`: a typed number takes that of the other.
    fn common(one: &Value, two: &Value) -> Result<Unit, String> {
        if one.bare {
            Ok(two.unit)
        } else if two.bare || one.unit == two.unit || (two.unit == Unit::NONE && one.unit.is_declared()) {
            Ok(one.unit)
        } else if one.unit == Unit::NONE && two.unit.is_declared() {
            Ok(two.unit)
        } else {
            let said = |unit: Unit| match unit.written() {
                written if written.is_empty() => "a number without unit".to_string(),
                written => written,
            };
            Err(format!("{} and {} cannot be added.", said(one.unit), said(two.unit)))
        }
    }

    /// Two values joined by an operator.
    fn joined(operator: Operator, one: &Value, two: &Value) -> Result<Value, String> {
        let complex = one.is_complex() || two.is_complex();
        let (unit, join): (Unit, fn(Complex, Complex) -> Complex) = match operator {
            Operator::Add => (Evaluation::common(one, two)?, Complex::plus),
            Operator::Subtract => (Evaluation::common(one, two)?, Complex::minus),
            Operator::Multiply => (one.unit.times(two.unit), Complex::times),
            Operator::Divide => (one.unit.over(two.unit), Complex::over),
            Operator::Power => {
                if two.is_curve() || two.is_complex() || !two.unit.is_dimensionless() {
                    return Err("A power is one number without unit.".to_string());
                }
                let power = two.at(0).real;
                let unit = one.unit.raised(power);
                let unit = unit.ok_or_else(|| format!("{} has no power {power}.", one.unit.written()))?;
                let mut made = one.mapped(unit, one.is_complex(), |number| number.raised(power));
                made.bare = one.bare && two.bare;
                return Ok(made);
            }
        };
        Ok(Value::joined(one, two, unit, complex, join))
    }

    /// A call: `v` and `i` take names, every other function takes values.
    fn call(&self, node: &Node, name: &str, arguments: &[Node]) -> Result<Value, Stop> {
        let wrong = |span: Span, message: String| Stop::Wrong(Fault::at(span, message));
        if name == "v" || name == "i" {
            let named = |argument: &Node| {
                let Term::Name(written) = &argument.term else {
                    return Err(wrong(argument.span, format!("`{name}()` takes a name.")));
                };
                Ok(written.clone())
            };
            return match (name, arguments) {
                ("v", [one]) => self
                    .names
                    .voltage(&named(one)?)
                    .map_err(|message| wrong(one.span, message)),
                ("v", [one, two]) => {
                    let first = self
                        .names
                        .voltage(&named(one)?)
                        .map_err(|message| wrong(one.span, message))?;
                    let second = self
                        .names
                        .voltage(&named(two)?)
                        .map_err(|message| wrong(two.span, message))?;
                    Evaluation::joined(Operator::Subtract, &first, &second).map_err(|message| wrong(node.span, message))
                }
                ("i", [one]) => self
                    .names
                    .current(&named(one)?)
                    .map_err(|message| wrong(one.span, message)),
                _ => Err(wrong(node.span, "`v()` takes one or two names, `i()` one.".to_string())),
            };
        }
        let function = Function::named(name);
        let function = function.ok_or_else(|| wrong(node.span, format!("There is no function `{name}`.")))?;
        if !(function.least..=function.most).contains(&arguments.len()) {
            let count = if function.least == function.most {
                function.least.to_string()
            } else {
                format!("{} to {}", function.least, function.most)
            };
            return Err(wrong(node.span, format!("`{name}` takes {count} arguments.")));
        }
        let values = arguments
            .iter()
            .map(|argument| Ok((self.value(argument)?, argument.span)))
            .collect::<Result<Vec<_>, Stop>>()?;
        let arguments = Arguments {
            function,
            span: node.span,
            values,
        };
        if function.measure {
            self.measured(&arguments)
        } else {
            self.curved(&arguments)
        }
    }

    /// A function from curves to a curve.
    fn curved(&self, arguments: &Arguments) -> Result<Value, Stop> {
        let name = arguments.function.name;
        let value = arguments.value(0)?;
        let unit = value.unit;
        let complex = value.is_complex();
        Ok(match name {
            "abs" | "mag" => value.mapped(unit, false, |number| Complex::real(number.magnitude())),
            "bit" => {
                let value = arguments.real(0)?;
                let which = arguments.number(1, Unit::NONE, 0.0)?;
                if !(0.0..64.0).contains(&which) || which.fract() != 0.0 {
                    return Err(arguments.wrong(1, "is the number of a bit, from 0."));
                }
                if let Some(Steps::Signal(bits)) = value.steps
                    && which >= f64::from(bits)
                {
                    let held = match bits {
                        1 => "the one bit 0".to_string(),
                        _ => format!("bits 0 to {}", bits - 1),
                    };
                    let message = format!("asks for a bit that is not there: the signal has {held}.");
                    return Err(arguments.wrong(1, message));
                }
                // One wire of those with states keeps what it holds, and has a number only where that is 0 or 1.
                if let Some(held) = &value.wires {
                    return Ok(Evaluation::wire(held, which));
                }
                let step = which.exp2();
                let taken = value.mapped(Unit::NONE, false, |number| {
                    Complex::real((number.real / step).floor().rem_euclid(2.0))
                });
                Value {
                    steps: Some(Steps::Signal(1)),
                    ..taken
                }
            }
            "real" => value.mapped(unit, false, |number| Complex::real(number.real)),
            "imag" => value.mapped(unit, false, |number| Complex::real(number.imaginary)),
            "phase" => Evaluation::unwrapped(value),
            "db20" | "db10" => {
                if unit.is_decibel() {
                    return Err(arguments.wrong(0, "takes a ratio, and this is in dB already."));
                }
                let factor = if name == "db20" { 20.0 } else { 10.0 };
                value.mapped(Unit::DECIBEL, false, |number| {
                    Complex::real(factor * number.magnitude().log10())
                })
            }
            "ln" | "log10" if complex => {
                if !unit.is_dimensionless() {
                    let message = format!("takes a number without unit, not {}.", unit.written());
                    return Err(arguments.wrong(0, message));
                }
                let base = if name == "ln" { std::f64::consts::E } else { 10.0 };
                value.mapped(Unit::NONE, true, |number| number.logarithm(base))
            }
            "sqrt" => {
                let unit = unit
                    .raised(0.5)
                    .ok_or_else(|| arguments.wrong(0, "cannot take a root of this unit."))?;
                value.mapped(unit, complex, |number| number.raised(0.5))
            }
            "exp" | "ln" | "log10" | "sin" | "cos" | "atan" => {
                let value = arguments.real(0)?;
                if !unit.is_dimensionless() {
                    let message = format!("takes a number without unit, not {}.", unit.written());
                    return Err(arguments.wrong(0, message));
                }
                let apply: fn(f64) -> f64 = match name {
                    "exp" => f64::exp,
                    "ln" => f64::ln,
                    "log10" => f64::log10,
                    "sin" => f64::sin,
                    "cos" => f64::cos,
                    _ => f64::atan,
                };
                value.mapped(Unit::NONE, false, |number| Complex::real(apply(number.real)))
            }
            "min" | "max" => {
                let (one, two) = (arguments.real(0)?, arguments.real(1)?);
                let unit = Evaluation::common(one, two).map_err(|message| arguments.wrong(1, message))?;
                let pick: fn(f64, f64) -> f64 = if name == "min" { f64::min } else { f64::max };
                Value::joined(one, two, unit, false, |one, two| {
                    let gap = one.real.is_nan() || two.real.is_nan();
                    Complex::real(if gap { f64::NAN } else { pick(one.real, two.real) })
                })
            }
            _ => self.along_scale(arguments)?,
        })
    }

    /// The derivative or the integral of a curve over the scale.
    fn along_scale(&self, arguments: &Arguments) -> Result<Value, Stop> {
        let value = arguments.real(0)?;
        let Data::Real(samples) = &value.data else {
            return Err(arguments.wrong(0, "takes a curve."));
        };
        let (scale, unit) = self.scale(arguments)?;
        let last = samples.len().saturating_sub(1);
        Ok(if arguments.function.name == "derivative" {
            let slopes = (0..samples.len()).map(|row| {
                let (before, after) = (row.saturating_sub(1), (row + 1).min(last));
                (samples[after] - samples[before]) / (scale[after] - scale[before])
            });
            Value::curve(slopes.collect(), value.unit.over(unit))
        } else {
            let mut sum = 0.0;
            let sums = (0..samples.len()).map(|row| {
                if row > 0 {
                    sum += (scale[row] - scale[row - 1]) * (samples[row] + samples[row - 1]) / 2.0;
                }
                sum
            });
            Value::curve(sums.collect(), value.unit.times(unit))
        })
    }

    /// The scale with its unit.
    fn scale(&self, arguments: &Arguments) -> Result<(Vec<f64>, Unit), Stop> {
        let scale = self.names.manifest.scale.as_ref();
        let unit = scale.and_then(|scale| Unit::read(&scale.unit));
        let unit = unit.ok_or_else(|| arguments.wrong(0, "needs a scale whose unit is known."))?;
        let values = self.names.columns.scale().map_err(Stop::Missing)?;
        Ok((values, unit))
    }

    /// The wire `which`, from 0, of what `held` says.
    fn wire(held: &Held, which: f64) -> Value {
        let count = held.states.len() as f64;
        let step = count.powf(which);
        let codes: Vec<f64> = held.codes.iter().map(|code| (code / step).floor() % count).collect();
        let numbers = codes.iter().map(|code| if *code < 2.0 { *code } else { f64::NAN });
        Value {
            steps: Some(Steps::Signal(1)),
            wires: Some(Held {
                states: held.states.clone(),
                codes: codes.clone(),
            }),
            ..Value::curve(numbers.collect(), Unit::NONE)
        }
    }

    /// The phase of a value in degrees, without the jumps of a turn.
    fn unwrapped(value: &Value) -> Value {
        let mut phase = value.mapped(Unit::DEGREE, false, |number| Complex::real(number.degrees()));
        if let Data::Real(samples) = &mut phase.data {
            let mut last: Option<f64> = None;
            for sample in samples {
                if let Some(last) = last {
                    *sample += 360.0 * f64::round((last - *sample) / 360.0);
                }
                if sample.is_finite() {
                    last = Some(*sample);
                }
            }
        }
        phase
    }

    /// A measurement: one number of the curves over the range.
    fn measured(&self, arguments: &Arguments) -> Result<Value, Stop> {
        if !arguments.value(0)?.is_curve() {
            return Err(arguments.wrong(0, "takes a curve."));
        }
        let (scale, unit) = self.scale(arguments)?;
        let needs = arguments.function.needs;
        if needs == Needs::Time && unit != Unit::SECOND {
            return Err(arguments.wrong(0, "is of a run in time."));
        }
        if matches!(needs, Needs::Response | Needs::Density) && unit != Unit::HERTZ {
            return Err(arguments.wrong(0, "is of a run over frequency."));
        }
        if needs == Needs::Response {
            return self.of_response(arguments, &scale);
        }
        if arguments.value(0)?.steps.is_some_and(Steps::counts) {
            let levels = matches!(
                arguments.function.name,
                "frequency" | "period" | "duty" | "rise_time" | "fall_time" | "overshoot" | "settling_time"
            );
            if levels {
                return Err(arguments.wrong(0, "is of levels, and a bus is a count: take one bit, as `bit(x, 0)`."));
            }
        }
        self.of_points(arguments, &scale, unit)
    }

    /// A measurement of a frequency response.
    fn of_response(&self, arguments: &Arguments, scale: &[f64]) -> Result<Value, Stop> {
        let value = arguments.value(0)?;
        if value.unit.is_decibel() || value.unit == Unit::DEGREE {
            return Err(arguments.wrong(0, "takes the response itself, not its dB or its phase."));
        }
        let samples: Vec<Complex> = (0..scale.len()).map(|row| value.at(row)).collect();
        let logarithmic = self
            .names
            .manifest
            .scale
            .as_ref()
            .is_some_and(|scale| scale.logarithmic);
        let response = Response::over(scale, &samples, logarithmic, self.range).map_err(Stop::Missing)?;
        let (number, unit) = match arguments.function.name {
            "gain" => (Ok(response.gain()), Unit::DECIBEL),
            "bandwidth" => (response.bandwidth(), Unit::HERTZ),
            "unity_gain_frequency" => (response.unity_gain_frequency(), Unit::HERTZ),
            "phase_margin" => (response.phase_margin(), Unit::DEGREE),
            _ => (response.gain_margin(), Unit::DECIBEL),
        };
        let number = number.map_err(Stop::Missing)?;
        if !number.is_finite() {
            return Err(Stop::Missing("The response is nought everywhere.".to_string()));
        }
        let mut answer = Value::number(number, unit);
        // A margin means something of the gain round a loop alone, which nothing here can know a curve to be.
        answer.note = matches!(arguments.function.name, "phase_margin" | "gain_margin")
            .then(|| "Of this curve taken as a loop gain.".to_string());
        Ok(answer)
    }

    /// A measurement of the points of a real curve.
    fn of_points(&self, arguments: &Arguments, scale: &[f64], scale_unit: Unit) -> Result<Value, Stop> {
        let name = arguments.function.name;
        let range = if name == "total" {
            self.band(arguments, scale, scale_unit)?
        } else {
            self.range
        };
        if name == "total"
            && let Some([one, two]) = range
            && (one - two).abs() <= 1e-9 * one.abs().max(two.abs())
        {
            return Err(Stop::Missing(format!(
                "The band from {one:e} Hz to {two:e} Hz has no width."
            )));
        }
        let points = |place: usize| -> Result<Points, Stop> {
            let value = arguments.real(place)?;
            // An edge is a change of what the wires hold, which those with states have where they have no number.
            let held = value.wires.as_ref().filter(|_| name == "edges");
            let samples: Vec<f64> = match held {
                Some(held) => held.codes.clone(),
                None => (0..scale.len()).map(|row| value.at(row).real).collect(),
            };
            Points::over(scale, &samples, range).map_err(|reason| {
                let why = if self.names.gaps.get() {
                    " A wire with a Z or an unknown bit has no number there: measure a range where it has one."
                } else {
                    ""
                };
                Stop::Missing(format!("{reason}{why}"))
            })
        };
        let unit = arguments.value(0)?.unit;
        let curve = points(0)?;
        let number = |number: Result<f64, String>, unit: Unit| {
            number.map(|number| Value::number(number, unit)).map_err(Stop::Missing)
        };
        match name {
            "minimum" => Ok(Value::number(curve.minimum(), unit)),
            "maximum" => Ok(Value::number(curve.maximum(), unit)),
            "peak_to_peak" => Ok(Value::number(curve.maximum() - curve.minimum(), unit)),
            "mean" => number(curve.mean(), unit),
            "rms" => number(curve.rms(), unit),
            "at" => number(curve.value_at(arguments.number(1, scale_unit, 0.0)?), unit),
            "crossing" => {
                let level = arguments.number(1, unit, 0.0)?;
                let which = arguments.number(2, Unit::NONE, 1.0)?;
                if which.fract() != 0.0 || which < 1.0 {
                    return Err(arguments.wrong(2, "counts crossings from 1."));
                }
                let found = curve.crossings(level);
                let at = found.get(which as usize - 1).copied().ok_or_else(|| match found.len() {
                    0 => "The curve never crosses that level in this range.".to_string(),
                    count => format!("The curve crosses that level only {count} times in this range."),
                });
                number(at, scale_unit)
            }
            "frequency" => Evaluation::periodic(curve.period(), |period| 1.0 / period, Unit::HERTZ),
            "period" => Evaluation::periodic(curve.period(), |period| period, scale_unit),
            "duty" => Evaluation::periodic(curve.duty(), |share| share, Unit::PERCENT),
            "edges" => number(
                self.edges(arguments, 0, &curve).map(|edges| edges.len() as f64),
                Unit::NONE,
            ),
            "rise_time" => number(curve.transition(false), scale_unit),
            "fall_time" => number(curve.transition(true), scale_unit),
            "overshoot" => number(curve.overshoot(), Unit::PERCENT),
            "settling_time" => {
                let band = arguments.number(1, Unit::PERCENT, 2.0)?;
                number(curve.settling(band), scale_unit)
            }
            "delay" => {
                let other = points(1)?;
                let first = self.edges(arguments, 0, &curve);
                let next = self.edges(arguments, 1, &other);
                number(first.and_then(|one| Evaluation::delay(&one, &next?)), scale_unit)
            }
            _ => {
                let root = Unit::SECOND.raised(-0.5).unwrap_or_default();
                let mut total = Value::number(curve.total_of_density(), unit.times(root));
                total.note = curve.coarse_density().then(|| COARSE_NOISE.to_string());
                Ok(total)
            }
        }
    }

    /// A number read from whole periods, with what is to be said of them.
    fn periodic(found: Result<Periodic, String>, turn: impl Fn(f64) -> f64, unit: Unit) -> Result<Value, Stop> {
        let found = found.map_err(Stop::Missing)?;
        let mut value = Value::number(turn(found.number), unit);
        value.note = found.note;
        Ok(value)
    }

    /// The band of a total: the one typed, which the sweep must hold, else the range of the measurement.
    fn band(&self, arguments: &Arguments, scale: &[f64], unit: Unit) -> Result<Option<[f64; 2]>, Stop> {
        let density = arguments.value(0)?.unit;
        if density.is_decibel() || density == Unit::DEGREE {
            return Err(arguments.wrong(0, "takes the density itself, not its dB or its phase."));
        }
        if arguments.values.len() < 2 {
            return Ok(self.range);
        }
        let least = scale.iter().copied().fold(f64::INFINITY, f64::min);
        let greatest = scale.iter().copied().fold(f64::NEG_INFINITY, f64::max);
        let from = arguments.number(1, unit, least)?;
        let to = arguments.number(2, unit, greatest)?;
        // An edge and the sweep's edge differ as far as a typed number and a computed frequency can, by its own size.
        let (low, high) = (from.min(to), from.max(to));
        if low < least - 1e-9 * low.abs() || high > greatest + 1e-9 * high.abs() {
            return Err(Stop::Missing(format!(
                "The sweep goes from {least:e} Hz to {greatest:e} Hz and holds no total of a band beyond it. \
                 `total()` without a band takes all of it."
            )));
        }
        Ok(Some([from, to]))
    }

    /// The edges of argument `place`, whose points are `points`: each change of a count, the passes of anything else.
    fn edges(&self, arguments: &Arguments, place: usize, points: &Points) -> Result<Vec<Edge>, String> {
        let counts = arguments
            .values
            .get(place)
            .is_some_and(|value| value.0.wires.is_some() || value.0.steps.is_some_and(Steps::counts));
        if counts { Ok(points.changes()) } else { points.edges() }
    }

    /// From the first edge of `one` to the next edge of `two`, each half way.
    fn delay(one: &[Edge], two: &[Edge]) -> Result<f64, String> {
        let first = one.first().map(|edge| edge.middle);
        let first = first.ok_or_else(|| "The first curve has no whole edge in this range.".to_string())?;
        let next = two.iter().find(|edge| edge.middle >= first);
        let next = next.ok_or_else(|| "The second curve has no edge after the first one's.".to_string())?;
        Ok(next.middle - first)
    }
}
