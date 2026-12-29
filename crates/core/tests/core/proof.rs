//! The proof of the small-signal values: every value a model's entry shows as a derivative, against the finite
//! difference of the current into a terminal of the solved circuit, on copies of one transistor whose terminals hang
//! from sources of their own.

use std::collections::BTreeMap;

use serde::Deserialize;
use serde_json::{Value, json};
use volterine_core::application::Application;
use volterine_core::design::{Analysis, Design};
use volterine_core::model_readings::ModelReadings;

use crate::support::{Bench, Drawing};

/// The step of a finite difference, in volts.
const STEP: f64 = 1e-4;
/// How far a value may stand from the difference: a share of it, and the least that is told apart.
const SHARE: f64 = 3e-3;
/// The least difference of a slope that is told apart, in siemens.
const LEAST: f64 = 2e-9;

/// The transistors proved and where each family is worked.
const PROOFS: &str = include_str!("proofs.json");

/// The voltage of each port of an operating point, for the N or NPN part; the P twin has them turned around.
type Point = BTreeMap<String, f64>;

/// The transistors of one family: its parts, and where they are worked.
#[derive(Debug, Clone, Deserialize)]
pub struct Family {
    /// The N or NPN part, then its twin.
    pub parts: [String; 2],
    /// Where they are worked.
    pub points: Vec<Point>,
    /// What each point is told to be, for a model that has a region.
    pub regions: Vec<String>,
    /// Params set where the model has them, so that every slope is more than noise.
    pub params: BTreeMap<String, String>,
    /// The values that must not be shown at any point, the model not reporting what they would need.
    #[serde(default)]
    pub silent: Vec<String>,
}

/// What is written in `proofs.json`.
#[derive(Debug, Deserialize)]
pub struct Proofs {
    /// The families, by name.
    families: BTreeMap<String, Family>,
    /// The models that compile in seconds, by family; families joined by `+` go on one sheet, so that it compiles once.
    light: BTreeMap<String, Vec<String>>,
    /// The models that take up to a minute each to compile, by family.
    heavy: BTreeMap<String, Vec<String>>,
    /// One model that compiles in seconds of each family: what `cargo test` proves.
    everyday: BTreeMap<String, Vec<String>>,
    /// The families whose models' values take so much memory to gather that few copies go on one sheet, and how many.
    together: BTreeMap<String, usize>,
}

impl Proofs {
    /// The proofs of the list called `list`: `everyday`, `light` or `heavy`.
    pub fn of(list: &str) -> Vec<Proof> {
        let written: Proofs = serde_json::from_str(PROOFS).expect("the proofs are written");
        let models = match list {
            "heavy" => &written.heavy,
            "light" => &written.light,
            _ => &written.everyday,
        };
        models
            .iter()
            .flat_map(|(joined, models)| {
                let together = written.together.get(joined).copied().unwrap_or(usize::MAX);
                let families: Vec<Family> = joined.split('+').map(|name| written.families[name].clone()).collect();
                models.iter().map(move |model| Proof {
                    families: families.clone(),
                    model: model.clone(),
                    together,
                })
            })
            .collect()
    }
}

/// One copy of the transistor: which point, which port is stepped and by how much, and its multiplier.
#[derive(Debug, Clone)]
struct Copy {
    /// Which of the proof's families.
    family: usize,
    /// Which operating point.
    point: usize,
    /// The port stepped, and by how much.
    stepped: Option<(String, f64)>,
    /// Whether its multiplier is 3.
    multiplied: bool,
}

impl Copy {
    /// The voltage of `port`.
    fn voltage(&self, family: &Family, sign: f64, port: &str) -> f64 {
        let step = self.stepped.as_ref().filter(|(name, _)| name == port);
        sign * family.points[self.point][port] + step.map_or(0.0, |(_, step)| *step)
    }
}

/// What the panel shows of each copy, after the models' values came.
pub struct Solved {
    /// The readout of each copy.
    copies: Vec<Value>,
    /// The current into the first terminal of each part of two, by name: each source's.
    sources: BTreeMap<String, f64>,
}

impl Solved {
    /// Every readout of the parts `names` of the operating point of `design`, asked until the values are there.
    pub fn of(design: &Design, names: &[String]) -> Solved {
        let application = Bench::alone_application();
        let folder = tempfile::tempdir().expect("a folder");
        let mut design = design.clone();
        design.run.analysis = Analysis::Op;
        let directory = Bench::project(&application, folder.path(), "p", &design);
        let design: Design = serde_json::from_value(Bench::design(&application, &directory)).expect("a design");
        let result = Bench::result(&application, &directory);
        let run = result["summary"]["run"].clone();
        let asked = json!({ "directory": directory, "run": run });
        let listed = Bench::call(&application, "operating_point", asked);
        let listed = listed["parts"].as_array().expect("parts");
        let sources = design
            .components
            .iter()
            .filter_map(|component| {
                let found = listed.iter().find(|part| part["id"] == component.identity())?;
                Some((component.name.clone(), found["current"].as_f64()?))
            })
            .collect();
        let copies = names
            .iter()
            .map(|name| {
                let part = design.component(name).expect("the part").identity().to_string();
                let arguments = json!({ "directory": directory, "run": run, "part": part });
                Solved::read(&application, &arguments)
            })
            .collect();
        Solved { copies, sources }
    }

    /// The readout of one part, once its model's values are read.
    pub fn read(application: &Application, arguments: &Value) -> Value {
        for _ in 0..6000 {
            let readout = Bench::call(application, "device_values", arguments.clone());
            if readout["values"]["state"] != "fetching" {
                assert_eq!(readout["values"]["state"], "ready", "{readout}");
                return readout;
            }
            std::thread::sleep(std::time::Duration::from_millis(100));
        }
        panic!("the values do not come");
    }

    /// What no sheet has given.
    fn nothing() -> Solved {
        Solved {
            copies: Vec::new(),
            sources: BTreeMap::new(),
        }
    }

    /// Takes in what another sheet gave, its copies after these.
    fn add(&mut self, other: Solved) {
        self.copies.extend(other.copies);
        self.sources.extend(other.sources);
    }

    /// What the panel shows of copy `copy`.
    pub fn readout(&self, copy: usize) -> &Value {
        &self.copies[copy]
    }

    /// The number of the line `name` of the list `list` of copy `copy`.
    fn number(&self, copy: usize, list: &str, name: &str) -> Option<f64> {
        let lines = self.copies[copy][list].as_array()?;
        lines.iter().find(|line| line["name"] == name)?["value"].as_f64()
    }

    /// The current into `port` of copy `copy`, as the source on it gives it: what enters the port left the source.
    fn current(&self, copy: usize, port: &str) -> f64 {
        -self.sources[&format!("V{copy}_{port}")]
    }

    /// What the panel says enters each port of copy `copy` that its sources do not agree with.
    fn meters(&self, copy: usize) -> impl Iterator<Item = String> {
        let lines = self.copies[copy]["terminals"].as_array().expect("terminals").iter();
        lines.filter_map(move |line| {
            let port = line["name"].as_str()?.strip_prefix('I')?.to_lowercase();
            let (shown, held) = (line["value"].as_f64()?, self.current(copy, &port));
            let agrees = (shown - held).abs() <= held.abs().mul_add(1e-6, 1e-9);
            (!agrees).then(|| format!("copy {copy}: the current into {port} is {shown:e}, its source gives {held:e}"))
        })
    }
}

/// The proof of one model.
pub struct Proof {
    /// How each family on its sheet is worked.
    pub families: Vec<Family>,
    /// The model proved.
    pub model: String,
    /// How many copies are on one sheet: a large model's values take much memory to gather.
    together: usize,
}

impl Proof {
    /// Proves every slope of the model's entry for its N and P parts, at every point and with a multiplier of 3; answers
    /// what does not agree.
    pub fn disagreements(&self) -> Vec<String> {
        let readings = ModelReadings::written().expect("the entries");
        let entry = readings.entry(&self.model).expect("an entry");
        let catalog = Bench::catalog();
        let multiplies = catalog.module(&self.model).expect("a model").param("m").is_some();
        let copies: Vec<(f64, &str, Copy)> = [1.0, -1.0]
            .into_iter()
            .flat_map(|sign| {
                self.families
                    .iter()
                    .enumerate()
                    .map(move |(family, worked)| (sign, family, worked))
            })
            .flat_map(|(sign, family, worked)| {
                let part = &worked.parts[usize::from(sign < 0.0)];
                let ports = &catalog.part(part).expect("a part").ports;
                // One multiplied point for each model tells whether its multiplier is in every value.
                self.copies(family, ports, multiplies && family == 0)
                    .into_iter()
                    .map(move |copy| (sign, part.as_str(), copy))
            })
            .collect();
        let since = std::time::Instant::now();
        let mut solved = Solved::nothing();
        for (number, batch) in copies.chunks(self.together).enumerate() {
            solved.add(self.solve(number * self.together, batch));
        }
        println!("{}: {:.0?}", self.model, since.elapsed());
        let copies: Vec<(f64, Copy)> = copies.into_iter().map(|(sign, _, copy)| (sign, copy)).collect();
        self.compare(entry, &solved, &copies)
    }

    /// The operating point of one sheet with `batch` of the copies, the first of them being the copy `from`.
    fn solve(&self, from: usize, batch: &[(f64, &str, Copy)]) -> Solved {
        let catalog = Bench::catalog();
        let module = catalog.module(&self.model).expect("a model");
        let mut drawing = Drawing::new();
        let mut names = Vec::new();
        let mut ground = Vec::new();
        let mut nets: Vec<(String, [String; 2])> = Vec::new();
        for (at, (sign, part, copy)) in (0..).zip(batch) {
            let place = from + usize::try_from(at).expect("few");
            let name = format!("X{place}");
            drawing = drawing.part_of(&name, part, &self.model, [at % 6 * 100, at / 6 * 60]);
            let family = &self.families[copy.family];
            for (param, value) in &family.params {
                if module.param(param).is_some() {
                    drawing = drawing.set(&name, param, value);
                }
            }
            if copy.multiplied {
                drawing = drawing.set(&name, "m", "3");
            }
            for (number, port) in (0..).zip(&catalog.part(part).expect("a part").ports) {
                let source = format!("V{place}_{port}");
                drawing = drawing
                    .part(
                        &source,
                        "voltage-dc",
                        [at % 6 * 100 + 8 + number * 10, at / 6 * 60 + 30],
                    )
                    .set(&source, "dc", &format!("{}", copy.voltage(family, *sign, port)));
                nets.push((
                    format!("n{place}_{port}"),
                    [format!("{source}.p"), format!("{name}.{port}")],
                ));
                ground.push(format!("{source}.n"));
            }
            names.push(name);
        }
        for (net, [source, terminal]) in &nets {
            drawing = drawing.net(net, &[source, terminal]);
        }
        let ground: Vec<&str> = ground.iter().map(String::as_str).collect();
        Solved::of(&drawing.net("gnd", &ground).design, &names)
    }

    /// The copies one part needs: each point as it is and with each port stepped up and down, and the first point again
    /// with a multiplier.
    fn copies(&self, family: usize, ports: &[String], multiplies: bool) -> Vec<Copy> {
        let steps: Vec<Option<(String, f64)>> = std::iter::once(None)
            .chain(
                ports
                    .iter()
                    .flat_map(|port| [STEP, -STEP].map(|step| Some((port.clone(), step)))),
            )
            .collect();
        let points = self.families[family].points.len();
        let plain = steps.iter().flat_map(|stepped| {
            (0..points).map(move |point| Copy {
                family,
                point,
                stepped: stepped.clone(),
                multiplied: false,
            })
        });
        let multiplied = steps.iter().filter(|_| multiplies).map(|stepped| Copy {
            family,
            point: 0,
            stepped: stepped.clone(),
            multiplied: true,
        });
        plain.chain(multiplied).collect()
    }

    /// Each slope of `entry` at each point against its difference.
    fn compare(
        &self,
        entry: &volterine_core::model_readings::ModelEntry,
        solved: &Solved,
        copies: &[(f64, Copy)],
    ) -> Vec<String> {
        let mut places: BTreeMap<String, usize> = BTreeMap::new();
        for (place, (sign, copy)) in copies.iter().enumerate() {
            let key = format!(
                "{sign} {} {} {:?} {}",
                copy.family, copy.point, copy.stepped, copy.multiplied
            );
            places.insert(key, place);
        }
        let find = |sign: f64, of: &Copy, stepped: Option<(String, f64)>| {
            let key = format!("{sign} {} {} {stepped:?} {}", of.family, of.point, of.multiplied);
            places.get(&key).copied()
        };
        let mut wrong: Vec<String> = (0..copies.len())
            .flat_map(|place| solved.meters(place))
            .map(|found| format!("{}: {found}", self.model))
            .collect();
        for (place, (sign, copy)) in copies.iter().enumerate() {
            if copy.stepped.is_some() {
                continue;
            }
            let family = &self.families[copy.family];
            let exchanged = family.points[copy.point].get("d").is_some_and(|volts| *volts < 0.0);
            let turned = |port: &str| match port {
                "d" if exchanged => "s".to_string(),
                "s" if exchanged => "d".to_string(),
                other => other.to_string(),
            };
            if let Some(said) = family.regions.get(copy.point).filter(|_| entry.region.is_some()) {
                let shown = &solved.copies[place]["region"]["say"];
                if shown != said.as_str() {
                    eprintln!("{}", solved.copies[place]["main"]);
                    wrong.push(format!(
                        "{} sign {sign} point {}: region {shown} is not {said}",
                        self.model, copy.point
                    ));
                }
            }
            let ports = &Bench::catalog().part(&family.parts[0]).expect("a part").ports;
            for first in entry.first.iter().filter(|first| !first.n_only || *sign > 0.0) {
                if family.silent.contains(&first.name) {
                    let shown = solved.number(place, "main", &first.name);
                    if shown.is_some() {
                        wrong.push(format!(
                            "{} sign {sign} point {}: {} {shown:?} is shown beside a conducting diode",
                            self.model, copy.point, first.name
                        ));
                    }
                    continue;
                }
                let Some(slope) = &first.slope else {
                    // A voltage of the model, such as a threshold, is turned around in the P twin.
                    let twin = find(-*sign, copy, None).expect("the twin");
                    let shown = solved.number(place, "main", &first.name);
                    let other = solved.number(twin, "main", &first.name);
                    // The two polarities start from their own params: the sizes differ, the signs are opposite.
                    let mirrors = shown
                        .zip(other)
                        .is_some_and(|(one, two)| one * two < 0.0 || one == -two);
                    if first.unit == "V" && !first.n_only && !mirrors {
                        wrong.push(format!(
                            "{} point {}: {} {shown:?} and its twin {other:?}",
                            self.model, copy.point, first.name
                        ));
                    }
                    continue;
                };
                let (current, voltage) = (turned(&slope.current), turned(&slope.voltage));
                // A part whose bulk is tied to its source has no voltage of its own to move.
                if !ports.contains(&voltage) {
                    continue;
                }
                let [up, down] = [STEP, -STEP]
                    .map(|step| find(*sign, copy, Some((voltage.clone(), step))).expect("the stepped copy"));
                let difference = (solved.current(up, &current) - solved.current(down, &current)) / (2.0 * STEP);
                let shown = solved.number(place, "main", &first.name);
                let agrees = shown.is_some_and(|shown| (shown - difference).abs() <= difference.abs() * SHARE + LEAST);
                if !agrees {
                    wrong.push(format!(
                        "{} {} sign {sign} point {} m3 {}: {} {shown:?} is not {difference:e}",
                        self.model, family.parts[0], copy.point, copy.multiplied, first.name
                    ));
                }
            }
        }
        wrong
    }
}
