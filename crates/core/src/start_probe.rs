//! The start of a run made only to read levels at it.

use std::ops::ControlFlow;
use std::path::Path;

use crate::loop_start::LoopStart;
use crate::piperine::{OutputColumn, Piperine, RowSink, RunControl, RunOrder, SimulationFault};

/// What is read at the start.
#[derive(Default)]
pub(crate) struct StartProbe {
    /// The values of the first row, without the time.
    first: Option<Vec<f64>>,
}

impl RowSink for StartProbe {
    fn columns(&mut self, _columns: &[OutputColumn]) {}

    fn row(&mut self, values: &[f64]) -> ControlFlow<()> {
        self.first.get_or_insert_with(|| values[1..].to_vec());
        ControlFlow::Break(())
    }

    fn change(&mut self, _time: f64, _stream: &str, _value: f64) -> ControlFlow<()> {
        ControlFlow::Continue(())
    }
}

impl StartProbe {
    /// The levels that the inputs of the gates held by `start` call for once all has settled, in the order of the gates.
    /// A transient is run to its first row, and another analysis as the operating point it begins with.
    pub(crate) fn levels(
        directory: &Path,
        order: &RunOrder,
        start: &LoopStart<'_>,
        transient: bool,
    ) -> Result<Vec<bool>, Vec<SimulationFault>> {
        let mut probed = StartProbe::order(order, start);
        if !transient {
            // The operating point any other analysis begins with, which takes none of its settings.
            probed = RunOrder {
                analysis: "op".to_string(),
                temperature: probed.temperature,
                sweep: probed.sweep,
                from: probed.from,
                held: probed.held,
                levels: probed.levels,
                ..RunOrder::default()
            };
        }
        probed.print = start.signals();
        probed.keep_emitted = false;
        let mut probe = StartProbe::default();
        let output = Piperine::run(directory, &probed, &mut |_| {}, &mut probe, &RunControl::default())?;
        let count = probed.print.len();
        let values: Vec<f64> = match probe.first {
            Some(first) => first,
            None => (0..count).filter_map(|print| output.reading(print)).collect(),
        };
        if values.len() != count {
            let message = "the levels at the start could not be read".to_string();
            return Err(vec![SimulationFault::new("host", message)]);
        }
        Ok(values.into_iter().map(|value| value >= 0.5).collect())
    }

    /// `order` with what `start` holds.
    pub(crate) fn order(order: &RunOrder, start: &LoopStart<'_>) -> RunOrder {
        RunOrder {
            held: start.flags(),
            levels: start.levels(),
            ..order.clone()
        }
    }
}
