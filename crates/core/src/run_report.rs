//! The result of a run as the dialog shows it: named traces over one scale, or a table of readings.

use serde::Serialize;

use crate::design::Analysis;
use crate::generator::PrintSignal;
use crate::piperine::{ColumnRole, OutputCell, RunOutput};

/// The scale of a sweep or a transient.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Scale {
    /// Its name.
    pub name: String,
    /// Its unit, empty when unknown.
    pub unit: String,
    /// Whether it is drawn logarithmic.
    pub logarithmic: bool,
    /// Its values.
    pub values: Vec<f64>,
}

/// One signal over the scale.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Trace {
    /// Its name.
    pub name: String,
    /// `V`, `A` or `dB`.
    pub unit: String,
    /// Its values: decibels in an AC sweep.
    pub values: Vec<Option<f64>>,
    /// The phase in degrees, in an AC sweep.
    pub degrees: Option<Vec<Option<f64>>>,
}

/// One value of an operating point.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Reading {
    /// Its name.
    pub name: String,
    /// `V` or `A`.
    pub unit: String,
    /// Its value.
    pub value: Option<f64>,
}

/// What the dialog shows.
#[derive(Debug, Clone, Serialize, PartialEq, Default)]
pub struct RunReport {
    /// The scale; none for an operating point.
    pub scale: Option<Scale>,
    /// The traces.
    pub traces: Vec<Trace>,
    /// The readings of an operating point.
    pub readings: Vec<Reading>,
    /// Things to tell the user.
    pub notes: Vec<String>,
}

impl RunReport {
    /// The report of `output`, whose printed signals were `signals`.
    pub fn new(analysis: Analysis, sweep: &str, signals: &[PrintSignal], output: &RunOutput) -> RunReport {
        if analysis == Analysis::Op {
            return RunReport::operating_point(signals, output);
        }
        let (name, unit) = match analysis {
            Analysis::Transient => ("time", "s"),
            Analysis::Ac => ("frequency", "Hz"),
            Analysis::Dc | Analysis::Op => (sweep, ""),
        };
        let scale_column = output
            .columns
            .iter()
            .position(|column| column.role == ColumnRole::Scale);
        let values = scale_column.map_or_else(Vec::new, |place| {
            output
                .rows
                .iter()
                .filter_map(|row| RunReport::number(row.get(place)))
                .collect()
        });
        RunReport {
            scale: Some(Scale {
                name: name.to_string(),
                unit: unit.to_string(),
                logarithmic: analysis == Analysis::Ac,
                values,
            }),
            traces: RunReport::traces(signals, output),
            ..RunReport::default()
        }
    }

    /// The number of a cell.
    fn number(cell: Option<&OutputCell>) -> Option<f64> {
        match cell {
            Some(OutputCell::Number(value)) => Some(*value),
            Some(OutputCell::Text(_) | OutputCell::Absent) | None => None,
        }
    }

    /// One trace for each value or magnitude column, the phase joined to its magnitude.
    fn traces(signals: &[PrintSignal], output: &RunOutput) -> Vec<Trace> {
        let column = |place: usize| output.rows.iter().map(move |row| RunReport::number(row.get(place)));
        let mut traces = Vec::new();
        for (place, header) in output.columns.iter().enumerate() {
            let Some(signal) = header.print.and_then(|print| signals.get(print)) else {
                continue;
            };
            let trace = match header.role {
                ColumnRole::Value => Trace {
                    name: signal.label.clone(),
                    unit: signal.unit.to_string(),
                    values: column(place).collect(),
                    degrees: None,
                },
                ColumnRole::Magnitude => Trace {
                    name: signal.label.clone(),
                    unit: "dB".to_string(),
                    values: column(place)
                        .map(|value| value.filter(|value| *value > 0.0).map(|value| 20.0 * value.log10()))
                        .collect(),
                    degrees: Some(column(place + 1).collect()),
                },
                ColumnRole::Scale | ColumnRole::Phase => continue,
            };
            traces.push(trace);
        }
        traces
    }

    /// The readings of an operating point, one for each row.
    fn operating_point(signals: &[PrintSignal], output: &RunOutput) -> RunReport {
        let value = output
            .columns
            .iter()
            .position(|column| column.role == ColumnRole::Value);
        let readings = output
            .rows
            .iter()
            .zip(&output.row_prints)
            .filter_map(|(row, print)| {
                let signal = signals.get((*print)?)?;
                Some(Reading {
                    name: signal.label.clone(),
                    unit: signal.unit.to_string(),
                    value: value.and_then(|place| RunReport::number(row.get(place))),
                })
            })
            .collect();
        RunReport {
            readings,
            ..RunReport::default()
        }
    }
}
