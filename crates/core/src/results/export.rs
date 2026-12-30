//! A result taken out as text: every row of the curves asked for, at full precision, with names and units in the head.
//! Comma separated, the point as the decimal sign: what a spreadsheet opens.

use std::fs::File;
use std::io::{BufWriter, Write};
use std::path::{Path, PathBuf};

use serde::Deserialize;

use crate::refusal::Refusal;
use crate::results::ResultFolder;
use crate::results::manifest::Manifest;
use crate::wire_types::State;

/// Rows read at once.
const CHUNK: usize = 1 << 16;

/// One column of the file.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ExportColumn {
    /// What heads it, unit included.
    pub title: String,
    /// The column of the result.
    pub column: usize,
    /// Whether its values are whole, the level of a bit or of a bus: written with every digit.
    #[serde(default)]
    pub whole: bool,
    /// Of a curve worked out from wires with states, which the result does not list: what they can hold.
    #[serde(default)]
    pub states: Vec<String>,
    /// And how many wires.
    #[serde(default)]
    pub bits: Option<u32>,
}

/// What a CSV of a result holds.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ExportQuery {
    /// The project.
    pub directory: PathBuf,
    /// The analysis.
    pub analysis: String,
    /// The run the page knows.
    pub run: String,
    /// What heads the first column, the scale.
    pub scale: String,
    /// The columns after it.
    pub columns: Vec<ExportColumn>,
    /// The least value of the scale taken; all of it without.
    #[serde(default)]
    pub from: Option<f64>,
    /// The greatest.
    #[serde(default)]
    pub to: Option<f64>,
    /// Whether only the rows where a column changes are written, with the first and the last: the file of levels.
    #[serde(default)]
    pub changes: bool,
    /// The file to write; the text is answered without one.
    #[serde(default)]
    pub path: Option<PathBuf>,
}

/// Writing results as text.
pub struct Export;

impl Export {
    /// Writes the CSV of `query` to `target`; answers the rows written.
    pub fn csv(query: &ExportQuery, target: &mut impl Write) -> Result<usize, Refusal> {
        let folder = ResultFolder::of(&query.directory, &query.analysis);
        let manifest = Manifest::read(&folder)?.ok_or_else(|| Refusal::new("the result is gone"))?;
        if manifest.run != query.run {
            return Err(Refusal::new("the result was replaced by another run"));
        }
        let failed = |error: std::io::Error| Refusal::new(format!("the file cannot be written: {error}"));
        // What has states is written from the column of what its wires hold, asked for by that column or by the other.
        let taken: Vec<(usize, &[String], u32)> = query
            .columns
            .iter()
            .map(|each| {
                let mut signals = manifest.signals.iter();
                let signal = signals.find(|signal| [Some(signal.column), signal.coded].contains(&Some(each.column)));
                let listed = signal.and_then(|signal| Some((signal.coded?, signal.states.as_slice(), signal.bits)));
                let (column, states, bits) = listed.unwrap_or((each.column, &each.states, each.bits));
                (column, states, bits.unwrap_or(1))
            })
            .collect();
        let mut paths = vec![ResultFolder::scale(&folder)];
        paths.extend(
            taken
                .iter()
                .map(|(column, _, _)| ResultFolder::column(&folder, *column)),
        );
        let mut files = paths
            .iter()
            .map(|path| Export::open(path))
            .collect::<Result<Vec<_>, Refusal>>()?;
        // A file taken of a fast run says so where its times are named.
        let scale = manifest.fast.as_ref().map_or_else(
            || query.scale.clone(),
            |mark| format!("{} (fast run, smallest detail {:e} s)", query.scale, mark.step),
        );
        let heads = std::iter::once(&scale).chain(query.columns.iter().map(|each| &each.title));
        let heads: Vec<String> = heads.map(|head| Export::quoted(head)).collect();
        writeln!(target, "{}", heads.join(",")).map_err(failed)?;
        let [from, to] = [
            query.from.unwrap_or(f64::NEG_INFINITY),
            query.to.unwrap_or(f64::INFINITY),
        ];
        let mut written = 0;
        let mut row = 0;
        let mut held: Vec<u64> = Vec::new();
        while row < manifest.rows {
            let count = CHUNK.min(manifest.rows - row);
            let chunks = files
                .iter_mut()
                .map(|file| Export::read(file, count))
                .collect::<Result<Vec<_>, Refusal>>()?;
            for place in 0..count {
                let at = chunks[0][place];
                if at < from || at > to {
                    continue;
                }
                if query.changes {
                    let now: Vec<u64> = chunks[1..].iter().map(|column| column[place].to_bits()).collect();
                    if now == held && row + place + 1 < manifest.rows {
                        continue;
                    }
                    held = now;
                }
                write!(target, "{}", Export::number(at)).map_err(failed)?;
                for (column, ((_, states, bits), asked)) in chunks[1..].iter().zip(taken.iter().zip(&query.columns)) {
                    target.write_all(b",").map_err(failed)?;
                    let value = column[place];
                    // No number is an empty cell; a number without end stays one; a state is said as it is named.
                    if let Some(state) = Export::state(states, *bits, value) {
                        target.write_all(Export::quoted(&state).as_bytes()).map_err(failed)?;
                        continue;
                    }
                    if value.is_nan() {
                        continue;
                    }
                    if asked.whole {
                        write!(target, "{value:.0}").map_err(failed)?;
                    } else {
                        write!(target, "{}", Export::number(value)).map_err(failed)?;
                    }
                }
                target.write_all(b"\n").map_err(failed)?;
                written += 1;
            }
            row += count;
        }
        target.flush().map_err(failed)?;
        Ok(written)
    }

    /// Writes the CSV of `query` into the file at `path`.
    pub fn csv_file(query: &ExportQuery, path: &Path) -> Result<usize, Refusal> {
        let file = File::create(path).map_err(|error| Refusal::file(path, &error))?;
        Export::csv(query, &mut BufWriter::new(file))
    }

    /// `value` in the fewest signs that read back as it: with a power of ten only where that is the shorter way.
    fn number(value: f64) -> String {
        let [plain, powered] = [format!("{value}"), format!("{value:e}")];
        match powered.len() < plain.len() {
            true => powered,
            false => plain,
        }
    }

    /// The file at `path` to be read from its start.
    fn open(path: &Path) -> Result<std::io::BufReader<File>, Refusal> {
        let file = File::open(path).map_err(|error| Refusal::file(path, &error))?;
        Ok(std::io::BufReader::new(file))
    }

    /// The next `count` numbers of `file`.
    fn read(file: &mut impl std::io::Read, count: usize) -> Result<Vec<f64>, Refusal> {
        let mut bytes = vec![0; count * 8];
        file.read_exact(&mut bytes)
            .map_err(|error| Refusal::new(format!("the result is damaged: {error}")))?;
        let (chunks, _) = bytes.as_chunks::<8>();
        Ok(chunks.iter().map(|chunk| f64::from_le_bytes(*chunk)).collect())
    }

    /// What `value` is called among `states`, on a wire of `bits`: the number of a bus whose bits all hold 0 or 1, else
    /// a state for each bit, the highest first; none for a column of numbers.
    fn state(states: &[String], bits: u32, value: f64) -> Option<String> {
        let digits = State::digits(states.len(), bits, value)?;
        if bits > 1
            && let Some(number) = State::number(states.len(), bits, value)
        {
            return Some(number.to_string());
        }
        let mut said = digits.iter().rev().map(|digit| states.get(*digit).map(String::as_str));
        said.try_fold(String::new(), |text, state| Some(text + state?))
    }

    /// A head as a CSV cell: quoted when it holds a comma, a quote or a line end.
    fn quoted(head: &str) -> String {
        if head.contains([',', '"', '\n']) {
            format!("\"{}\"", head.replace('"', "\"\""))
        } else {
            head.to_string()
        }
    }
}
