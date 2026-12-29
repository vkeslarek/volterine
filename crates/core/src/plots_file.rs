//! `plots.json`: the board of a project, the person's arrangement of plots. The core holds the format and its version
//! and writes one curve to a line; what a plot holds is the page's, which reads it and says what it cannot.

use serde_json::{Map, Value, json};

use crate::refusal::Refusal;

/// The reader and writer of `plots.json`.
pub struct PlotsFile;

impl PlotsFile {
    /// The name of the file in the folder of a project.
    pub const NAME: &'static str = "plots.json";

    /// What the file says it is.
    const FORMAT: &'static str = "volterine-board";

    /// The version this Volterine writes and the newest it reads.
    const VERSION: u64 = 1;

    /// The plots that the text of a file holds, refusing what is not a board of this version.
    pub fn read(text: &str) -> Result<Vec<Value>, Refusal> {
        let value: Value =
            serde_json::from_str(text).map_err(|error| Refusal::new(format!("`plots.json` is not valid: {error}")))?;
        if value.get("format").and_then(Value::as_str) != Some(PlotsFile::FORMAT) {
            return Err(Refusal::new("`plots.json` is not a Volterine board"));
        }
        match value.get("version").and_then(Value::as_u64) {
            Some(version) if version <= PlotsFile::VERSION => {}
            _ => return Err(Refusal::new("`plots.json` was written by a newer Volterine")),
        }
        match value.get("plots").and_then(Value::as_array) {
            Some(plots) if plots.iter().all(PlotsFile::is_plot) => Ok(plots.clone()),
            _ => Err(Refusal::new(
                "`plots.json` is not valid: `plots` is a list of plots with their `curves`",
            )),
        }
    }

    /// The text of a board of `plots`.
    pub fn write(plots: &[Value]) -> Result<String, Refusal> {
        let written = plots.iter().map(PlotsFile::plot).collect::<Result<Vec<_>, Refusal>>()?;
        Ok(format!(
            "{{\n\"format\": {},\n\"version\": {},\n\"plots\": [{}\n]\n}}\n",
            json!(PlotsFile::FORMAT),
            PlotsFile::VERSION,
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
