//! The complex numbers that closed forms of small signals are written in.

/// A complex number.
#[derive(Debug, Clone, Copy)]
pub struct Phasor {
    /// The real part.
    pub real: f64,
    /// The imaginary part.
    pub imaginary: f64,
}

impl Phasor {
    /// A number of the two parts.
    pub fn new(real: f64, imaginary: f64) -> Phasor {
        Phasor { real, imaginary }
    }

    /// The sum.
    pub fn plus(self, other: Phasor) -> Phasor {
        Phasor::new(self.real + other.real, self.imaginary + other.imaginary)
    }

    /// The product.
    pub fn times(self, other: Phasor) -> Phasor {
        Phasor::new(
            self.real * other.real - self.imaginary * other.imaginary,
            self.real * other.imaginary + self.imaginary * other.real,
        )
    }

    /// The quotient.
    pub fn over(self, other: Phasor) -> Phasor {
        let square = other.real * other.real + other.imaginary * other.imaginary;
        let turned = self.times(Phasor::new(other.real, -other.imaginary));
        Phasor::new(turned.real / square, turned.imaginary / square)
    }

    /// The magnitude.
    pub fn magnitude(self) -> f64 {
        self.real.hypot(self.imaginary)
    }
}
