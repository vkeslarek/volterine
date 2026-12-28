//! The parts Volterine carries as MSL: what is written into a project, the transformers against the equations of
//! coupled windings, the numbered port as a source behind its impedance, and faults inside them.

use std::f64::consts::PI;
use std::path::Path;

use serde_json::{Value, json};
use volterine_core::application::Application;
use volterine_core::design::{Analysis, Design, Waveform};
use volterine_core::piperine::Piperine;

use crate::support::{Bench, Drawing};

/// The resistance of each winding when the part is placed, in ohms.
const WINDING: f64 = 0.01;
/// The primary inductance when the part is placed, in henries.
const PRIMARY: f64 = 0.01;
/// The share by which a result may differ from the equations.
const CLOSE: f64 = 1e-6;

/// A complex number.
#[derive(Debug, Clone, Copy)]
struct Phasor {
    /// The real part.
    real: f64,
    /// The imaginary part.
    imaginary: f64,
}

impl Phasor {
    /// A number of the two parts.
    fn new(real: f64, imaginary: f64) -> Phasor {
        Phasor { real, imaginary }
    }

    /// The sum.
    fn plus(self, other: Phasor) -> Phasor {
        Phasor::new(self.real + other.real, self.imaginary + other.imaginary)
    }

    /// The product.
    fn times(self, other: Phasor) -> Phasor {
        Phasor::new(
            self.real * other.real - self.imaginary * other.imaginary,
            self.real * other.imaginary + self.imaginary * other.real,
        )
    }

    /// The quotient.
    fn over(self, other: Phasor) -> Phasor {
        let square = other.real * other.real + other.imaginary * other.imaginary;
        let turned = self.times(Phasor::new(other.real, -other.imaginary));
        Phasor::new(turned.real / square, turned.imaginary / square)
    }

    /// The magnitude.
    fn magnitude(self) -> f64 {
        self.real.hypot(self.imaginary)
    }
}

/// Two coupled windings driven by 1 V at the primary.
struct Windings {
    /// Inductance of the primary.
    primary: f64,
    /// Inductance of the secondary.
    secondary: f64,
    /// Mutual inductance.
    mutual: f64,
    /// Resistance of the secondary winding.
    resistance: f64,
    /// The load on the secondary.
    load: f64,
}

impl Windings {
    /// The windings of a placed transformer of `ratio` and `coupling` into `load`.
    fn of(ratio: f64, coupling: f64, load: f64) -> Windings {
        let secondary = PRIMARY / (ratio * ratio);
        Windings {
            primary: PRIMARY,
            secondary,
            mutual: coupling * (PRIMARY * secondary).sqrt(),
            resistance: WINDING,
            load,
        }
    }

    /// The voltage over the load at `frequency`: with `jwM I1 + Z2 I2 = 0` and `(r1 + jwL1) I1 + jwM I2 = 1`.
    fn out(&self, frequency: f64) -> Phasor {
        let omega = 2.0 * PI * frequency;
        let mutual = Phasor::new(0.0, omega * self.mutual);
        let second = Phasor::new(self.resistance + self.load, omega * self.secondary);
        let reflected = Phasor::new(omega * omega * self.mutual * self.mutual, 0.0).over(second);
        let first = Phasor::new(WINDING, omega * self.primary).plus(reflected);
        mutual.times(Phasor::new(self.load, 0.0)).over(second).over(first)
    }
}

/// A project of one test, run.
struct Ran {
    /// The application.
    application: Application,
    /// Holds the folder.
    parent: tempfile::TempDir,
    /// The project.
    directory: String,
}

impl Ran {
    /// A project that holds `design`.
    fn of(design: &Design) -> Ran {
        let application = Bench::application();
        let parent = tempfile::tempdir().expect("a folder");
        let directory = Bench::project(&application, parent.path(), "bench", design);
        Ran {
            application,
            parent,
            directory,
        }
    }

    /// Saves `design` over the project.
    fn save(&self, design: &Design) {
        let arguments = json!({ "directory": self.directory, "design": design });
        Bench::call(&self.application, "save_project", arguments);
    }

    /// The names of the files of `src/`, sorted.
    fn sources(&self) -> Vec<String> {
        let folder = Path::new(&self.directory).join("src");
        let mut names: Vec<String> = std::fs::read_dir(folder)
            .expect("a folder")
            .map(|entry| entry.expect("an entry").file_name().to_string_lossy().into_owned())
            .collect();
        names.sort();
        names
    }

    /// The result of a run that ends well.
    fn result(&self) -> Value {
        Bench::result(&self.application, &self.directory)
    }

    /// The last answer of a run that may fail.
    fn answer(&self) -> Value {
        let start = Bench::call(&self.application, "start_run", json!({ "directory": self.directory }));
        Bench::finish(&self.application, &start)
    }

    /// The numbers of a list.
    fn numbers(list: &Value) -> Vec<f64> {
        let values = list.as_array().expect("a list").iter();
        values.map(|value| value.as_f64().expect("a number")).collect()
    }

    /// The scale of a result.
    fn scale(result: &Value) -> Vec<f64> {
        Ran::numbers(&result["scale"]["values"])
    }

    /// The trace `name` of a result.
    fn trace<'result>(result: &'result Value, name: &str) -> &'result Value {
        let traces = result["traces"].as_array().expect("traces");
        let found = traces.iter().find(|trace| trace["name"] == name);
        found.unwrap_or_else(|| panic!("no trace {name} in {result}"))
    }

    /// The phasors of an AC trace, from its decibels and degrees.
    fn phasors(result: &Value, name: &str) -> Vec<Phasor> {
        let trace = Ran::trace(result, name);
        let magnitudes = Ran::numbers(&trace["values"]);
        let degrees = Ran::numbers(&trace["degrees"]);
        let parts = magnitudes.iter().zip(degrees);
        parts
            .map(|(decibels, degrees)| {
                let magnitude = 10f64.powf(decibels / 20.0);
                let angle = degrees.to_radians();
                Phasor::new(magnitude * angle.cos(), magnitude * angle.sin())
            })
            .collect()
    }

    /// Holds the trace `name` to `expected` at every frequency.
    fn follows(result: &Value, name: &str, expected: impl Fn(f64) -> Phasor) {
        let frequencies = Ran::scale(result);
        assert!(frequencies.len() >= 3, "{frequencies:?}");
        for (frequency, got) in frequencies.iter().zip(Ran::phasors(result, name)) {
            let wanted = expected(*frequency);
            let off = got.plus(Phasor::new(-wanted.real, -wanted.imaginary)).magnitude();
            assert!(
                off <= CLOSE * wanted.magnitude(),
                "{name} at {frequency} Hz: {got:?}, expected {wanted:?}"
            );
        }
    }
}

/// The drawings of these tests.
struct Circuit;

impl Circuit {
    /// Sets the run to an AC sweep from 100 Hz to 10 kHz.
    fn sweep(mut drawing: Drawing) -> Design {
        drawing.design.run.analysis = Analysis::Ac;
        drawing.design.run.ac.from = "100".to_string();
        drawing.design.run.ac.to = "10k".to_string();
        drawing.design.run.ac.per_decade = "1".to_string();
        drawing.design
    }

    /// An AC source of 1 V on the primary of `T1`, a load of 100 Ω on its secondary, probed as `load`; `reversed` takes
    /// the secondary's ends the other way round.
    fn loaded(ratio: &str, coupling: &str, reversed: bool) -> Drawing {
        let (top, bottom) = if reversed {
            ("T1.n2", "T1.p2")
        } else {
            ("T1.p2", "T1.n2")
        };
        Drawing::new()
            .part("V1", "voltage-ac", [0, 0])
            .part("T1", "transformer", [10, 0])
            .set("T1", "turns_ratio", ratio)
            .set("T1", "coupling", coupling)
            .part("R1", "resistor", [20, 0])
            .set("R1", "r", "100")
            .net("drive", &["V1.p", "T1.p1"])
            .net("s", &[top, "R1.p"])
            .net("gnd", &["V1.n", "T1.n1", bottom, "R1.n"])
            .voltage("load", "R1.p")
    }
}

#[test]
fn a_used_module_is_written_beside_the_source() {
    let ran = Ran::of(&Circuit::loaded("10", "0.999", false).design);
    assert_eq!(ran.sources(), ["lib.msl", "transformer.msl"]);
    let source = std::fs::read_to_string(Path::new(&ran.directory).join("src/lib.msl")).expect("the source");
    assert!(source.contains("\nmod transformer;\n"), "{source}");
    assert!(source.contains("use crate::transformer::Transformer;"), "{source}");
    assert!(
        source.contains("let T1 = Transformer(drive, gnd, s, gnd) {"),
        "{source}"
    );
    assert_eq!(Piperine::check(Path::new(&ran.directory)).err(), None);
}

#[test]
fn only_used_modules_are_written_and_a_persons_file_is_kept() {
    let plain = Drawing::new()
        .part("V1", "voltage-dc", [0, 0])
        .part("R1", "resistor", [10, 0])
        .net("a", &["V1.p", "R1.p"])
        .net("gnd", &["V1.n", "R1.n"]);
    let ran = Ran::of(&plain.design);
    assert_eq!(ran.sources(), ["lib.msl"]);
    let text = std::fs::read_to_string(Path::new(&ran.directory).join("src/lib.msl")).expect("the source");
    assert!(!text.contains("mod "), "{text}");

    ran.save(&Circuit::loaded("10", "0.999", false).design);
    assert_eq!(ran.sources(), ["lib.msl", "transformer.msl"]);
    let own = Path::new(&ran.directory).join("src/port.msl");
    std::fs::write(&own, "// Mine.\n").expect("written");
    ran.save(&plain.design);
    assert_eq!(ran.sources(), ["lib.msl", "port.msl"]);
    assert_eq!(std::fs::read_to_string(own).expect("kept"), "// Mine.\n");
    drop(ran.parent);
}

#[test]
fn a_transformer_gives_the_voltage_of_two_coupled_windings() {
    for ratio in [0.5, 2.0, 10.0] {
        let design = Circuit::sweep(Circuit::loaded(&ratio.to_string(), "0.999", false));
        let result = Ran::of(&design).result();
        let windings = Windings::of(ratio, 0.999, 100.0);
        Ran::follows(&result, "load", |frequency| windings.out(frequency));
        // Near the ideal transformer in the middle of the band.
        let middle = Ran::phasors(&result, "load")[1].magnitude();
        assert!((middle - 1.0 / ratio).abs() < 0.05 / ratio, "{ratio}: {middle}");
    }
}

#[test]
fn reversing_the_secondary_reverses_the_phase() {
    let result = Ran::of(&Circuit::sweep(Circuit::loaded("2", "0.999", true))).result();
    let windings = Windings::of(2.0, 0.999, 100.0);
    Ran::follows(&result, "load", |frequency| {
        windings.out(frequency).times(Phasor::new(-1.0, 0.0))
    });
}

#[test]
fn a_loose_coupling_gives_less() {
    let result = Ran::of(&Circuit::sweep(Circuit::loaded("2", "0.5", false))).result();
    let windings = Windings::of(2.0, 0.5, 100.0);
    Ran::follows(&result, "load", |frequency| windings.out(frequency));
    let middle = Ran::phasors(&result, "load")[1].magnitude();
    assert!(middle < 0.3, "{middle}");
}

#[test]
fn a_transformer_passes_a_sine_in_a_transient() {
    let mut drawing = Circuit::loaded("2", "0.999", false);
    drawing.design.components[0].waveform = Some(Waveform {
        model: "sine".to_string(),
        params: [("vo", "0"), ("va", "10"), ("freq", "10k")]
            .map(|(name, value)| (name.to_string(), value.to_string()))
            .into_iter()
            .collect(),
    });
    drawing.design.run.analysis = Analysis::Transient;
    drawing.design.run.transient.stop = "1m".to_string();
    let result = Ran::of(&drawing.design).result();
    let time = Ran::scale(&result);
    let values = Ran::numbers(&Ran::trace(&result, "load")["values"]);
    let steady = time.iter().zip(&values).filter(|(time, _)| **time > 0.8e-3);
    let peak = steady.map(|(_, value)| value.abs()).fold(0.0, f64::max);
    let wanted = 10.0 * Windings::of(2.0, 0.999, 100.0).out(10e3).magnitude();
    assert!((peak - wanted).abs() < 0.02 * wanted, "{peak}, expected {wanted}");
}

#[test]
fn a_floating_secondary_gives_no_silent_value() {
    let drawing = Drawing::new()
        .part("V1", "voltage-ac", [0, 0])
        .part("T1", "transformer", [10, 0])
        .part("R1", "resistor", [20, 0])
        .net("drive", &["V1.p", "T1.p1"])
        .net("gnd", &["V1.n", "T1.n1"])
        .net("top", &["T1.p2", "R1.p"])
        .net("bottom", &["T1.n2", "R1.n"]);
    let answer = Ran::of(&drawing.design).answer();
    assert_eq!(answer["state"], "failed", "{answer}");
    let element = answer["issues"][0]["element"].as_str().expect("an element");
    assert!(["T1", "R1"].contains(&element), "{answer}");
    let parts = answer["issues"][0]["parts"].as_array().expect("parts");
    assert!(parts.contains(&json!("T1")), "{answer}");
}

#[test]
fn a_centre_tap_halves_the_secondary() {
    let ratio = 2.0;
    let coupling = 0.999;
    // Two halves in series are one winding of `L1 / ratio²`, less by the flux they do not share.
    let secondary = PRIMARY / (ratio * ratio);
    let whole = |load: f64| Windings {
        primary: PRIMARY,
        secondary: secondary * (1.0 + coupling) / 2.0,
        mutual: coupling * PRIMARY / ratio,
        resistance: WINDING,
        load,
    };
    let tapped = Drawing::new()
        .part("V1", "voltage-ac", [0, 0])
        .part("T1", "transformer-tapped", [10, 0])
        .set("T1", "turns_ratio", "2")
        .part("R1", "resistor", [20, 0])
        .set("R1", "r", "100")
        .part("R2", "resistor", [20, 10])
        .set("R2", "r", "100")
        .net("drive", &["V1.p", "T1.p1"])
        .net("up", &["T1.p2", "R1.p"])
        .net("down", &["T1.n2", "R2.p"])
        .net("gnd", &["V1.n", "T1.n1", "T1.tap", "R1.n", "R2.n"])
        .voltage("upper", "R1.p")
        .voltage("lower", "R2.p");
    let result = Ran::of(&Circuit::sweep(tapped)).result();
    let both = whole(200.0);
    let shared = &both;
    let half = |sign: f64| move |frequency: f64| shared.out(frequency).times(Phasor::new(sign / 2.0, 0.0));
    Ran::follows(&result, "upper", half(1.0));
    Ran::follows(&result, "lower", half(-1.0));

    let open = Drawing::new()
        .part("V1", "voltage-ac", [0, 0])
        .part("T1", "transformer-tapped", [10, 0])
        .set("T1", "turns_ratio", "2")
        .part("R1", "resistor", [20, 0])
        .set("R1", "r", "100")
        .net("drive", &["V1.p", "T1.p1"])
        .net("up", &["T1.p2", "R1.p"])
        .net("gnd", &["V1.n", "T1.n1", "T1.n2", "R1.n"])
        .voltage("load", "R1.p");
    let result = Ran::of(&Circuit::sweep(open)).result();
    let windings = whole(100.0);
    Ran::follows(&result, "load", |frequency| windings.out(frequency));
}

#[test]
fn a_port_is_a_source_behind_its_impedance() {
    // Operating point: 10 V behind 50 Ω into a port that only loads.
    let ports = Drawing::new()
        .part("P1", "port", [0, 0])
        .set("P1", "dc", "10")
        .part("P2", "port", [20, 0])
        .set("P2", "number", "2")
        .net("a", &["P1.p", "P2.p"])
        .ground([40, 40])
        .wire([40, 40, 41, 40])
        .voltage("load", "P2.p");
    let result = Ran::of(&ports.design).result();
    let readings = result["readings"].as_array().expect("readings");
    let out = readings.iter().find(|reading| reading["name"] == "load");
    let volts = out.and_then(|reading| reading["value"].as_f64()).expect("a number");
    assert!((volts - 5.0).abs() < 1e-9, "{volts}");

    // AC: 50 Ω in series between the ports, 1 nF at the second.
    let loaded = Drawing::new()
        .part("P1", "port", [0, 0])
        .set("P1", "acmag", "2")
        .part("R1", "resistor", [10, 0])
        .set("R1", "r", "50")
        .part("P2", "port", [20, 0])
        .set("P2", "number", "2")
        .part("C1", "capacitor", [30, 0])
        .set("C1", "c", "1n")
        .net("a", &["P1.p", "R1.p"])
        .net("b", &["R1.n", "P2.p", "C1.p"])
        .net("gnd", &["C1.n"])
        .voltage("load", "P2.p");
    let mut design = Circuit::sweep(loaded);
    design.run.ac.from = "1k".to_string();
    design.run.ac.to = "10M".to_string();
    let result = Ran::of(&design).result();
    Ran::follows(&result, "load", |frequency| {
        let capacitor = Phasor::new(1.0, 2.0 * PI * frequency * 50.0 * 1e-9);
        let load = Phasor::new(50.0, 0.0).over(capacitor);
        let series = load.plus(Phasor::new(100.0, 0.0));
        Phasor::new(2.0, 0.0).times(load).over(series)
    });

    // Transient: a sine of 2 V into a matched load gives 1 V.
    let mut sine = Drawing::new()
        .part("P1", "port", [0, 0])
        .part("R1", "resistor", [10, 0])
        .set("R1", "r", "50")
        .net("a", &["P1.p", "R1.p"])
        .net("gnd", &["R1.n"])
        .voltage("load", "R1.p");
    sine.design.components[0].waveform = Some(Waveform {
        model: "sine".to_string(),
        params: [("vo", "0"), ("va", "2"), ("freq", "1k")]
            .map(|(name, value)| (name.to_string(), value.to_string()))
            .into_iter()
            .collect(),
    });
    sine.design.run.analysis = Analysis::Transient;
    sine.design.run.transient.stop = "2m".to_string();
    let result = Ran::of(&sine.design).result();
    let values = Ran::numbers(&Ran::trace(&result, "load")["values"]);
    let peak = values.iter().fold(0.0f64, |peak, value| peak.max(value.abs()));
    assert!((peak - 1.0).abs() < 0.005, "{peak}");
}

#[test]
fn a_fault_inside_a_carried_module_is_on_the_part() {
    let refused = Circuit::loaded("-1", "0.999", false);
    let answer = Ran::of(&refused.design).answer();
    assert_eq!(answer["state"], "failed", "{answer}");
    assert_eq!(answer["issues"][0]["element"], "T1", "{answer}");
    let message = answer["issues"][0]["message"].as_str().expect("a message");
    assert!(message.contains("turns_ratio"), "{message}");
}
