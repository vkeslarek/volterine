//! The one reader of the numbers a person gives a table: typed in a cell, pasted, or in a file.
//!
//! The rule. Tabs set cells apart if the text has any, else semicolons, and every mark inside a cell belongs to its
//! number; else cells are set apart by blanks, or by commas and blanks. A comma inside a number is then a decimal one
//! (`0,5`), one of thousands (`1,234`) or no part of it (`0,5` is 0 and 5), and a point is decimal,
//! as in MSL: `1.234` alone is never asked. Only decimal commas beside it, or two points in one number, make it one of
//! thousands (`1.234,56`). Every reading of the whole text by one of these is kept when
//! each cell of it is a number; the table then keeps those that fit its columns. One left is used, several are asked,
//! none is refused. A typed cell is one number, never two. A first row is a header only when no cell of it can be a
//! number and each reads as a name or a unit; `time [ms]` there scales its column. A line before the numbers that
//! begins with `#` and a blank or a word is a comment. An empty cell stays empty.

use crate::generator::Generator;
use crate::quantity::Quantity;

/// The units a header may name, each after an SI prefix or none.
const UNITS: [&str; 7] = ["s", "V", "A", "Hz", "Ω", "ohm", "Ohm"];

/// What the cells of a text are.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Content {
    /// Numbers with a suffix of MSL.
    Numbers,
    /// Whole numbers.
    Words,
    /// Words in hexadecimal, as a file holds them; each is judged by its reader.
    Hexadecimal,
    /// Levels of a truth table, judged by its reader.
    Levels,
}

/// What a comma and a point are in one reading of a text.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Convention {
    /// The point is decimal and the comma, if any, of thousands.
    Point,
    /// The comma is decimal and the point, if any, of thousands.
    Comma,
    /// Commas set cells apart and the point is decimal.
    Apart,
}

impl Convention {
    /// Its name, which a file param keeps.
    pub fn name(self) -> &'static str {
        match self {
            Convention::Point => "point",
            Convention::Comma => "comma",
            Convention::Apart => "apart",
        }
    }
}

/// Why no reading of a text holds, and the line of it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Unread {
    /// The line, the first being 1.
    pub line: usize,
    /// The column of the cell that is no value, the first being 1.
    pub column: usize,
    /// What is written on the line.
    pub written: String,
    /// The cell.
    pub cell: String,
}

/// One row of a text.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Line {
    /// Its line in the text, the first being 1.
    pub number: usize,
    /// What is written on it.
    pub written: String,
    /// Its cells, their numbers with a point and no mark of thousands; an empty one is empty.
    pub cells: Vec<String>,
}

/// The rows of a text, cut into cells by one convention.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NumberBlock {
    /// The convention it is read by.
    pub convention: Convention,
    /// The mark that sets its cells apart, where it has one.
    pub apart: Option<char>,
    /// The first row when it is a header.
    pub header: Option<Line>,
    /// The rows under it.
    pub lines: Vec<Line>,
}

impl NumberBlock {
    /// Every reading of `text` whose cells are all what `content` says; `typed` where the text is one cell.
    pub fn readings(text: &str, content: Content, typed: bool) -> Result<Vec<NumberBlock>, Unread> {
        let written = NumberBlock::written(text.trim_start_matches('\u{feff}'));
        let apart = ['\t', ';']
            .into_iter()
            .find(|mark| !typed && written.iter().any(|(_, line)| line.trim_matches(' ').contains(*mark)));
        let comma = written.iter().any(|(_, line)| line.contains(','));
        let pointed_twice = written
            .iter()
            .flat_map(|(_, line)| line.split([',', ';', ' ', '\t']))
            .any(|word| word.matches('.').count() > 1);
        let mut conventions = Vec::new();
        if content == Content::Numbers {
            conventions.push(Convention::Point);
            if comma || pointed_twice {
                conventions.push(Convention::Comma);
            }
        } else if apart.is_some() || typed || !comma {
            conventions.push(Convention::Point);
        }
        if apart.is_none() && !typed && comma {
            conventions.push(Convention::Apart);
        }
        let mut found = Vec::new();
        let mut worst: Option<(usize, Unread)> = None;
        for convention in conventions {
            let mut block = NumberBlock {
                convention,
                apart,
                header: None,
                lines: Vec::new(),
            };
            let mut bad = Vec::new();
            for (number, line) in &written {
                let cells: Vec<&str> = match (apart, convention) {
                    _ if typed => vec![line.trim()],
                    (Some(mark), _) => line.split(mark).map(str::trim).collect(),
                    (None, Convention::Apart) => NumberBlock::cut_at_commas(line),
                    (None, Convention::Point | Convention::Comma) => line.split_whitespace().collect(),
                };
                if block.header.is_none() && block.lines.is_empty() && !typed {
                    let names = NumberBlock::names(line.trim(), apart);
                    if NumberBlock::is_header(&names, content == Content::Hexadecimal) {
                        block.header = Some(Line {
                            number: *number,
                            written: line.trim().to_string(),
                            cells: names,
                        });
                        continue;
                    }
                }
                let cells = cells
                    .iter()
                    .enumerate()
                    .map(|(column, cell)| {
                        NumberBlock::value(cell, content, convention).unwrap_or_else(|| {
                            bad.push(Unread {
                                line: *number,
                                column: column + 1,
                                written: line.trim().to_string(),
                                cell: (*cell).to_string(),
                            });
                            String::new()
                        })
                    })
                    .collect();
                block.lines.push(Line {
                    number: *number,
                    written: line.trim().to_string(),
                    cells,
                });
            }
            match bad.first() {
                None => found.push(block),
                Some(first) if worst.as_ref().is_none_or(|(count, _)| bad.len() < *count) => {
                    worst = Some((bad.len(), first.clone()));
                }
                Some(_) => {}
            }
        }
        match worst {
            Some((_, unread)) if found.is_empty() => Err(unread),
            _ => Ok(found),
        }
    }

    /// The lines of `text` that are not blank nor a comment, each with its number.
    fn written(text: &str) -> Vec<(usize, &str)> {
        let mut found: Vec<(usize, &str)> = Vec::new();
        for (place, line) in text.lines().enumerate() {
            let line = line.split("//").next().unwrap_or_default();
            if line.trim().is_empty() || (found.is_empty() && NumberBlock::is_comment(line.trim())) {
                continue;
            }
            found.push((place + 1, line));
        }
        found
    }

    /// Whether a line begins with `#` and a blank or a word, which an error of a spreadsheet (`#N/A`, `###`,
    /// `#DIV/0!`) does not.
    fn is_comment(line: &str) -> bool {
        let Some(rest) = line.strip_prefix('#') else {
            return false;
        };
        let word = rest.split([' ', '\t', ',', ';']).next().unwrap_or_default();
        rest.is_empty()
            || rest.starts_with([' ', '\t'])
            || (word.starts_with(char::is_alphabetic) && !word.contains(['/', '!', '?']))
    }

    /// `cell` as the reading writes it, when it is what `content` says.
    fn value(cell: &str, content: Content, convention: Convention) -> Option<String> {
        if cell.is_empty() {
            return Some(String::new());
        }
        match content {
            Content::Numbers => NumberBlock::number(cell, convention),
            Content::Words => Generator::whole(cell).map(|_| cell.to_string()),
            Content::Hexadecimal => Some(cell.to_string()),
            Content::Levels => (!cell.contains([',', ' '])).then(|| cell.to_string()),
        }
    }

    /// `cell` read as a number by `convention`, written with a point and no mark of thousands.
    fn number(cell: &str, convention: Convention) -> Option<String> {
        let (decimal, thousands) = match convention {
            Convention::Point => ('.', Some(',')),
            Convention::Comma => (',', Some('.')),
            Convention::Apart => ('.', None),
        };
        let (sign, digits) = cell.strip_prefix('-').map_or(("", cell), |rest| ("-", rest));
        let end = digits
            .find(|each: char| !(each.is_ascii_digit() || Some(each) == thousands))
            .unwrap_or(digits.len());
        let (whole, rest) = digits.split_at(end);
        let groups: Vec<&str> = thousands.map_or_else(|| vec![whole], |mark| whole.split(mark).collect());
        let grouped = match groups.as_slice() {
            [_] => true,
            [first, others @ ..] => {
                (1..=3).contains(&first.len()) && !first.starts_with('0') && others.iter().all(|group| group.len() == 3)
            }
            [] => false,
        };
        let (fraction, tail) = match rest.strip_prefix(decimal) {
            Some(after) => {
                let end = after.find(|each: char| !each.is_ascii_digit()).unwrap_or(after.len());
                let (fraction, tail) = after.split_at(end);
                (Some(fraction), tail)
            }
            None => (None, rest),
        };
        if !grouped || fraction.is_some_and(str::is_empty) || tail.contains(['.', ',']) {
            return None;
        }
        let point = fraction.map(|fraction| format!(".{fraction}")).unwrap_or_default();
        let written = format!("{sign}{}{point}{tail}", groups.concat());
        Quantity::bare(&written).map(|_| written)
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
                    Quantity::bare(&format!("1{prefix}"))?.value()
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
        let value = Quantity::bare(cell)?.value() * scale;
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

    /// The cells of a line where commas and blanks set them apart; nothing between two commas is an empty one.
    fn cut_at_commas(line: &str) -> Vec<&str> {
        let line = line.trim();
        if !line.contains(',') {
            return line.split_whitespace().collect();
        }
        line.split(',')
            .flat_map(|part| {
                let words: Vec<&str> = part.split_whitespace().collect();
                if words.is_empty() { vec![""] } else { words }
            })
            .collect()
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
