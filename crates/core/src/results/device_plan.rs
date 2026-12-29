//! Which signals an operating point is asked for of the parts, and where each stands among the printed signals: the
//! current into every terminal and its voltage with the run itself, the models' values when they are asked for.

use std::collections::HashMap;

use indexmap::IndexMap;
use serde::{Deserialize, Serialize};

use crate::piperine::{ModelVariable, RunOrder};
use crate::results::operating::{DeviceValue, DeviceValues, TerminalValue};

/// One terminal of a part to read.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PlannedTerminal {
    /// The port of its module.
    pub port: String,
    /// The net on it.
    pub net: String,
    /// The place of the current into it in the order of the run.
    pub current: usize,
    /// The place of the voltage of its net; none on ground, which is 0.
    pub voltage: Option<usize>,
}

/// A part whose currents and voltages are read.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PlannedDevice {
    /// Its identity.
    pub id: String,
    /// The name of its instance.
    pub name: String,
    /// The part of the palette it is.
    pub part: String,
    /// The module that models it.
    pub model: String,
    /// The place of its current in the order of the run, for a part of two terminals.
    pub current: Option<usize>,
    /// The terminals of a part that has not exactly two.
    pub terminals: Vec<PlannedTerminal>,
}

/// What an operating point reads of the parts, and what was on ground.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct DevicePlan {
    /// The parts.
    pub devices: Vec<PlannedDevice>,
    /// The terminals on ground, each as `identity of the part.port`.
    pub grounded: Vec<String>,
}

impl DevicePlan {
    /// What `operating.json` says of each part, by identity, read with `number` from the printed signals.
    pub fn values(&self, number: impl Fn(usize) -> Option<f64>) -> IndexMap<String, DeviceValues> {
        let terminal = |each: &PlannedTerminal| TerminalValue {
            port: each.port.clone(),
            net: each.net.clone(),
            current: number(each.current),
            voltage: each.voltage.map_or(Some(0.0), &number),
        };
        let of = |device: &PlannedDevice| DeviceValues {
            name: device.name.clone(),
            part: device.part.clone(),
            model: device.model.clone(),
            current: device.current.and_then(&number),
            terminals: device.terminals.iter().map(terminal).collect(),
        };
        self.devices.iter().map(|each| (each.id.clone(), of(each))).collect()
    }
}

/// A value of a model to read.
#[derive(Debug, Clone, PartialEq)]
pub struct PlannedValue {
    /// The identity of its part.
    pub id: String,
    /// Its name in the model.
    pub name: String,
    /// What the model says of it.
    pub about: String,
    /// The place of its printed signal in the order of the run.
    pub print: usize,
}

/// The models' values an operating point is asked for once someone looks.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct ValuePlan {
    /// The values.
    pub values: Vec<PlannedValue>,
}

impl ValuePlan {
    /// Adds to `order` each of `variables` that a part of `parts` reports.
    pub fn ask(
        parts: &IndexMap<String, DeviceValues>,
        order: &mut RunOrder,
        variables: Vec<ModelVariable>,
    ) -> ValuePlan {
        let ids: HashMap<&str, &str> = parts
            .iter()
            .map(|(id, part)| (part.name.as_str(), id.as_str()))
            .collect();
        let mut plan = ValuePlan::default();
        for variable in variables {
            let Some(id) = ids.get(variable.instance.as_str()) else {
                continue;
            };
            plan.values.push(PlannedValue {
                id: (*id).to_string(),
                name: variable.name,
                about: variable.about,
                print: order.print.len(),
            });
            order.print.push(variable.path);
        }
        plan
    }

    /// The values of each part, by identity, read with `number` from the printed signals.
    pub fn values(self, number: impl Fn(usize) -> Option<f64>) -> IndexMap<String, Vec<DeviceValue>> {
        let mut parts: IndexMap<String, Vec<DeviceValue>> = IndexMap::new();
        for value in self.values {
            parts.entry(value.id).or_default().push(DeviceValue {
                name: value.name,
                value: number(value.print),
                about: value.about,
            });
        }
        parts
    }
}
