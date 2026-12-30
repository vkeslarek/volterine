//! The signal type and its blocks. Every block of the five signal groups runs in one transient beside the others, each
//! held to its closed form; those with a frequency response in one AC run; then what a drawing or a run refuses.

use std::collections::{BTreeMap, BTreeSet};
use std::f64::consts::PI;

use serde_json::{Value, json};
use volterine_core::design::{Analysis, Design};
use volterine_core::generator::Generator;
use volterine_core::netlist::Netlist;

use crate::logic::Curves;
use crate::phasor::Phasor;
use crate::support::{Bench, Drawing};

/// Time between the two samples of the discrete blocks of these tests.
const SAMPLE: f64 = 0.5e-3;

/// A drawing of blocks, each placed below the last and wired by the names of its nets.
struct Blocks {
    /// The drawing.
    drawing: Drawing,
    /// How many have been placed.
    placed: i32,
}

impl Blocks {
    /// An empty sheet.
    fn new() -> Blocks {
        Blocks {
            drawing: Drawing::new(),
            placed: 0,
        }
    }

    /// Places `part` as `name` with `params`, each of its `ports` on the net beside it.
    fn part(mut self, name: &str, part: &str, params: &[(&str, &str)], ports: &[(&str, &str)]) -> Blocks {
        let at = [20 * (self.placed % 8), 16 * (self.placed / 8)];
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

    /// Places a block of one input and one output, its output read by a probe of its own name.
    fn block(self, name: &str, part: &str, params: &[(&str, &str)], input: &str) -> Blocks {
        let output = format!("{name}y");
        self.part(name, part, params, &[("u", input), ("y", &output)])
            .read(name, &format!("{name}.y"))
    }

    /// Probes the net of the terminal `id` as `name`.
    fn read(mut self, name: &str, id: &str) -> Blocks {
        self.drawing = self.drawing.voltage(&format!("p{name}"), id);
        self
    }

    /// The signals every test feeds its blocks: a step at 1 ms, a ramp from -2 that crosses 0 at 2 ms, a sine of
    /// 500 Hz and a constant 2.
    fn fed() -> Blocks {
        Blocks::new()
            .part("S1", "signal-step", &[("rise_time", "1u")], &[("y", "stp")])
            .part(
                "S2",
                "signal-ramp",
                &[("slope", "1k"), ("initial", "-2"), ("final_value", "")],
                &[("y", "rmp")],
            )
            .part("S3", "signal-sine", &[("frequency", "500")], &[("y", "sin")])
            .part("S4", "signal-constant", &[("value", "2")], &[("y", "two")])
    }
}

/// The curves of a run, read between their rows.
struct Read(Curves);

impl Read {
    /// The value of the probe of `name` at `time`, on the line between the rows around it.
    fn at(&self, name: &str, time: f64) -> f64 {
        self.0.between(&format!("p{name}"), time)
    }

    /// Holds each block to its closed form at each of `times`, within `close` of it and of 1.
    fn holds(&self, times: &[f64], close: f64, forms: &[(&str, &dyn Fn(f64) -> f64)]) {
        let mut wrong = Vec::new();
        for (name, form) in forms {
            for time in times {
                let (found, wanted) = (self.at(name, *time), form(*time));
                if (found - wanted).abs() > close * (1.0 + wanted.abs()) {
                    wrong.push(format!("{name} at {time}: {found}, not {wanted}"));
                }
            }
        }
        assert!(wrong.is_empty(), "{}", wrong.join("\n"));
    }
}

/// The closed forms the blocks are held to.
struct Forms;

impl Forms {
    /// The ramp.
    fn ramp(time: f64) -> f64 {
        -2.0 + 1e3 * time
    }

    /// The sine.
    fn sine(time: f64) -> f64 {
        (2.0 * PI * 500.0 * time).sin()
    }

    /// The time since the step, which rises at 1 ms; 0 before.
    fn since(time: f64) -> f64 {
        (time - 1e-3).max(0.0)
    }

    /// The rise of a lag of time constant `tau` after the step.
    fn lag(time: f64, tau: f64) -> f64 {
        1.0 - (-Forms::since(time) / tau).exp()
    }

    /// The step response of a system of the second order of `frequency` and `damping` below 1.
    fn second(time: f64, frequency: f64, damping: f64) -> f64 {
        let t = Forms::since(time);
        let w = 2.0 * PI * frequency;
        let root = (1.0 - damping * damping).sqrt();
        1.0 - (-damping * w * t).exp() * ((w * root * t).cos() + damping / root * (w * root * t).sin())
    }

    /// The number of the last sample at `time`.
    fn sample(time: f64) -> i32 {
        (0..100).rfind(|k| f64::from(*k) * SAMPLE < time).unwrap_or(0)
    }

    /// The ramp at sample `k`.
    fn sampled(k: i32) -> f64 {
        Forms::ramp(f64::from(k) * SAMPLE)
    }

    /// The pseudo-random numbers of the block: SplitMix64 and Box and Muller.
    fn random(seed: u64, count: usize) -> f64 {
        let mut state = seed;
        let mut uniform = || {
            state = state.wrapping_add(0x9E37_79B9_7F4A_7C15);
            let mut z = state;
            z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
            z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
            #[expect(clippy::cast_precision_loss, reason = "53 bits fit a double")]
            let value = ((z ^ (z >> 31)) >> 11) as f64;
            value / 9_007_199_254_740_992.0
        };
        let mut drawn = 0.0;
        for _ in 0..=count {
            let (a, b) = (uniform(), uniform());
            drawn = (-2.0 * (1.0 - a).ln()).sqrt() * (2.0 * PI * b).cos();
        }
        drawn
    }

    /// The sheet of every block of the five groups, a feedback without delay, a PID around a plant and a control loop
    /// around an electrical circuit.
    fn every_block() -> Blocks {
        let half = ("period", "500u");
        Blocks::fed()
            .part(
                "Sq",
                "signal-pulse",
                &[("low", "-1"), ("high", "3"), ("duty", "25"), ("delay", "500u")],
                &[("y", "sq")],
            )
            .read("Sq", "Sq.y")
            .part(
                "Tr",
                "signal-triangle",
                &[("amplitude", "2"), ("symmetry", "25")],
                &[("y", "tri")],
            )
            .read("Tr", "Tr.y")
            .part(
                "Ch",
                "signal-chirp",
                &[
                    ("start_frequency", "100"),
                    ("end_frequency", "1100"),
                    ("sweep_time", "3m"),
                ],
                &[("y", "chi")],
            )
            .read("Ch", "Ch.y")
            .part(
                "Rn",
                "signal-random",
                &[("sample_time", "1m"), ("seed", "7")],
                &[("y", "rnd")],
            )
            .read("Rn", "Rn.y")
            .part(
                "Tp",
                "three-phase-sine",
                &[("frequency", "500")],
                &[("a", "tpa"), ("b", "tpb"), ("c", "tpc")],
            )
            .read("Tp", "Tp.c")
            .part("Tm", "signal-time", &[], &[("y", "tim")])
            .read("Tm", "Tm.y")
            // Ramps that stop: one rising to 2 and one falling to -1, both from 1 ms to 3 ms.
            .part(
                "Ru",
                "signal-ramp",
                &[("slope", "1k"), ("start", "1m"), ("final_value", "2")],
                &[("y", "upto")],
            )
            .read("Ru", "Ru.y")
            .part(
                "Rd2",
                "signal-ramp",
                &[
                    ("slope", "-1k"),
                    ("start", "1m"),
                    ("initial", "1"),
                    ("final_value", "-1"),
                ],
                &[("y", "downto")],
            )
            .read("Rd2", "Rd2.y")
            .part("Su", "sum", &[], &[("u[0]", "rmp"), ("u[1]", "two"), ("y", "suy")])
            .read("Su", "Su.y")
            .block("Gn", "signal-gain", &[("gain", "3")], "rmp")
            .part("Pr", "product", &[], &[("u[0]", "rmp"), ("u[1]", "two"), ("y", "pry")])
            .read("Pr", "Pr.y")
            .part("Dv", "divide", &[], &[("u1", "rmp"), ("u2", "two"), ("y", "dvy")])
            .read("Dv", "Dv.y")
            .block("Ab", "absolute", &[], "rmp")
            .block("Sg", "sign-of", &[], "rmp")
            .part(
                "Mn",
                "minimum-of",
                &[],
                &[("u[0]", "rmp"), ("u[1]", "sin"), ("y", "mny")],
            )
            .read("Mn", "Mn.y")
            .part(
                "Mx",
                "maximum-of",
                &[],
                &[("u[0]", "rmp"), ("u[1]", "sin"), ("y", "mxy")],
            )
            .read("Mx", "Mx.y")
            .block("Sr", "square-root", &[], "Aby")
            .block("Pw", "power", &[], "rmp")
            .block("Ex", "exponential", &[], "rmp")
            .block("Lg", "logarithm", &[("base", "Ten")], "Exy")
            .block("Tg", "trigonometric", &[("shape", "Cosine")], "rmp")
            .part(
                "At",
                "atan2",
                &[],
                &[("ordinate", "rmp"), ("abscissa", "two"), ("angle", "aty")],
            )
            .read("At", "At.angle")
            .block("Rd", "rounding", &[], "rmp")
            .block("Bs", "bias", &[("bias", "1.5")], "rmp")
            .block("Sa", "signal-saturation", &[], "rmp")
            .block("Dz", "dead-zone", &[("lower", "-0.5"), ("upper", "0.5")], "rmp")
            .block("Rl", "relay", &[], "sin")
            .block("Rt", "rate-limiter", &[("rising", "500")], "stp")
            .block("Qu", "quantiser", &[("size", "0.5")], "rmp")
            .block("Bl", "backlash", &[("width", "0.5")], "sin")
            .block("Fr", "friction", &[("gain", "2")], "rmp")
            .block("In", "integrator", &[("initial", "1"), ("gain", "10")], "two")
            .block("Il", "integrator", &[("gain", "1k"), ("upper", "3")], "two")
            .part("K1", "clock", &[("frequency", "500"), ("delay", "2m")], &[("q", "rst")])
            .part(
                "Ir",
                "reset-integrator",
                &[("gain", "1k"), ("reset_value", "0.5")],
                &[("u", "two"), ("reset", "rst"), ("y", "iry")],
            )
            .read("Ir", "Ir.y")
            .block("Dr", "derivative-of", &[], "rmp")
            .block("Df", "derivative-of", &[("filter_time", "200u")], "rmp")
            .block("La", "lag", &[("time_constant", "500u")], "stp")
            .block("So", "second-order", &[("frequency", "500"), ("damping", "0.5")], "stp")
            .block("Ll", "lead-lag", &[("lead_time", "1m"), ("lag_time", "250u")], "stp")
            .block(
                "Tf",
                "transfer-function",
                &[("numerator", "1"), ("denominator", "500u 1")],
                "stp",
            )
            .block(
                "Ti",
                "transfer-function",
                &[("numerator", "1"), ("denominator", "1m 0")],
                "two",
            )
            .block("Zp", "zeros-poles", &[("poles", "-2k 0")], "stp")
            .block("Dl", "transport-delay", &[("delay_time", "500u")], "sin")
            .part(
                "Sl",
                "signal-step",
                &[("start", "3m"), ("final_value", "2")],
                &[("y", "stl")],
            )
            .part("Se", "sum", &[], &[("u[0]", "stp"), ("u[1]", "stl"), ("y", "err")])
            .part(
                "Po",
                "pid",
                &[("proportional", "0"), ("integral", "1k"), ("upper", "0.5")],
                &[("e", "err"), ("y", "poy")],
            )
            .read("Po", "Po.y")
            .part(
                "Pc",
                "pid",
                &[
                    ("proportional", "0"),
                    ("integral", "1k"),
                    ("upper", "0.5"),
                    ("anti_windup", "Clamp"),
                ],
                &[("e", "err"), ("y", "pcy")],
            )
            .read("Pc", "Pc.y")
            .part(
                "Pb",
                "pid",
                &[
                    ("proportional", "0"),
                    ("integral", "1k"),
                    ("upper", "0.5"),
                    ("anti_windup", "BackCalculation"),
                    ("back_gain", "1k"),
                ],
                &[("e", "err"), ("y", "pby")],
            )
            .read("Pb", "Pb.y")
            .block("Zh", "zero-order-hold", &[half], "rmp")
            .block("Ud", "unit-delay", &[half, ("initial", "7")], "rmp")
            .block("Fw", "discrete-integrator", &[half], "rmp")
            .block("Bw", "discrete-integrator", &[half, ("method", "Backward")], "rmp")
            .block(
                "Tz",
                "discrete-integrator",
                &[half, ("method", "Trapezoid"), ("initial", "1")],
                "rmp",
            )
            .block("Hz", "discrete-transfer-function", &[half], "mid")
            .block("Ma", "moving-average", &[half, ("samples", "4")], "rmp")
            .block("Dd", "discrete-derivative", &[half], "rmp")
            .part(
                "Dp",
                "discrete-pid",
                &[half, ("proportional", "2"), ("integral", "1k")],
                &[("e", "mid"), ("y", "dpy")],
            )
            .read("Dp", "Dp.y")
            // Sampled blocks that share their instants: two delays, two holds, a counter, a loop through an integrator of
            // gain a half a sample, forward and backward, and a hold before a controller.
            .block("Ua", "unit-delay", &[half], "rmp")
            .block("Ub", "unit-delay", &[half], "Uay")
            .block("Za", "zero-order-hold", &[half], "rmp")
            .block("Zb", "zero-order-hold", &[half], "Zay")
            .block("Zr", "zero-order-hold", &[half], "rnd")
            .part(
                "Cn",
                "sum",
                &[("signs", "++")],
                &[("u[0]", "two"), ("u[1]", "Cdy"), ("y", "Cny")],
            )
            .read("Cn", "Cn.y")
            .part("Cd", "unit-delay", &[half], &[("u", "Cny"), ("y", "Cdy")])
            .part("Fe", "sum", &[], &[("u[0]", "two"), ("u[1]", "Fiy"), ("y", "Fey")])
            .part("Fg", "signal-gain", &[("gain", "1k")], &[("u", "Fey"), ("y", "Fgy")])
            .block("Fi", "discrete-integrator", &[half], "Fgy")
            .part("Be", "sum", &[], &[("u[0]", "two"), ("u[1]", "Biy"), ("y", "Bey")])
            .part("Bg", "signal-gain", &[("gain", "1k")], &[("u", "Bey"), ("y", "Bgy")])
            .block("Bi", "discrete-integrator", &[half, ("method", "Backward")], "Bgy")
            .part("Ph", "zero-order-hold", &[half], &[("u", "mid"), ("y", "Phy")])
            .part(
                "Pp",
                "discrete-pid",
                &[half, ("proportional", "2"), ("integral", "1k")],
                &[("e", "Phy"), ("y", "Ppy")],
            )
            .read("Pp", "Pp.y")
            // A step between two instants of the sampled blocks.
            .part("Sm", "signal-step", &[("start", "1.2m")], &[("y", "mid")])
            // Blocks of 0.5 ms and 2 ms that share an instant, each way round: the one that closes first and the other.
            .block("Ja", "zero-order-hold", &[("period", "500u")], "rmp")
            .block("Jb", "zero-order-hold", &[("period", "2m")], "Jay")
            .block("Jc", "zero-order-hold", &[("period", "2m")], "rmp")
            .block("Jd", "zero-order-hold", &[("period", "500u")], "Jcy")
            .block("Je", "unit-delay", &[("period", "500u")], "rmp")
            .block("Jf", "zero-order-hold", &[("period", "2m")], "Jey")
            // A pole at 0, with a direct part.
            .block(
                "Ta",
                "transfer-function",
                &[("numerator", "1m 1"), ("denominator", "1m 0")],
                "two",
            )
            .block(
                "Tb",
                "discrete-transfer-function",
                &[half, ("numerator", "1 -0.5"), ("denominator", "1 -1")],
                "two",
            )
            // Inputs that come to rest on 0, and a power of a 0.
            .part(
                "Sd",
                "signal-step",
                &[("initial", "1"), ("final_value", "0")],
                &[("y", "down")],
            )
            .part(
                "So0",
                "signal-step",
                &[("initial", "-1"), ("final_value", "0")],
                &[("y", "up")],
            )
            .block("Rp", "sign-of", &[], "down")
            .block("Rm", "sign-of", &[], "up")
            .block("Ro", "sign-of", &[], "stp")
            .block("Rf", "friction", &[], "down")
            .part("Nl", "signal-constant", &[("value", "0")], &[("y", "nil")])
            .block("Pz", "power", &[("exponent", "0")], "nil")
            // y = 2 - y/2, with nothing in the loop that takes time.
            .part("Lp", "sum", &[], &[("u[0]", "two"), ("u[1]", "fbk"), ("y", "lpy")])
            .read("Lp", "Lp.y")
            .part("Lh", "signal-gain", &[("gain", "0.5")], &[("u", "lpy"), ("y", "fbk")])
            // A PID whose zeros are the poles of its plant leaves k/s around the loop.
            .part("Ce", "sum", &[], &[("u[0]", "stp"), ("u[1]", "plo"), ("y", "cer")])
            .part("Cc", "pid", &Forms::cancelling(), &[("e", "cer"), ("y", "drv")])
            .part(
                "Cp",
                "second-order",
                &[("frequency", "200"), ("damping", "0.5")],
                &[("u", "drv"), ("y", "plo")],
            )
            .read("Cp", "Cp.y")
            // A PI of blocks around a resistor and a capacitor.
            .part("Me", "sum", &[], &[("u[0]", "stp"), ("u[1]", "cap"), ("y", "mer")])
            .part(
                "Mc",
                "pid",
                &[("proportional", "2"), ("integral", "2k")],
                &[("e", "mer"), ("y", "src")],
            )
            .part("R1", "resistor", &[("r", "1k")], &[("p", "src"), ("n", "cap")])
            .part("C1", "capacitor", &[("c", "1u")], &[("p", "cap"), ("n", "gnd")])
            .read("Mx2", "C1.p")
    }

    /// The gains of the PID that cancels a plant of 200 Hz and damping 0.5 and leaves 2000/s.
    fn cancelling() -> [(&'static str, &'static str); 4] {
        [
            ("proportional", "1.5915494309189535"),
            ("integral", "2k"),
            ("derivative", "1.2665147955292222m"),
            ("filter", "10000000"),
        ]
    }
}

impl Forms {
    /// Holds the small-signal run of the sheet of `design` to the response of each block that has one.
    fn holds_in_frequency(mut design: Design) {
        design.run.analysis = Analysis::Ac;
        design.run.ac.from = "100".to_string();
        design.run.ac.to = "1k".to_string();
        design.run.ac.per_decade = "1".to_string();
        let folder = tempfile::tempdir().expect("a folder");
        let application = Bench::application();
        let directory = Bench::project(application, folder.path(), "bode", &design);
        let result = Bench::result(application, &directory);
        let traces = result["traces"].as_array().expect("traces");
        let by_name: BTreeMap<&str, &Value> = traces
            .iter()
            .map(|trace| (trace["name"].as_str().expect("a name"), trace))
            .collect();
        let mut wrong = Vec::new();
        for (place, frequency) in [100.0, 1000.0].into_iter().enumerate() {
            for (name, wanted) in Forms::responses(frequency) {
                let trace = by_name[format!("pA{name}").as_str()];
                let decibels = trace["values"][place].as_f64().expect("a number");
                let degrees = trace["degrees"][place].as_f64().expect("a number");
                let turned = (degrees - wanted.imaginary.atan2(wanted.real).to_degrees()).rem_euclid(360.0);
                let magnitude = 10f64.powf(decibels / 20.0);
                if (magnitude / wanted.magnitude() - 1.0).abs() > 1e-3 || turned.min(360.0 - turned) > 0.1 {
                    wrong.push(format!(
                        "{name} at {frequency} Hz: {magnitude} at {degrees}, not {wanted:?}"
                    ));
                }
            }
        }
        assert!(wrong.is_empty(), "{}", wrong.join("\n"));
    }
}

#[test]
fn every_block_keeps_its_closed_form_in_time_and_frequency() {
    let mut drawing = Forms::responding_chains(Forms::responding(Forms::every_block())).drawing;
    drawing.design.run.transient.max_step = "10u".to_string();
    let used: BTreeSet<&str> = drawing
        .design
        .components
        .iter()
        .map(|each| each.part.as_str())
        .collect();
    let groups = ["Signal sources", "Maths", "Continuous", "Discontinuities", "Discrete"];
    let untried: Vec<&str> = Bench::catalog()
        .palette
        .parts
        .iter()
        .filter(|part| groups.contains(&part.group.as_str()) && !used.contains(part.id.as_str()))
        .map(|part| part.id.as_str())
        .collect();
    assert!(untried.is_empty(), "{untried:?}");
    Forms::reopened(&drawing.design);

    let read = Read(Curves::of(drawing.design.clone(), "4m"));
    let r = Forms::ramp;
    let s = Forms::sine;
    let steady = [0.4e-3, 1.4e-3, 2.6e-3, 3.4e-3];
    let cornered = [0.4e-3, 2e-3, 3e-3, 3.4e-3];
    read.holds(
        &cornered,
        1e-6,
        &[
            ("Ru", &|t| (1e3 * (t - 1e-3)).clamp(0.0, 2.0)),
            ("Rd2", &|t| 1.0 - (1e3 * (t - 1e-3)).clamp(0.0, 2.0)),
        ],
    );
    read.holds(
        &steady,
        2e-3,
        &[
            ("Su", &|t| r(t) - 2.0),
            ("Gn", &|t| 3.0 * r(t)),
            ("Pr", &|t| 2.0 * r(t)),
            ("Dv", &|t| r(t) / 2.0),
            ("Ab", &|t| r(t).abs()),
            ("Sg", &|t| r(t).signum()),
            ("Mn", &|t| r(t).min(s(t))),
            ("Mx", &|t| r(t).max(s(t))),
            ("Sr", &|t| r(t).abs().sqrt()),
            ("Pw", &|t| r(t) * r(t)),
            ("Ex", &|t| r(t).exp()),
            ("Lg", &|t| r(t) / std::f64::consts::LN_10),
            ("Tg", &|t| r(t).cos()),
            ("At", &|t| r(t).atan2(2.0)),
            ("Rd", &|t| (r(t) + 0.5).floor()),
            ("Bs", &|t| r(t) + 1.5),
            ("Sa", &|t| r(t).clamp(-1.0, 1.0)),
            ("Dz", &|t| r(t) - r(t).clamp(-0.5, 0.5)),
            ("Qu", &|t| (r(t) / 0.5 + 0.5).floor() * 0.5),
            ("Fr", &|t| r(t).signum() + 2.0 * r(t)),
            ("Tm", &|t| t),
            ("Tp", &|t| (2.0 * PI * (500.0 * t - 2.0 / 3.0)).sin()),
            ("Rn", &|t| {
                Forms::random(
                    7,
                    if t > 3e-3 {
                        3
                    } else if t > 2e-3 {
                        2
                    } else if t > 1e-3 {
                        1
                    } else {
                        0
                    },
                )
            }),
            ("Sq", &|t| {
                if (t * 1e3 + 0.5).fract() < 0.25 && t > 0.5e-3 {
                    3.0
                } else {
                    -1.0
                }
            }),
            ("Ch", &|t| {
                let turns = if t < 3e-3 {
                    100.0 * t + 1e6 / 6.0 * t * t
                } else {
                    1.8 + 1100.0 * (t - 3e-3)
                };
                (2.0 * PI * turns).sin()
            }),
            ("In", &|t| 1.0 + 20.0 * t),
            ("Il", &|t| (2e3 * t).min(3.0)),
            ("Ir", &|t| {
                if t < 2e-3 {
                    2e3 * t
                } else if t < 3e-3 {
                    0.5
                } else {
                    0.5 + 2e3 * (t - 3e-3)
                }
            }),
            ("Dr", &|_| 1e3),
            ("Df", &|t| 1e3 * (1.0 - (-t / 200e-6).exp())),
            ("Ti", &|t| 2e3 * t),
            ("Dl", &|t| if t < 0.5e-3 { 0.0 } else { s(t - 0.5e-3) }),
            ("La", &|t| Forms::lag(t, 500e-6)),
            ("Tf", &|t| Forms::lag(t, 500e-6)),
            ("Zp", &|t| Forms::lag(t, 500e-6)),
            ("So", &|t| Forms::second(t, 500.0, 0.5)),
            ("Ll", &|t| {
                if t < 1e-3 {
                    0.0
                } else {
                    1.0 + 3.0 * (-Forms::since(t) / 250e-6).exp()
                }
            }),
            ("Rt", &|t| (500.0 * Forms::since(t)).min(1.0)),
            ("Lp", &|_| 4.0 / 3.0),
            ("Cp", &|t| Forms::lag(t, 500e-6)),
            ("Mx2", &|t| Forms::lag(t, 500e-6)),
        ],
    );
    // A triangle that rises for a quarter of its period, and a sine through a play of 0.5.
    read.holds(&[125e-6, 625e-6], 1e-3, &[("Tr", &|_| 0.0)]);
    read.holds(&[0.5e-3, 0.7e-3], 1e-3, &[("Bl", &|_| 0.75)]);
    read.holds(&[1.0e-3], 2e-3, &[("Bl", &|_| 0.25)]);
    // The integral of an error of 1 from 1 ms and of -1 from 3 ms, held below 0.5: as it is, clamped, taken back.
    read.holds(
        &[3.2e-3, 3.5e-3],
        3e-3,
        &[
            ("Po", &|_| 0.5),
            ("Pc", &|t| 0.5 - 1e3 * (t - 3e-3)),
            ("Pb", &|t| {
                (-0.5 + (2.0 - (-1.5_f64).exp()) * (-(t - 3e-3) / 1e-3).exp()).min(0.5)
            }),
        ],
    );
    // Sampled parts, between their instants.
    let k = Forms::sample;
    let summed = |from: i32, to: i32| (from..to).map(Forms::sampled).sum::<f64>() * SAMPLE;
    read.holds(
        &[0.3e-3, 0.7e-3, 1.8e-3, 2.7e-3, 3.2e-3],
        1e-6,
        &[
            ("Zh", &|t| Forms::sampled(k(t))),
            ("Ud", &|t| if k(t) == 0 { 7.0 } else { Forms::sampled(k(t) - 1) }),
            ("Fw", &|t| summed(0, k(t))),
            ("Bw", &|t| summed(1, k(t) + 1)),
            ("Tz", &|t| 1.0 + (summed(0, k(t)) + summed(1, k(t) + 1)) / 2.0),
            ("Hz", &|t| (3..k(t)).map(|i| 0.5_f64.powi(i - 3)).sum()),
            ("Ma", &|t| {
                (0..4).map(|i| Forms::sampled((k(t) - i).max(0))).sum::<f64>() / 4.0
            }),
            ("Dd", &|t| if k(t) == 0 { 0.0 } else { 1e3 }),
            ("Dp", &|t| if k(t) < 3 { 0.0 } else { 2.0 + 0.5 * f64::from(k(t) - 2) }),
            ("Pp", &|t| if k(t) < 3 { 0.0 } else { 2.0 + 0.5 * f64::from(k(t) - 2) }),
            ("Ub", &|t| if k(t) < 2 { 0.0 } else { Forms::sampled(k(t) - 2) }),
            ("Zb", &|t| Forms::sampled(k(t))),
            ("Zr", &|t| {
                Forms::random(7, [2, 4, 6].iter().filter(|each| k(t) >= **each).count())
            }),
            ("Cn", &|t| 2.0 * f64::from(k(t) + 1)),
            ("Fi", &|t| 2.0 * (1.0 - 0.5_f64.powi(k(t)))),
            ("Bi", &|t| 2.0 * (1.0 - (2.0_f64 / 3.0).powi(k(t)))),
            ("Tb", &|t| 2.0 + f64::from(k(t))),
        ],
    );
    read.holds(
        &[0.0, 0.4e-3, 2.6e-3],
        2e-3,
        &[("Ta", &|t| 2.0 + 2e3 * t), ("Pz", &|_| 1.0)],
    );
    read.holds(
        &[0.5e-3, 2.5e-3],
        1e-6,
        &[
            ("Rp", &|t| if t < 1e-3 { 1.0 } else { 0.0 }),
            ("Rm", &|t| if t < 1e-3 { -1.0 } else { 0.0 }),
            ("Ro", &|t| if t < 1e-3 { 0.0 } else { 1.0 }),
            ("Rf", &|t| if t < 1e-3 { 2.0 } else { 0.0 }),
        ],
    );
    read.holds(
        &[2.6e-3],
        1e-6,
        &[("Jb", &|_| 0.0), ("Jd", &|_| 0.0), ("Jf", &|_| -0.5)],
    );
    // Jumps and corners are where the solver stops.
    for (name, at) in [
        ("Sg", 2e-3),
        ("Rd", 0.5e-3),
        ("Qu", 2.25e-3),
        ("Rl", 1e-3 / 6.0),
        ("Rl", 7e-3 / 6.0),
    ] {
        let jumps = read.0.jumps(&format!("p{name}"));
        assert!(
            jumps.iter().any(|jump| (jump - at).abs() < 2e-6),
            "{name} at {at}: {jumps:?}"
        );
    }
    for (name, at) in [("Sa", 1e-3), ("Sa", 3e-3), ("Dz", 1.5e-3), ("Dz", 2.5e-3)] {
        assert!(read.0.has_row(at, 1e-7), "no row at the corner of {name} at {at}");
    }
    Forms::holds_in_frequency(drawing.design);
}

impl Forms {
    /// A drawing of signals saved and opened again is the same and gives the same source.
    fn reopened(design: &Design) {
        let netlist = Netlist::of(design, Bench::catalog());
        assert!(netlist.issues.is_empty(), "{:?}", netlist.issues);
        let folder = tempfile::tempdir().expect("a folder");
        let application = Bench::application();
        let directory = Bench::project(application, folder.path(), "kept", design);
        let opened: Design = serde_json::from_value(Bench::design(application, &directory)).expect("a design");
        let text = |design: &Design| Generator::new(Bench::catalog()).generate(design, "kept").text;
        assert_eq!(text(&opened), text(design));
        let source = Generator::new(Bench::catalog()).generate(design, "kept");
        assert!(source.issues.is_empty(), "{:?}", source.issues);
    }

    /// The blocks that have a frequency response, added to `sheet`, all fed by one signal of magnitude 1.
    fn responding(sheet: Blocks) -> Blocks {
        let half = ("period", "100u");
        sheet
            .part(
                "AS1",
                "signal-constant",
                &[("value", "0"), ("acmag", "1")],
                &[("y", "au")],
            )
            .block("AGn", "signal-gain", &[("gain", "3")], "au")
            .part("ASu", "sum", &[], &[("u[0]", "au"), ("u[1]", "AGny"), ("y", "asuy")])
            .read("ASu", "ASu.y")
            .block("AIn", "integrator", &[], "au")
            .block("ADr", "derivative-of", &[], "au")
            .block("ADf", "derivative-of", &[("filter_time", "200u")], "au")
            .block("ALa", "lag", &[("time_constant", "500u")], "au")
            .block("ASo", "second-order", &[("frequency", "500"), ("damping", "0.5")], "au")
            .block("ALl", "lead-lag", &[], "au")
            .block(
                "ATf",
                "transfer-function",
                &[("numerator", "1 0"), ("denominator", "1u 1m 1")],
                "au",
            )
            .block(
                "AZp",
                "zeros-poles",
                &[("zeros", "-1k 0"), ("poles", "-2k 3k, -2k -3k")],
                "au",
            )
            .block("ADl", "transport-delay", &[("delay_time", "500u")], "au")
            .block("AMw", "mean-window", &[("window", "500u")], "au")
            .part("AHi", "logic-constant", &[("level", "High")], &[("q", "ahigh")])
            .part(
                "ASh",
                "sample-hold",
                &[("samples", "WhileHigh")],
                &[("u", "au"), ("clk", "ahigh"), ("y", "ashy")],
            )
            .read("ASh", "ASh.y")
            .part(
                "APi",
                "pid",
                &[("proportional", "2"), ("integral", "2k"), ("derivative", "1m")],
                &[("e", "au"), ("y", "apiy")],
            )
            .read("APi", "APi.y")
            .block("ARt", "rate-limiter", &[], "au")
            .block("AZh", "zero-order-hold", &[half], "au")
            .block("AUd", "unit-delay", &[half], "au")
            .block("AFw", "discrete-integrator", &[half], "au")
            .block("AHz", "discrete-transfer-function", &[half], "au")
            .block("AMa", "moving-average", &[half, ("samples", "4")], "au")
            .block("ADd", "discrete-derivative", &[half], "au")
            .part(
                "ADp",
                "discrete-pid",
                &[half, ("integral", "1k")],
                &[("e", "au"), ("y", "adpy")],
            )
            .read("ADp", "ADp.y")
    }

    /// The chains and loops of sampled blocks, in small signal.
    fn responding_chains(sheet: Blocks) -> Blocks {
        let half = ("period", "100u");
        sheet
            .block("AUa", "unit-delay", &[half], "au")
            .block("AUb", "unit-delay", &[half], "AUay")
            .part("AFe", "sum", &[], &[("u[0]", "au"), ("u[1]", "AFiy"), ("y", "AFey")])
            .part("AFg", "signal-gain", &[("gain", "5k")], &[("u", "AFey"), ("y", "AFgy")])
            .block("AFi", "discrete-integrator", &[half], "AFgy")
            .part("ABe", "sum", &[], &[("u[0]", "au"), ("u[1]", "ABiy"), ("y", "ABey")])
            .part("ABg", "signal-gain", &[("gain", "5k")], &[("u", "ABey"), ("y", "ABgy")])
            .block("ABi", "discrete-integrator", &[half, ("method", "Backward")], "ABgy")
            .block("APw", "power", &[("exponent", "1")], "au")
    }

    /// The response of each block at `frequency`.
    fn responses(frequency: f64) -> Vec<(&'static str, Phasor)> {
        let one = Phasor::new(1.0, 0.0);
        let real = |value: f64| Phasor::new(value, 0.0);
        let s = Phasor::new(0.0, 2.0 * PI * frequency);
        let delayed = |time: f64| {
            let turn = -2.0 * PI * frequency * time;
            Phasor::new(turn.cos(), turn.sin())
        };
        let poly = |factor: f64| one.plus(s.times(real(factor)));
        let w = 2.0 * PI * 500.0;
        let second = one.over(
            one.plus(s.times(real(1.0 / w)))
                .plus(s.times(s).times(real(1.0 / (w * w)))),
        );
        let z = delayed(100e-6);
        let minus = |a: Phasor, b: Phasor| a.plus(b.times(real(-1.0)));
        let root = |im: f64| one.plus(s.over(Phasor::new(2e3, -im)));
        vec![
            ("Gn", real(3.0)),
            ("Su", real(-2.0)),
            ("In", one.over(s)),
            ("Dr", s),
            ("Df", s.over(poly(200e-6))),
            ("La", one.over(poly(500e-6))),
            ("So", second),
            ("Ll", poly(1e-3).over(poly(100e-6))),
            (
                "Tf",
                s.over(one.plus(s.times(real(1e-3))).plus(s.times(s).times(real(1e-6)))),
            ),
            ("Zp", poly(1e-3).over(root(3e3).times(root(-3e3)))),
            ("Dl", delayed(500e-6)),
            // The mean over a window has its own response, and a sample and hold that follows passes its input.
            ("Mw", minus(one, delayed(500e-6)).over(s.times(real(500e-6)))),
            ("Sh", one),
            (
                "Pi",
                real(2.0)
                    .plus(real(2e3).over(s))
                    .plus(s.times(real(1e-3)).over(poly(0.01))),
            ),
            ("Rt", one),
            ("Zh", one),
            ("Ud", z),
            ("Ub", z.times(z)),
            ("Fi", z.times(real(0.5)).over(minus(one, z.times(real(0.5))))),
            ("Bi", real(0.5).over(minus(real(1.5), z))),
            ("Pw", one),
            ("Fw", z.times(real(100e-6)).over(minus(one, z))),
            ("Hz", z.over(minus(one, z.times(real(0.5))))),
            (
                "Ma",
                one.plus(z).plus(z.times(z)).plus(z.times(z).times(z)).times(real(0.25)),
            ),
            ("Dd", minus(one, z).times(real(1e4))),
            ("Dp", one.plus(real(0.1).over(minus(one, z)))),
        ]
    }
}

impl Forms {
    /// The messages of a run of `drawing` that must fail.
    fn refused(drawing: Drawing) -> String {
        let folder = tempfile::tempdir().expect("a folder");
        let application = Bench::application();
        let directory = Bench::project(application, folder.path(), "refused", &drawing.design);
        let start = Bench::call(application, "start_run", json!({ "directory": directory }));
        let answer = Bench::finish(application, &start);
        assert_ne!(answer["state"], "done", "{answer}");
        answer.to_string()
    }
}

/// A run ends by 9223 s: its times are counted in femtoseconds. At 9000 s a double steps by 1.8 ps.
#[test]
fn a_chain_of_sampled_blocks_is_on_time_after_a_thousand_samples_late_in_a_run() {
    let period = ("period", "9");
    let drawing = Blocks::new()
        .part("S1", "signal-ramp", &[("final_value", "")], &[("y", "rmp")])
        .part("S4", "signal-constant", &[], &[("y", "one")])
        .block("Ua", "unit-delay", &[period], "rmp")
        .block("Ub", "unit-delay", &[period], "Uay")
        .part(
            "Cn",
            "sum",
            &[("signs", "++")],
            &[("u[0]", "one"), ("u[1]", "Cdy"), ("y", "Cny")],
        )
        .read("Cn", "Cn.y")
        .part("Cd", "unit-delay", &[period], &[("u", "Cny"), ("y", "Cdy")])
        .drawing;
    let read = Read(Curves::of(drawing.design, "9009"));
    // A block that closed late would lose a count of the counter, and a sample of the chain.
    read.holds(
        &[8995.5, 9004.5],
        1e-6,
        &[
            ("Ub", &|t| (t / 9.0).floor() * 9.0 - 18.0),
            ("Cn", &|t| (t / 9.0).floor() + 1.0),
        ],
    );
}

#[test]
fn a_sum_and_a_product_of_a_voltage_and_a_signal_have_an_operating_point() {
    // A terminal on a node is metered, so its name takes the port's, brackets and all.
    let sheet = Blocks::new()
        .part("S4", "signal-constant", &[("value", "2")], &[("y", "two")])
        .part("V1", "voltage-dc", &[("dc", "5")], &[("p", "level"), ("n", "gnd")])
        .part("Su", "sum", &[], &[("u[0]", "level"), ("u[1]", "two"), ("y", "suy")])
        .read("Su", "Su.y")
        .part(
            "Pr",
            "product",
            &[],
            &[("u[0]", "two"), ("u[1]", "level"), ("y", "pry")],
        )
        .read("Pr", "Pr.y")
        .part("R1", "resistor", &[], &[("p", "suy"), ("n", "gnd")]);
    let rest = Bench::at_rest(sheet.drawing.design);
    let found = (rest["pSu"], rest["pPr"]);
    assert!(
        (found.0 - 3.0).abs() < 1e-9 && (found.1 - 10.0).abs() < 1e-9,
        "{found:?}"
    );
}

#[test]
fn what_a_drawing_or_a_run_of_signals_cannot_be_is_refused_by_name() {
    let sampled = Bench::catalog()
        .palette
        .parts
        .iter()
        .filter(|part| part.group == "Discrete");
    for part in sampled {
        let help = part.help.as_deref().unwrap_or_default();
        assert!(help.contains("jumps exactly at a sample"), "{}: {help}", part.id);
    }
    let faults = |blocks: Blocks| -> Vec<String> {
        let netlist = Netlist::of(&blocks.drawing.design, Bench::catalog());
        netlist.issues.into_iter().map(|issue| issue.message).collect()
    };
    let grounded = faults(Blocks::fed().part("Gn", "signal-gain", &[], &[("u", "two"), ("y", "gnd")]));
    let expected = "`Gn.y` is an output on the ground: it would be shorted";
    assert!(grounded.iter().any(|fault| fault == expected), "{grounded:?}");
    // Two outputs on a circuit node are two ideal sources.
    let doubled = faults(
        Blocks::fed()
            .part("Gn", "signal-gain", &[], &[("u", "two"), ("y", "node")])
            .part("Gm", "signal-gain", &[], &[("u", "two"), ("y", "node")])
            .part("R1", "resistor", &[], &[("p", "node"), ("n", "gnd")]),
    );
    let expected = "`Gm.y` and `Gn.y` drive one net: only one output may";
    assert!(doubled.iter().any(|fault| fault == expected), "{doubled:?}");
    let open = Netlist::of(
        &Blocks::new().part("Gn", "signal-gain", &[], &[]).drawing.design,
        Bench::catalog(),
    );
    let offered = open.issues.iter().find_map(|issue| issue.offer.as_ref());
    assert_eq!(offered.map(|offer| offer.part.as_str()), Some("signal-constant"));

    // A loop with no delay that has no answer: y = 1 + y.
    let singular = Forms::refused(
        Blocks::fed()
            .part(
                "Su",
                "sum",
                &[("signs", "++")],
                &[("u[0]", "two"), ("u[1]", "back"), ("y", "round")],
            )
            .part("Gn", "signal-gain", &[], &[("u", "round"), ("y", "back")])
            .drawing,
    );
    assert!(singular.contains("cannot be found"), "{singular}");
    let divided = Forms::refused(
        Blocks::fed()
            .part("Z", "signal-constant", &[("value", "0")], &[("y", "nil")])
            .part("Dv", "divide", &[], &[("u1", "two"), ("u2", "nil"), ("y", "dvy")])
            .drawing,
    );
    assert!(divided.contains("Dv: the divisor is 0"), "{divided}");
    // A slope that leads away from the final value, and no slope at all towards another one.
    for slope in ["-1", "0"] {
        let ramp = Blocks::new().part("Rw", "signal-ramp", &[("slope", slope)], &[("y", "far")]);
        let refused = Forms::refused(ramp.read("Rw", "Rw.y").drawing);
        assert!(
            refused.contains("Rw: Final value does not take this value"),
            "{slope}: {refused}"
        );
    }
}
