//! A table kept in a file of the project, under `tables/`. The param says which and the digest of what was chosen; the
//! numbers are read with the units of the header and written into the source, so that the project runs alone.

use std::path::{Path, PathBuf};

use crate::library::Library;
use crate::piperine::ParamKind;
use crate::quantity::Quantity;
use crate::refusal::Refusal;
use crate::table_grid::{Cells, FILE};

/// The folder of a project the files are copied to.
const FOLDER: &str = "tables";

/// The units a header may name, each after an SI prefix or none.
const UNITS: [&str; 7] = ["s", "V", "A", "Hz", "Ω", "ohm", "Ohm"];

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
        TableFiles::parsed(&name, text, shape)?;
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
        Ok(Read {
            grid: TableFiles::parsed(path, &text, shape)?,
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

    /// The table of `text`, as the param of `shape` writes it.
    fn parsed(path: &str, text: &str, shape: &Shape<'_>) -> Result<String, Refusal> {
        let mut scales: Vec<f64> = Vec::new();
        let mut rows: Vec<Vec<String>> = Vec::new();
        for (place, line) in text.lines().enumerate() {
            let line = line.split("//").next().unwrap_or_default().trim();
            if line.is_empty() || line.starts_with('#') {
                continue;
            }
            let at = |said: String| Refusal::new(format!("`{path}`, line {}: {said}", place + 1));
            let cells = TableFiles::cells(line);
            let numbers: Option<Vec<String>> = cells
                .iter()
                .enumerate()
                .map(|(column, cell)| TableFiles::number(cell, shape.kind, scales.get(column).copied()))
                .collect();
            match numbers {
                Some(numbers) => {
                    if shape.kind == ParamKind::Points && numbers.len() != 2 {
                        return Err(at(format!("{} numbers, and a row has two", numbers.len())));
                    }
                    rows.push(numbers);
                }
                None if rows.is_empty() && scales.is_empty() && shape.kind != ParamKind::Words => {
                    scales = TableFiles::scales(&cells, shape).map_err(at)?;
                }
                None => return Err(at(format!("`{line}` is not all numbers"))),
            }
        }
        if rows.is_empty() {
            return Err(Refusal::new(format!("`{path}` holds no numbers")));
        }
        Ok(TableFiles::written(shape.kind, &rows))
    }

    /// The cells of a line: set apart by tabs, semicolons or commas, else by blanks.
    fn cells(line: &str) -> Vec<&str> {
        let marks = ['\t', ';', ','];
        if line.contains(marks) {
            line.split(marks)
                .map(str::trim)
                .filter(|cell| !cell.is_empty())
                .collect()
        } else {
            Cells::words(line)
        }
    }

    /// The number of a cell, times the scale of its column; a word of a ROM is in hexadecimal.
    fn number(cell: &str, kind: ParamKind, scale: Option<f64>) -> Option<String> {
        if kind == ParamKind::Words {
            return u64::from_str_radix(&cell.replace('_', ""), 16)
                .ok()
                .map(|word| word.to_string());
        }
        let value = Quantity::read(cell)?.value() * scale.unwrap_or(1.0);
        // To twelve figures, which drops what the scaling left in the last ones.
        let value: f64 = format!("{value:.11e}").parse().ok()?;
        Some(value.to_string())
    }

    /// What each column of a header such as `time [ms]` multiplies its numbers by.
    fn scales(cells: &[&str], shape: &Shape<'_>) -> Result<Vec<f64>, String> {
        let scale = |(column, cell): (usize, &&str)| {
            let wanted = shape.columns.get(column).and_then(|title| TableFiles::unit(title));
            let Some(unit) = TableFiles::unit(cell) else {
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

    /// The unit written in the brackets of `title`.
    fn unit(title: &str) -> Option<&str> {
        let (_, rest) = title.split_once(['[', '('])?;
        let (unit, _) = rest.split_once([']', ')'])?;
        Some(unit.trim())
    }

    /// The rows as the param of `kind` writes them.
    fn written(kind: ParamKind, rows: &[Vec<String>]) -> String {
        let joined = |between: &str| {
            let rows: Vec<String> = rows.iter().map(|row| row.join(" ")).collect();
            rows.join(between)
        };
        match kind {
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
