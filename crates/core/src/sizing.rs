//! The shape of a part for one component: how many terminals it has, how many bits each carries and what its modules
//! take as generics. All of it is data of the palette read with the component's params.

use crate::catalog::{Part, Repeats, Size};
use crate::design::Params;
use crate::generator::Generator;
use crate::piperine::ParamKind;
use crate::table_grid::Cells;

/// The most bits a wire of Volterine carries.
pub const MOST_BITS: u32 = 32;

/// A part with the params of one component.
#[derive(Debug, Clone, Copy)]
pub struct Sizing<'part> {
    /// The part.
    part: &'part Part,
    /// The params of the component.
    params: &'part Params,
}

impl<'part> Sizing<'part> {
    /// The shape of `part` with `params`.
    pub fn of(part: &'part Part, params: &'part Params) -> Sizing<'part> {
        Sizing { part, params }
    }

    /// The text of `name`: as set, else as the part starts.
    fn text(&self, name: &str) -> Option<&'part str> {
        let found = self.params.get(name).or_else(|| self.part.starts.get(name));
        found.map(|text| text.trim())
    }

    /// The whole number `name` says.
    fn number(&self, name: &str) -> Option<u32> {
        self.text(name)?.parse().ok()
    }

    /// The whole number the setting `name` says, or the elements of the repeated port it is the param of.
    pub fn setting(&self, name: &str) -> Option<u32> {
        let repeated = self.part.repeats.as_ref().is_some_and(|repeats| repeats.param == name);
        if repeated {
            Some(self.count())
        } else {
            self.number(name)
        }
    }

    /// The elements the text of `name` asks for.
    fn elements(&self, name: &str) -> Option<u32> {
        self.text(name).and_then(Repeats::counted)
    }

    /// The widths of the groups that `text` lists, low bits first; none when one is no whole number above nought.
    fn listed(text: &str) -> Option<Vec<u32>> {
        let each = text
            .split(',')
            .map(|group| group.trim().parse().ok().filter(|width| *width > 0));
        each.collect()
    }

    /// The widths of the groups of the repeated port, for a part that has groups.
    pub fn groups(&self) -> Option<Vec<u32>> {
        let repeats = self
            .part
            .repeats
            .as_ref()
            .filter(|repeats| repeats.groups_of.is_some())?;
        let set = self.params.get(&repeats.param).and_then(|text| Sizing::listed(text));
        let found = set.or_else(|| Sizing::listed(self.part.starts.get(&repeats.param)?));
        found.filter(|groups| groups.len() <= repeats.most as usize)
    }

    /// The elements of the repeated port; nought for a part that has none.
    pub fn count(&self) -> u32 {
        let Some(repeats) = &self.part.repeats else {
            return 0;
        };
        if repeats.groups_of.is_some() {
            return self
                .groups()
                .map_or(0, |groups| u32::try_from(groups.len()).unwrap_or(0));
        }
        let fits = |number: &u32| (repeats.least..=repeats.most).contains(number);
        let allowed = |number: &u32| repeats.among.is_empty() || repeats.among.contains(number);
        let number = self
            .elements(&repeats.param)
            .filter(|number| fits(number) && allowed(number));
        let number = number.unwrap_or(repeats.least);
        if repeats.of_two { 1 << number } else { number }
    }

    /// What the generic `size` is, for the element `place` of the repeated port.
    pub fn value(&self, size: &Size, place: u32) -> u32 {
        match size {
            Size::Param(name) => {
                let repeated = self
                    .part
                    .repeats
                    .as_ref()
                    .is_some_and(|repeats| repeats.param == *name && !repeats.of_two);
                if repeated {
                    self.count()
                } else {
                    self.number(name).unwrap_or(1)
                }
            }
            Size::Log2 { log2 } => {
                let repeated = self.part.repeats.as_ref().is_some_and(|repeats| repeats.param == *log2);
                let values = if repeated {
                    self.count()
                } else {
                    self.number(log2).unwrap_or(2)
                };
                values.max(2).next_power_of_two().trailing_zeros()
            }
            Size::Span { span: [low, high], .. } => {
                let ends = self.number(low).zip(self.number(high));
                ends.map_or(1, |(low, high)| high.saturating_sub(low) + 1)
            }
            Size::Length { length } => {
                let characters = self.text(length).map_or(1, |text| text.chars().count());
                u32::try_from(characters).unwrap_or(1)
            }
            Size::Element { .. } => self.element_width(place),
            Size::Pairs { pairs } => self.rows(ParamKind::Points, pairs),
            Size::Rows { rows } => self.rows(ParamKind::Matrix, rows),
            Size::Count { count } => self.rows(ParamKind::Numbers, count),
            Size::RowBits { row_bits } => {
                let rows = self.rows(ParamKind::Matrix, row_bits);
                rows.max(3).next_power_of_two().trailing_zeros()
            }
            Size::TwoTo { two_to } => {
                let repeated = self
                    .part
                    .repeats
                    .as_ref()
                    .is_some_and(|repeats| repeats.param == *two_to);
                let bits = if repeated {
                    self.count()
                } else {
                    self.number(two_to).unwrap_or(1)
                };
                1_u32.checked_shl(bits).unwrap_or(1)
            }
        }
    }

    /// The rows of the table `name`, written as a param of `kind` is.
    fn rows(&self, kind: ParamKind, name: &str) -> u32 {
        let rows = self.text(name).map_or(0, |text| Cells::of(kind, text).len());
        u32::try_from(rows).unwrap_or(0)
    }

    /// The bits of the element `place` of the repeated port.
    fn element_width(&self, place: u32) -> u32 {
        match self.groups() {
            Some(groups) => groups.get(place as usize).copied().unwrap_or(1),
            None => 1,
        }
    }

    /// The bits of the elements before `place`: where its own begin.
    pub fn offset(&self, place: u32) -> u32 {
        (0..place).fold(0, |sum, each| sum.saturating_add(self.element_width(each)))
    }

    /// The bits the terminal `terminal`, whose module writes its type as `nature`, carries: a number written there, or
    /// what a generic of the part stands for.
    pub fn width(&self, terminal: &str, nature: &str) -> u32 {
        let (base, place) = terminal.split_once('[').map_or((terminal, 0), |(base, rest)| {
            (base, rest.trim_end_matches(']').parse().unwrap_or(0))
        });
        let repeats = self.part.repeats.as_ref().filter(|repeats| repeats.array == base);
        if repeats.is_some_and(|repeats| repeats.groups_of.is_some()) {
            return self.element_width(place);
        }
        let inner = nature.strip_prefix("Bit<").and_then(|rest| rest.strip_suffix('>'));
        let wires = self.part.wires.iter().any(|each| each == base).then_some("N");
        let generic = wires.or_else(|| {
            inner.map(|inner| {
                inner
                    .strip_prefix("UInt<")
                    .and_then(|rest| rest.strip_suffix('>'))
                    .unwrap_or(inner)
            })
        });
        let size = generic.and_then(|generic| self.part.sizes.get(generic));
        let written = || generic.and_then(|fixed| fixed.parse().ok());
        size.map_or_else(|| written().unwrap_or(1), |size| self.value(size, place))
    }

    /// What is wrong with the params that shape the part.
    pub fn faults(&self) -> Vec<String> {
        let settings = self.part.settings.iter().filter_map(|setting| {
            let fits = |number: &u32| (setting.least..=setting.most).contains(number);
            (!self.number(&setting.param).is_some_and(|number| fits(&number))).then(|| {
                let why = setting.why.as_ref().map_or_else(String::new, |why| format!(": {why}"));
                format!("{} goes from {} to {}{why}", setting.title, setting.least, setting.most)
            })
        });
        let mut faults: Vec<String> = settings.collect();
        faults.extend(self.repeat_fault());
        faults.extend(self.span_fault());
        faults.extend(self.size_faults());
        faults
    }

    /// The numbers that are too large for their bits, each with the largest that is not.
    fn size_faults(&self) -> impl Iterator<Item = String> + '_ {
        self.part.below_two_to.iter().filter_map(|(param, width)| {
            let value = self.text(param).and_then(Generator::whole)?;
            let bits = self.number(width).filter(|bits| *bits <= MOST_BITS)?;
            let most = (1_u64 << bits) - 1;
            (value > most).then(|| format!("`{param}` is {value}: with {bits} bits it goes up to {most}"))
        })
    }

    /// What is wrong with the param of the repeated port.
    fn repeat_fault(&self) -> Option<String> {
        let repeats = self.part.repeats.as_ref()?;
        let title = &repeats.title;
        if let Some(total) = &repeats.groups_of {
            let written = self.text(&repeats.param).unwrap_or_default();
            let Some(groups) = Sizing::listed(written).filter(|groups| groups.len() <= repeats.most as usize) else {
                return Some(format!(
                    "{title}: widths of one bit or more with commas between, such as `4,4`"
                ));
            };
            let (sum, bits) = (groups.iter().copied().map(u64::from).sum::<u64>(), self.number(total)?);
            return (sum != u64::from(bits)).then(|| format!("the groups add up to {sum} of {bits} bits"));
        }
        let number = self.elements(&repeats.param);
        let fits = |number: u32| (repeats.least..=repeats.most).contains(&number);
        if !repeats.among.is_empty() {
            let listed: Vec<String> = repeats.among.iter().map(ToString::to_string).collect();
            let allowed = number.is_some_and(|number| repeats.among.contains(&number));
            return (!allowed).then(|| format!("{title} is one of {}", listed.join(", ")));
        }
        (!number.is_some_and(fits)).then(|| format!("{title} goes from {} to {}", repeats.least, repeats.most))
    }

    /// What is wrong with a span of bits.
    fn span_fault(&self) -> Option<String> {
        let (span, total) = self.part.sizes.values().find_map(|size| match size {
            Size::Span { span, of } => Some((span, of)),
            Size::Param(_)
            | Size::Log2 { .. }
            | Size::Length { .. }
            | Size::Element { .. }
            | Size::Pairs { .. }
            | Size::Rows { .. }
            | Size::Count { .. }
            | Size::RowBits { .. }
            | Size::TwoTo { .. } => None,
        })?;
        let (low, high) = (self.number(&span[0])?, self.number(&span[1])?);
        let bits = self.number(total)?;
        (low > high || high >= bits).then(|| format!("bits {low} to {high} are not bits of a bus of {bits}"))
    }
}
