//! The largest step of a run in time when the person sets none: taken from the fastest thing the drawing says about
//! time, so that no edge, period or reflection is stepped over.

use std::f64::consts::TAU;
use std::time::Instant;

use serde_json::{Value, json};
use volterine_core::catalog::TimeRule;
use volterine_core::design::{Analysis, Design, Measures, Probe};
use volterine_core::time_step::TimeStep;

use crate::support::{Bench, Drawing};

/// Circuits whose parts bend and store nothing, and what they give.
struct Exact;

impl Exact {
    /// `source` into the gate of an NMOS with 10 kohm from 5 V to its drain.
    fn inverter(source: &str) -> Drawing {
        let drawing = Drawing::new()
            .part("V1", source, [0, 0])
            .part("V2", "voltage-dc", [20, 0])
            .part("R1", "resistor", [30, 0])
            .set("R1", "r", "10k")
            .part("M1", "nmos", [40, 0])
            .net("g", &["V1.p", "M1.g"])
            .net("vdd", &["V2.p", "R1.p"])
            .net("vo", &["R1.n", "M1.d"])
            .net("gnd", &["V1.n", "V2.n", "M1.s"]);
        Exact::sized(drawing)
    }

    /// The transistor of the closed form.
    fn sized(drawing: Drawing) -> Drawing {
        drawing
            .set("M1", "w", "10u")
            .set("M1", "l", "1u")
            .set("M1", "vto", "0.7")
            .set("M1", "kp", "110u")
    }

    /// `source` through 1 kohm into a diode.
    fn clipper(source: &str) -> Drawing {
        Drawing::new()
            .part("V1", source, [0, 0])
            .part("R1", "resistor", [10, 0])
            .part("D1", "diode", [20, 0])
            .net("a", &["V1.p", "R1.p"])
            .net("vo", &["R1.n", "D1.a"])
            .net("gnd", &["V1.n", "D1.k"])
    }

    /// `count` points to `stop` of a sine of 1 kHz about 2 V with noise on it, the same at every run.
    fn noisy(count: u32, stop: f64) -> Vec<(f64, f64)> {
        let mut state = 12_345_u32;
        (0..count)
            .map(|place| {
                state = state.wrapping_mul(1_103_515_245).wrapping_add(12_345);
                let noise = f64::from(state >> 16) / f64::from(u16::MAX) - 0.5;
                let time = stop * f64::from(place) / f64::from(count - 1);
                (time, 2.0 + 2.0 * (TAU * 1e3 * time).sin() + 0.2 * noise)
            })
            .collect()
    }

    /// The drain at a gate voltage: the square law of level 1.
    fn drain(gate: f64) -> f64 {
        let (beta, load, over) = (1.1e-3, 1e4, (gate - 0.7).max(0.0));
        let saturated = 5.0 - load * beta / 2.0 * over * over;
        if saturated >= over {
            return saturated;
        }
        let (square, linear) = (beta * load / 2.0, 1.0 + beta * load * over);
        (linear - (linear * linear - 20.0 * square).sqrt()) / (2.0 * square)
    }

    /// The node between 1 kohm and the diode, by halving.
    fn clipped(source: f64) -> f64 {
        let thermal = 1.380_648_52e-23 * 300.15 / 1.602_176_620_8e-19;
        let (mut low, mut high) = (source.min(0.0), source.max(0.0));
        for _ in 0..60 {
            let node = (low + high) / 2.0;
            let through = 1e-14 * ((node / thermal).exp() - 1.0) + 1e-12 * node;
            if (source - node) / 1e3 > through {
                low = node;
            } else {
                high = node;
            }
        }
        low
    }
}

/// A circuit that keeps nothing of its past.
struct Static {
    /// Its drawing.
    drawing: Drawing,
    /// Where it is probed.
    output: &'static str,
    /// The error its drawn line may have.
    allowed: f64,
    /// What it gives at a value of the source.
    of: fn(f64) -> f64,
}

/// A modulated source, and what it gives at a time.
struct Modulated<'case> {
    /// Its waveform.
    model: &'case str,
    /// What is set of it.
    params: &'case [(&'case str, &'case str)],
    /// Its closed form.
    exact: &'case dyn Fn(f64) -> f64,
}

/// A transient of a drawing with a probe.
struct Timed {
    /// The design that ran.
    design: Design,
}

impl Timed {
    /// The value of the drawn line at `at`.
    fn at(times: &[f64], values: &[f64], at: f64) -> f64 {
        let next = times.partition_point(|time| *time < at).clamp(1, times.len() - 1);
        let (from, to) = (times[next - 1], times[next]);
        let share = if to > from { (at - from) / (to - from) } else { 1.0 };
        values[next - 1] + (values[next] - values[next - 1]) * share
    }

    /// A transient to `stop` of `drawing`, with a voltage probe at `output`.
    fn of(drawing: Drawing, output: &str, stop: &str) -> Timed {
        let at = drawing.terminal(output).at;
        let mut design = drawing.design;
        design.probes.push(Probe {
            id: String::new(),
            name: "vout".to_string(),
            measures: Measures::Voltage,
            terminal: None,
            at: Some(at),
        });
        design.run.analysis = Analysis::Transient;
        design.run.transient.stop = stop.to_string();
        Timed { design }
    }

    /// Adds a voltage probe on the net `net`, beside the part at `at`.
    fn probe(&mut self, name: &str, at: [i32; 2], net: &str) {
        let label = self.design.labels.iter().find(|label| label.name == net);
        let at = label.map_or(at, |label| label.at);
        self.design.probes.push(Probe {
            id: String::new(),
            name: name.to_string(),
            measures: Measures::Voltage,
            terminal: None,
            at: Some(at),
        });
    }

    /// Gives the source an exponential edge of the time constant `tau`, which then stays.
    fn exponential(mut self, tau: &str) -> Timed {
        let waveform = self.design.components[0].waveform.as_mut().expect("a waveform");
        waveform.model = "exponential".to_string();
        let params = [("v1", "0"), ("v2", "1"), ("tau1", tau), ("td2", "1m"), ("tau2", tau)];
        waveform.params = params
            .iter()
            .map(|(name, value)| ((*name).to_string(), (*value).to_string()))
            .collect();
        self
    }

    /// Sets params of the waveform of the source.
    fn waveform(mut self, params: &[(&str, &str)]) -> Timed {
        let waveform = self.design.components[0].waveform.as_mut().expect("a waveform");
        for (name, value) in params {
            waveform.params.insert((*name).to_string(), (*value).to_string());
        }
        self
    }

    /// Makes the source a piecewise-linear one of `points`.
    fn points(mut self, points: &str) -> Timed {
        let waveform = self.design.components[0].waveform.as_mut().expect("a waveform");
        waveform.model = "piecewise_linear".to_string();
        waveform.params = [("points".to_string(), points.to_string())].into_iter().collect();
        self
    }

    /// Holds the drawn line against `exact` over the first and the last millisecond or two of the run to `stop`.
    fn follows(&self, stop: f64, allowed: f64, exact: &dyn Fn(f64) -> f64) {
        let (times, values) = self.run();
        for from in [0.0, stop - 2e-3] {
            for k in 0..4_000 {
                let at = from + f64::from(k) * 5e-7;
                let found = Timed::at(&times, &values, at);
                let expected = exact(at);
                assert!(
                    (found - expected).abs() < allowed,
                    "to {stop} at {at}: {found} is not {expected}"
                );
            }
        }
    }

    /// Runs it, and answers the times and the values of the probe.
    fn run(&self) -> (Vec<f64>, Vec<f64>) {
        self.run_of("vout")
    }

    /// Runs it, and answers the times and the values of the probe `name`.
    fn run_of(&self, name: &str) -> (Vec<f64>, Vec<f64>) {
        let application = Bench::application();
        let parent = tempfile::tempdir().expect("a folder");
        let directory = Bench::project(application, parent.path(), "timed", &self.design);
        let start = Bench::call(application, "start_run", json!({ "directory": directory }));
        let answer = Bench::finish(application, &start);
        assert_eq!(answer["state"], "done", "{answer}");
        let summary = Bench::summary(application, &directory, "transient");
        let signals = summary["signals"].as_array().expect("signals");
        let found = signals.iter().find(|signal| signal["name"] == name);
        let column = found.expect("the probe")["column"].as_u64().expect("a column");
        let mut read = Bench::columns(application, &directory, &summary, &[column]).into_iter();
        (read.next().expect("the scale"), read.next().expect("the probe"))
    }

    /// What the run dialog says of the step.
    fn said(&self) -> Value {
        let application = Bench::application();
        let answer = Bench::call(application, "analysis_forms", json!({ "design": self.design }));
        answer["step"].clone()
    }

    /// The step a run to `span` seconds gets.
    fn step(&self, span: f64) -> TimeStep {
        TimeStep::of(&self.design, Bench::application().catalog().expect("a catalog"), span)
    }

    /// How often `values` go from below `level` to above it.
    fn rises(values: &[f64], level: f64) -> usize {
        values
            .windows(2)
            .filter(|pair| pair[0] < level && pair[1] > level)
            .count()
    }

    /// A source of `part`, a diode, and a load with a capacitor.
    fn rectifier() -> Drawing {
        Drawing::new()
            .part("V1", "voltage-sine", [0, 0])
            .part("D1", "diode", [10, 0])
            .part("R1", "resistor", [20, 0])
            .part("C1", "capacitor", [30, 0])
            .set("C1", "c", "10u")
            .net("a", &["V1.p", "D1.a"])
            .net("vo", &["D1.k", "R1.p", "C1.p"])
            .net("gnd", &["V1.n", "R1.n", "C1.n"])
    }

    /// A source of the part `source` over a resistor and a capacitor.
    fn loaded(source: &str) -> Drawing {
        Drawing::new()
            .part("V1", source, [0, 0])
            .part("R1", "resistor", [10, 0])
            .part("C1", "capacitor", [20, 0])
            .net("a", &["V1.p", "R1.p"])
            .net("vo", &["R1.n", "C1.p"])
            .net("gnd", &["V1.n", "C1.n"])
    }
}

#[test]
fn a_rectifier_is_right_with_the_field_empty() {
    let timed = Timed::of(Timed::rectifier(), "R1.p", "100m").waveform(&[("va", "5")]);
    assert_eq!(timed.said()["shown"], "20 µs, from V1");
    let (times, values) = timed.run();
    let least = times
        .iter()
        .zip(&values)
        .filter(|(time, _)| **time >= 99e-3)
        .fold(f64::INFINITY, |least, (_, value)| least.min(*value));
    assert!((least - 3.91).abs() < 0.01, "the least is {least}");
}

#[test]
fn every_edge_of_a_fast_sine_reaches_a_logic_input() {
    let drawing = Drawing::new()
        .part("V1", "voltage-sine", [0, 0])
        .part("U1", "logic-input", [10, 0])
        .part("R1", "resistor", [20, 0])
        .net("a", &["V1.p", "U1.a"])
        .net("q", &["U1.d"])
        .net("gnd", &["V1.n"])
        .net("a", &["R1.p"])
        .net("gnd", &["R1.n"]);
    let timed = Timed::of(drawing, "U1.d", "5m").waveform(&[("vo", "2.5"), ("va", "2.5"), ("freq", "20k")]);
    let (_, values) = timed.run();
    assert_eq!(Timed::rises(&values, 0.5), 100);
}

#[test]
fn a_very_short_pulse_is_not_stepped_over() {
    let timed = Timed::of(Timed::loaded("voltage-pulse"), "V1.p", "5m").waveform(&[("pw", "1u"), ("td", "0.5m")]);
    let (_, values) = timed.run();
    assert_eq!(Timed::rises(&values, 0.5), 5);
}

#[test]
fn a_narrow_pulse_in_a_long_run_costs_no_points_of_its_own() {
    // The simulator lands on the corners of the source: its width bounds no step.
    let timed = Timed::of(Timed::loaded("voltage-pulse"), "V1.p", "8m").waveform(&[("v2", "1"), ("pw", "100n")]);
    assert_eq!(timed.step(8e-3).step, None);
    assert_eq!(timed.step(8e-3).hint, "", "a source paces the run");
    let (times, values) = timed.run();
    assert!(times.len() < 20_000, "{} points", times.len());
    assert_eq!(Timed::rises(&values, 0.5), 8);
    let high = times
        .iter()
        .zip(&values)
        .find(|(time, _)| (**time - 1.05e-3).abs() < 40e-9);
    assert!(high.is_none_or(|(_, value)| (value - 1.0).abs() < 1e-9), "{high:?}");
}

#[test]
fn the_reflections_of_a_line_are_where_they_belong_with_the_field_empty() {
    let drawing = Drawing::new()
        .part("V1", "voltage-pulse", [0, 0])
        .part("R1", "resistor", [10, 0])
        .set("R1", "r", "10")
        .part("T1", "line-lossless", [20, 0])
        .set("T1", "z0", "50")
        .set("T1", "td", "5n")
        .part("R2", "resistor", [30, 0])
        .set("R2", "r", "1k")
        .net("feed", &["V1.p", "R1.p"])
        .net("near", &["R1.n", "T1.p1"])
        .net("far", &["T1.p2", "R2.p"])
        .net("gnd", &["V1.n", "T1.n1", "T1.n2", "R2.n"]);
    let timed = Timed::of(drawing, "R2.p", "900n").waveform(&[
        ("v2", "1"),
        ("tr", "0.1n"),
        ("tf", "0.1n"),
        ("pw", "0.9u"),
        ("per", "1u"),
    ]);
    let (times, values) = timed.run();
    // The sum of the reflections between the plateaus: 1.21 V, 0.86 V, ...
    let (load, source) = (950.0 / 1050.0, -40.0 / 60.0);
    for arrival in 0..8 {
        let at = f64::from(2 * arrival + 2) * 5e-9;
        let expected: f64 = (0..=arrival)
            .map(|k| (50.0 / 60.0) * (1.0 + load) * f64::powi(load * source, k))
            .sum();
        let value = Timed::at(&times, &values, at);
        assert!((value - expected).abs() < 1e-3, "at {at}: {value} is not {expected}");
    }
    let first = times
        .iter()
        .zip(&values)
        .find(|(_, value)| **value > 0.8)
        .expect("the wave arrives");
    // Nothing lands on a delayed edge: it is drawn within a step, a tenth of the delay, and its own length.
    assert!((first.0 - 5.05e-9).abs() < 0.6e-9, "half way at {}", first.0);
}

#[test]
fn a_damped_sine_is_followed_to_its_death() {
    let drawing = Drawing::new()
        .part("V1", "voltage-sine", [0, 0])
        .part("R1", "resistor", [10, 0])
        .net("a", &["V1.p", "R1.p"])
        .net("gnd", &["V1.n", "R1.n"]);
    let timed = Timed::of(drawing, "R1.p", "200u").waveform(&[("freq", "100"), ("phase", "90"), ("theta", "1M")]);
    let (times, values) = timed.run();
    let area: f64 = times
        .windows(2)
        .zip(values.windows(2))
        .map(|(t, v)| (t[1] - t[0]) * (v[0] + v[1]) / 2.0)
        .sum();
    assert!((area - 1e-6).abs() < 1e-8, "{area}");
}

#[test]
fn a_modulated_sine_is_drawn_through_its_fastest_swing() {
    let drawing = |part: &str| {
        Drawing::new()
            .part("V1", part, [0, 0])
            .part("R1", "resistor", [10, 0])
            .net("a", &["V1.p", "R1.p"])
            .net("gnd", &["V1.n", "R1.n"])
    };
    // FM: the library's index is the lesser of `mdi` and `fc / fm`, so the swing is from 0 to 200 kHz. AM: `fm` is
    // the higher of its two.
    let fm = |t: f64| (TAU * 100e3 * t + 2.0 * (TAU * 50e3 * t).sin()).sin();
    let am = |t: f64| (1.0 + 0.5 * (TAU * 100e3 * t).sin()) * (TAU * 1e3 * t).sin();
    let cases = [
        Modulated {
            model: "frequency_modulated",
            params: &[("vo", "0"), ("va", "1"), ("fc", "100k"), ("mdi", "2"), ("fm", "50k")],
            exact: &fm,
        },
        Modulated {
            model: "amplitude_modulated",
            params: &[("vo", "0"), ("vmo", "1"), ("vma", "0.5"), ("fc", "1k"), ("fm", "100k")],
            exact: &am,
        },
    ];
    for Modulated { model, params, exact } in cases {
        let mut timed = Timed::of(drawing("voltage-sine"), "R1.p", "100u");
        let waveform = timed.design.components[0].waveform.as_mut().expect("a waveform");
        waveform.model = model.to_string();
        waveform.params = params
            .iter()
            .map(|(name, value)| ((*name).to_string(), (*value).to_string()))
            .collect();
        let (times, values) = timed.run();
        let worst = (0..10_000)
            .map(|k| f64::from(k) * 1e-8)
            .map(|at| (Timed::at(&times, &values, at) - exact(at)).abs())
            .fold(0.0, f64::max);
        assert!(worst < 4e-3, "{model}: the drawn line is {worst} from the source");
    }
}

#[test]
fn every_time_of_a_waveform_or_part_is_known_to_the_rule() {
    let catalog = Bench::catalog();
    let waveforms = &catalog.palette.waveforms;
    let timed = |unit: &str| ["s", "Hz", "1/s"].contains(&unit);
    for model in &waveforms.models {
        let module = catalog.module(model).expect("a waveform of the library");
        let rules = waveforms
            .times
            .get(model)
            .into_iter()
            .flatten()
            .flat_map(TimeRule::params);
        let known: Vec<&str> = rules
            .chain(waveforms.followed.get(model).into_iter().flatten().map(String::as_str))
            .collect();
        for param in module.params.iter().filter(|param| timed(&param.unit)) {
            assert!(known.contains(&param.name.as_str()), "{model}: `{}`", param.name);
        }
    }
    for part in &catalog.palette.parts {
        let rules = part.times.iter().flat_map(TimeRule::params);
        let known: Vec<&str> = rules.chain(part.followed.iter().map(String::as_str)).collect();
        for model in &part.models {
            let params = catalog.module(model).into_iter().flat_map(|module| &module.params);
            for param in params.filter(|param| timed(&param.unit) && part.common.contains(&param.name)) {
                assert!(known.contains(&param.name.as_str()), "{}: `{}`", part.id, param.name);
            }
        }
    }
}

#[test]
fn a_slow_ramp_is_drawn_through_the_bend_of_a_part_that_stores_nothing() {
    // A triangle into a gate: the drain falls where the ramp crosses the knee of the transistor.
    for stop in [5e-3, 100e-3] {
        let timed = Timed::of(Exact::inverter("voltage-pulse"), "M1.d", &format!("{stop}")).waveform(&[
            ("v2", "5"),
            ("tr", "0.5m"),
            ("tf", "0.5m"),
            ("pw", "0"),
            ("per", "1m"),
        ]);
        let gate = |t: f64| 5.0 * (1.0 - ((t % 1e-3) / 0.5e-3 - 1.0).abs());
        timed.follows(stop, 0.05, &|t| Exact::drain(gate(t)));
        let timed = Timed::of(Exact::clipper("voltage-pulse"), "D1.a", &format!("{stop}")).waveform(&[
            ("v2", "5"),
            ("tr", "0.5m"),
            ("tf", "0.5m"),
            ("pw", "0"),
            ("per", "1m"),
        ]);
        timed.follows(stop, 0.007, &|t| Exact::clipped(gate(t)));
    }
}

#[test]
fn the_segments_of_points_are_drawn_through_a_bend() {
    let timed = Timed::of(Exact::clipper("voltage-pulse"), "D1.a", "200m");
    let timed = timed.points("0 -5, 1m 5, 2m -5");
    let source = |t: f64| {
        if t < 1e-3 {
            -5.0 + 10e3 * t
        } else {
            (5.0 - 10e3 * (t - 1e-3)).max(-5.0)
        }
    };
    // The diode blocks below nothing, where the node follows the source.
    timed.follows(200e-3, 0.05, &|t| Exact::clipped(source(t)));
}

#[test]
fn a_waveform_of_a_thousand_points_is_drawn_through_a_bend_without_a_cost_for_each() {
    // A sine of 1 kHz with noise on it, as a measured waveform is pasted. Neither circuit keeps anything, so what it
    // gives at a time is what it gives at the source's value there.
    let points = Exact::noisy(1000, 4e-3);
    let written: Vec<String> = points
        .iter()
        .map(|(time, value)| format!("{time:e} {value:.6}"))
        .collect();
    let written = written.join(", ");
    let cases = [
        Static {
            drawing: Exact::inverter("voltage-pulse"),
            output: "M1.d",
            allowed: 0.05,
            of: Exact::drain,
        },
        Static {
            drawing: Exact::clipper("voltage-pulse"),
            output: "D1.a",
            allowed: 0.007,
            of: Exact::clipped,
        },
    ];
    for Static {
        drawing,
        output,
        allowed,
        of,
    } in cases
    {
        let timed = Timed::of(drawing, output, "4m").points(&written);
        let started = Instant::now();
        let (times, values) = timed.run();
        eprintln!("1000 points: {} rows, {:?}", times.len(), started.elapsed());
        assert!(times.len() < 20_000, "{} rows", times.len());
        for k in 0..8_000 {
            let at = f64::from(k) * 5e-7;
            let source = Timed::at(
                &points.iter().map(|point| point.0).collect::<Vec<_>>(),
                &points.iter().map(|point| point.1).collect::<Vec<_>>(),
                at,
            );
            let found = Timed::at(&times, &values, at);
            assert!(
                (found - of(source)).abs() < allowed,
                "at {at}: {found} is not {}",
                of(source)
            );
        }
    }
}

#[test]
fn the_slow_edge_of_a_logic_output_is_drawn_through_a_bend() {
    let drawing = Drawing::new()
        .part("U1", "clock", [0, 0])
        .set("U1", "frequency", "1k")
        .part("U2", "logic-output", [10, 0])
        .set("U2", "edge_time", "0.4m")
        .part("V1", "voltage-dc", [20, 0])
        .part("R1", "resistor", [30, 0])
        .set("R1", "r", "10k")
        .part("M1", "nmos", [40, 0])
        .net("q", &["U1.q", "U2.d"])
        .net("g", &["U2.y", "M1.g"])
        .net("vdd", &["V1.p", "R1.p"])
        .net("vo", &["R1.n", "M1.d"])
        .net("gnd", &["V1.n", "M1.s"]);
    let drawing = Exact::sized(drawing);
    let mut timed = Timed::of(drawing, "M1.d", "20m");
    timed.probe("vg", [40, 0], "g");
    let (times, drain) = timed.run_of("vout");
    let (_, gate) = timed.run_of("vg");
    assert!(gate.iter().fold(0.0_f64, |most, value| most.max(*value)) > 4.99);
    for k in 0..40_000 {
        let at = f64::from(k) * 5e-7;
        let exact = Exact::drain(Timed::at(&times, &gate, at));
        let found = Timed::at(&times, &drain, at);
        assert!((found - exact).abs() < 0.05, "at {at}: {found} is not {exact}");
    }
}

#[test]
fn a_circuit_with_no_waveform_keeps_the_simulators_own_step() {
    let timed = Timed::of(Timed::loaded("voltage-dc"), "R1.n", "10m");
    let found = timed.step(10e-3);
    assert_eq!(found.step, None);
    assert_eq!(found.shown, "100 µs, a hundredth of the run");
    assert!(found.hint.contains("oscillator"), "{}", found.hint);
    // A sine slower than the run changes nothing either.
    let slow = Timed::of(Timed::loaded("voltage-sine"), "R1.n", "10m").waveform(&[("freq", "10")]);
    assert_eq!(slow.step(10e-3).step, None);
}

#[test]
fn a_step_that_asks_for_too_many_points_is_left_to_the_person() {
    let timed = Timed::of(Timed::loaded("voltage-sine"), "R1.n", "10").exponential("10n");
    let problem = timed.step(10.0).problem.expect("a problem");
    assert!(
        problem.contains("V1") && problem.contains("million points") && problem.contains("give V1 a longer one"),
        "{problem}"
    );
    let application = Bench::application();
    let parent = tempfile::tempdir().expect("a folder");
    let directory = Bench::project(application, parent.path(), "timed", &timed.design);
    let start = Bench::call(application, "start_run", json!({ "directory": directory }));
    let refused = Bench::finish(application, &start);
    assert_eq!(refused["state"], "failed", "{refused}");
    assert!(refused.to_string().contains("million points"), "{refused}");
    // A step of the person's own is taken as it is.
    let mut chosen = timed.design.clone();
    chosen.run.transient.max_step = "100m".to_string();
    Timed { design: chosen }.run();
}

#[test]
fn a_largest_step_that_is_not_shorter_than_the_run_is_refused_in_words() {
    let said = TimeStep::too_long("20", "1").expect("refused");
    assert_eq!(said, "The largest step, 20 s, is not shorter than the run, 1 s");
    assert!(TimeStep::too_long("1", "1").is_some());
    assert_eq!(TimeStep::too_long("10", "1000"), None);
    assert_eq!(TimeStep::too_long("", "1"), None);
}
