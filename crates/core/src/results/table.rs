//! The table an analysis gives: what a curve says nothing of.

use serde::{Deserialize, Serialize};

use crate::piperine::{OutputCell, RunOutput};

/// Above this a resistance of Piperine stands for an open circuit.
const INFINITE: f64 = 1e19;

/// One cell of a table.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum TableValue {
    /// A finite number.
    Number(f64),
    /// A word, or what stands for a number that is none.
    Text(String),
}

impl TableValue {
    /// A number as a cell; one that is not finite is told as a word.
    pub fn number(value: f64) -> TableValue {
        if value.is_finite() && value.abs() < INFINITE {
            TableValue::Number(value)
        } else if value.is_nan() {
            TableValue::Text("-".to_string())
        } else {
            TableValue::Text("infinite".to_string())
        }
    }

    /// A word as a cell.
    pub fn text(value: impl Into<String>) -> TableValue {
        TableValue::Text(value.into())
    }
}

/// A column of a table: what heads it and its unit.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TableColumn {
    /// The heading.
    pub title: String,
    /// The unit of its numbers, empty when it has none.
    pub unit: String,
}

/// A table of a result.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct ResultTable {
    /// The columns.
    pub columns: Vec<TableColumn>,
    /// The rows, a cell for each column.
    pub rows: Vec<Vec<TableValue>>,
}

impl ResultTable {
    /// A table of the headings `columns`, each a title and a unit, over `rows`.
    pub fn new(columns: &[(&str, &str)], rows: Vec<Vec<TableValue>>) -> ResultTable {
        let columns = columns
            .iter()
            .map(|(title, unit)| TableColumn {
                title: (*title).to_string(),
                unit: (*unit).to_string(),
            })
            .collect();
        ResultTable { columns, rows }
    }

    /// The noise of each part over the band, the largest first, then the totals. `parts` give each the integral of
    /// its power; `output` and `input` are roots of the integrals of all. The input is in `input_unit`; when that is not
    /// a voltage, a last column says the unit of each row.
    pub fn noise<'name>(
        parts: impl Iterator<Item = (&'name str, f64)>,
        output: f64,
        input: Option<f64>,
        input_unit: &str,
    ) -> ResultTable {
        let mut parts: Vec<(&str, f64)> = parts.collect();
        parts.sort_by(|left, right| right.1.total_cmp(&left.1));
        let all: f64 = parts.iter().map(|part| part.1).sum();
        let share = |power: f64| TableValue::number(if all > 0.0 { 100.0 * power / all } else { f64::NAN });
        let mut rows: Vec<Vec<TableValue>> = parts
            .iter()
            .map(|(name, power)| vec![TableValue::text(*name), TableValue::number(power.sqrt()), share(*power)])
            .collect();
        let total =
            |name: &str, value: f64| vec![TableValue::text(name), TableValue::number(value), TableValue::text("")];
        rows.push(total("Total at the output", output));
        rows.extend(input.map(|value| total("Total referred to the input", value)));
        let mut columns = vec![("Part", ""), ("Noise", "V rms"), ("Share of the output", "%")];
        if input.is_some() && input_unit != "V" {
            columns = vec![("Part", ""), ("Noise", ""), ("Share of the output", "%"), ("Unit", "")];
            let last = rows.len().saturating_sub(1);
            for (place, row) in rows.iter_mut().enumerate() {
                let unit = if place == last { input_unit } else { "V" };
                row.push(TableValue::text(format!("{unit} rms")));
            }
        }
        ResultTable::new(&columns, rows)
    }

    /// Poles and zeros with their frequency and damping, from rows of kind, real and imaginary part in rad/s.
    pub fn roots(output: &RunOutput) -> ResultTable {
        let rows = output
            .rows
            .iter()
            .filter_map(|row| match row.as_slice() {
                [OutputCell::Text(kind), real, imaginary] => {
                    let (real, imaginary) = (real.number()?, imaginary.number()?);
                    let size = real.hypot(imaginary);
                    let unstable = kind == "pole" && real > 0.0;
                    Some(vec![
                        TableValue::text(kind.as_str()),
                        TableValue::number(real),
                        TableValue::number(imaginary),
                        TableValue::number(size / std::f64::consts::TAU),
                        TableValue::number(if size > 0.0 { -real / size } else { f64::NAN }),
                        TableValue::text(if unstable { "unstable" } else { "" }),
                    ])
                }
                _ => None,
            })
            .collect();
        let columns = [
            ("Kind", ""),
            ("Real", "rad/s"),
            ("Imaginary", "rad/s"),
            ("Frequency", "Hz"),
            ("Damping", ""),
            ("", ""),
        ];
        ResultTable::new(&columns, rows)
    }

    /// The gain and the resistances of a transfer function, from rows of quantity and value.
    pub fn transfer(output: &RunOutput, input_unit: Option<&str>) -> ResultTable {
        // The output is a voltage: from a current the gain is a resistance.
        let gain_unit = if input_unit == Some("A") { "\u{3a9}" } else { "" };
        let rows = output
            .rows
            .iter()
            .filter_map(|row| match row.as_slice() {
                [OutputCell::Text(quantity), value] => {
                    let title = match quantity.as_str() {
                        "gain" => "Gain",
                        "input_impedance" => "Input resistance",
                        "output_impedance" => "Output resistance",
                        other => other,
                    };
                    let unit = if quantity == "gain" { gain_unit } else { "\u{3a9}" };
                    let value = TableValue::number(value.number().unwrap_or(f64::INFINITY));
                    Some(vec![TableValue::text(title), value, TableValue::text(unit)])
                }
                _ => None,
            })
            .collect();
        ResultTable::new(&[("Quantity", ""), ("Value", ""), ("Unit", "")], rows)
    }

    /// The derivative by each of `params`, given with their values, and what 1 % more of the value changes, the largest
    /// change first.
    pub fn sensitivity(output: &RunOutput, params: &[(String, f64)]) -> ResultTable {
        let mut rows: Vec<(f64, Vec<TableValue>)> = output
            .rows
            .iter()
            .zip(params)
            .map(|(row, (name, value))| {
                let derivative = row.get(1).and_then(OutputCell::number).unwrap_or(f64::NAN);
                let change = derivative * value * 0.01;
                let size = if change.is_nan() { -1.0 } else { change.abs() };
                let cells = vec![
                    TableValue::text(name.as_str()),
                    TableValue::number(*value),
                    TableValue::number(derivative),
                    TableValue::number(change),
                ];
                (size, cells)
            })
            .collect();
        rows.sort_by(|left, right| right.0.total_cmp(&left.0));
        let columns = [
            ("Parameter", ""),
            ("Value", ""),
            ("Derivative", "per unit of the parameter"),
            ("Change for 1 %", ""),
        ];
        ResultTable::new(&columns, rows.into_iter().map(|(_, cells)| cells).collect())
    }
}
