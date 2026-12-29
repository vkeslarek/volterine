//! The one reader of the numbers a person gives a table: typed in a cell, pasted, or in a file.
//!
//! The rule. Cells are set apart by tabs if the text has any, else by semicolons if it has any, else by commas and
//! blanks. A comma between two digits is a decimal one where tabs or semicolons set the cells apart, or where the whole
//! text is one value. Where commas set cells apart, one that may as well be decimal is refused: beside blanks, or as
//! the only comma of a row of a table of one column. A first row is a header only when no cell of it can be a number
//! and each reads as a name or a unit; `time [ms]` there scales its column. An empty cell stays empty.

use crate::quantity::Quantity;

/// The units a header may name, each after an SI prefix or none.
const UNITS: [&str; 7] = ["s", "V", "A", "Hz", "Ω", "ohm", "Ohm"];

/// Why a text does not read, and the line of it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Unread {
    /// The line, the first being 1.
    pub line: usize,
    /// What is wrong there.
    pub said: String,
}

/// One row of a text.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Line {
    /// Its line in the text, the first being 1.
    pub number: usize,
    /// What is written on it.
    pub written: String,
    /// Its cells, a decimal comma made a point; an empty one is empty.
    pub cells: Vec<String>,
}

/// The rows of a text, cut into cells.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct NumberBlock {
    /// The first row when it is a header.
    pub header: Option<Line>,
    /// The rows under it.
    pub lines: Vec<Line>,
    /// Whether commas set the cells apart.
    pub comma_apart: bool,
}

impl NumberBlock {
    /// Reads `text` for a table of `columns` columns, none where it may have any number; `hexadecimal` where a word of
    /// hexadecimal digits is a number.
    pub fn read(text: &str, columns: Option<usize>, hexadecimal: bool) -> Result<NumberBlock, Unread> {
        let text = text.trim_start_matches('\u{feff}');
        let written: Vec<(usize, &str)> = text
            .lines()
            .enumerate()
            .map(|(place, line)| (place + 1, line.split("//").next().unwrap_or_default()))
            .filter(|(_, line)| !line.trim().is_empty() && !line.trim_start().starts_with('#'))
            .collect();
        let apart = ['\t', ';']
            .into_iter()
            .find(|mark| written.iter().any(|(_, line)| line.trim_matches(' ').contains(*mark)));
        let single = matches!(written.as_slice(), [(_, line)] if !line.trim().contains(char::is_whitespace));
        let mut block = NumberBlock {
            comma_apart: apart.is_none() && written.iter().any(|(_, line)| line.contains(',')),
            ..NumberBlock::default()
        };
        for (number, line) in written {
            let cells = match apart {
                Some(mark) => line.split(mark).map(|cell| NumberBlock::pointed(cell.trim())).collect(),
                None if single && NumberBlock::is_decimal_comma(line.trim()) => {
                    vec![NumberBlock::pointed(line.trim())]
                }
                None => {
                    NumberBlock::cut_at_commas(line.trim(), columns).map_err(|said| Unread { line: number, said })?
                }
            };
            let row = Line {
                number,
                written: line.trim().to_string(),
                cells,
            };
            let names = NumberBlock::names(&row.written, apart);
            if block.header.is_none() && block.lines.is_empty() && NumberBlock::is_header(&names, hexadecimal) {
                block.header = Some(Line { cells: names, ..row });
            } else {
                block.lines.push(row);
            }
        }
        Ok(block)
    }

    /// What each of `cells` of a header multiplies the numbers under it by; `columns` are the titles of the table's,
    /// from the one the header begins at.
    pub fn scales(cells: &[String], columns: &[String]) -> Result<Vec<f64>, String> {
        let scale = |(column, cell): (usize, &String)| {
            let wanted = columns.get(column).and_then(|title| NumberBlock::unit(title));
            let Some(unit) = NumberBlock::unit(cell) else {
                return Ok(1.0);
            };
            let base = UNITS.iter().find(|base| unit.ends_with(**base));
            let read = base.and_then(|base| {
                let prefix = unit.strip_suffix(*base)?;
                let size = if prefix.is_empty() {
                    1.0
                } else {
                    Quantity::read(&format!("1{prefix}"))?.value()
                };
                Some((*base, size))
            });
            match read {
                Some((base, size)) if wanted.is_none_or(|wanted| wanted == base) => Ok(size),
                _ => Err(format!(
                    "column {} is in {unit}{}",
                    column + 1,
                    wanted.map_or_else(
                        || ", which is no unit known".to_string(),
                        |wanted| format!(", and the table takes {wanted}")
                    )
                )),
            }
        };
        cells.iter().enumerate().map(scale).collect()
    }

    /// The number of `cell` times `scale`, to twelve figures, which drops what the scaling left in the last ones.
    pub fn scaled(cell: &str, scale: f64) -> Option<String> {
        let value = Quantity::read(cell)?.value() * scale;
        let value: f64 = format!("{value:.11e}").parse().ok()?;
        Some(value.to_string())
    }

    /// The unit written in the brackets of `title`.
    fn unit(title: &str) -> Option<&str> {
        let (_, rest) = title.split_once(['[', '('])?;
        let (unit, _) = rest.split_once([']', ')'])?;
        Some(unit.trim())
    }

    /// The cells of a line read as names: a name may hold blanks, so it is cut at its marks alone, and where it has
    /// none at its blanks, a unit staying with the word before it.
    fn names(line: &str, apart: Option<char>) -> Vec<String> {
        let mark = apart.or_else(|| line.contains(',').then_some(','));
        if let Some(mark) = mark {
            return line.split(mark).map(|name| name.trim().to_string()).collect();
        }
        let mut names: Vec<String> = Vec::new();
        for word in line.split_whitespace() {
            match names.last_mut().filter(|_| word.starts_with(['[', '('])) {
                Some(name) => {
                    name.push(' ');
                    name.push_str(word);
                }
                None => names.push(word.to_string()),
            }
        }
        names
    }

    /// The cells of a line of a text that has no tab and no semicolon.
    fn cut_at_commas(line: &str, columns: Option<usize>) -> Result<Vec<String>, String> {
        let words: Vec<&str> = line.split_whitespace().collect();
        let commas = line.matches(',').count();
        let doubtful = if words.len() > 1 {
            words.iter().find(|word| NumberBlock::has_digits_around_comma(word))
        } else {
            words
                .first()
                .filter(|word| columns == Some(1) && commas == 1 && NumberBlock::has_digits_around_comma(word))
        };
        if let Some(word) = doubtful {
            return Err(format!(
                "`{word}` may be one number or two: write a decimal one with a point, or set the cells apart with `;` \
                 or tabs"
            ));
        }
        if commas == 0 {
            return Ok(words.into_iter().map(str::to_string).collect());
        }
        let cells = line.split(',').flat_map(|part| {
            let words: Vec<String> = part.split_whitespace().map(str::to_string).collect();
            if words.is_empty() { vec![String::new()] } else { words }
        });
        Ok(cells.collect())
    }

    /// Whether `word` has a comma with a digit on each side.
    fn has_digits_around_comma(word: &str) -> bool {
        let bytes = word.as_bytes();
        bytes.windows(3).any(|three| match three {
            [before, b',', after] => before.is_ascii_digit() && after.is_ascii_digit(),
            _ => false,
        })
    }

    /// Whether `cell` is one number written with a decimal comma.
    fn is_decimal_comma(cell: &str) -> bool {
        cell.matches(',').count() == 1
            && !cell.contains('.')
            && NumberBlock::has_digits_around_comma(cell)
            && Quantity::read(&cell.replace(',', ".")).is_some()
    }

    /// `cell` with its decimal comma made a point.
    fn pointed(cell: &str) -> String {
        if NumberBlock::is_decimal_comma(cell) {
            cell.replace(',', ".")
        } else {
            cell.to_string()
        }
    }

    /// Whether no cell can be a number and each one reads as a name or a unit.
    fn is_header(cells: &[String], hexadecimal: bool) -> bool {
        let number = |cell: &String| {
            let word = cell.to_ascii_lowercase();
            matches!(word.as_str(), "nan" | "inf" | "infinity")
                || (hexadecimal && u64::from_str_radix(&cell.replace('_', ""), 16).is_ok())
        };
        let named = |cell: &String| {
            cell.chars()
                .next()
                .is_some_and(|first| first.is_alphabetic() || matches!(first, '[' | '('))
        };
        cells.iter().any(|cell| !cell.is_empty())
            && cells
                .iter()
                .all(|cell| cell.is_empty() || (named(cell) && !number(cell)))
    }
}
