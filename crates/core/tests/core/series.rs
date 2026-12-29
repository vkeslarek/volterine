//! The region and the small-signal values of a transistor with series resistances: they are those of the same transistor
//! without them, the resistances drawn outside it, whose terminals are then the inner nodes.

use serde_json::Value;

use crate::proof::Solved;
use crate::support::{Bench, Drawing};

/// How far a small-signal value of the two may stand apart.
const SHARE: f64 = 1e-3;

/// One model with its series resistances and the grid it is worked on.
pub struct Series {
    /// The N or NPN part, then its twin.
    pub parts: [&'static str; 2],
    /// The model.
    pub model: &'static str,
    /// Params both copies have.
    pub params: &'static [(&'static str, &'static str)],
    /// The params that make the resistances inside, set on one copy alone.
    pub inside: &'static [(&'static str, &'static str)],
    /// The same resistances outside, by port, set on the other.
    pub outside: &'static [(&'static str, &'static str)],
    /// How many points are on one sheet: a large model's values take much memory to gather.
    pub together: usize,
    /// The voltages of the N part's ports at each point.
    pub points: Vec<Vec<(&'static str, f64)>>,
}

impl Series {
    /// The grid of the drain (or collector) voltages `across` against the gate (or base) voltages `driven`, the other
    /// ports held.
    pub fn grid(
        ports: [&'static str; 2],
        across: &[f64],
        driven: &[f64],
        held: &[(&'static str, f64)],
    ) -> Vec<Vec<(&'static str, f64)>> {
        across
            .iter()
            .flat_map(|&across| {
                driven.iter().map(move |&driven| {
                    [(ports[0], across), (ports[1], driven)]
                        .into_iter()
                        .chain(held.iter().copied())
                        .collect()
                })
            })
            .collect()
    }

    /// What differs between the copy with the resistances inside and the one with them outside, at each point, N and P.
    pub fn disagreements(&self) -> Vec<String> {
        self.points
            .chunks(self.together)
            .flat_map(|points| self.sheet(points))
            .collect()
    }

    /// One sheet with both copies of each of `points`.
    fn sheet(&self, points: &[Vec<(&'static str, f64)>]) -> Vec<String> {
        let mut drawing = Drawing::new();
        let mut names = Vec::new();
        let mut ground = Vec::new();
        let mut nets = Vec::new();
        let mut place = 0_i32;
        for (sign, part) in [(1.0, self.parts[0]), (-1.0, self.parts[1])] {
            for point in points {
                for inside in [true, false] {
                    let name = format!("X{place}");
                    let at = [place % 6 * 120, place / 6 * 60];
                    drawing = self.laid(drawing, &name, part, inside, at);
                    for (number, (port, volts)) in (0..).zip(point) {
                        let source = format!("V{place}_{port}");
                        let beside = [at[0] + 10 + number * 20, at[1] + 30];
                        drawing = drawing.part(&source, "voltage-dc", beside).set(
                            &source,
                            "dc",
                            &format!("{}", sign * volts),
                        );
                        ground.push(format!("{source}.n"));
                        let outer = self.outside.iter().find(|(each, _)| each == port);
                        let mut end = format!("{source}.p");
                        if let Some((_, ohms)) = outer.filter(|_| !inside) {
                            let resistor = format!("R{place}_{port}");
                            drawing = drawing.part(&resistor, "resistor", [beside[0] + 8, beside[1]]);
                            drawing = drawing.set(&resistor, "r", ohms);
                            nets.push((format!("s{place}_{port}"), [end, format!("{resistor}.p")]));
                            end = format!("{resistor}.n");
                        }
                        nets.push((format!("n{place}_{port}"), [end, format!("{name}.{port}")]));
                    }
                    names.push(name);
                    place += 1;
                }
            }
        }
        for (net, [one, other]) in &nets {
            drawing = drawing.net(net, &[one, other]);
        }
        let ground: Vec<&str> = ground.iter().map(String::as_str).collect();
        let solved = Solved::of(&drawing.net("gnd", &ground).design, &names);
        self.compare(points, &solved)
    }

    /// Places one copy, with the resistances inside it or not.
    fn laid(&self, drawing: Drawing, name: &str, part: &str, inside: bool, at: [i32; 2]) -> Drawing {
        let module = Bench::catalog().module(self.model).expect("a model");
        let extra = if inside { self.inside } else { &[] };
        let params = self.params.iter().chain(extra);
        params.fold(
            drawing.part_of(name, part, self.model, at),
            |drawing, (param, value)| {
                assert!(module.param(param).is_some(), "{} has no param `{param}`", self.model);
                drawing.set(name, param, value)
            },
        )
    }

    /// Each pair of copies.
    fn compare(&self, points: &[Vec<(&'static str, f64)>], solved: &Solved) -> Vec<String> {
        let mut wrong = Vec::new();
        let each = [1.0, -1.0]
            .iter()
            .flat_map(|sign| points.iter().map(move |point| (sign, point)));
        for (pair, (sign, point)) in each.enumerate() {
            let (inside, outside) = (solved.readout(2 * pair), solved.readout(2 * pair + 1));
            if !outside["region"]["say"].is_string() {
                wrong.push(format!("{} sign {sign} {point:?}: no region", self.model));
            }
            if inside["region"] != outside["region"] {
                wrong.push(format!(
                    "{} sign {sign} {point:?}: region {} is not {}",
                    self.model, inside["region"]["say"], outside["region"]["say"]
                ));
            }
            let lines = |readout: &Value| readout["main"].as_array().cloned().unwrap_or_default();
            for (one, other) in lines(inside).iter().zip(&lines(outside)) {
                let close = match (one["value"].as_f64(), other["value"].as_f64()) {
                    (Some(one), Some(other)) => (one - other).abs() <= other.abs().mul_add(SHARE, 2e-9),
                    (one, other) => one == other,
                };
                if !close {
                    wrong.push(format!(
                        "{} sign {sign} {point:?}: {} {} is not {}",
                        self.model, one["name"], one["value"], other["value"]
                    ));
                }
            }
        }
        wrong
    }
}
