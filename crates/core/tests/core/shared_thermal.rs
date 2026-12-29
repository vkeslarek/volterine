//! Shared wires and thermal wires, by simulation: the one table that resolves what drives a shared wire, what reads and
//! holds it, what a result says of a wire that nothing drove or whose drives disagreed, and heat against closed forms.

use std::path::Path;

use volterine_core::design::{Analysis, Design};
use volterine_core::netlist::Netlist;
use volterine_core::results::ResultFolder;

use crate::logic::Curves;
use crate::power::Refused;
use crate::support::{Bench, Drawing};

/// A sheet written part by part, each terminal on a named net.
struct Sheet {
    /// The drawing.
    drawing: Drawing,
    /// How many parts have been placed.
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

    /// Probes the net of the terminal `id` as `name`.
    fn read(mut self, name: &str, id: &str) -> Sheet {
        self.drawing = self.drawing.voltage(name, id);
        self
    }

    /// What was drawn.
    fn design(self) -> Design {
        self.drawing.design
    }

    /// Four shared wires under two clocks, the first high in each first half millisecond and the second in each first
    /// millisecond: a pair of outputs that differ, the same pair over a pull-up, one output over a keeper and one over
    /// a pull-down; and a reader of the first.
    fn shared() -> Sheet {
        let pair = |sheet: Sheet, wire: &str, high: &str, low: &str| {
            sheet
                .part(high, "tri-state", &[], &[("a", "one"), ("enable", "e1"), ("y", wire)])
                .part(low, "tri-state", &[], &[("a", "none"), ("enable", "e2"), ("y", wire)])
        };
        let sheet = Sheet::new()
            .part("E1", "clock", &[("frequency", "1k")], &[("q", "e1")])
            .part("E2", "clock", &[("frequency", "500")], &[("q", "e2")])
            .part("H", "logic-constant", &[("level", "High")], &[("q", "one")])
            .part("L", "logic-constant", &[], &[("q", "none")]);
        let sheet = pair(sheet, "plain", "T1", "T2");
        pair(sheet, "pulled", "T3", "T4")
            .part("R1", "pull-up", &[], &[("w", "pulled")])
            .part("T5", "tri-state", &[], &[("a", "e1"), ("enable", "e2"), ("y", "kept")])
            .part("K1", "keeper", &[], &[("w", "kept")])
            .part("T6", "tri-state", &[], &[("a", "one"), ("enable", "e2"), ("y", "low")])
            .part("R2", "pull-down", &[], &[("w", "low")])
            .part("A5", "bus-constant", &[("bits", "4"), ("value", "5")], &[("q", "five")])
            .part(
                "A3",
                "bus-constant",
                &[("bits", "4"), ("value", "3")],
                &[("q", "three")],
            )
            .part(
                "W5",
                "tri-state",
                &[("bits", "4")],
                &[("a", "five"), ("enable", "e2"), ("y", "wide")],
            )
            .part(
                "W3",
                "tri-state",
                &[("bits", "4")],
                &[("a", "three"), ("enable", "e1"), ("y", "wide")],
            )
            .part(
                "RW",
                "shared-reader",
                &[("bits", "4")],
                &[("w", "wide"), ("y", "number")],
            )
            .read("wide", "W5.y")
            .read("number", "RW.y")
            .part(
                "RD",
                "shared-reader",
                &[("floating_high", "true")],
                &[("w", "plain"), ("y", "seen")],
            )
            .part("B1", "buffer", &[], &[("a", "seen"), ("y", "echo")])
            .read("plain", "T1.y")
            .read("pulled", "T3.y")
            .read("kept", "T5.y")
            .read("low", "T6.y")
            .read("seen", "RD.y")
    }

    /// Heat at rest: 2 W through 10 K/W into a place held at 40 °C; a resistor that heats itself over a heat sink; and a
    /// transistor with its own heat, whose device is at 50 °C.
    fn resting() -> Sheet {
        Sheet::new()
            .part("P", "signal-constant", &[("value", "2")], &[("y", "watts")])
            .part("Q", "heat-source", &[], &[("a", "j"), ("u", "watts")])
            .part(
                "RJ",
                "thermal-resistance",
                &[("resistance", "10")],
                &[("a", "j"), ("b", "c")],
            )
            .part("A", "ambient", &[("temperature", "40")], &[("a", "c")])
            .part("TS", "temperature-sensor", &[], &[("a", "j"), ("y", "told")])
            .part("V", "voltage-dc", &[("dc", "10")], &[("p", "feed"), ("n", "gnd")])
            .part(
                "HR",
                "heating-resistor",
                &[("temperature_coefficient", "0.01")],
                &[("p", "feed"), ("n", "gnd"), ("heat", "h")],
            )
            .part("HS", "heat-sink", &[], &[("a", "h")])
            .part("RD", "resistor", &[("r", "2")], &[("p", "feed"), ("n", "d")])
            .part("G", "voltage-dc", &[("dc", "4")], &[("p", "g"), ("n", "gnd")])
            .part(
                "M",
                "nmos-power-heat",
                &[("rthjc", "2"), ("rthca", "3"), ("temp", "50")],
                &[("d", "d"), ("g", "g"), ("s", "gnd"), ("tj", "tj"), ("tcase", "tc")],
            )
            .read("j", "Q.a")
            .read("c", "A.a")
            .read("told", "TS.y")
            .read("h", "HS.a")
            .read("d", "M.d")
            .read("tj", "M.tj")
            .read("tc", "M.tcase")
    }

    /// A transistor whose threshold falls 5 mV for each kelvin, across 60 V with no load, on a sink too small for it.
    fn running_away() -> Sheet {
        Sheet::new()
            .part("V", "voltage-dc", &[("dc", "60")], &[("p", "d"), ("n", "gnd")])
            .part("G", "voltage-dc", &[("dc", "2.2")], &[("p", "g"), ("n", "gnd")])
            .part(
                "M",
                "nmos-power-heat",
                &[("rthjc", "1"), ("rthca", "100"), ("tcvth", "-5m")],
                &[("d", "d"), ("g", "g"), ("s", "gnd"), ("tj", "tj"), ("tcase", "tc")],
            )
            .part(
                "HS",
                "heat-sink",
                &[("resistance", "100"), ("capacity", "1m")],
                &[("a", "tc")],
            )
            .read("tj", "M.tj")
    }

    /// A resistor that loses 5 thousandths of its resistance for each kelvin, across 100 V, over `under`.
    fn losing(under: &str, params: &[(&str, &str)]) -> Sheet {
        Sheet::new()
            .part("V", "voltage-dc", &[("dc", "100")], &[("p", "feed"), ("n", "gnd")])
            .part(
                "HR",
                "heating-resistor",
                &[("temperature_coefficient", "-0.005")],
                &[("p", "feed"), ("n", "gnd"), ("heat", "h")],
            )
            .part("C", under, params, &[("a", "h")])
            .read("h", "C.a")
    }

    /// Heat in time: a resistor that heats a small sink through a switch on that sink, which opens at 80 °C and closes
    /// at 60 °C; and 1 W into a mass that starts at 40 °C.
    fn cycling() -> Sheet {
        Sheet::new()
            .part("V", "voltage-dc", &[("dc", "10")], &[("p", "feed"), ("n", "gnd")])
            .part(
                "S",
                "thermal-switch",
                &[],
                &[("p", "feed"), ("n", "sw"), ("sense", "h")],
            )
            .part(
                "HR",
                "heating-resistor",
                &[("resistance", "10")],
                &[("p", "sw"), ("n", "gnd"), ("heat", "h")],
            )
            .part(
                "HS",
                "heat-sink",
                &[("resistance", "10"), ("capacity", "1m")],
                &[("a", "h")],
            )
            .part("P", "signal-constant", &[("value", "1")], &[("y", "watts")])
            .part("Q", "heat-source", &[], &[("a", "m"), ("u", "watts")])
            .part(
                "C",
                "thermal-mass",
                &[("capacity", "10m"), ("start", "40")],
                &[("a", "m")],
            )
            .read("sw", "S.n")
            .read("h", "HS.a")
            .read("m", "C.a")
    }
}

/// A shared wire holds what the one table gives of its drives, what reads and holds it takes that, and the result says
/// when a wire was driven by nothing or by drives that disagreed; a gate's output is not put on it without a part.
#[test]
fn a_shared_wire_is_resolved_by_one_table_and_told_of() {
    let curves = Curves::of(Sheet::shared().design(), "2m");
    // A wire that holds neither 0 nor 1 has no number.
    let held = |name: &str| {
        let at = [0.25e-3, 0.75e-3, 1.25e-3, 1.75e-3];
        format!("{:?}", at.map(|time| curves.at(name, time)))
    };
    assert_eq!(held("plain"), "[NaN, 0.0, 1.0, NaN]");
    assert_eq!(held("pulled"), "[NaN, 0.0, 1.0, 1.0]");
    assert_eq!(held("kept"), "[1.0, 0.0, 0.0, 0.0]");
    assert_eq!(held("low"), "[1.0, 1.0, 0.0, 0.0]");
    assert_eq!(held("seen"), "[0.0, 0.0, 1.0, 1.0]");
    // Each bit of a bus is resolved on its own, and its curve is the number they say: 0XX1 has none, then 5, then 3,
    // then ZZZZ.
    assert_eq!(held("wide"), "[NaN, 5.0, 3.0, NaN]");
    assert_eq!(held("number"), "[1.0, 5.0, 3.0, 0.0]");
    for told in [
        "`plain` is Z for 500 µs, first at 1.5 ms: nothing drives it",
        "`plain` is X for 500 µs, first at 1 ps: its drives disagree, or nothing has set it",
        "`wide` has Z bits for 500 µs, first at 1.5 ms: nothing drives it",
        "`wide` has X bits for 500 µs, first at 1 ps: its drives disagree, or nothing has set it",
    ] {
        assert!(curves.notes.iter().any(|note| note == told), "{:?}", curves.notes);
    }
    // What lasts no more than the first instant is not told: the keeper holds nothing until its output drives.
    assert!(
        !curves.notes.iter().any(|note| note.contains("`kept`")),
        "{:?}",
        curves.notes
    );

    // At rest both clocks are low.
    let mut at_rest = Sheet::shared().design();
    at_rest.run.analysis = Analysis::Op;
    let folder = tempfile::tempdir().expect("a folder");
    let application = Bench::application();
    let directory = Bench::project(application, folder.path(), "rest", &at_rest);
    let notes = Bench::result(application, &directory)["summary"]["notes"].clone();
    let told = notes.as_array().expect("notes");
    let readings = Bench::result(application, &directory)["summary"]["readings"].clone();
    let readings = readings.as_array().expect("readings");
    let plain = readings.iter().find(|each| each["signal"]["name"] == "plain");
    let plain = plain.unwrap_or_else(|| panic!("no plain in {readings:?}"));
    assert_eq!((plain["value"].as_f64(), plain["coded"].as_f64()), (None, Some(2.0)));
    assert!(
        told.iter().any(|note| note == "`plain` is Z: nothing drives it"),
        "{notes}"
    );
    // A CSV says Z and X as the sheet does.
    let mut timed = Sheet::shared().design();
    timed.run.analysis = Analysis::Transient;
    timed.run.transient.stop = "2m".to_string();
    let directory = Bench::project(application, folder.path(), "csv", &timed);
    let found = Bench::result(application, &directory);
    let summary = &found["summary"];
    // A column for each wire asked for, in the order asked: its number, or as the page asks, what its wires hold.
    let column = |name: &str, asked: &str| {
        let signals = summary["signals"].as_array().expect("signals");
        let found = signals.iter().find(|signal| signal["name"] == name);
        let found = found.unwrap_or_else(|| panic!("no {name} in {summary}"));
        serde_json::json!({ "title": name, "column": found[asked] })
    };
    let query = serde_json::json!({
        "directory": directory, "analysis": "transient", "run": summary["run"], "scale": "time",
        "columns": [column("plain", "column"), column("wide", "coded")],
    });
    let answer = Bench::call(application, "export_csv", query);
    let csv = answer["text"].as_str().expect("text");
    for ends in [",0,5", ",X,0XX1", ",1,3", ",Z,ZZZZ"] {
        assert!(csv.lines().any(|row| row.ends_with(ends)), "{ends}: {csv}");
    }

    // A measurement of a bus is of its values: over a range where it has one, and refused with the reason where not.
    let measured = |text: &str, range: Option<[f64; 2]>| {
        let query = serde_json::json!({
            "directory": directory, "analysis": "transient", "run": summary["run"], "design": timed,
            "text": text, "from": range.map(|[from, _]| from), "to": range.map(|[_, to]| to),
        });
        Bench::call(application, "measurement", query)
    };
    let greatest = measured("maximum(wide)", Some([0.6e-3, 1.4e-3]));
    assert_eq!(greatest["number"]["value"], 5.0, "{greatest}");
    let refused = measured("maximum(wide)", None).to_string();
    assert!(
        refused.contains("A wire with a Z or an unknown bit has no number there"),
        "{refused}"
    );

    // Its edges are the changes of what its wires hold, and a bit taken out of it keeps what that wire holds.
    for text in ["edges(wide)", "edges(plain)"] {
        let edges = measured(text, Some([0.1e-3, 1.9e-3]));
        assert_eq!(edges["number"]["value"], 3.0, "{text}: {edges}");
    }
    let query = serde_json::json!({
        "directory": directory, "analysis": "transient", "run": summary["run"], "design": timed, "text": "bit(wide, 1)",
    });
    let bit = Bench::call(application, "expression", query)["signal"].clone();
    let query = serde_json::json!({
        "directory": directory, "analysis": "transient", "run": summary["run"], "scale": "time",
        "columns": [{ "title": "bit", "column": bit["coded"], "states": bit["states"], "bits": bit["bits"] }],
    });
    let answer = Bench::call(application, "export_csv", query);
    let csv = answer["text"].as_str().expect("text");
    for ends in [",X", ",0", ",1", ",Z"] {
        assert!(csv.lines().any(|row| row.ends_with(ends)), "{ends}: {csv}");
    }

    // A result kept before its number had a column of its own is not read as numbers: it is asked for again.
    let path = ResultFolder::manifest(&ResultFolder::of(Path::new(&directory), "transient"));
    let kept = std::fs::read_to_string(&path).expect("manifest");
    std::fs::write(&path, kept.replace("\"coded\"", "\"before\"")).expect("written");
    let listed = Bench::call(
        application,
        "results",
        serde_json::json!({ "directory": directory, "design": timed }),
    );
    let gone = listed["results"][0]["gone"].as_str().unwrap_or_default();
    assert!(gone.contains("earlier Volterine wrote it"), "{listed}");

    // A loop through a Tri-state output has a delay, and is not told it has none.
    let mut looped = Sheet::new()
        .part("H", "logic-constant", &[("level", "High")], &[("q", "one")])
        .part(
            "T",
            "tri-state",
            &[("delay", "10n")],
            &[("a", "back"), ("enable", "one"), ("y", "bus")],
        )
        .part("RD", "shared-reader", &[], &[("w", "bus"), ("y", "read")])
        .part("N", "inverter", &[], &[("a", "read"), ("y", "back")])
        .design();
    // Nothing on it can start it: at rest and in time it says where a delay would, and never to do what was done.
    for analysis in [Analysis::Op, Analysis::Transient] {
        looped.run.analysis = analysis;
        let refused = Refused::of(&looped);
        let way = "found no resting state: type a delay, such as 10n, in N, which can start it";
        assert!(refused.contains(way), "{refused}");
    }

    // A loop of buses alone takes no Buffer, which is one bit wide: it is told of parts that fit, and one of them runs.
    let ring = |back: &str| {
        Sheet::new()
            .part("H", "logic-constant", &[("level", "High")], &[("q", "one")])
            .part(
                "T",
                "tri-state",
                &[("bits", "8"), ("delay", "10n")],
                &[("a", "back"), ("enable", "one"), ("y", "bus")],
            )
            .part("RD", "shared-reader", &[("bits", "8")], &[("w", "bus"), ("y", "read")])
            .part("D", "number-from-bus", &[], &[("bus", "read"), ("y", "number")])
            .part("O", "bias", &[("bias", "1")], &[("u", "number"), ("y", "more")])
            .part("E", "bus-from-number", &[], &[("u", back), ("q", "back")])
    };
    let mut wide = ring("more").design();
    wide.run.analysis = Analysis::Transient;
    let refused = Refused::of(&wide);
    let way = "put a Unit delay on one of its signals or a Register on one of its buses";
    assert!(refused.contains(way), "{refused}");
    let delayed = ring("later").part("Z", "unit-delay", &[], &[("u", "more"), ("y", "later")]);
    Curves::of(delayed.design(), "1m");

    // Buses of two widths are refused when joined, and one wider than a result keeps says why it is the widest.
    let widths = Sheet::new()
        .part("T", "tri-state", &[("bits", "8")], &[("y", "bus")])
        .part("R", "pull-up", &[], &[("w", "bus")])
        .design();
    let faults = Netlist::of(&widths, Bench::catalog()).issues;
    let said: Vec<&str> = faults.iter().map(|issue| issue.message.as_str()).collect();
    let expected = "`R.w` is 1 bit wide and `T.y` is 8 bits wide: a wire cannot join them";
    assert!(said.contains(&expected), "{said:?}");
    let widest = Sheet::new().part("W", "pull-up", &[("bits", "27")], &[("w", "bus")]);
    let refused = Refused::of(&widest.design());
    let why =
        "Bits goes from 1 to 26: a result keeps what each wire holds, two bits to a wire, in one number of 52 bits";
    assert!(refused.contains(why), "{refused}");

    let mut joined = Sheet::new()
        .part("B", "buffer", &[], &[("a", "data")])
        .part("H", "logic-constant", &[], &[("q", "data")])
        .part("R", "pull-up", &[], &[]);
    let ([x, y], [to_x, to_y]) = (joined.drawing.terminal("B.y").at, joined.drawing.terminal("R.w").at);
    joined
        .drawing
        .design
        .wires
        .extend([[x, y, x, 10], [x, 10, to_x, 10], [to_x, 10, to_x, to_y]]);
    let joined = joined.design();
    let faults = Netlist::of(&joined, Bench::catalog()).issues;
    let said: Vec<&str> = faults.iter().map(|issue| issue.message.as_str()).collect();
    assert_eq!(
        said,
        ["`B.y` is a digital output and `R.w` is shared: a wire cannot join them; put Tri-state output between them"]
    );
}

/// Temperatures and powers are those of the closed forms, in degrees Celsius and watts.
#[test]
fn heat_flows_as_the_closed_forms_say() {
    let rest = Bench::at_rest(Sheet::resting().design());
    let near = |name: &str, value: f64, close: f64| {
        assert!(
            (rest[name] - value).abs() < close,
            "{name}: {} is not {value}",
            rest[name]
        );
    };
    near("j", 60.0, 1e-6);
    near("c", 40.0, 1e-6);
    near("told", 60.0, 1e-6);
    // x = 5 * 100 / (100 (1 + 0.01 x)) over 27 °C.
    near("h", 27.0 + (1.2f64.sqrt() - 1.0) / 0.02, 1e-3);
    let power = rest["d"] * (10.0 - rest["d"]) / 2.0;
    assert!(power > 1.0, "the transistor conducts: {power}");
    near("tc", 50.0 + 3.0 * power, 1e-2);
    near("tj", 50.0 + 5.0 * power, 1e-2);

    let curves = Curves::of(Sheet::cycling().design(), "17m");
    // 10 W and 10 K/W with 10 ms: up from 27 to 80, then down to 60 and up to 80 again.
    let turns = [
        -10e-3 * (1.0 - 53.0f64 / 100.0).ln(),
        -10e-3 * (1.0 - 53.0f64 / 100.0).ln() + 10e-3 * (53.0f64 / 33.0).ln(),
        -10e-3 * (1.0 - 53.0f64 / 100.0).ln() + 10e-3 * ((53.0f64 / 33.0).ln() + (67.0f64 / 47.0).ln()),
    ];
    for (turn, closed) in turns.into_iter().zip([false, true, false]) {
        let at = |time: f64| curves.between("sw", time) > 5.0;
        assert_eq!((at(turn - 0.2e-3), at(turn + 0.2e-3)), (!closed, closed), "at {turn}");
    }
    let mass = curves.between("m", 10e-3);
    assert!((mass - 41.0).abs() < 1e-3, "{mass}");
}

/// Heat that runs away is said so, and a place whose heat has no way out is told of in the words of heat.
#[test]
fn heat_that_runs_away_or_has_no_way_out_is_said() {
    // The junction passes its highest temperature on the way up, and the run goes on to its end.
    let curves = Curves::of(Sheet::running_away().design(), "36m");
    assert!(
        curves
            .notes
            .iter()
            .any(|note| note.starts_with("M at 3") && note.ends_with("junction went above its highest temperature")),
        "{:?}",
        curves.notes
    );
    let mut long = Sheet::running_away().design();
    long.run.analysis = Analysis::Transient;
    long.run.transient.stop = "1".to_string();
    let mut losing = Sheet::losing("heat-sink", &[("resistance", "100"), ("capacity", "1m")]).design();
    losing.run.analysis = Analysis::Transient;
    losing.run.transient.stop = "1".to_string();
    let mut at_rest = Sheet::running_away().design();
    at_rest.run.analysis = Analysis::Op;
    let mut alone = Sheet::losing("thermal-mass", &[]).design();
    alone.run.analysis = Analysis::Op;
    for (design, said) in [
        (long, "the heat runs away"),
        (losing, "the heat runs away"),
        (at_rest, "it could be a thermal runaway"),
        (alone, "A thermal wire with no ambient"),
    ] {
        let answer = Refused::of(&design);
        assert!(answer.contains(said), "{said}: {answer}");
    }
}
