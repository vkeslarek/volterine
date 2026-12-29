//! A param that is a table: how its text is cut into rows and cells, and what a table must be, as its part's `grids`
//! says. The front end marks the same faults at their cells.

use serde::{Deserialize, Serialize};

use crate::design::Params;
use crate::generator::Generator;
use crate::piperine::ParamKind;
use crate::quantity::Quantity;

/// How a file param begins: a table kept in a file of the project.
pub const FILE: &str = "file:";

/// What a part says of one of its tables.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Grid {
    /// The titles of the columns, a unit in brackets; none where the table has as many as another says.
    pub columns: Vec<String>,
    /// The drawing beside it: `curve` or `states`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub picture: Option<String>,
    /// Whether the first cell of each row must be larger than the one before.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub rising: bool,
    /// Whether the first row may not begin below 0.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub from_zero: bool,
    /// The fewest rows.
    #[serde(default)]
    pub least: usize,
    /// The param whose rows are as many as these.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rows_as: Option<String>,
    /// The param whose rows are as many as the cells of a row here.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub columns_as: Option<String>,
    /// Whether a table left out is all zeros, as long as `rows_as` says.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub blank: bool,
    /// The setting that says how many inputs a truth table has: two to that power is its rows.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub truth: Option<String>,
    /// Whether each row is a state: next when low, next when high, output.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub states: bool,
    /// The setting that says how many bits an address of these words has.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub address_bits: Option<String>,
    /// The setting that says how many bits a word has.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub word_bits: Option<String>,
}

/// The cells of a table's text.
pub struct Cells;

impl Cells {
    /// The rows of `text` written as a param of `kind` is, each of its cells.
    pub fn of(kind: ParamKind, text: &str) -> Vec<Vec<&str>> {
        let words = |row| Cells::words(row);
        match kind {
            ParamKind::Points => text.split(',').map(words).filter(|row| !row.is_empty()).collect(),
            ParamKind::Matrix => text.split(';').map(words).filter(|row| !row.is_empty()).collect(),
            ParamKind::Bits => text.trim().split_inclusive(|_| true).map(|level| vec![level]).collect(),
            ParamKind::Real
            | ParamKind::Integer
            | ParamKind::Boolean
            | ParamKind::Choice
            | ParamKind::Numbers
            | ParamKind::Signs
            | ParamKind::Words
            | ParamKind::Text
            | ParamKind::Waveform
            | ParamKind::Unsupported => Cells::words(text).into_iter().map(|word| vec![word]).collect(),
        }
    }

    /// The words of `text`, set apart by blanks or commas.
    pub fn words(text: &str) -> Vec<&str> {
        let words = text.split(|each: char| each.is_whitespace() || each == ',');
        words.filter(|word| !word.is_empty()).collect()
    }
}

/// How an empty cell is written in the text of a table.
pub const EMPTY: &str = "?";

/// One thing wrong with a table, and the row where it is.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TableFault {
    /// The row, the first being 0; none for a fault of the whole table.
    pub row: Option<usize>,
    /// What is wrong.
    pub said: String,
}

impl TableFault {
    /// `said` of the row `row`.
    fn at(row: usize, said: String) -> TableFault {
        TableFault { row: Some(row), said }
    }
}

/// One table of a component, to be checked.
pub struct Table<'component> {
    /// Its param.
    pub name: &'component str,
    /// What the part says of it.
    pub grid: &'component Grid,
    /// Its rows.
    pub rows: Vec<Vec<&'component str>>,
}

impl Table<'_> {
    /// What is wrong with the table; `number` reads a setting and `rows_of` counts the rows of another param.
    pub fn faults(
        &self,
        number: impl Fn(&str) -> Option<u32>,
        rows_of: impl Fn(&str) -> Option<usize>,
    ) -> Vec<TableFault> {
        let mut faults = self.shape_faults(&rows_of);
        faults.extend(self.empty_fault());
        if faults.is_empty() {
            faults.extend(self.order_fault());
            faults.extend(self.state_fault());
            faults.extend(self.truth_fault(&number));
            faults.extend(self.word_fault(&number));
        }
        faults
    }

    /// The first cell left empty; a truth table tells of its own.
    fn empty_fault(&self) -> Option<TableFault> {
        if self.grid.truth.is_some() {
            return None;
        }
        self.rows.iter().enumerate().find_map(|(place, row)| {
            let column = row.iter().position(|cell| *cell == EMPTY)?;
            let name = self.name;
            let said = format!("`{name}`: row {}, column {} is empty", place + 1, column + 1);
            Some(TableFault::at(place, said))
        })
    }

    /// Too few rows, or not as many rows or columns as another table says.
    fn shape_faults(&self, rows_of: &impl Fn(&str) -> Option<usize>) -> Vec<TableFault> {
        let (name, rows) = (self.name, self.rows.len());
        let mut faults = Vec::new();
        if rows < self.grid.least {
            faults.push(TableFault {
                row: rows.checked_sub(1),
                said: format!("`{name}` needs at least {} rows", self.grid.least),
            });
        }
        let as_rows = self
            .grid
            .rows_as
            .as_ref()
            .and_then(|other| Some((other, rows_of(other)?)));
        if let Some((other, wanted)) = as_rows.filter(|(_, wanted)| *wanted != rows) {
            faults.push(TableFault {
                row: rows.checked_sub(1),
                said: format!("`{name}` has {rows} rows and needs {wanted}, as many as `{other}` has"),
            });
        }
        let columns = self
            .grid
            .columns_as
            .as_ref()
            .and_then(|other| Some((other, rows_of(other)?)));
        let uneven = columns.and_then(|(other, wanted)| {
            let mut rows = self.rows.iter().enumerate();
            rows.find(|(_, row)| row.len() != wanted).map(|(place, row)| {
                let said = format!(
                    "`{name}`: row {} has {} numbers and needs {wanted}, one for each row of `{other}`",
                    place + 1,
                    row.len()
                );
                TableFault::at(place, said)
            })
        });
        faults.extend(uneven);
        faults
    }

    /// The first row whose first cell is not above the one before.
    fn order_fault(&self) -> Option<TableFault> {
        if !self.grid.rising {
            return None;
        }
        let name = self.name;
        let firsts: Vec<(&str, f64)> = self
            .rows
            .iter()
            .filter_map(|row| {
                let written = *row.first()?;
                Some((written, Quantity::read(written)?.value()))
            })
            .collect();
        let early = firsts.first().filter(|(_, value)| self.grid.from_zero && *value < 0.0);
        if let Some((written, _)) = early {
            let said = format!("`{name}`: row 1 is at {written}: the first may not be below 0");
            return Some(TableFault::at(0, said));
        }
        firsts.windows(2).enumerate().find_map(|(place, pair)| match pair {
            [before, after] if after.1 == before.1 => Some(TableFault::at(
                place + 1,
                format!(
                    "`{name}`: rows {} and {} are both at {}: give the second a larger one",
                    place + 1,
                    place + 2,
                    after.0
                ),
            )),
            [before, after] if after.1 < before.1 => Some(TableFault::at(
                place + 1,
                format!(
                    "`{name}`: row {} is at {}, below row {} at {}: sort the rows",
                    place + 2,
                    after.0,
                    place + 1,
                    before.0
                ),
            )),
            _ => None,
        })
    }

    /// A state whose row is no state or that goes to none. One that goes only to itself is final, which is allowed.
    fn state_fault(&self) -> Option<TableFault> {
        if !self.grid.states {
            return None;
        }
        let states = self.rows.len() as u64;
        self.rows.iter().enumerate().find_map(|(state, row)| {
            let numbers: Option<Vec<u64>> = row.iter().map(|cell| Generator::whole(cell)).collect();
            let Some([low, high, output]) = numbers.as_deref() else {
                let said = format!("state {state}: three whole numbers, two next states and the output");
                return Some(TableFault::at(state, said));
            };
            if let Some(next) = [low, high].into_iter().find(|next| **next >= states) {
                let said = format!("state {state} goes to state {next}, and there are {states}, from 0");
                Some(TableFault::at(state, said))
            } else if *output > 1 {
                let said = format!("state {state} gives {output}: the output is 0 or 1");
                Some(TableFault::at(state, said))
            } else {
                None
            }
        })
    }

    /// A truth table with a row too many or too few, with no output or with two.
    fn truth_fault(&self, number: &impl Fn(&str) -> Option<u32>) -> Option<TableFault> {
        let inputs = number(self.grid.truth.as_ref()?)?;
        let wanted = 1_usize.checked_shl(inputs)?;
        let row = |place: usize| format!("row {} (inputs {place:0width$b})", place + 1, width = inputs as usize);
        let found = self.rows.iter().map(|row| row.first().copied().unwrap_or_default());
        let wrong = found.enumerate().find_map(|(place, level)| match level {
            "?" => Some(TableFault::at(place, format!("{} has no output", row(place)))),
            "!" => Some(TableFault::at(
                place,
                format!("{} has two different outputs", row(place)),
            )),
            _ => None,
        });
        wrong.or_else(|| {
            (self.rows.len() != wanted).then(|| TableFault {
                row: None,
                said: format!(
                    "the truth table has {} rows and {inputs} inputs have {wanted}: fill in every row",
                    self.rows.len()
                ),
            })
        })
    }

    /// More words than the address reaches, or a word that does not fit.
    fn word_fault(&self, number: &impl Fn(&str) -> Option<u32>) -> Option<TableFault> {
        let address = number(self.grid.address_bits.as_ref()?)?;
        let bits = number(self.grid.word_bits.as_ref()?)?;
        let reach = 1_u64.checked_shl(address)?;
        if self.rows.len() as u64 > reach {
            let count = self.rows.len();
            let said = format!("{count} words, and {address} address bits reach {reach}");
            return Some(TableFault { row: None, said });
        }
        let most = 1_u64.checked_shl(bits)?.wrapping_sub(1);
        self.rows.iter().enumerate().find_map(|(place, row)| {
            let written = row.first()?;
            let word = Generator::whole(written)?;
            (word > most).then(|| {
                let said =
                    format!("the word at address {place} is {written}: with {bits} data bits it goes up to {most}");
                TableFault::at(place, said)
            })
        })
    }

    /// Whether `params` holds the table of `name` in a file, which is checked where the file is read.
    pub fn in_file(params: &Params, name: &str) -> bool {
        params.get(name).is_some_and(|value| value.starts_with(FILE))
    }
}
