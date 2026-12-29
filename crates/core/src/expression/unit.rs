//! The unit of a value: powers of volts, amperes and seconds, counted in halves for a noise density, and the marks of
//! decibels, degrees and percent.

/// What a dimensionless value is marked as.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum Mark {
    /// Nothing.
    #[default]
    Plain,
    /// Decibels.
    Decibel,
    /// Degrees.
    Degree,
    /// Percent.
    Percent,
    /// Radians, alone or a second.
    Radian,
    /// The newton metre, which is not said as the joule it is made of.
    Torque,
    /// Degrees Celsius.
    Celsius,
}

/// A unit.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Unit {
    /// Twice the power of the volt.
    volts: i8,
    /// Twice the power of the ampere.
    amperes: i8,
    /// Twice the power of the second.
    seconds: i8,
    /// The mark of a dimensionless value.
    mark: Mark,
}

/// The names of the units that have one: twice the powers of V, A and s.
const NAMED: [(&str, i8, i8, i8); 19] = [
    ("V", 2, 0, 0),
    ("A", 0, 2, 0),
    ("s", 0, 0, 2),
    ("Hz", 0, 0, -2),
    ("\u{3a9}", 2, -2, 0),
    ("S", -2, 2, 0),
    ("W", 2, 2, 0),
    ("J", 2, 2, 2),
    ("C", 0, 2, 2),
    ("F", -2, 2, 2),
    ("H", 2, -2, 2),
    ("V/s", 2, 0, -2),
    ("A/s", 0, 2, -2),
    ("V\u{b7}s", 2, 0, 2),
    ("V/\u{221a}Hz", 2, 0, 1),
    ("A/\u{221a}Hz", 0, 2, 1),
    ("V\u{b2}", 4, 0, 0),
    ("A\u{b2}", 0, 4, 0),
    ("W/s", 2, 2, -2),
];

impl Unit {
    /// No unit.
    pub const NONE: Unit = Unit::of(0, 0, 0, Mark::Plain);
    /// Volts.
    pub const VOLT: Unit = Unit::of(2, 0, 0, Mark::Plain);
    /// Seconds.
    pub const SECOND: Unit = Unit::of(0, 0, 2, Mark::Plain);
    /// Hertz.
    pub const HERTZ: Unit = Unit::of(0, 0, -2, Mark::Plain);
    /// Decibels.
    pub const DECIBEL: Unit = Unit::of(0, 0, 0, Mark::Decibel);
    /// Degrees.
    pub const DEGREE: Unit = Unit::of(0, 0, 0, Mark::Degree);
    /// Percent.
    pub const PERCENT: Unit = Unit::of(0, 0, 0, Mark::Percent);

    /// A unit of these powers, each twice.
    const fn of(volts: i8, amperes: i8, seconds: i8, mark: Mark) -> Unit {
        Unit {
            volts,
            amperes,
            seconds,
            mark,
        }
    }

    /// The unit written as `text` by a result; none for one the arithmetic cannot follow.
    pub fn read(text: &str) -> Option<Unit> {
        let marked = match text {
            "" => Some(Unit::NONE),
            "dB" => Some(Unit::DECIBEL),
            "\u{b0}" => Some(Unit::DEGREE),
            "%" => Some(Unit::PERCENT),
            "rad" => Some(Unit::of(0, 0, 0, Mark::Radian)),
            "rad/s" => Some(Unit::of(0, 0, -2, Mark::Radian)),
            "N\u{b7}m" => Some(Unit::of(2, 2, 2, Mark::Torque)),
            "\u{b0}C" => Some(Unit::of(0, 0, 0, Mark::Celsius)),
            _ => None,
        };
        marked.or_else(|| {
            let found = NAMED.iter().find(|named| named.0 == text);
            found.map(|named| Unit::of(named.1, named.2, named.3, Mark::Plain))
        })
    }

    /// Whether it is one a part declares for its signal, which a signal that says none may be added to.
    pub fn is_declared(self) -> bool {
        matches!(self.mark, Mark::Radian | Mark::Torque | Mark::Celsius)
    }

    /// Whether it has no dimension.
    pub fn is_dimensionless(self) -> bool {
        (self.volts, self.amperes, self.seconds) == (0, 0, 0)
    }

    /// Whether it is decibels.
    pub fn is_decibel(self) -> bool {
        self.mark == Mark::Decibel
    }

    /// The unit as it is written.
    pub fn written(self) -> String {
        match self.mark {
            Mark::Decibel => return "dB".to_string(),
            Mark::Degree => return "\u{b0}".to_string(),
            Mark::Percent => return "%".to_string(),
            Mark::Radian if self.seconds == 0 => return "rad".to_string(),
            Mark::Radian => return "rad/s".to_string(),
            Mark::Torque => return "N\u{b7}m".to_string(),
            Mark::Celsius => return "\u{b0}C".to_string(),
            Mark::Plain if self.is_dimensionless() => return String::new(),
            Mark::Plain => {}
        }
        let named = NAMED
            .iter()
            .find(|named| (named.1, named.2, named.3) == (self.volts, self.amperes, self.seconds));
        if let Some(named) = named {
            return named.0.to_string();
        }
        let powers = [("V", self.volts), ("A", self.amperes), ("s", self.seconds)];
        let parts: Vec<String> = powers
            .iter()
            .filter(|(_, halves)| *halves != 0)
            .map(|(name, halves)| match halves {
                2 => (*name).to_string(),
                _ => format!("{name}^{}", f64::from(*halves) / 2.0),
            })
            .collect();
        parts.join("\u{b7}")
    }

    /// The unit of a product.
    pub fn times(self, other: Unit) -> Unit {
        self.combined(other, 1)
    }

    /// The unit of a quotient.
    pub fn over(self, other: Unit) -> Unit {
        self.combined(other, -1)
    }

    /// The powers of this unit plus `sign` times those of `other`; a mark lives on beside a plain number.
    fn combined(self, other: Unit, sign: i8) -> Unit {
        let plain = |unit: Unit| unit.is_dimensionless() && unit.mark == Mark::Plain;
        let mark = if plain(other) {
            self.mark
        } else if plain(self) && sign > 0 {
            other.mark
        } else {
            Mark::Plain
        };
        let add = |one: i8, two: i8| one.saturating_add(two.saturating_mul(sign));
        Unit::of(
            add(self.volts, other.volts),
            add(self.amperes, other.amperes),
            add(self.seconds, other.seconds),
            mark,
        )
    }

    /// The unit raised to `power`; none when a power of it would be no half.
    pub fn raised(self, power: f64) -> Option<Unit> {
        if self.is_dimensionless() {
            return Some(Unit::NONE);
        }
        let raise = |halves: i8| {
            let raised = f64::from(halves) * power;
            // A half is the finest power a unit has.
            (raised.fract() == 0.0 && raised.abs() <= f64::from(i8::MAX)).then_some(raised as i8)
        };
        Some(Unit::of(
            raise(self.volts)?,
            raise(self.amperes)?,
            raise(self.seconds)?,
            Mark::Plain,
        ))
    }
}
