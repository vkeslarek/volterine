//! The switches and power electronics. Every part of the two groups runs on one sheet in one
//! transient, each held to its closed form; the same sheet gives the operating point of the motors; then the one thing
//! a run of them refuses.

use std::f64::consts::PI;

use serde_json::{Value, json};
use volterine_core::design::{Analysis, Design};

use crate::logic::Curves;
use crate::proof::Solved;
use crate::support::{Bench, Drawing};

/// Volts of the direct supply of the sheet.
const SUPPLY: f64 = 12.0;

/// A sheet of parts, each placed beside the last and wired by the names of its nets.
struct Sheet {
    /// The drawing.
    drawing: Drawing,
    /// How many have been placed.
    placed: i32,
}

impl Sheet {
    /// An empty sheet.
    fn new() -> Sheet {
        Sheet {
            drawing: Drawing::new(),
            placed: 0,
        }
    }

    /// Places `part` as `name` with `params`, each of its `ports` on the net beside it.
    fn part(mut self, name: &str, part: &str, params: &[(&str, &str)], ports: &[(&str, &str)]) -> Sheet {
        let at = [24 * (self.placed % 8), 20 * (self.placed / 8)];
        self.placed += 1;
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

    /// A resistor of `ohms` from the net `from` to the ground.
    fn load(self, name: &str, ohms: &str, from: &str) -> Sheet {
        self.part(name, "resistor", &[("r", ohms)], &[("p", from), ("n", "gnd")])
    }

    /// Probes the net of the terminal `id` as `name`.
    fn read(mut self, name: &str, id: &str) -> Sheet {
        self.drawing = self.drawing.voltage(name, id);
        self
    }

    /// The three-phase PWM near all and near nothing of a period, where the pulses are shorter than a step.
    fn narrow() -> Sheet {
        let reference = |sheet: Sheet, name: &str, value: &str, net: &str| {
            sheet.part(name, "signal-constant", &[("value", value)], &[("y", net)])
        };
        let sheet = Sheet::new().part("Vs", "voltage-dc", &[("dc", "12")], &[("p", "vcc"), ("n", "gnd")]);
        let sheet = reference(sheet, "M1", "0.95", "ref_a");
        let sheet = reference(sheet, "M2", "-0.95", "ref_b");
        let sheet = reference(sheet, "M3", "0", "ref_c");
        sheet
            .part(
                "Pm",
                "three-phase-pwm",
                &[("frequency", "5k"), ("dead_time", "0")],
                &[("a", "ref_a"), ("b", "ref_b"), ("c", "ref_c"), ("gates", "gates")],
            )
            .part(
                "H3",
                "three-phase-bridge",
                &[],
                &[
                    ("plus", "vcc"),
                    ("minus", "gnd"),
                    ("a", "legu"),
                    ("b", "legv"),
                    ("c", "legw"),
                    ("gates", "gates"),
                ],
            )
            .load("Ru", "100", "legu")
            .load("Rv", "100", "legv")
            .load("Rw", "100", "legw")
            .read("near_all", "Ru.p")
            .read("near_nothing", "Rv.p")
    }

    /// The switches: each on the direct supply or on signals that stand for themselves.
    fn switches(self) -> Sheet {
        self.part("Vs", "voltage-dc", &[("dc", "12")], &[("p", "vcc"), ("n", "gnd")])
            .part("Ck", "clock", &[("frequency", "1k")], &[("q", "ck")])
            .part(
                "S1",
                "manual-switch",
                &[("state", "Closed")],
                &[("p", "vcc"), ("n", "s1")],
            )
            .load("R1", "10", "s1")
            .read("closed", "R1.p")
            .part("S2", "manual-switch", &[], &[("p", "vcc"), ("n", "s2")])
            .load("R2", "10", "s2")
            .read("open", "R2.p")
            .part("S3", "logic-switch", &[], &[("p", "vcc"), ("n", "s3"), ("d", "ck")])
            .load("R3", "10", "s3")
            .read("logic", "R3.p")
            .part(
                "S4",
                "changeover",
                &[],
                &[("common", "vcc"), ("a", "s4a"), ("b", "s4b"), ("d", "ck")],
            )
            .load("R4", "10", "s4a")
            .load("R5", "10", "s4b")
            .read("side_a", "R4.p")
            .read("side_b", "R5.p")
            .part(
                "S5",
                "timed-switch",
                &[("closes_at", "2m"), ("opens_at", "6m")],
                &[("p", "vcc"), ("n", "s5")],
            )
            .load("R6", "10", "s5")
            .read("timed", "R6.p")
            .part(
                "Fa",
                "signal-ramp",
                &[("slope", "-973.3"), ("initial", "1"), ("final_value", "")],
                &[("y", "fall")],
            )
            .part(
                "S9",
                "threshold-switch",
                &[],
                &[("a", "three"), ("b", "seven"), ("control", "fall"), ("y", "s9")],
            )
            .read("under", "S9.y")
            .part("K1", "signal-constant", &[("value", "3")], &[("y", "three")])
            .part("K2", "signal-constant", &[("value", "7")], &[("y", "seven")])
            .part(
                "Rp",
                "signal-ramp",
                &[("slope", "200"), ("final_value", "")],
                &[("y", "rise")],
            )
            .part(
                "S6",
                "signal-switch",
                &[],
                &[("a", "three"), ("b", "seven"), ("select", "ck"), ("y", "s6")],
            )
            .read("picked", "S6.y")
            .part(
                "S7",
                "threshold-switch",
                &[],
                &[("a", "three"), ("b", "seven"), ("control", "rise"), ("y", "s7")],
            )
            .read("over", "S7.y")
            .part("Bs", "bus-constant", &[("value", "2"), ("bits", "2")], &[("q", "two")])
            .part(
                "S8",
                "signal-selector",
                &[],
                &[
                    ("u[0]", "three"),
                    ("u[1]", "three"),
                    ("u[2]", "seven"),
                    ("u[3]", "three"),
                    ("select", "two"),
                    ("y", "s8"),
                ],
            )
            .read("selected", "S8.y")
    }

    /// The diodes, the source, the transformer and the loads of fixed power.
    fn supplies(self) -> Sheet {
        self.part(
            "Gr",
            "three-phase-source",
            &[("voltage", "10"), ("frequency", "200")],
            &[("a", "ga"), ("b", "gb"), ("c", "gc"), ("neutral", "gnd")],
        )
        .load("Ra", "1k", "gb")
        .load("Rc", "1k", "gc")
        .read("phase_b", "Ra.p")
        .part("D1", "ideal-diode", &[], &[("a", "ga"), ("k", "rectified")])
        .load("Rd", "10", "rectified")
        .read("rectified", "Rd.p")
        .part("Q1", "diode-switch", &[], &[("c", "gnd"), ("e", "q1"), ("gate", "low")])
        .part("Lo", "logic-constant", &[], &[("q", "low")])
        .part("I1", "resistor", &[("r", "10")], &[("p", "vcc"), ("n", "q1")])
        .read("freewheel", "I1.n")
        .part(
            "Tx",
            "ideal-transformer",
            &[("turns_ratio", "2")],
            &[("p1", "vcc"), ("n1", "gnd"), ("p2", "t2"), ("n2", "gnd")],
        )
        .load("Rt", "10", "t2")
        .read("secondary", "Rt.p")
        .part("Ri", "resistor", &[("r", "1")], &[("p", "vcc"), ("n", "cp")])
        .part("P1", "power-load", &[], &[("p", "cp"), ("n", "gnd")])
        .read("constant_power", "P1.p")
        .part("V5", "voltage-dc", &[("dc", "0.40625")], &[("p", "half"), ("n", "gnd")])
        .part("Rj", "resistor", &[("r", "1")], &[("p", "half"), ("n", "lv")])
        .part("P2", "power-load", &[], &[("p", "lv"), ("n", "gnd")])
        .read("starved", "P2.p")
    }

    /// The bridges: a buck from a half bridge and its driver, a full bridge and a three-phase bridge with its PWM.
    fn bridges(self) -> Sheet {
        self.part("Cb", "clock", &[("frequency", "20k")], &[("q", "pwm")])
            .part(
                "Gd",
                "gate-driver",
                &[],
                &[("pwm", "pwm"), ("high", "hi"), ("low", "lo")],
            )
            .part(
                "H1",
                "half-bridge",
                &[],
                &[
                    ("plus", "vcc"),
                    ("minus", "gnd"),
                    ("out_node", "sw"),
                    ("high", "hi"),
                    ("low", "lo"),
                ],
            )
            .part("L1", "inductor", &[("l", "100u")], &[("p", "sw"), ("n", "buck")])
            .part("C1", "capacitor", &[("c", "100u")], &[("p", "buck"), ("n", "gnd")])
            .load("Rb", "1", "buck")
            .read("buck", "Rb.p")
            .part("In", "inverter", &[], &[("a", "ck"), ("y", "nck")])
            .part(
                "G2",
                "gate-driver",
                &[],
                &[("pwm", "ck"), ("high", "ha"), ("low", "la")],
            )
            .part(
                "G3",
                "gate-driver",
                &[],
                &[("pwm", "nck"), ("high", "hb"), ("low", "lb")],
            )
            .part(
                "H2",
                "full-bridge",
                &[],
                &[
                    ("plus", "vcc"),
                    ("minus", "gnd"),
                    ("a", "fa"),
                    ("b", "fb"),
                    ("high_a", "ha"),
                    ("low_a", "la"),
                    ("high_b", "hb"),
                    ("low_b", "lb"),
                ],
            )
            .part("Rf", "resistor", &[("r", "10")], &[("p", "fa"), ("n", "fb")])
            .read("full_a", "Rf.p")
            .read("full_b", "Rf.n")
            .part("M1", "signal-constant", &[("value", "0.5")], &[("y", "ref_a")])
            .part("M2", "signal-constant", &[("value", "0")], &[("y", "ref_b")])
            .part("M3", "signal-constant", &[("value", "-0.5")], &[("y", "ref_c")])
            .part(
                "Pm",
                "three-phase-pwm",
                &[],
                &[("a", "ref_a"), ("b", "ref_b"), ("c", "ref_c"), ("gates", "gates")],
            )
            .part(
                "H3",
                "three-phase-bridge",
                &[],
                &[
                    ("plus", "vcc"),
                    ("minus", "gnd"),
                    ("a", "legu"),
                    ("b", "legv"),
                    ("c", "legw"),
                    ("gates", "gates"),
                ],
            )
            .load("Ru", "100", "legu")
            .load("Rv", "100", "legv")
            .load("Rw", "100", "legw")
            .read("leg_u", "Ru.p")
            .read("leg_w", "Rw.p")
    }

    /// The machines: a DC motor from rest, one of magnets turned at a speed it keeps nearly, and an induction motor
    /// likewise, on its own three-phase supply.
    fn machines(self) -> Sheet {
        self.part("Z", "signal-constant", &[("value", "0")], &[("y", "none")])
            .part("V6", "voltage-dc", &[("dc", "6")], &[("p", "six"), ("n", "gnd")])
            .part(
                "Md",
                "dc-motor",
                &[("inductance", "1u")],
                &[("plus", "six"), ("minus", "gnd"), ("speed", "w"), ("load", "none")],
            )
            .read("speed", "Md.speed")
            .part(
                "Mp",
                "pm-motor",
                &[
                    ("initial_speed", "100"),
                    ("inertia", "10m"),
                    ("friction", "0"),
                    ("initial_current_a", "1"),
                ],
                &[
                    ("a", "ma"),
                    ("b", "mb"),
                    ("c", "mc"),
                    ("speed", "wp"),
                    ("angle", "ap"),
                    ("load", "none"),
                ],
            )
            .load("Ma", "10", "ma")
            .load("Mb", "10", "mb")
            .load("Mc", "10", "mc")
            .read("emf", "Ma.p")
            .read("magnet_speed", "Mp.speed")
            .read("angle", "Mp.angle")
            .part(
                "Gi",
                "three-phase-source",
                &[("voltage", "100"), ("frequency", "500"), ("resistance", "0")],
                &[("a", "ia"), ("b", "ib"), ("c", "ic"), ("neutral", "gnd")],
            )
            .part("Rs", "resistor", &[("r", "1")], &[("p", "ia"), ("n", "ja")])
            .read("fed", "Rs.p")
            .read("taken", "Rs.n")
            .part(
                "Mi",
                "induction-motor",
                &[
                    ("stator_resistance", "40"),
                    ("rotor_resistance", "40"),
                    ("stator_leakage", "1m"),
                    ("rotor_leakage", "1m"),
                    ("magnetising", "20m"),
                    ("inertia", "10m"),
                    ("friction", "0"),
                    ("initial_speed", "785.3981633974483"),
                ],
                &[("a", "ja"), ("b", "ib"), ("c", "ic"), ("speed", "wi"), ("load", "none")],
            )
            .read("induction_speed", "Mi.speed")
            .part(
                "Gs",
                "three-phase-source",
                &[],
                &[("a", "da"), ("b", "db"), ("c", "dc"), ("neutral", "gnd")],
            )
            .part(
                "Ip",
                "induction-motor",
                &[],
                &[("a", "da"), ("b", "db"), ("c", "dc"), ("speed", "wd"), ("load", "none")],
            )
            .read("as_placed", "Ip.speed")
            .part(
                "Gp",
                "three-phase-source",
                &[("voltage", "5")],
                &[("a", "pa"), ("b", "pb"), ("c", "pc"), ("neutral", "gnd")],
            )
            .part(
                "Pp",
                "pm-motor",
                &[],
                &[
                    ("a", "pa"),
                    ("b", "pb"),
                    ("c", "pc"),
                    ("speed", "wq"),
                    ("angle", "aq"),
                    ("load", "none"),
                ],
            )
            .read("magnets_as_placed", "Pp.speed")
    }

    /// A speed loop: the error switches a relay, the relay's level the gates of a half bridge, and it feeds a motor.
    fn controlled(self) -> Sheet {
        self.part("Sp", "signal-constant", &[("value", "100")], &[("y", "asked")])
            .part(
                "Er",
                "sum",
                &[("signs", "+-")],
                &[("u[0]", "asked"), ("u[1]", "turning"), ("y", "error")],
            )
            .part(
                "Ry",
                "relay",
                &[("on_level", "1"), ("off_level", "-1"), ("on_value", "5")],
                &[("u", "error"), ("y", "drive")],
            )
            .part("Li", "logic-input", &[], &[("a", "drive"), ("d", "duty")])
            .part(
                "G4",
                "gate-driver",
                &[],
                &[("pwm", "duty"), ("high", "hc"), ("low", "lc")],
            )
            .part(
                "H4",
                "half-bridge",
                &[],
                &[
                    ("plus", "vcc"),
                    ("minus", "gnd"),
                    ("out_node", "armature"),
                    ("high", "hc"),
                    ("low", "lc"),
                ],
            )
            .part(
                "Mc4",
                "dc-motor",
                &[],
                &[
                    ("plus", "armature"),
                    ("minus", "gnd"),
                    ("speed", "turning"),
                    ("load", "none"),
                ],
            )
            .read("held", "Mc4.speed")
    }
}

/// A complex number.
#[derive(Clone, Copy)]
struct Complex(f64, f64);

impl Complex {
    /// The sum.
    fn plus(self, other: Complex) -> Complex {
        Complex(self.0 + other.0, self.1 + other.1)
    }

    /// The reciprocal.
    fn inverse(self) -> Complex {
        let square = self.0 * self.0 + self.1 * self.1;
        Complex(self.0 / square, -self.1 / square)
    }

    /// The length.
    fn length(self) -> f64 {
        self.0.hypot(self.1)
    }
}

/// What was found beside what should have been.
struct Held {
    /// The curves of the run.
    curves: Curves,
    /// What is wrong.
    wrong: Vec<String>,
}

impl Held {
    /// Holds `found` to `wanted` within `close` of it and of 1.
    fn near(&mut self, what: &str, found: f64, wanted: f64, close: f64) {
        if (found - wanted).abs() > close * (1.0 + wanted.abs()) {
            self.wrong.push(format!("{what}: {found}, not {wanted}"));
        }
    }

    /// Holds the probe `name` to `wanted` at `time`.
    fn at(&mut self, name: &str, time: f64, wanted: f64, close: f64) {
        let found = self.curves.between(name, time);
        self.near(&format!("{name} at {time}"), found, wanted, close);
    }

    /// The rows of the probe `name` over a span, with its values at the two ends.
    fn over(&self, name: &str, from: f64, to: f64) -> Vec<(f64, f64)> {
        let mut rows = vec![(from, self.curves.between(name, from))];
        rows.extend(self.curves.rows(name, from, to));
        rows.push((to, self.curves.between(name, to)));
        rows
    }

    /// The mean over a span.
    fn mean(&self, name: &str, from: f64, to: f64) -> f64 {
        let rows = self.over(name, from, to);
        let area: f64 = rows
            .windows(2)
            .map(|pair| (pair[0].1 + pair[1].1) / 2.0 * (pair[1].0 - pair[0].0))
            .sum();
        area / (to - from)
    }

    /// The least and the greatest over a span.
    fn span(&self, name: &str, from: f64, to: f64) -> (f64, f64) {
        let values: Vec<f64> = self.over(name, from, to).iter().map(|row| row.1).collect();
        let least = values.iter().copied().fold(f64::INFINITY, f64::min);
        (least, values.iter().copied().fold(f64::NEG_INFINITY, f64::max))
    }

    /// The switches: what a closed one drops is what it loses while it conducts, and it loses nothing else.
    fn switches(&mut self) {
        let through = SUPPLY * 10.0 / 10.01;
        for time in [0.25e-3, 4.25e-3] {
            self.at("closed", time, through, 1e-9);
            self.at("open", time, SUPPLY * 10.0 / 1e9, 1e-9);
        }
        // The clock is high for the first half of each period.
        for (time, high) in [(1.25e-3, true), (1.75e-3, false)] {
            let (on, off) = if high { (through, 0.0) } else { (0.0, through) };
            self.at("logic", time, on, 1e-6);
            self.at("side_b", time, on, 1e-6);
            self.at("side_a", time, off, 1e-6);
            self.at("picked", time, if high { 7.0 } else { 3.0 }, 1e-9);
        }
        for (time, closed) in [(1.9e-3, false), (2.1e-3, true), (5.9e-3, true), (6.1e-3, false)] {
            self.at("timed", time, if closed { through } else { 0.0 }, 1e-6);
        }
        // The ramp passes the threshold of 0.5 at 2.5 ms.
        self.at("over", 2.4e-3, 7.0, 1e-9);
        self.at("over", 2.6e-3, 3.0, 1e-9);
        self.at("selected", 1e-3, 7.0, 1e-9);
        // Falling through the threshold, between two steps of the run.
        let passes = 0.5 / 973.3;
        for (time, wanted) in [(passes - 1e-7, 3.0), (passes + 1e-7, 7.0)] {
            let found = self.curves.at("under", time);
            self.near("the switch on a falling control", found, wanted, 1e-9);
        }
    }

    /// The diodes, the source, the transformer and the loads.
    fn supplies(&mut self) {
        let grid = |time: f64, third: f64| 10.0 * 2.0_f64.sqrt() * (2.0 * PI * (200.0 * time - third / 3.0)).sin();
        for time in [0.6e-3, 1.25e-3, 3.1e-3] {
            self.at("phase_b", time, grid(time, 1.0) * 1000.0 / 1000.01, 1e-3);
        }
        // The diode takes its drop and its resistance in series with the load while the source is past the drop.
        for time in [0.6e-3, 1.25e-3, 3.75e-3] {
            let source = grid(time, 0.0);
            let through = ((source - 0.7) / 10.02).max(0.0);
            self.at("rectified", time, 10.0 * through, 1e-3);
        }
        // The open switch passes its diode: the drop and 10 mOhm.
        let current = (SUPPLY - 0.7) / 10.01;
        self.at("freewheel", 1e-3, 0.7 + 0.01 * current, 1e-5);
        self.at("secondary", 1e-3, 6.0, 1e-3);
        self.at("constant_power", 1e-3, 6.0 + 26.0_f64.sqrt(), 1e-6);
        self.at("starved", 1e-3, 0.25, 1e-6);
    }

    /// The bridges.
    fn bridges(&mut self) {
        // A buck at half duty: the dead times of 100 ns pass the diode of the lower side, the rest the switches.
        let (period, dead, drop) = (50e-6, 100e-9, 0.7);
        let lossless = (SUPPLY * (period / 2.0 - dead) - drop * 2.0 * dead) / period;
        let output = lossless / 1.01;
        let mean = self.mean("buck", 4e-3, 5e-3);
        self.near("the buck's output", mean, output, 2e-3);
        let ripple = (SUPPLY - 1.01 * output) * (period / 2.0 - dead) / 100e-6;
        let (least, most) = self.span("buck", 4.9e-3, 5e-3);
        self.near("the buck's ripple", most - least, ripple / (8.0 * 20e3 * 100e-6), 0.01);
        let across = SUPPLY * 10.0 / 10.02;
        for (time, sign) in [(1.25e-3, 1.0), (1.75e-3, -1.0)] {
            let found = self.curves.between("full_a", time) - self.curves.between("full_b", time);
            self.near("the full bridge", found, sign * across, 1e-3);
        }
        // Each leg gives the supply for the share of the period its reference asks, less the dead time.
        for (name, share) in [("leg_u", 0.75), ("leg_w", 0.25)] {
            let wanted = SUPPLY * (share - 100e-9 * 10e3) * 100.0 / 100.01;
            let mean = self.mean(name, 1e-3, 2e-3);
            self.near(name, mean, wanted, 5e-4);
        }
    }

    /// Each pulse of a reference near 1 or -1 is there: the leg is high for the share the reference asks.
    fn narrow(&mut self) {
        for (name, share) in [("near_all", 0.975), ("near_nothing", 0.025)] {
            let mean = self.mean(name, 0.4e-3, 1.4e-3);
            self.near(name, mean, SUPPLY * share * 100.0 / 100.01, 5e-4);
        }
    }

    /// The machines.
    fn machines(&mut self) {
        // With next to no inductance the DC motor is of the first order: 6 V give 119.5 rad/s after some ms.
        let damping = 0.05 * 0.05 + 1.0 * 10e-6;
        let (steady, tau) = (6.0 * 0.05 / damping, 10e-6 * 1.0 / damping);
        for time in [1e-3, 4e-3, 8e-3] {
            self.at("speed", time, steady * (1.0 - (-time / tau).exp()), 2e-3);
        }
        // Magnets at 100 rad/s with 4 pairs of poles: 4 V of back voltage at 400 rad/s on 10 ohm and the winding.
        let winding = (10.5_f64).hypot(400.0 * 1e-3);
        self.at("emf", 0.0, -10.0, 1e-9);
        let (least, most) = self.span("emf", 1e-3, 10e-3);
        self.near("the back voltage", most.max(-least), 4.0 * 10.0 / winding, 1e-2);
        let torque = -1.5 * 4.0 * 4.0 * 10.5 / (winding * winding) / 100.0;
        let turned = self.curves.between("magnet_speed", 10e-3) - self.curves.between("magnet_speed", 5e-3);
        self.near("the magnets' brake", turned / 5e-3 * 10e-3, torque, 0.02);
        self.at("angle", 10e-3, 100.0 * 10e-3, 2e-3);
        self.induction();
        self.at("fed", 0.0, self.curves.between("taken", 0.0), 1e-9);
        self.at("as_placed", 10e-3, 142.0, 1e-2);
        // By Runge-Kutta on the equations, apart from the simulator.
        self.at("magnets_as_placed", 2e-3, -54.05, 1e-2);
        let held = self.mean("held", 8e-3, 10e-3);
        self.near("the speed the loop holds", held, 100.0, 0.02);
    }

    /// The induction motor at half the speed of its field, against the equivalent circuit.
    fn induction(&mut self) {
        let (pulse, slip, speed) = (2.0 * PI * 500.0, 0.5, 785.398_163_397_448_3);
        let stator = Complex(40.0, pulse * 1e-3);
        let magnetising = Complex(0.0, pulse * 20e-3);
        let rotor = Complex(40.0 / slip, pulse * 1e-3);
        let gap = magnetising.inverse().plus(rotor.inverse()).inverse();
        let current = 100.0 * 2.0_f64.sqrt() / stator.plus(gap).plus(Complex(1.0, 0.0)).length();
        let taken = self.over("taken", 8e-3, 10e-3);
        let peak = self
            .over("fed", 8e-3, 10e-3)
            .iter()
            .zip(&taken)
            .fold(0.0_f64, |most, (fed, taken)| most.max((fed.1 - taken.1).abs()));
        self.near("the induction motor's current", peak, current, 1e-2);
        // Torque: the power that crosses the gap, over the speed of the field.
        let across = current * gap.length() / rotor.length();
        let torque = 1.5 * across * across * (40.0 / slip) / (pulse / 2.0);
        let turned = self.curves.between("induction_speed", 10e-3) - self.curves.between("induction_speed", 6e-3);
        self.near("the induction motor's torque", turned / 4e-3 * 10e-3, torque, 0.02);
        self.near(
            "the speed it starts at",
            self.curves.between("induction_speed", 0.0),
            speed,
            1e-9,
        );
    }
}

/// The operating point of the sheet, as the panel is given a motor's values.
struct Motors;

impl Motors {
    /// Each value of the panel of the part `name`, with its title and unit.
    fn read(design: &Design, names: &[&str]) -> Vec<Value> {
        let mut design = design.clone();
        design.run.analysis = Analysis::Op;
        let application = Bench::alone_application();
        let folder = tempfile::tempdir().expect("a folder");
        let directory = Bench::project(&application, folder.path(), "p", &design);
        let saved: Design = serde_json::from_value(Bench::design(&application, &directory)).expect("a design");
        let result = Bench::result(&application, &directory);
        let asked = |name: &&str| {
            let part = saved.component(name).expect("the part").identity().to_string();
            let arguments = json!({ "directory": directory, "run": result["summary"]["run"], "part": part });
            Solved::read(&application, &arguments)
        };
        names.iter().map(asked).collect()
    }
}

#[test]
fn every_switch_and_power_part_does_what_it_says() {
    let open = Sheet::new().switches().supplies().bridges().machines();
    let resting = open.drawing.design.clone();
    let mut held = Held {
        curves: Curves::of(open.controlled().drawing.design, "10m"),
        wrong: Vec::new(),
    };
    held.switches();
    held.supplies();
    held.bridges();
    held.machines();
    let mut narrow = Held {
        curves: Curves::of(Sheet::narrow().drawing.design, "1.4m"),
        wrong: Vec::new(),
    };
    narrow.narrow();
    held.wrong.extend(narrow.wrong);
    let read = Motors::read(&resting, &["Md", "Mi", "P2"]);
    let damping = 0.05 * 0.05 + 10e-6;
    for (title, unit, wanted) in [
        ("Speed", "rad/s", 6.0 * 0.05 / damping),
        ("Torque", "N·m", 10e-6 * 6.0 * 0.05 / damping),
    ] {
        let lines = read[0]["main"].as_array().expect("values");
        let line = lines.iter().find(|line| line["title"] == title);
        let line = line.unwrap_or_else(|| panic!("no {title}: {}", read[0]));
        assert_eq!(line["unit"], unit);
        held.near(title, line["value"].as_f64().expect("a number"), wanted, 1e-6);
    }
    for (place, title, wanted) in [
        (1, "Speed", 785.398_163_397_448_3),
        (2, "Power taken", 10.0 * 0.25_f64.powi(4)),
    ] {
        let lines = read[place]["main"].as_array().expect("values");
        let line = lines.iter().find(|line| line["title"] == title);
        let line = line.unwrap_or_else(|| panic!("no {title}: {}", read[place]));
        held.near(title, line["value"].as_f64().expect("a number"), wanted, 1e-6);
    }
    assert!(held.wrong.is_empty(), "{}", held.wrong.join("\n"));
}

/// What the run of `drawing`, which must fail, says.
pub(crate) struct Refused;

impl Refused {
    /// The answer of a run of `drawing`.
    pub(crate) fn of(design: &Design) -> String {
        let folder = tempfile::tempdir().expect("a folder");
        let application = Bench::application();
        let directory = Bench::project(application, folder.path(), "refused", design);
        let start = Bench::call(application, "start_run", json!({ "directory": directory }));
        let answer = Bench::finish(application, &start);
        assert_ne!(answer["state"], "done", "{answer}");
        answer.to_string()
    }
}

#[test]
fn what_these_parts_cannot_do_is_said() {
    // The stop looks only so far, and each part that has one says how far.
    for (part, limit) in [
        (
            "diode-switch",
            "with a shunt or another part between them the short is not seen",
        ),
        ("half-bridge", "A short through what is wired outside it is not seen"),
        ("full-bridge", "A short through what is wired outside it is not seen"),
        (
            "three-phase-bridge",
            "A short through what is wired outside it is not seen",
        ),
    ] {
        let help = Bench::catalog().part(part).and_then(|part| part.help.as_deref());
        assert!(help.is_some_and(|help| help.contains(limit)), "{part}: {help:?}");
    }
    let drawing = Sheet::new()
        .part("Vs", "voltage-dc", &[("dc", "12")], &[("p", "vcc"), ("n", "gnd")])
        .part("Hi", "logic-constant", &[("level", "High")], &[("q", "both")])
        .part(
            "H1",
            "half-bridge",
            &[],
            &[
                ("plus", "vcc"),
                ("minus", "gnd"),
                ("out_node", "mid"),
                ("high", "both"),
                ("low", "both"),
            ],
        )
        .load("R1", "10", "mid")
        .read("mid", "R1.p")
        .drawing;
    let said = Refused::of(&drawing.design);
    assert!(said.contains("H1: both switches of the leg are on"), "{said}");

    // Two switches in series across the supply, both on: named, as a bridge is.
    let drawing = Sheet::new()
        .part("Vs", "voltage-dc", &[("dc", "12")], &[("p", "vcc"), ("n", "gnd")])
        .part("Hi", "logic-constant", &[("level", "High")], &[("q", "both")])
        .part(
            "Q1",
            "diode-switch",
            &[],
            &[("c", "vcc"), ("e", "mid"), ("gate", "both")],
        )
        .part(
            "Q2",
            "diode-switch",
            &[],
            &[("c", "mid"), ("e", "gnd"), ("gate", "both")],
        )
        .drawing;
    let said = Refused::of(&drawing.design);
    assert!(said.contains("Q1_and_Q2: both switches are on"), "{said}");

    // The speed loop has no point it rests in: the loop through the motor and the relay is named.
    let mut looped = Sheet::new()
        .part("Vs", "voltage-dc", &[("dc", "12")], &[("p", "vcc"), ("n", "gnd")])
        .part("Z", "signal-constant", &[("value", "0")], &[("y", "none")])
        .controlled()
        .drawing
        .design;
    looped.run.analysis = Analysis::Op;
    let said = Refused::of(&looped);
    assert!(said.contains("keep changing without time passing"), "{said}");
}
