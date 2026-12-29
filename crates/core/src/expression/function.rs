//! The functions of an expression: what each is called, what it takes and whether it gives a curve or one number.

use serde::Serialize;

/// The scale a function needs.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Needs {
    /// Any scale.
    Any,
    /// Time.
    Time,
    /// A response over frequency, which a noise spectrum is not.
    Response,
    /// A noise spectrum over frequency.
    Density,
}

/// One function.
#[derive(Debug, Clone, Copy, Serialize)]
pub struct Function {
    /// How it is written.
    pub name: &'static str,
    /// What a list calls it.
    pub title: &'static str,
    /// Whether it gives one number over a range rather than a curve.
    pub measure: bool,
    /// The curves it takes, the first of its arguments.
    pub curves: usize,
    /// The most arguments.
    pub most: usize,
    /// The least arguments.
    pub least: usize,
    /// What the numbers after its curves are called, for a field each.
    pub numbers: &'static [&'static str],
    /// The scale it needs.
    pub needs: Needs,
}

impl Function {
    /// A function from curves to a curve.
    const fn curve(name: &'static str, title: &'static str, curves: usize) -> Function {
        Function {
            name,
            title,
            measure: false,
            curves,
            least: curves,
            most: curves,
            numbers: &[],
            needs: Needs::Any,
        }
    }

    /// A measurement of one curve.
    const fn measure(name: &'static str, title: &'static str, needs: Needs) -> Function {
        Function {
            name,
            title,
            measure: true,
            curves: 1,
            least: 1,
            most: 1,
            numbers: &[],
            needs,
        }
    }

    /// The function with the numbers `numbers`, of which the first `required` must be given.
    const fn with(mut self, numbers: &'static [&'static str], required: usize) -> Function {
        self.numbers = numbers;
        self.least = self.curves + required;
        self.most = self.curves + numbers.len();
        self
    }

    /// The function named `name`.
    pub fn named(name: &str) -> Option<&'static Function> {
        FUNCTIONS.iter().find(|function| function.name == name)
    }
}

/// Every function.
pub const FUNCTIONS: &[Function] = &[
    Function::curve("abs", "Absolute value", 1),
    Function::curve("bit", "Bit of a bus", 1).with(&["which, from 0"], 1),
    Function::curve("sqrt", "Square root", 1),
    Function::curve("exp", "Exponential", 1),
    Function::curve("ln", "Natural logarithm", 1),
    Function::curve("log10", "Logarithm, base 10", 1),
    Function::curve("sin", "Sine", 1),
    Function::curve("cos", "Cosine", 1),
    Function::curve("atan", "Arc tangent", 1),
    Function::curve("min", "Lower of two", 2),
    Function::curve("max", "Higher of two", 2),
    Function::curve("derivative", "Derivative", 1),
    Function::curve("integral", "Integral", 1),
    Function::curve("mag", "Magnitude", 1),
    Function::curve("phase", "Phase", 1),
    Function::curve("real", "Real part", 1),
    Function::curve("imag", "Imaginary part", 1),
    Function::curve("db20", "Decibels of an amplitude", 1),
    Function::curve("db10", "Decibels of a power", 1),
    Function::measure("minimum", "Minimum", Needs::Any),
    Function::measure("maximum", "Maximum", Needs::Any),
    Function::measure("peak_to_peak", "Peak to peak", Needs::Any),
    Function::measure("mean", "Mean", Needs::Any),
    Function::measure("rms", "RMS", Needs::Any),
    Function::measure("at", "Value at", Needs::Any).with(&["at"], 1),
    Function::measure("crossing", "Crossing of a level", Needs::Any).with(&["level", "which one"], 1),
    Function::measure("frequency", "Frequency", Needs::Time),
    Function::measure("period", "Period", Needs::Time),
    Function::measure("duty", "Duty cycle", Needs::Time),
    Function::measure("edges", "Edges", Needs::Time),
    Function::measure("rise_time", "Rise time, 10 to 90 %", Needs::Time),
    Function::measure("fall_time", "Fall time, 90 to 10 %", Needs::Time),
    Function::measure("overshoot", "Overshoot", Needs::Time),
    Function::measure("settling_time", "Settling time", Needs::Time).with(&["band %"], 0),
    Function {
        curves: 2,
        least: 2,
        most: 2,
        ..Function::measure("delay", "Delay to another curve", Needs::Time)
    },
    Function::measure("gain", "Greatest gain", Needs::Response),
    Function::measure("bandwidth", "Bandwidth, -3 dB", Needs::Response),
    Function::measure("unity_gain_frequency", "Unity-gain frequency", Needs::Response),
    Function::measure("phase_margin", "Phase margin", Needs::Response),
    Function::measure("gain_margin", "Gain margin", Needs::Response),
    Function::measure("total", "Total noise", Needs::Density).with(&["from", "to"], 0),
];
