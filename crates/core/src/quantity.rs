//! A number as a person types it: digits with an optional exponent, or with a suffix of MSL as engineers write one (`1k5`,
//! `1meg`, `10 K`), and the letters of a unit after them (`4.7kΩ`).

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

/// The units a value may end with: they say nothing the field does not.
const UNITS: [&str; 13] = [
    "ohms", "Ohms", "ohm", "Ohm", "Ω", "\u{2126}", "Hz", "F", "H", "V", "A", "W", "s",
];

/// Words after the unit of a field that a value leaves out: `230 V` for one in `V RMS`.
const PLAIN: [&str; 2] = [" RMS", " per unit"];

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
    /// Reads `text`; none when it is not a number with an optional suffix of `T G M meg k K m u n p f a`, which may
    /// stand in place of the point (`1k5`), and an optional unit.
    pub fn read(text: &str) -> Option<Quantity> {
        let text = text.trim().replace(['µ', 'μ'], "u");
        let (written, suffix) = Quantity::plain(&text)?;
        let size = SUFFIXES.iter().find(|entry| Some(entry.0) == suffix);
        let value = written.parse::<f64>().ok()? * size.map_or(1.0, |entry| entry.1);
        let is_whole = suffix.is_none() && !written.contains(['.', 'e', 'E']);
        let text = suffix.map_or_else(|| written.clone(), |suffix| format!("{written}{suffix}"));
        value.is_finite().then_some(Quantity { text, value, is_whole })
    }

    /// The text meant by `text` written with a decimal comma, which no value takes: `2.2k` for `2,2k`.
    pub fn meant(text: &str) -> Option<String> {
        let pointed = text.trim().replacen(',', ".", 1);
        (pointed != text.trim() && Quantity::read(&pointed).is_some()).then_some(pointed)
    }

    /// The unit written after the number of `text`, `Ω` for every spelling of the ohm; none when none is, or when it
    /// is no value.
    pub fn unit(text: &str) -> Option<&'static str> {
        let text = text.trim();
        Quantity::read(text)?;
        let written = UNITS.iter().find(|unit| text.ends_with(**unit))?;
        Some(match *written {
            "ohms" | "Ohms" | "ohm" | "Ohm" | "\u{2126}" => "Ω",
            written => written,
        })
    }

    /// Why `text` is no value of a field in `field` (`Ω`, `V or A`, `V RMS`, or empty for none): the letters of another unit
    /// would be dropped and the number taken as the field's.
    pub fn misfit(text: &str, field: &str) -> Option<String> {
        let written = Quantity::unit(text)?;
        let units = PLAIN
            .iter()
            .find_map(|words| field.strip_suffix(words))
            .unwrap_or(field);
        if units.split(" or ").any(|unit| unit == written) {
            return None;
        }
        let what = match field {
            "" => return Some(format!("this takes no unit, not {written}")),
            "Ω" => "a resistance",
            "F" => "a capacitance",
            "H" => "an inductance",
            "V" => "a voltage",
            "A" => "a current",
            "W" => "a power",
            "Hz" => "a frequency",
            "s" => "a time",
            _ => "this",
        };
        Some(format!("{what} is in {field}, not {written}"))
    }

    /// `text` as a number with a suffix and no unit: a cell of a list, whose columns say their units themselves.
    pub fn bare(text: &str) -> Option<Quantity> {
        Quantity::read(text).filter(|_| Quantity::unit(text).is_none())
    }

    /// The number of `text` as MSL writes it and its suffix: the unit, the blanks and the other spellings gone.
    fn plain(text: &str) -> Option<(String, Option<char>)> {
        let number = |from: &str| {
            let signed = from.strip_prefix('-').unwrap_or(from);
            let digits = signed.find(|each: char| !each.is_ascii_digit() && each != '.');
            from.len() - signed.len() + digits.unwrap_or(signed.len())
        };
        let (mantissa, rest) = text.split_at(number(text));
        if !Quantity::is_number(mantissa) {
            return None;
        }
        if rest.starts_with(['e', 'E']) {
            return Quantity::is_number(text).then(|| (text.to_string(), None));
        }
        let (suffix, rest) = Quantity::suffix(rest.trim_start());
        let fraction = rest.len() - rest.trim_start_matches(|each: char| each.is_ascii_digit()).len();
        let (fraction, rest) = rest.split_at(fraction);
        let unit = rest.trim_start();
        let lettered = unit.is_empty() || UNITS.contains(&unit);
        let placed = fraction.is_empty() || (suffix.is_some() && !mantissa.contains('.'));
        let written = match fraction {
            "" => mantissa.to_string(),
            fraction => format!("{mantissa}.{fraction}"),
        };
        (lettered && placed).then_some((written, suffix))
    }

    /// The suffix `text` begins with and what follows it.
    fn suffix(text: &str) -> (Option<char>, &str) {
        if text.get(..3).is_some_and(|start| start.eq_ignore_ascii_case("meg")) {
            return (Some('M'), &text[3..]);
        }
        let first = text.chars().next().map(|each| if each == 'K' { 'k' } else { each });
        match first.filter(|first| SUFFIXES.iter().any(|entry| entry.0 == *first)) {
            Some(suffix) => (Some(suffix), &text[1..]),
            None => (None, text),
        }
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

#[cfg(test)]
mod tests {
    use super::Quantity;

    /// The rows of the page's own test of its reader, so that both read alike.
    #[test]
    fn the_spellings_of_an_engineer_are_read_and_a_comma_is_not() {
        let read = [
            ("1k5", "1.5k"),
            ("1meg", "1M"),
            ("1K", "1k"),
            ("10 k", "10k"),
            ("4.7kΩ", "4.7k"),
            ("1kohm", "1k"),
            ("4k7 Ω", "4.7k"),
            ("100nF", "100n"),
            ("5 V", "5"),
            ("2.2MHz", "2.2M"),
            ("3k\u{2126}", "3k"),
            ("1e-3", "1e-3"),
        ];
        for (written, plain) in read {
            let quantity = Quantity::read(written).map(|quantity| (quantity.text, quantity.value));
            let wanted = Quantity::read(plain).map(|quantity| (quantity.text, quantity.value));
            assert_eq!(quantity, wanted, "{written}");
            assert!(quantity.is_some_and(|quantity| quantity.0 == plain), "{written}");
        }
        for wrong in ["2,2k", "1.5k3", "1k5k", "10 5", "1e3V", "1kX", "k", "1.2.3", ""] {
            assert_eq!(Quantity::read(wrong), None, "{wrong}");
        }
        assert_eq!(Quantity::meant("2,2k").as_deref(), Some("2.2k"));
        assert_eq!(Quantity::meant("1,x"), None);
        // The unit of another kind of value is refused, and the suffixes are no units.
        let said = Some("a capacitance is in F, not Ω");
        assert_eq!(Quantity::misfit("10 ohm", "F").as_deref(), said);
        for (text, field) in [
            ("10u", "F"),
            ("10uF", "F"),
            ("1f", "F"),
            ("1F", "F"),
            ("5m", "Ω"),
            ("1kV", "V or A"),
            ("230 V", "V RMS"),
            ("2 V", "V per unit"),
        ] {
            assert_eq!(Quantity::misfit(text, field), None, "{text} in {field}");
        }
    }
}
