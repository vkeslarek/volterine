//! `plots.json`: the board of a project, the person's arrangement of plots. The core holds the format and its version
//! and writes one curve to a line; what a plot holds is the page's, which reads it and says what it cannot.

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};

use crate::refusal::Refusal;

/// What the file holds: the plots, and how far down the person had scrolled them.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SavedBoard {
    /// Each plot as the page wrote it.
    pub plots: Vec<Value>,
    /// Pixels from the top.
    #[serde(default)]
    pub scroll: f64,
    /// What the scope of a live run is set to, as the page wrote it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scope: Option<Value>,
    /// Which result of each analysis the plots that have no number of their own are of, as the page wrote it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub front: Option<Value>,
}

/// Why a board could not be read.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BoardFault {
    /// What is wrong with the file.
    pub refusal: Refusal,
    /// Whether a newer Volterine wrote it: then it is not written over unless the person says so.
    pub newer: bool,
}

/// The reader and writer of `plots.json`.
pub struct PlotsFile;

impl PlotsFile {
    /// The name of the file in the folder of a project.
    pub const NAME: &'static str = "plots.json";

    /// What the file says it is.
    const FORMAT: &'static str = "volterine-board";

    /// The version this Volterine writes and the newest it reads.
    const VERSION: u64 = 2;

    /// The board that the text of a file holds, refusing what is not a board of this version.
    pub fn read(text: &str) -> Result<SavedBoard, BoardFault> {
        let refused = |message: String, newer: bool| BoardFault {
            refusal: Refusal::new(message),
            newer,
        };
        let value: Value = serde_json::from_str(text)
            .map_err(|error| refused(format!("`plots.json` is not valid: {error}"), false))?;
        if value.get("format").and_then(Value::as_str) != Some(PlotsFile::FORMAT) {
            return Err(refused("`plots.json` is not a Volterine board".to_string(), false));
        }
        match value.get("version").and_then(Value::as_u64) {
            Some(version) if version <= PlotsFile::VERSION => {}
            _ => {
                return Err(refused(
                    "`plots.json` was written by a newer Volterine".to_string(),
                    true,
                ));
            }
        }
        let scroll = value.get("scroll").and_then(Value::as_f64).unwrap_or(0.0);
        match value.get("plots").and_then(Value::as_array) {
            Some(plots) if plots.iter().all(PlotsFile::is_plot) => Ok(SavedBoard {
                plots: plots.clone(),
                scroll,
                scope: value.get("scope").cloned(),
                front: value.get("front").cloned(),
            }),
            _ => Err(refused(
                "`plots.json` is not valid: `plots` is a list of plots with their `curves`".to_string(),
                false,
            )),
        }
    }

    /// The text of `board`.
    pub fn write(board: &SavedBoard) -> Result<String, Refusal> {
        let written = board
            .plots
            .iter()
            .map(PlotsFile::plot)
            .collect::<Result<Vec<_>, Refusal>>()?;
        Ok(format!(
            "{{\n\"format\": {},\n\"version\": {},\n\"scroll\": {},{}{}\n\"plots\": [{}\n]\n}}\n",
            json!(PlotsFile::FORMAT),
            PlotsFile::VERSION,
            json!(board.scroll),
            board
                .scope
                .as_ref()
                .map(|scope| format!("\n\"scope\": {scope},"))
                .unwrap_or_default(),
            board
                .front
                .as_ref()
                .map(|front| format!("\n\"front\": {front},"))
                .unwrap_or_default(),
            written.join(",")
        ))
    }

    /// Whether `plot` is an object with a list of curves.
    fn is_plot(plot: &Value) -> bool {
        plot.get("curves").is_some_and(Value::is_array)
    }

    /// The text of one plot: what it is on one line, then one curve to a line.
    fn plot(plot: &Value) -> Result<String, Refusal> {
        let (Some(fields), Some(curves)) = (plot.as_object(), plot.get("curves").and_then(Value::as_array)) else {
            return Err(Refusal::new("a plot of the board is an object with its curves"));
        };
        let mut rest: Map<String, Value> = fields.clone();
        rest.remove("curves");
        let mut head = Value::Object(rest).to_string();
        head.pop();
        let separator = if head.len() > 1 { "," } else { "" };
        let lines: Vec<String> = curves.iter().map(|curve| format!("\n  {curve}")).collect();
        Ok(format!("\n{head}{separator}\"curves\":[{}]}}", lines.join(",")))
    }
}
