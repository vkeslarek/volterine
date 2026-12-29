//! A table kept in a file of the project, under `tables/`. The param says which and the digest of what was chosen; the
//! numbers are read with the units of the header and written into the source, so that the project runs alone.

use std::path::{Path, PathBuf};

use crate::library::Library;
use crate::number_block::{Line, NumberBlock};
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
    /// The line of the file each row is on.
    #[serde(skip)]
    pub lines: Vec<usize>,
}

/// What a paste or a typed cell holds.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct Pasted {
    /// Its rows of cells, an empty one empty.
    pub rows: Vec<Vec<String>>,
}

/// Where in the table a paste begins.
#[derive(Debug, Clone, Copy)]
pub struct Target {
    /// The column of its first cell.
    pub column: usize,
    /// The inputs of a truth table.
    pub inputs: Option<usize>,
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
    pub fn take(&self, name: &str, text: &str, shape: &Shape<'_>) -> Result<String, Refusal> {
        let name = TableFiles::legal(name);
        shape.parsed(&name, text)?;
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
        Ok(format!("{FILE}{FOLDER}/{kept}#{:016x}", Library::digest(text)))
    }

    /// The table the param value `value` names.
    pub fn read(&self, value: &str, shape: &Shape<'_>) -> Result<Read, Refusal> {
        let no_file = || Refusal::new(format!("`{value}` names no file of `{FOLDER}/`"));
        let (path, digest) = value
            .strip_prefix(FILE)
            .and_then(|rest| rest.rsplit_once('#'))
            .ok_or_else(no_file)?;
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
        let (grid, lines) = shape.parsed(path, &text)?;
        Ok(Read {
            grid,
            lines,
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

impl Shape<'_> {
    /// The columns a row has, where the table says.
    fn width(&self) -> Option<usize> {
        Some(self.columns.len()).filter(|width| *width > 0 && self.kind != ParamKind::Matrix)
    }

    /// What a paste or a typed cell beginning at `target` holds: its numbers as typed, one under a header's unit
    /// scaled. Refused when its cells do not fit the columns.
    pub fn pasted(&self, text: &str, target: Target) -> Result<Pasted, Refusal> {
        let width = self.width().map(|width| width.saturating_sub(target.column));
        let all = target.inputs.map(|inputs| inputs + 1);
        let block = NumberBlock::read(text, all.or(self.width()), false)
            .map_err(|unread| Refusal::new(format!("pasted line {}: {}", unread.line, unread.said)))?;
        let columns = self.columns.get(target.column..).unwrap_or_default();
        let scales = match (&block.header, target.inputs) {
            (Some(header), None) => NumberBlock::scales(&header.cells, columns)
                .map_err(|said| Refusal::new(format!("pasted line {}: {said}", header.number)))?,
            _ => Vec::new(),
        };
        let list = matches!(self.kind, ParamKind::Numbers | ParamKind::Words);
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
        // One line fills a list, one number to a row.
        if list && rows.len() == 1 {
            rows = rows.into_iter().flatten().map(|cell| vec![cell]).collect();
        } else if let Some(width) = width.filter(|width| target.inputs.is_none() && widest > *width) {
            return Err(Refusal::new(format!(
                "the pasted rows have {widest} columns, and the table has room for {width}"
            )));
        }
        Ok(Pasted { rows })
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

    /// The table of the file `path` holding `text`, as the param writes it, and the line each row is on.
    fn parsed(&self, path: &str, text: &str) -> Result<(String, Vec<usize>), Refusal> {
        let at = |line: usize, said: String| Refusal::new(format!("`{path}`, line {line}: {said}"));
        let words = self.kind == ParamKind::Words;
        let block = NumberBlock::read(text, self.width(), words).map_err(|unread| at(unread.line, unread.said))?;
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
                let hint = if block.comma_apart {
                    "; with decimal commas, set the cells apart with `;` or tabs"
                } else {
                    ""
                };
                return Err(at(
                    line.number,
                    format!("{} numbers, and a row has two{hint}", numbers.len()),
                ));
            }
            lines.extend(std::iter::repeat_n(line.number, if words { numbers.len() } else { 1 }));
            rows.push(numbers);
        }
        if rows.is_empty() {
            return Err(Refusal::new(format!("`{path}` holds no numbers")));
        }
        Ok((self.written(&rows), lines))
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
            | ParamKind::Waveform
            | ParamKind::Unsupported => joined(" "),
        }
    }
}
