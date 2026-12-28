//! A number as a person types it: digits with an optional exponent or a suffix of MSL.

/// The suffixes of MSL and what each multiplies by.
const SUFFIXES: [(char, f64); 10] = [
    ('T', 1e12),
    ('G', 1e9),
    ('M', 1e6),
    ('k', 1e3),
    ('m', 1e-3),
    ('u', 1e-6),
    ('n', 1e-9),
    ('p', 1e-12),
    ('f', 1e-15),
    ('a', 1e-18),
];

/// A number that was read.
#[derive(Debug, Clone, PartialEq)]
pub struct Quantity {
    /// The text as typed, with `µ` written `u`.
    text: String,
    /// The number it names.
    value: f64,
    /// Whether it has neither a point, an exponent nor a suffix.
    is_whole: bool,
}

impl Quantity {
    /// Reads `text`; none when it is not a number with an optional suffix of `T G M k m u n p f a`.
    pub fn read(text: &str) -> Option<Quantity> {
        let text = text.trim().replace(['µ', 'μ'], "u");
        let suffix = text
            .chars()
            .last()
            .and_then(|last| SUFFIXES.iter().find(|entry| entry.0 == last));
        let number = match suffix {
            Some(_) => &text[..text.len() - 1],
            None => text.as_str(),
        };
        if !Quantity::is_number(number) || (suffix.is_some() && number.contains(['e', 'E'])) {
            return None;
        }
        let value = number.parse::<f64>().ok()? * suffix.map_or(1.0, |entry| entry.1);
        let is_whole = suffix.is_none() && !number.contains(['.', 'e', 'E']);
        value.is_finite().then_some(Quantity { text, value, is_whole })
    }

    /// The number.
    pub fn value(&self) -> f64 {
        self.value
    }

    /// A number as a person reads it, with its prefix and unit and three figures: `20 µs`.
    pub fn said(value: f64, unit: &str) -> String {
        const PREFIXES: [&str; 7] = ["p", "n", "µ", "m", "", "k", "M"];
        let mut scaled = value * 1e12;
        let mut place = 0;
        while scaled.abs() >= 999.5 && place + 1 < PREFIXES.len() {
            scaled /= 1e3;
            place += 1;
        }
        let number = if scaled.abs() >= 99.95 {
            format!("{scaled:.0}")
        } else if scaled.abs() >= 9.995 {
            format!("{scaled:.1}")
        } else {
            format!("{scaled:.2}")
        };
        let number = if number.contains('.') {
            number.trim_end_matches('0').trim_end_matches('.')
        } else {
            &number
        };
        format!("{number} {}{unit}", PREFIXES.get(place).copied().unwrap_or_default())
    }

    /// A number as a field holds it, written as a person types one: `10u`. A value beyond the suffixes, or between `1`
    /// and `1000`, has none.
    pub fn typed(value: f64) -> String {
        let suffix = SUFFIXES
            .iter()
            .copied()
            .chain([('\0', 1.0)])
            .filter(|(_, size)| value.abs() >= size * (1.0 - 1e-9) && value.abs() < size * 1e3 * (1.0 - 1e-9))
            .max_by(|left, right| left.1.total_cmp(&right.1));
        let Some((suffix, size)) = suffix else {
            return format!("{value:e}");
        };
        // To twelve figures, which drops what the arithmetic left in the last ones.
        let scaled = value / size;
        let number = format!("{scaled:.11e}").parse::<f64>().unwrap_or(scaled);
        match suffix {
            '\0' => number.to_string(),
            suffix => format!("{number}{suffix}"),
        }
    }

    /// The number as MSL reads it as a real: a whole number gets `.0`, because MSL reads no integer as a real.
    pub fn msl(&self) -> String {
        if self.is_whole {
            format!("{}.0", self.text)
        } else {
            self.text.clone()
        }
    }

    /// Whether `text` is `-?digits(.digits)?([eE][+-]?digits)?`.
    fn is_number(text: &str) -> bool {
        let text = text.strip_prefix('-').unwrap_or(text);
        let (mantissa, exponent) = match text.split_once(['e', 'E']) {
            Some((mantissa, exponent)) => (mantissa, Some(exponent.strip_prefix(['+', '-']).unwrap_or(exponent))),
            None => (text, None),
        };
        let (whole, fraction) = match mantissa.split_once('.') {
            Some((whole, fraction)) => (whole, Some(fraction)),
            None => (mantissa, None),
        };
        Quantity::is_digits(whole)
            && fraction.is_none_or(Quantity::is_digits)
            && exponent.is_none_or(Quantity::is_digits)
    }

    /// Whether `text` is one digit or more.
    fn is_digits(text: &str) -> bool {
        !text.is_empty() && text.bytes().all(|byte| byte.is_ascii_digit())
    }
}
