//! What an expression computes: one number or a curve on the scale of the result, real or complex, with its unit.

use crate::expression::unit::Unit;

/// A complex number.
#[derive(Debug, Clone, Copy, PartialEq, Default)]
pub struct Complex {
    /// The real part.
    pub real: f64,
    /// The imaginary part.
    pub imaginary: f64,
}

impl Complex {
    /// A real number.
    pub fn real(real: f64) -> Complex {
        Complex { real, imaginary: 0.0 }
    }

    /// The number of a magnitude and a phase in degrees.
    pub fn polar(magnitude: f64, degrees: f64) -> Complex {
        let (sine, cosine) = degrees.to_radians().sin_cos();
        Complex {
            real: magnitude * cosine,
            imaginary: magnitude * sine,
        }
    }

    /// The magnitude.
    pub fn magnitude(self) -> f64 {
        self.real.hypot(self.imaginary)
    }

    /// The phase in degrees.
    pub fn degrees(self) -> f64 {
        self.imaginary.atan2(self.real).to_degrees()
    }

    /// The sum.
    pub fn plus(self, other: Complex) -> Complex {
        Complex {
            real: self.real + other.real,
            imaginary: self.imaginary + other.imaginary,
        }
    }

    /// The difference.
    pub fn minus(self, other: Complex) -> Complex {
        Complex {
            real: self.real - other.real,
            imaginary: self.imaginary - other.imaginary,
        }
    }

    /// The product.
    pub fn times(self, other: Complex) -> Complex {
        Complex {
            real: self.real * other.real - self.imaginary * other.imaginary,
            imaginary: self.real * other.imaginary + self.imaginary * other.real,
        }
    }

    /// The quotient; of real numbers it is the real quotient, infinite over zero.
    pub fn over(self, other: Complex) -> Complex {
        if self.imaginary == 0.0 && other.imaginary == 0.0 {
            return Complex::real(self.real / other.real);
        }
        let size = other.real * other.real + other.imaginary * other.imaginary;
        let turned = self.times(Complex {
            real: other.real,
            imaginary: -other.imaginary,
        });
        Complex {
            real: turned.real / size,
            imaginary: turned.imaginary / size,
        }
    }

    /// The logarithm in base `base`.
    pub fn logarithm(self, base: f64) -> Complex {
        Complex {
            real: self.magnitude().ln() / base.ln(),
            imaginary: self.imaginary.atan2(self.real) / base.ln(),
        }
    }

    /// The number where only real ones are held: one with an imaginary part, as the root of a negative number, is none.
    pub fn held(self) -> f64 {
        if self.imaginary.abs() > 0.0 {
            f64::NAN
        } else {
            self.real
        }
    }

    /// The power of a real exponent.
    pub fn raised(self, power: f64) -> Complex {
        if self.imaginary == 0.0 && (self.real >= 0.0 || power.fract() == 0.0) {
            return Complex::real(self.real.powf(power));
        }
        Complex::polar(self.magnitude().powf(power), self.degrees() * power)
    }
}

/// The numbers of a value.
#[derive(Debug, Clone, PartialEq)]
pub enum Data {
    /// One number.
    Number(Complex),
    /// A real curve, a number for each row.
    Real(Vec<f64>),
    /// A complex curve: real parts and imaginary parts.
    Complex(Vec<f64>, Vec<f64>),
}

/// What a curve that changes in steps holds.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Steps {
    /// A digital signal as it was recorded, of this many bits.
    Signal(u32),
    /// A number worked out from a bus.
    Count,
}

impl Steps {
    /// Whether it counts rather than being high or low.
    pub fn counts(self) -> bool {
        !matches!(self, Steps::Signal(1))
    }
}

/// A value of an expression.
#[derive(Debug, Clone, PartialEq)]
pub struct Value {
    /// Its numbers.
    pub data: Data,
    /// Its unit.
    pub unit: Unit,
    /// Whether only typed numbers made it, or signals whose parts declare no unit: in a sum it takes the unit of the other
    /// side, as in `v(out) - 2.5` and in a speed less its setpoint.
    pub bare: bool,
    /// What is to be said beside it: how much a mean hides.
    pub note: Option<String>,
    /// What it holds in steps, when it comes of a digital signal.
    pub steps: Option<Steps>,
    /// What each wire holds, when it is a signal with states or one bit of one.
    pub wires: Option<Held>,
}

/// What the wires of a signal with states hold, row by row.
#[derive(Debug, Clone, PartialEq)]
pub struct Held {
    /// What a wire can hold, in the order of the digits that say them.
    pub states: Vec<String>,
    /// For each row, the states of the wires as digits of one number, the lowest wire first.
    pub codes: Vec<f64>,
}

impl Value {
    /// A typed number.
    pub fn typed(number: f64) -> Value {
        Value {
            data: Data::Number(Complex::real(number)),
            unit: Unit::NONE,
            bare: true,
            note: None,
            steps: None,
            wires: None,
        }
    }

    /// A number with a unit.
    pub fn number(number: f64, unit: Unit) -> Value {
        Value {
            data: Data::Number(Complex::real(number)),
            unit,
            bare: false,
            note: None,
            steps: None,
            wires: None,
        }
    }

    /// A real curve.
    pub fn curve(samples: Vec<f64>, unit: Unit) -> Value {
        Value {
            data: Data::Real(samples),
            unit,
            bare: false,
            note: None,
            steps: None,
            wires: None,
        }
    }

    /// Whether it is a curve.
    pub fn is_curve(&self) -> bool {
        !matches!(self.data, Data::Number(_))
    }

    /// Whether a number of it may have an imaginary part.
    pub fn is_complex(&self) -> bool {
        match &self.data {
            Data::Number(number) => number.imaginary != 0.0,
            Data::Real(_) => false,
            Data::Complex(..) => true,
        }
    }

    /// Its number at row `row`; one number stands at every row.
    pub fn at(&self, row: usize) -> Complex {
        match &self.data {
            Data::Number(number) => *number,
            Data::Real(samples) => Complex::real(samples.get(row).copied().unwrap_or(f64::NAN)),
            Data::Complex(real, imaginary) => Complex {
                real: real.get(row).copied().unwrap_or(f64::NAN),
                imaginary: imaginary.get(row).copied().unwrap_or(f64::NAN),
            },
        }
    }

    /// The rows of a curve.
    fn rows(&self) -> Option<usize> {
        match &self.data {
            Data::Number(_) => None,
            Data::Real(samples) | Data::Complex(samples, _) => Some(samples.len()),
        }
    }

    /// The value made of `left` and `right` row by row with `join`; complex when `complex` says so.
    pub fn joined(
        left: &Value,
        right: &Value,
        unit: Unit,
        complex: bool,
        join: impl Fn(Complex, Complex) -> Complex,
    ) -> Value {
        let bare = left.bare && right.bare;
        let data = match left.rows().or(right.rows()) {
            None if complex => Data::Number(join(left.at(0), right.at(0))),
            None => Data::Number(Complex::real(join(left.at(0), right.at(0)).held())),
            Some(rows) if complex => {
                let (real, imaginary) = (0..rows)
                    .map(|row| join(left.at(row), right.at(row)))
                    .map(|number| (number.real, number.imaginary))
                    .unzip();
                Data::Complex(real, imaginary)
            }
            Some(rows) => Data::Real((0..rows).map(|row| join(left.at(row), right.at(row)).held()).collect()),
        };
        let note = left.note.clone().or_else(|| right.note.clone());
        // What is made of a count counts too; what is made of bits alone is left to its levels, and what has a curve
        // without steps in it is such a curve.
        let mut curves = [left, right].into_iter().filter(|side| side.is_curve());
        let stepped = curves.clone().all(|side| side.steps.is_some());
        let counted = curves.any(|side| side.steps.is_some_and(Steps::counts));
        let steps = (stepped && counted).then_some(Steps::Count);
        Value {
            data,
            unit,
            bare,
            note,
            steps,
            wires: None,
        }
    }

    /// The value made row by row with `change`; complex when `complex` says so.
    pub fn mapped(&self, unit: Unit, complex: bool, change: impl Fn(Complex) -> Complex) -> Value {
        let nothing = Value::typed(0.0);
        let mut made = Value::joined(self, &nothing, unit, complex, |one, _| change(one));
        made.bare = self.bare;
        made
    }
}
