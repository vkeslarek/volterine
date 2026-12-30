//! The converters, the pulse widths, the sensors and the meters, all on one sheet with a buck converter that a sampled
//! controller drives: every part against its closed form in one transient, which a part of the sheet ends,

use std::f64::consts::PI;

use volterine_core::design::Design;

use crate::logic::Curves;
use crate::support::Drawing;

/// A sheet of parts, each placed on its own and wired by the names of its nets.
struct Sheet {
    /// The drawing.
    drawing: Drawing,
    /// How many parts are placed.
    placed: i32,
}

impl Sheet {
    /// Places `part` as `name` with `params`, each of its `ports` on the net beside it.
    fn part(mut self, name: &str, part: &str, params: &[(&str, &str)], ports: &[(&str, &str)]) -> Sheet {
        self.placed += 1;
        let at = [(self.placed % 8) * 40, (self.placed / 8) * 60];
        let mut drawing = self.drawing.part(name, part, at);
        for (param, value) in params {
            drawing = drawing.set(name, param, value);
        }
        for (port, net) in ports {
            drawing = drawing.net(net, &[&format!("{name}.{port}")]);
        }
        self.drawing = drawing;
        self
    }

    /// Places a source of a number that does not change on `net`.
    fn number(self, net: &str, value: &str) -> Sheet {
        self.part(
            &format!("K{net}"),
            "signal-constant",
            &[("value", value)],
            &[("y", net)],
        )
    }

    /// Probes the net of each terminal under its own name.
    fn probe(mut self, ids: &[&str]) -> Sheet {
        for id in ids {
            self.drawing = self.drawing.voltage(&Sheet::called(id), id);
        }
        self
    }

    /// The name of the probe of the terminal `id`.
    fn called(id: &str) -> String {
        format!("p{}", id.replace(['.', '['], "_"))
    }

    /// Codes of 8 bits, taken at each rise of a clock of 10 kHz that first rises at 20 us, and the other converters.
    fn converters() -> Sheet {
        let sheet = Sheet {
            drawing: Drawing::new(),
            placed: 0,
        };
        sheet
            .part(
                "CK",
                "clock",
                &[("frequency", "10k"), ("delay", "20u")],
                &[("q", "clk")],
            )
            .number("level", "3.118")
            .number("top", "9")
            .number("four", "4")
            .number("two", "2")
            .part("AD", "adc", &[], &[("a", "level"), ("clk", "clk"), ("code", "plain")])
            .part(
                "AT",
                "adc",
                &[("coding", "TwosComplement")],
                &[("a", "level"), ("clk", "clk"), ("code", "twos")],
            )
            .part("AF", "adc", &[], &[("a", "top"), ("clk", "clk"), ("code", "full")])
            .part(
                "AR",
                "adc-reference",
                &[],
                &[("a", "level"), ("reference", "four"), ("clk", "clk"), ("code", "ratio")],
            )
            .part("DA", "dac", &[], &[("code", "plain"), ("y", "back")])
            .part(
                "DT",
                "dac",
                &[("coding", "TwosComplement")],
                &[("code", "twos"), ("y", "backt")],
            )
            .part(
                "DR",
                "dac-reference",
                &[],
                &[("code", "plain"), ("reference", "two"), ("y", "backr")],
            )
            .part(
                "NT",
                "number-from-bus",
                &[("signed", "true")],
                &[("bus", "twos"), ("y", "signed")],
            )
            .number("whole", "9.4")
            .number("minus", "-3")
            .number("over", "40")
            .part(
                "B1",
                "bus-from-number",
                &[("bits", "4")],
                &[("u", "whole"), ("q", "b1")],
            )
            .part(
                "B2",
                "bus-from-number",
                &[("bits", "4"), ("signed", "true")],
                &[("u", "minus"), ("q", "b2")],
            )
            .part("B3", "bus-from-number", &[("bits", "4")], &[("u", "over"), ("q", "b3")])
            .part(
                "RP",
                "signal-ramp",
                &[("slope", "2k"), ("initial", "-1"), ("final_value", "")],
                &[("y", "ramp")],
            )
            .number("zero", "0")
            .part(
                "CP",
                "comparator",
                &[("hysteresis", "0.2")],
                &[("plus", "ramp"), ("minus", "zero"), ("d", "above")],
            )
            .part(
                "SE",
                "sample-hold",
                &[],
                &[("u", "ramp"), ("clk", "clk"), ("y", "edged")],
            )
            .part(
                "SW",
                "sample-hold",
                &[("samples", "WhileHigh")],
                &[("u", "ramp"), ("clk", "clk"), ("y", "open")],
            )
            .number("five", "5")
            .part("LS", "level-shifter", &[], &[("a", "five"), ("y", "shifted")])
            .part("RQ", "resistor", &[("r", "1000000")], &[("p", "shifted"), ("n", "gnd")])
    }

    /// Pulse widths of 10 kHz, their meters and counters, and an oscillator.
    fn pulses(self) -> Sheet {
        let fast = ("frequency", "10k");
        let dead = ("dead_time", "5u");
        self.number("third", "0.3")
            .number("none", "0")
            .number("all", "1.5")
            .number("little", "0.1")
            .part(
                "P1",
                "pwm",
                &[fast],
                &[("duty", "third"), ("q", "saw"), ("q_n", "sawn")],
            )
            .part(
                "P2",
                "pwm",
                &[fast, ("carrier", "Triangle")],
                &[("duty", "third"), ("q", "tri"), ("q_n", "trin")],
            )
            .part(
                "P3",
                "pwm",
                &[fast, dead],
                &[("duty", "third"), ("q", "dq"), ("q_n", "dqn")],
            )
            .part(
                "P4",
                "pwm",
                &[fast, dead],
                &[("duty", "none"), ("q", "off"), ("q_n", "offn")],
            )
            .part(
                "P5",
                "pwm",
                &[fast, dead],
                &[("duty", "all"), ("q", "full_on"), ("q_n", "full_onn")],
            )
            .part(
                "P6",
                "pwm",
                &[fast, ("dead_time", "15u")],
                &[("duty", "little"), ("q", "lost"), ("q_n", "lostn")],
            )
            .part(
                "ST",
                "signal-step",
                &[("start", "110u"), ("initial", "0.2"), ("final_value", "0.6")],
                &[("y", "moved")],
            )
            .part(
                "P7",
                "pwm",
                &[fast],
                &[("duty", "moved"), ("q", "late"), ("q_n", "laten")],
            )
            .part(
                "BC",
                "bus-constant",
                &[("bits", "4"), ("value", "5")],
                &[("q", "five4")],
            )
            .part(
                "P8",
                "pwm-bus",
                &[fast, ("bits", "4")],
                &[("duty", "five4"), ("q", "bq"), ("q_n", "bqn")],
            )
            .part("M1", "duty-meter", &[], &[("d", "saw"), ("y", "m1")])
            .part("M2", "duty-meter", &[], &[("d", "dq"), ("y", "m2")])
            .part("M3", "duty-meter", &[], &[("d", "dqn"), ("y", "m3")])
            .part("M4", "duty-meter", &[], &[("d", "bq"), ("y", "m4")])
            .part("LO", "logic-constant", &[], &[("q", "low")])
            .part(
                "EC",
                "edge-counter",
                &[],
                &[("d", "saw"), ("reset", "low"), ("count", "periods")],
            )
            .part("VC", "vco", &[], &[("u", "two"), ("q", "osc")])
            .part(
                "EV",
                "edge-counter",
                &[],
                &[("d", "osc"), ("reset", "low"), ("count", "turns")],
            )
    }

    /// Meters of two sines, sources set by signals with sensors on them, and what ends the run.
    fn measured(self) -> Sheet {
        let wave = [("amplitude", "2"), ("offset", "1")];
        self.part("S1", "signal-sine", &wave, &[("y", "a")])
            .part(
                "S2",
                "signal-sine",
                &[wave[0], wave[1], ("phase", "-90")],
                &[("y", "b")],
            )
            .part("MM", "mean-window", &[], &[("u", "a"), ("y", "mean")])
            .part("MR", "rms-window", &[("window", "1m")], &[("u", "a"), ("y", "rms")])
            .part("HI", "peak-hold", &[], &[("u", "a"), ("reset", "low"), ("y", "most")])
            .part(
                "LW",
                "minimum-hold",
                &[],
                &[("u", "a"), ("reset", "low"), ("y", "least")],
            )
            .part(
                "RS",
                "clock",
                &[("frequency", "100"), ("delay", "1.6m"), ("duty", "1")],
                &[("q", "again")],
            )
            .part(
                "HR",
                "peak-hold",
                &[],
                &[("u", "a"), ("reset", "again"), ("y", "since")],
            )
            .part(
                "MF",
                "frequency-meter",
                &[("level", "1")],
                &[("u", "a"), ("y", "hertz")],
            )
            .part(
                "MP",
                "phase-meter",
                &[("level", "1")],
                &[("a", "a"), ("b", "b"), ("y", "degrees")],
            )
            .number("three", "3")
            .part(
                "VS",
                "voltage-from-signal",
                &[("gain", "2")],
                &[("u", "three"), ("p", "six"), ("n", "gnd")],
            )
            .part(
                "IS",
                "current-sensor",
                &[("gain", "1k")],
                &[("p", "six"), ("n", "series"), ("y", "amps")],
            )
            .part(
                "PW",
                "power-sensor",
                &[],
                &[("p", "series"), ("n", "load"), ("sense", "gnd"), ("y", "watts")],
            )
            .part("RL", "resistor", &[("r", "1k")], &[("p", "load"), ("n", "gnd")])
            .part(
                "VM",
                "voltage-sensor",
                &[],
                &[("p", "load"), ("n", "gnd"), ("y", "volts")],
            )
            .part(
                "CS",
                "current-from-signal",
                &[("gain", "1m")],
                &[("u", "two"), ("p", "gnd"), ("n", "drawn")],
            )
            .part("RD", "resistor", &[("r", "1k")], &[("p", "drawn"), ("n", "gnd")])
            .part(
                "END",
                "clock",
                &[("frequency", "100"), ("delay", "2.4m")],
                &[("q", "end")],
            )
            // Nothing probes this one: a sheet of so many nets records it for the value it shows.
            .part("PX", "peak-hold", &[], &[("u", "a"), ("reset", "low"), ("y", "shown")])
            .part(
                "SP",
                "stop-run",
                &[("message", "every meter has \"read\"")],
                &[("d", "end")],
            )
    }

    /// Numbers that move on within one instant, a relaxation oscillator, and two level shifters in a ring.
    fn moving(self) -> Sheet {
        let plus = ("signs", "++");
        self.number("four5", "5")
            .part("B4", "bus-from-number", &[], &[("u", "four5"), ("q", "b4")])
            .part("N4", "number-from-bus", &[], &[("bus", "b4"), ("y", "n4")])
            .part("S4", "sum", &[plus], &[("u[0]", "n4"), ("u[1]", "four5"), ("y", "ten")])
            .part("B5", "bus-from-number", &[], &[("u", "ten"), ("q", "b5")])
            .part(
                "J1",
                "signal-step",
                &[("start", "1m"), ("initial", "1"), ("final_value", "6")],
                &[("y", "jump")],
            )
            .part("B6", "bus-from-number", &[], &[("u", "jump"), ("q", "b6")])
            .part("N6", "number-from-bus", &[], &[("bus", "b6"), ("y", "n6")])
            .part("S6", "sum", &[plus], &[("u[0]", "n6"), ("u[1]", "jump"), ("y", "both")])
            .part("B7", "bus-from-number", &[], &[("u", "both"), ("q", "b7")])
            .part("R6", "rounding", &[], &[("u", "jump"), ("y", "r6")])
            .part("S7", "sum", &[plus], &[("u[0]", "r6"), ("u[1]", "jump"), ("y", "sum7")])
            .part("R7", "rounding", &[], &[("u", "sum7"), ("y", "r7")])
            .part(
                "OS",
                "comparator",
                &[("hysteresis", "5"), ("delay", "1u")],
                &[("plus", "gnd"), ("minus", "swing"), ("d", "turn")],
            )
            .part(
                "OD",
                "logic-output",
                &[("low", "-5")],
                &[("d", "turn"), ("y", "driven")],
            )
            .part("OR", "resistor", &[("r", "1k")], &[("p", "driven"), ("n", "swing")])
            .part("OC", "capacitor", &[("c", "100n")], &[("p", "swing"), ("n", "gnd")])
            .part(
                "G1",
                "level-shifter",
                &[("delay", "1u")],
                &[("a", "ring1"), ("y", "ring2")],
            )
            .part(
                "G2",
                "level-shifter",
                &[("delay", "1u")],
                &[("a", "ring2"), ("y", "ring1")],
            )
    }

    /// A buck converter from 12 V whose duty a sampled integrator sets to hold 5 V.
    fn buck(self) -> Sheet {
        self.number("wanted", "5")
            .part(
                "ER",
                "sum",
                &[("signs", "+-")],
                &[("u[0]", "wanted"), ("u[1]", "vout"), ("y", "error")],
            )
            .part(
                "CT",
                "discrete-pid",
                &[
                    ("proportional", "0"),
                    ("integral", "200"),
                    ("period", "20u"),
                    ("lower", "0"),
                    ("upper", "1"),
                ],
                &[("e", "error"), ("y", "duty")],
            )
            .part(
                "PB",
                "pwm",
                &[("frequency", "50k")],
                &[("duty", "duty"), ("q", "gate"), ("q_n", "gaten")],
            )
            .part(
                "DV",
                "logic-output",
                &[("high", "12"), ("output_resistance", "0.1"), ("edge_time", "20n")],
                &[("d", "gate"), ("y", "switched")],
            )
            .part("L1", "inductor", &[("l", "47u")], &[("p", "switched"), ("n", "vout")])
            .part("C1", "capacitor", &[("c", "100u")], &[("p", "vout"), ("n", "gnd")])
            .part("R1", "resistor", &[("r", "2")], &[("p", "vout"), ("n", "gnd")])
    }

    /// The whole sheet with its probes, and a ground.
    fn whole() -> Design {
        Sheet::converters()
            .pulses()
            .measured()
            .moving()
            .buck()
            .probe(PROBES)
            .drawing
            .design
    }
}

/// The terminals read.
const PROBES: &[&str] = &[
    "AD.code", "AT.code", "AF.code", "AR.code", "DA.y", "DT.y", "DR.y", "NT.y", "B1.q", "B2.q", "B3.q", "CP.d", "SE.y",
    "SW.y", "LS.y", "P1.q", "P1.q_n", "P2.q", "P3.q", "P3.q_n", "P4.q", "P4.q_n", "P5.q", "P5.q_n", "P6.q", "P7.q",
    "M1.y", "M2.y", "M3.y", "M4.y", "EC.count", "EV.count", "MM.y", "MR.y", "HI.y", "LW.y", "HR.y", "MF.y", "MP.y",
    "IS.y", "PW.y", "VM.y", "RD.p", "C1.p", "CT.y", "B5.q", "B7.q", "R7.y", "OS.d", "G2.y",
];

#[test]
fn every_converter_and_meter_keeps_its_closed_form_beside_a_buck_that_holds_its_voltage() {
    let design = Sheet::whole();
    let curves = Curves::of(design, "5m");
    let mut wrong = Vec::new();
    let mut hold = |name: &str, time: f64, wanted: f64, close: f64| {
        let found = curves.between(&Sheet::called(name), time);
        if (found - wanted).abs() > close {
            wrong.push(format!("{name} at {time}: {found}, not {wanted}"));
        }
    };
    // At the start, which is the operating point, no pulse has begun, no meter has read and each sample and hold gives
    // its input.
    for (name, wanted) in [
        ("P1.q", 0.0),
        ("P1.q_n", 1.0),
        ("MF.y", 0.0),
        ("M1.y", 0.0),
        ("MM.y", 1.0),
    ] {
        hold(name, 0.0, wanted, 1e-6);
    }
    hold("SE.y", 0.0, -1.0, 1e-6);
    hold("SE.y", 10e-6, -1.0, 1e-3);
    hold("SW.y", 10e-6, -1.0, 1e-3);
    // A number that moves on as the one before it is taken is taken too.
    hold("B5.q", 0.5e-3, 10.0, 0.0);
    hold("B7.q", 0.5e-3, 2.0, 0.0);
    hold("B7.q", 1.5e-3, 12.0, 0.0);
    hold("R7.y", 1.5e-3, 12.0, 1e-9);
    hold("G2.y", 1.5e-3, 0.0, 1e-6);
    // Before the first edge of the clock nothing is taken.
    hold("AD.code", 10e-6, 0.0, 0.0);
    for (name, wanted) in [
        ("AD.code", 159.0),
        ("AT.code", 31.0),
        ("AF.code", 255.0),
        ("AR.code", 199.0),
        ("NT.y", 31.0),
        ("B1.q", 9.0),
        ("B2.q", 13.0),
        ("B3.q", 15.0),
    ] {
        hold(name, 0.5e-3, wanted, 1e-6);
    }
    hold("DA.y", 0.5e-3, 159.0 * 5.0 / 256.0, 1e-6);
    hold("DT.y", 0.5e-3, 159.0 * 5.0 / 256.0, 1e-6);
    hold("DR.y", 0.5e-3, 159.0 * 2.0 / 256.0, 1e-6);
    // The ramp is -1 + 2000 t: it passes 0.1 at 550 us.
    hold("CP.d", 0.54e-3, 0.0, 0.0);
    hold("CP.d", 0.56e-3, 1.0, 0.0);
    let ramp = |time: f64| -1.0 + 2e3 * time;
    hold("SE.y", 0.25e-3, ramp(220e-6), 1e-3);
    hold("SE.y", 0.31e-3, ramp(220e-6), 1e-3);
    hold("SW.y", 0.25e-3, ramp(250e-6), 1e-3);
    hold("SW.y", 0.29e-3, ramp(270e-6), 1e-3);
    hold("LS.y", 0.5e-3, 3.3, 1e-3);
    // The pulses, by the time into the eleventh period of 100 us.
    for (name, high) in [
        ("P1.q", [(15.0, 1.0), (50.0, 0.0)]),
        ("P1.q_n", [(15.0, 0.0), (50.0, 1.0)]),
        ("P2.q", [(15.0, 0.0), (50.0, 1.0)]),
        ("P3.q", [(3.0, 0.0), (15.0, 1.0)]),
        ("P3.q_n", [(33.0, 0.0), (50.0, 1.0)]),
        ("P4.q", [(2.0, 0.0), (50.0, 0.0)]),
        ("P4.q_n", [(2.0, 1.0), (50.0, 1.0)]),
        ("P5.q", [(2.0, 1.0), (50.0, 1.0)]),
        ("P5.q_n", [(2.0, 0.0), (50.0, 0.0)]),
        // A pulse of 10 us is shorter than the dead time.
        ("P6.q", [(5.0, 0.0), (20.0, 0.0)]),
    ] {
        for (into, level) in high {
            hold(name, 1e-3 + into * 1e-6, level, 0.0);
        }
    }
    // A duty that moves at 110 us is taken at 200 us.
    hold("P7.q", 140e-6, 0.0, 0.0);
    hold("P7.q", 250e-6, 1.0, 0.0);
    for (name, percent) in [("M1.y", 30.0), ("M2.y", 25.0), ("M3.y", 65.0), ("M4.y", 100.0 / 3.0)] {
        hold(name, 2e-3, percent, 0.05);
    }
    // Periods begin every 100 us from 0; the oscillator of 3 kHz rises every third of a millisecond.
    hold("EC.count", 1.95e-3, 20.0, 0.0);
    hold("EV.count", 1.95e-3, 5.0, 0.0);
    hold("MM.y", 0.25e-3, 1.0 + 4.0 / PI, 2e-2);
    hold("MM.y", 2e-3, 1.0, 2e-2);
    hold("MR.y", 2e-3, 3.0_f64.sqrt(), 2e-2);
    hold("HI.y", 2.3e-3, 3.0, 1e-2);
    hold("LW.y", 2.3e-3, -1.0, 1e-2);
    hold("HR.y", 1.95e-3, 1.0 + 2.0 * (2.0 * PI * 0.95).sin(), 2e-2);
    hold("MF.y", 2.3e-3, 1000.0, 2.0);
    hold("MP.y", 2.35e-3, 90.0, 1.0);
    hold("IS.y", 2e-3, 6.0, 1e-6);
    hold("VM.y", 2e-3, 6.0, 1e-6);
    hold("PW.y", 2e-3, 0.036, 1e-6);
    hold("RD.p", 2e-3, 2.0, 1e-6);
    hold("C1.p", 2.39e-3, 5.0, 0.1);
    hold("CT.y", 2.39e-3, 5.0 / 12.0 * 2.1 / 2.0, 0.02);
    assert!(wrong.is_empty(), "{}", wrong.join("\n"));
    // It swings 2.5 V each way toward 5 V through 1.05 kohm into 100 nF, and goes on for 1 us past each threshold.
    let (charge, late) = (1050.0_f64 * 100e-9, 1e-6_f64);
    let over = 5.0 - 2.5 * (-late / charge).exp();
    let period = 2.0 * (late + charge * ((5.0 + over) / 2.5).ln());
    let rises: Vec<f64> = curves
        .edges("pOS_d")
        .into_iter()
        .filter(|(_, up)| *up)
        .map(|(time, _)| time)
        .collect();
    let [.., before, last_rise] = rises.as_slice() else {
        panic!("it does not oscillate: {rises:?}");
    };
    assert!(
        (last_rise - before - period).abs() < 0.01 * period,
        "{} for {period}",
        last_rise - before
    );
    let shown = curves.ended("PX.y");
    assert!(shown.is_some_and(|most| (most - 3.0).abs() < 1e-2), "{shown:?}");
    let said = "SP stopped the run at 2.4 ms: every meter has \"read\"";
    assert!(curves.notes.iter().any(|note| note == said), "{:?}", curves.notes);
    let last = curves.last();
    assert!((last - 2.4e-3).abs() < 1e-6, "the run ends at {last}");
}
