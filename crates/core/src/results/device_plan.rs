//! Which values of the parts an operating point is asked for, and where each stands among the printed signals.

use std::collections::HashMap;

use indexmap::IndexMap;
use serde::{Deserialize, Serialize};

use crate::piperine::{ModelVariable, RunOrder};
use crate::results::operating::{DeviceValue, DeviceValues};

/// A value of a model to read.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PlannedValue {
    /// Its name in the model.
    pub name: String,
    /// What the model says of it.
    pub about: String,
    /// The place of its printed signal in the order of the run.
    pub print: usize,
}

/// A part whose values are read.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PlannedDevice {
    /// Its identity.
    pub id: String,
    /// The name of its instance.
    pub name: String,
    /// The module that models it.
    pub model: String,
    /// The place of its current in the order of the run, for a part of two terminals.
    pub current: Option<usize>,
    /// The values of its model.
    #[serde(default)]
    pub values: Vec<PlannedValue>,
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
    /// Adds to `order` and to each part the values among `variables` that its model reports.
    pub fn ask(&mut self, order: &mut RunOrder, variables: Vec<ModelVariable>) {
        let places: HashMap<&str, usize> = self
            .devices
            .iter()
            .enumerate()
            .map(|(place, device)| (device.name.as_str(), place))
            .collect();
        let found: Vec<(usize, ModelVariable)> = variables
            .into_iter()
            .filter_map(|variable| Some((*places.get(variable.instance.as_str())?, variable)))
            .collect();
        for (place, variable) in found {
            let print = order.print.len();
            order.print.push(variable.path);
            self.devices[place].values.push(PlannedValue {
                name: variable.name,
                about: variable.about,
                print,
            });
        }
    }

    /// The values of each part, by identity, read with `number` from the printed signals.
    pub fn values(&self, number: impl Fn(usize) -> Option<f64>) -> IndexMap<String, DeviceValues> {
        let of = |device: &PlannedDevice| DeviceValues {
            model: device.model.clone(),
            current: device.current.and_then(&number),
            values: device
                .values
                .iter()
                .map(|value| DeviceValue {
                    name: value.name.clone(),
                    value: number(value.print),
                    about: value.about.clone(),
                })
                .collect(),
        };
        self.devices.iter().map(|each| (each.id.clone(), of(each))).collect()
    }
}
