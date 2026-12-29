//! A table kept in a file of the project, under `tables/`. The param says which and the digest of what was chosen; the
//! numbers are read with the units of the header and written into the source, so that the project runs alone.

use std::path::{Path, PathBuf};

use crate::library::Library;
use crate::number_block::{Content, Convention, Line, NumberBlock, Unread};
use crate::piperine::ParamKind;
use crate::refusal::Refusal;
use crate::table_grid::FILE;

/// The folder of a project the files are copied to.
const FOLDER: &str = "tables";

/// What a file must hold: the kind of its param, and the titles of the columns with their units.
pub struct Shape<'catalog> {
    /// The kind of the param.
    pub kind: ParamKind,
    /// The titles of the columns.
    pub columns: &'catalog [String],
}

/// A file read.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct Read {
    /// The table, written as the param would hold it.
    pub grid: String,
    /// Whether the file holds something else than when it was chosen.
    pub changed: bool,
    /// How it was read: `2 columns, comma between`.
    pub read: String,
    /// The line of the file each row is on.
    #[serde(skip)]
    pub lines: Vec<usize>,
}

/// What a paste or a typed cell holds: its rows, or the readings to choose from.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(untagged)]
pub enum Pasted {
    /// The only reading there is.
    Rows {
        /// The cells as they are written, row by row.
        rows: Vec<Vec<String>>,
        /// How they were read: `2 columns, comma between`.
        read: String,
    },
    /// Several, and one is to be chosen.
    Several {
        /// Each way it may be read.
        readings: Vec<Choice>,
    },
}

/// One way a text may be read.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct Choice {
    /// Its name, which a file param keeps.
    pub id: &'static str,
    /// What it makes of the first cell that may be read more than one way: `` `0,5` is 0.5 ``.
    pub said: String,
    /// How it reads the text: `2 columns, comma between`.
    pub read: String,
    /// The rows of a paste read so.
    pub rows: Vec<Vec<String>>,
}

/// What became of a file a person chose.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Taken {
    /// It was copied, and its param holds this.
    Value(String),
    /// It may be read in these ways, and one is to be chosen.
    Readings(Vec<Choice>),
}

/// Where in the table a text goes.
#[derive(Debug, Clone, Copy)]
pub struct Target {
    /// The column of its first cell.
    pub column: usize,
    /// The inputs of a truth table.
    pub inputs: Option<usize>,
    /// Whether it was typed in one cell.
    pub typed: bool,
}

/// The files of one project.
pub struct TableFiles {
    /// The project.
    directory: PathBuf,
}
impl TableFiles {
    /// Those of the project at `directory`.
    pub fn of(directory: &Path) -> TableFiles {
        TableFiles {
            directory: directory.to_path_buf(),
        }
    }

    /// Copies `text`, read from a file called `name`, into the project, and answers what its param then holds. A file
    /// that does not read is not copied; one of the same name with other contents is kept, the new one numbered.
    pub fn take(&self, name: &str, text: &str, shape: &Shape<'_>, chosen: Option<&str>) -> Result<Taken, Refusal> {
        let name = TableFiles::legal(name);
        if let Parsed::Several(choices) = shape.parsed(&name, text, chosen)? {
            return Ok(Taken::Readings(choices));
        }
        let (stem, extension) = name.rsplit_once('.').unwrap_or((name.as_str(), "csv"));
        let failed = |path: &Path, error: std::io::Error| Refusal::file(path, &error);
        let folder = self.directory.join(FOLDER);
        std::fs::create_dir_all(&folder).map_err(|error| failed(&folder, error))?;
        let mut place = 1;
        let mut kept = format!("{stem}.{extension}");
        while std::fs::read_to_string(folder.join(&kept)).is_ok_and(|held| held != text) {
            place += 1;
            kept = format!("{stem}-{place}.{extension}");
        }
        let path = folder.join(&kept);
        std::fs::write(&path, text).map_err(|error| failed(&path, error))?;
        let choice = chosen.map(|chosen| format!(":{chosen}")).unwrap_or_default();
        Ok(Taken::Value(format!(
            "{FILE}{FOLDER}/{kept}#{:016x}{choice}",
            Library::digest(text)
        )))
    }

    /// The table the param value `value` names.
    pub fn read(&self, value: &str, shape: &Shape<'_>) -> Result<Read, Refusal> {
        let no_file = || Refusal::new(format!("`{value}` names no file of `{FOLDER}/`"));
        let (path, digest) = value
            .strip_prefix(FILE)
            .and_then(|rest| rest.rsplit_once('#'))
            .ok_or_else(no_file)?;
        let (digest, chosen) = digest
            .split_once(':')
            .map_or((digest, None), |(digest, chosen)| (digest, Some(chosen)));
        let name = path.strip_prefix(FOLDER).and_then(|rest| rest.strip_prefix('/'));
        let name = name
            .filter(|name| TableFiles::legal(name) == *name)
            .ok_or_else(no_file)?;
        let text = std::fs::read_to_string(self.directory.join(FOLDER).join(name)).map_err(|error| {
            if error.kind() == std::io::ErrorKind::NotFound {
                Refusal::new(format!("the file `{path}` is gone"))
            } else {
                Refusal::new(format!("the file `{path}`: {error}"))
            }
        })?;
        let Parsed::One(grid, lines, read) = shape.parsed(path, &text, chosen)? else {
            let said = format!("the file `{path}` may be read in more than one way now: choose it again");
            return Err(Refusal::new(said));
        };
        Ok(Read {
            grid,
            lines,
            read,
            changed: format!("{:016x}", Library::digest(&text)) != digest,
        })
    }

    /// `name` without its folders, every character a file name may not portably hold made `_`.
    fn legal(name: &str) -> String {
        let last = name.rsplit(['/', '\\']).next().unwrap_or_default();
        let kept = last.chars().map(|each| {
            if each.is_alphanumeric() || matches!(each, '.' | '-' | '_' | ' ') {
                each
            } else {
                '_'
            }
        });
        let kept: String = kept.collect();
        let kept = kept.trim_start_matches('.');
        if kept.is_empty() {
            "table.csv".to_string()
        } else {
            kept.to_string()
        }
    }
}

/// A file as its param reads it.
enum Parsed {
    /// The table, as the param writes it, the line each row is on and how it was read.
    One(String, Vec<usize>, String),
    /// The ways it may be read.
    Several(Vec<Choice>),
}

impl Shape<'_> {
    /// The columns a row has, where the table says.
    fn width(&self) -> Option<usize> {
        Some(self.columns.len()).filter(|width| *width > 0 && self.kind != ParamKind::Matrix)
    }

    /// Whether the table is a list, one number to a row.
    fn list(&self) -> bool {
        matches!(self.kind, ParamKind::Numbers | ParamKind::Words)
    }

    /// What a paste or a typed cell beginning at `target` holds: its numbers, one under a header's unit scaled, or the
    /// readings of it that fit the columns when there are several. Refused when none does.
    pub fn pasted(&self, text: &str, target: Target) -> Result<Pasted, Refusal> {
        let content = match (self.kind, target.inputs) {
            (_, Some(_)) => Content::Levels,
            (ParamKind::Words, None) => Content::Words,
            _ => Content::Numbers,
        };
        let blocks = NumberBlock::readings(text, content, target.typed)
            .map_err(|unread| Shape::unread(&unread, target.typed))?;
        let mut fitting: Vec<(NumberBlock, Vec<Vec<String>>)> = Vec::new();
        let mut refused = None;
        for block in blocks {
            match self.fitted(&block, target) {
                Ok(rows) if fitting.iter().all(|(_, other)| *other != rows) => fitting.push((block, rows)),
                Ok(_) => {}
                Err(refusal) => {
                    refused.get_or_insert(refusal);
                }
            }
        }
        match fitting.as_slice() {
            [] => match refused {
                Some(refusal) => Err(refusal),
                None => Ok(Pasted::Rows {
                    rows: Vec::new(),
                    read: String::new(),
                }),
            },
            [(block, rows)] => Ok(Pasted::Rows {
                rows: rows.clone(),
                read: Shape::read_as(block),
            }),
            several => {
                let choices = several.iter().map(|(block, rows)| Shape::choice(block, rows.clone()));
                Ok(Pasted::Several {
                    readings: choices.collect(),
                })
            }
        }
    }

    /// The rows of one reading of a paste at `target`, when they fit there.
    fn fitted(&self, block: &NumberBlock, target: Target) -> Result<Vec<Vec<String>>, Refusal> {
        let columns = self.columns.get(target.column..).unwrap_or_default();
        let scales = match (&block.header, target.inputs) {
            (Some(header), None) => NumberBlock::scales(&header.cells, columns)
                .map_err(|said| Refusal::new(format!("pasted line {}: {said}", header.number)))?,
            _ => Vec::new(),
        };
        let mut rows: Vec<Vec<String>> = Vec::new();
        for (row, line) in block.lines.iter().enumerate() {
            let mut cells = line.cells.clone();
            for (cell, scale) in cells.iter_mut().zip(&scales) {
                if (scale - 1.0).abs() > f64::EPSILON && !cell.is_empty() {
                    *cell = NumberBlock::scaled(cell, *scale)
                        .ok_or_else(|| Refusal::new(format!("pasted line {}: `{cell}` is no number", line.number)))?;
                }
            }
            if let Some(inputs) = target.inputs {
                Shape::fits_truth(&cells, inputs, row)?;
            }
            rows.push(cells);
        }
        let widest = rows.iter().map(Vec::len).max().unwrap_or(0);
        let headed = block.header.as_ref().map_or(0, |header| header.cells.len());
        if headed > 1 && !rows.is_empty() && rows.iter().all(|row| row.len() != headed) {
            return Err(Refusal::new(format!(
                "the header names {headed} columns, and no row under it has as many"
            )));
        }
        let width = self.width().map(|width| width.saturating_sub(target.column));
        // One line fills a list, one number to a row.
        if self.list() && rows.len() == 1 {
            rows = rows.into_iter().flatten().map(|cell| vec![cell]).collect();
        } else if let Some(width) = width.filter(|width| target.inputs.is_none() && widest > *width) {
            return Err(Refusal::new(format!(
                "the pasted rows have {widest} columns, and the table has room for {width}"
            )));
        }
        Ok(rows)
    }

    /// Why nothing reads a pasted or typed text.
    fn unread(unread: &Unread, typed: bool) -> Refusal {
        if typed {
            return Refusal::new(format!("`{}` is no value", unread.cell));
        }
        Refusal::new(format!(
            "pasted line {}, column {}: `{}` is no value",
            unread.line, unread.column, unread.cell
        ))
    }

    /// How `block` reads its text: its columns, what sets them apart, and what a comma inside a number is.
    fn read_as(block: &NumberBlock) -> String {
        let columns = block.lines.iter().map(|line| Shape::filled(&line.cells).len()).max();
        let columns = match columns.unwrap_or_default() {
            1 => "1 column".to_string(),
            several => {
                let between = match (block.apart, block.convention) {
                    (Some('\t'), _) => "tab",
                    (Some(_), _) => "semicolon",
                    (None, Convention::Apart) => "comma",
                    (None, Convention::Point | Convention::Comma) => "blank",
                };
                format!("{several} columns, {between} between")
            }
        };
        let comma = match block.convention {
            _ if !block.lines.iter().any(|line| line.written.contains(',')) => "",
            Convention::Point => ", comma of thousands",
            Convention::Comma => ", comma decimal",
            Convention::Apart => "",
        };
        format!("{columns}{comma}")
    }

    /// The reading `block`, said by what it makes of the first word that has a comma.
    fn choice(block: &NumberBlock, rows: Vec<Vec<String>>) -> Choice {
        let mut lines = block.lines.iter();
        let word = lines.find_map(|line| {
            let mut words = line
                .written
                .split(|each: char| match block.apart {
                    Some(mark) => each == mark,
                    None => each.is_whitespace(),
                })
                .map(str::trim);
            words.find(|word| word.contains(',') || word.matches('.').count() > 1)
        });
        let word = word.unwrap_or_default().trim_end_matches(',');
        let meaning = match block.convention {
            Convention::Point => word.replace(',', ""),
            Convention::Comma => word.replace('.', "").replace(',', "."),
            Convention::Apart => word.split(',').collect::<Vec<_>>().join(" and "),
        };
        Choice {
            id: block.convention.name(),
            said: format!("`{word}` is {meaning}"),
            read: Shape::read_as(block),
            rows,
        }
    }

    /// Whether a pasted row of a truth table of `inputs` inputs is every input and the output, or an output alone.
    fn fits_truth(cells: &[String], inputs: usize, row: usize) -> Result<(), Refusal> {
        let found = cells.len();
        if found == 1 {
            return Ok(());
        }
        if found != inputs + 1 {
            return Err(Refusal::new(format!(
                "pasted row {} has {found} columns: {inputs} inputs and 1 output are {}, or the output alone 1",
                row + 1,
                inputs + 1
            )));
        }
        match cells
            .iter()
            .take(inputs)
            .find(|cell| !matches!(cell.as_str(), "0" | "1"))
        {
            None => Ok(()),
            Some(cell) => Err(Refusal::new(format!(
                "pasted row {}: an input is `{cell}`, and it must be 0 or 1",
                row + 1
            ))),
        }
    }

    /// The table of the file `path` holding `text`, read as `chosen` where a choice was made.
    fn parsed(&self, path: &str, text: &str, chosen: Option<&str>) -> Result<Parsed, Refusal> {
        let at = |line: usize, said: String| Refusal::new(format!("`{path}`, line {line}: {said}"));
        let words = self.kind == ParamKind::Words;
        let content = if words { Content::Hexadecimal } else { Content::Numbers };
        let blocks = NumberBlock::readings(text, content, false).map_err(|unread| {
            let written = &unread.written;
            at(unread.line, format!("`{written}` is not all numbers"))
        })?;
        // Those whose rows are no wider than the table's, a header's columns met; a list takes several on a line.
        let fits = |block: &NumberBlock| {
            let width = self.width().filter(|_| !self.list() || words);
            let headed = block.header.as_ref().map_or(0, |header| header.cells.len());
            let within = width.is_none_or(|width| {
                let mut lines = block.lines.iter();
                let points = self.kind == ParamKind::Points;
                words
                    || lines.all(|line| {
                        let filled = Shape::filled(&line.cells).len();
                        // A point is a time and a value: a row of one number is none.
                        filled <= width && !(points && filled < width)
                    })
            });
            let met = headed < 2 || block.lines.iter().any(|line| line.cells.len() >= headed);
            within && met
        };
        let mut fitting: Vec<&NumberBlock> = Vec::new();
        for block in blocks.iter().filter(|block| fits(block)) {
            let cells = |block: &NumberBlock| block.lines.iter().map(|line| line.cells.clone()).collect::<Vec<_>>();
            if fitting.iter().all(|other| cells(other) != cells(block)) {
                fitting.push(block);
            }
        }
        if let Some(chosen) = chosen {
            fitting = blocks
                .iter()
                .filter(|block| block.convention.name() == chosen)
                .collect();
            if fitting.is_empty() {
                let said = format!("`{path}` no longer reads as was chosen: choose it again");
                return Err(Refusal::new(said));
            }
        }
        if fitting.len() > 1 {
            let choices = fitting.iter().map(|block| Shape::choice(block, Vec::new()));
            return Ok(Parsed::Several(choices.collect()));
        }
        match fitting.first().copied().or_else(|| blocks.first()) {
            Some(block) => self.tabled(path, block),
            None => Err(Refusal::new(format!("`{path}` holds no numbers"))),
        }
    }

    /// `cells` without those left empty past the first.
    fn filled(cells: &[String]) -> &[String] {
        let end = cells.iter().rposition(|cell| !cell.is_empty()).map_or(0, |at| at + 1);
        cells.get(..end).unwrap_or(cells)
    }

    /// The table of one reading of the file `path`.
    fn tabled(&self, path: &str, block: &NumberBlock) -> Result<Parsed, Refusal> {
        let at = |line: usize, said: String| Refusal::new(format!("`{path}`, line {line}: {said}"));
        let words = self.kind == ParamKind::Words;
        let addressed = block.header.as_ref().filter(|_| words).filter(|header| {
            header.cells.first().is_some_and(|name| {
                let name = name.to_ascii_lowercase();
                name.starts_with("addr") || name.starts_with("adr")
            })
        });
        let scales = match &block.header {
            Some(header) if !words => {
                NumberBlock::scales(&header.cells, self.columns).map_err(|said| at(header.number, said))?
            }
            _ => Vec::new(),
        };
        if words && addressed.is_none() && Shape::counts_up(&block.lines) {
            let first = block.lines.first().map_or(1, |line| line.number);
            let said = "the first column counts up from 0 like addresses: name the columns `address,word`, or write \
                        the words alone";
            return Err(at(first, said.to_string()));
        }
        let mut rows: Vec<Vec<String>> = Vec::new();
        let mut lines = Vec::new();
        for line in &block.lines {
            let mut cells = line.cells.as_slice();
            // Cells left empty past the last column of the table are not of it.
            let width = self.width().unwrap_or(1);
            while cells.len() > width && cells.last().is_some_and(String::is_empty) {
                cells = &cells[..cells.len() - 1];
            }
            if let Some(column) = cells.iter().position(String::is_empty) {
                return Err(at(line.number, format!("column {} is empty", column + 1)));
            }
            let mut numbers = Vec::new();
            for (column, cell) in cells.iter().enumerate() {
                let number = if words {
                    let word = u64::from_str_radix(&cell.replace('_', ""), 16);
                    word.ok().map(|word| word.to_string())
                } else {
                    NumberBlock::scaled(cell, scales.get(column).copied().unwrap_or(1.0))
                };
                let written = &line.written;
                numbers.push(number.ok_or_else(|| at(line.number, format!("`{written}` is not all numbers")))?);
            }
            if addressed.is_some() {
                let wanted = rows.len().to_string();
                match numbers.as_slice() {
                    [address, word] if *address == wanted => numbers = vec![word.clone()],
                    _ => {
                        let said =
                            format!("a row is an address and its word, the addresses in order: this is {wanted}");
                        return Err(at(line.number, said));
                    }
                }
            }
            if self.kind == ParamKind::Points && numbers.len() != 2 {
                return Err(at(line.number, format!("{} numbers, and a row has two", numbers.len())));
            }
            lines.extend(std::iter::repeat_n(line.number, if words { numbers.len() } else { 1 }));
            rows.push(numbers);
        }
        if rows.is_empty() {
            return Err(Refusal::new(format!("`{path}` holds no numbers")));
        }
        Ok(Parsed::One(self.written(&rows), lines, Shape::read_as(block)))
    }

    /// Whether every line has two cells and the first ones are 0, 1, 2 and so on.
    fn counts_up(lines: &[Line]) -> bool {
        let mut places = lines.iter().enumerate();
        lines.len() > 1
            && places.all(|(place, line)| {
                line.cells.len() == 2 && line.cells.first().is_some_and(|first| first.parse() == Ok(place))
            })
    }

    /// The rows as the param writes them.
    fn written(&self, rows: &[Vec<String>]) -> String {
        let joined = |between: &str| {
            let rows: Vec<String> = rows.iter().map(|row| row.join(" ")).collect();
            rows.join(between)
        };
        match self.kind {
            ParamKind::Points => joined(", "),
            ParamKind::Matrix => joined("; "),
            ParamKind::Real
            | ParamKind::Integer
            | ParamKind::Boolean
            | ParamKind::Choice
            | ParamKind::Bits
            | ParamKind::Numbers
            | ParamKind::Signs
            | ParamKind::Words
            | ParamKind::Text
            | ParamKind::Waveform
            | ParamKind::Unsupported => joined(" "),
        }
    }
}
