//! What is shown and what is held back of a model's values, on values written by hand: a diode beside a value counts by
//! the conductance it adds, a bulk follows the source only on one net, a value held says why and one the model lacks is
//! not listed. No model is compiled.

use serde_json::{Value, json};
use volterine_core::model_readings::{ModelReadings, ValuesState};
use volterine_core::results::operating::{DeviceValue, DeviceValues, TerminalValue};

use crate::support::Bench;

/// One part at a point written by hand.
struct Held {
    part: &'static str,
    model: &'static str,
    /// Each port with its net and voltage.
    ports: Vec<(&'static str, &'static str, f64)>,
    /// Each value the model reports.
    values: Vec<(&'static str, f64)>,
}

impl Held {
    /// The line called `name` of what a person is shown, or null when there is none.
    fn line(&self, name: &str) -> Value {
        let values = DeviceValues {
            name: "M1".to_string(),
            part: self.part.to_string(),
            model: self.model.to_string(),
            current: None,
            terminals: self
                .ports
                .iter()
                .map(|(port, net, volts)| TerminalValue {
                    port: (*port).to_string(),
                    net: (*net).to_string(),
                    current: Some(0.0),
                    voltage: Some(*volts),
                })
                .collect(),
        };
        let read: Vec<DeviceValue> = self
            .values
            .iter()
            .map(|(name, value)| DeviceValue {
                name: (*name).to_string(),
                value: Some(*value),
                about: String::new(),
            })
            .collect();
        let part = Bench::catalog().part(self.part).expect("the part");
        let readings = ModelReadings::written().expect("the entries");
        let readout = readings.readout(part, &values, Some(&read), ValuesState::Ready);
        let readout = serde_json::to_value(readout).expect("written");
        let lines = readout["main"].as_array().expect("lines");
        lines
            .iter()
            .find(|line| line["name"] == name)
            .cloned()
            .unwrap_or(Value::Null)
    }

    /// A power transistor with `drain` volts across it whose body diode carries `diode`, forward positive.
    fn power(part: &'static str, drain: f64, diode: f64) -> Held {
        Held {
            part,
            model: "Vdmos",
            ports: vec![("d", "d", drain), ("g", "gnd", 0.0), ("s", "gnd", 0.0)],
            values: vec![("gm", 0.0), ("gds", 0.0), ("threshold", 3.5), ("idio", diode)],
        }
    }
}

#[test]
fn a_diode_is_quiet_by_the_conductance_it_adds() {
    // Blocking 48 V the body diode leaks 47 pA and at 100 V more: it adds no conductance, at any voltage.
    for (part, drain, leak) in [("nmos-power", 48.0, -4.7e-11), ("pmos-power", -100.0, -1e-10)] {
        assert_eq!(
            Held::power(part, drain, leak).line("gds")["value"],
            json!(0.0),
            "{part}"
        );
    }
    // Forward it conducts, and broken down backwards too.
    for (drain, current) in [(-0.8, 0.1), (48.0, -2e-3)] {
        let line = Held::power("nmos-power", drain, current).line("gds");
        assert!(line["value"].is_null(), "{line}");
        assert!(line["held"].as_str().is_some_and(|why| why.contains("diode")), "{line}");
    }
}

#[test]
fn a_bulk_follows_the_source_on_one_net_alone() {
    let reversed = |bulk: &'static str| Held {
        part: "nmos4",
        model: "Mos1",
        ports: vec![("d", "d", -0.3), ("g", "g", 2.0), ("s", "s", 0.0), ("b", bulk, 0.0)],
        values: vec![("gm", 1.0), ("gds", 2.0), ("gmb", 4.0), ("gbd", 8.0), ("gbs", 16.0)],
    };
    // Its own net at the source's voltage: the two exchanged and no more.
    assert_eq!(reversed("b").line("gds")["value"], json!(18.0));
    assert_eq!(reversed("s").line("gds")["value"], json!(14.0));
}

#[test]
fn a_value_the_model_lacks_is_not_listed() {
    let mut held = Held::power("nmos-power", 5.0, 0.0);
    held.values.retain(|(name, _)| *name != "gm");
    assert!(held.line("gm").is_null());
    assert!(!held.line("gds").is_null());
}
