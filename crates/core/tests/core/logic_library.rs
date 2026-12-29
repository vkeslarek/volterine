//! The logic library over buses: the truth of the parts with no memory, the sequences of those with one (and no edge
//! made by the start), a counter into a ladder through logic outputs, and the joins of widths that are refused.

use volterine_core::design::Analysis;
use volterine_core::netlist::Netlist;

use crate::logic::Curves;
use crate::support::{Bench, Drawing};

/// Where parts are laid, one below another, so that no terminal touches another.
struct Sheet {
    drawing: Drawing,
    place: i32,
}

impl Sheet {
    fn new() -> Sheet {
        Sheet {
            drawing: Drawing::new(),
            place: 0,
        }
    }

    /// Places `part` called `name` with `params`.
    fn part(mut self, name: &str, part: &str, params: &[(&str, &str)]) -> Sheet {
        self.place += 1;
        let at = [(self.place % 8) * 40, (self.place / 8) * 80];
        self.drawing = self.drawing.part(name, part, at);
        for (param, value) in params {
            self.drawing = self.drawing.set(name, param, value);
        }
        self
    }

    /// Joins the terminals `ids` on the net `net`.
    fn net<Id: AsRef<str>>(mut self, net: &str, ids: &[Id]) -> Sheet {
        let ids: Vec<&str> = ids.iter().map(AsRef::as_ref).collect();
        self.drawing = self.drawing.net(net, &ids);
        self
    }

    /// Probes each terminal under its own name, `.` and brackets written as `_`.
    fn probe(mut self, ids: &[&str]) -> Sheet {
        for id in ids {
            self.drawing = self.drawing.voltage(&Sheet::called(id), id);
        }
        self
    }

    fn called(id: &str) -> String {
        id.replace(['.', '['], "_").replace(']', "")
    }
}

/// The values of one time of a run.
struct Moment<'run> {
    curves: &'run Curves,
    time: f64,
}

impl Moment<'_> {
    /// The number on the terminal `id`.
    fn number(&self, id: &str) -> u64 {
        self.curves.at(&Sheet::called(id), self.time).round() as u64
    }

    /// The level on the terminal `id`.
    fn level(&self, id: &str) -> bool {
        self.number(id) == 1
    }
}

/// A counter of 4 bits opened by splitters, so that every pattern of 4 bits comes by, into the parts with no memory.
struct Combinational;

impl Combinational {
    fn sheet() -> Sheet {
        let gates = [("G1", "nand"), ("G2", "nor"), ("G3", "xor"), ("G4", "xnor")];
        let mut sheet = Sheet::new()
            .part("K", "clock", &[("frequency", "8k")])
            .part("H", "logic-constant", &[("level", "High")])
            .part("L", "logic-constant", &[("level", "Low")])
            .part("N", "counter", &[])
            .part("P", "bus-splitter", &[("bits", "4"), ("groups", "2,2")])
            .part("Q", "bus-splitter", &[("bits", "4"), ("groups", "1,1,1,1")])
            .part("T", "bit-select", &[("bits", "4"), ("from", "1"), ("to", "3")])
            .part("J", "bus-joiner", &[("bits", "4"), ("groups", "1,3")])
            .part("M", "multiplexer", &[("inputs", "4"), ("bits", "2")])
            .part("C3", "bus-constant", &[("bits", "2"), ("value", "0b11")])
            .part("C1", "bus-constant", &[("bits", "2"), ("value", "1")])
            .part("M1", "multiplexer", &[])
            .part("D", "demultiplexer", &[("outputs", "4")])
            .part("E", "decoder", &[("active", "Low")])
            .part("R", "priority-encoder", &[])
            .part("A", "adder", &[("bits", "2")])
            .part("S", "subtractor", &[("bits", "2")])
            .part("U", "magnitude-comparator", &[("bits", "2")])
            .part("V", "magnitude-comparator", &[("bits", "2"), ("signed", "true")])
            .part("W1", "bus-constant", &[("bits", "32"), ("value", "0xFFFFFFFF")])
            .part("W2", "bus-constant", &[("bits", "32"), ("value", "1")])
            .part("W", "adder", &[("bits", "32")])
            .net("tick", &["K.q", "N.clk"])
            .net("high", &["H.q", "N.enable", "N.up"])
            .net("low", &["L.q", "N.reset", "W.carry_in"])
            .net("count", &["N.q", "P.bus", "Q.bus", "T.bus"])
            .net("three", &["T.y", "J.part[1]"])
            .net("x0", &["Q.y[0]", "J.part[0]", "D.a", "A.carry_in", "S.borrow_in"])
            .net("x1", &["Q.y[1]"])
            .net("x2", &["Q.y[2]"])
            .net("x3", &["Q.y[3]", "M1.select"])
            .net(
                "a",
                &["P.y[0]", "M.a[0]", "D.select", "E.a", "A.a", "S.a", "U.a", "V.a"],
            )
            .net("b", &["P.y[1]", "M.a[1]", "M.select", "A.b", "S.b", "U.b", "V.b"])
            .net("three_ones", &["C3.q", "M.a[2]"])
            .net("one", &["C1.q", "M.a[3]"])
            .net("wide", &["W1.q", "W.a"])
            .net("unit", &["W2.q", "W.b"]);
        sheet = sheet.net("x0", &["M1.a[0]"]).net("x1", &["M1.a[1]"]);
        for (name, part) in gates {
            sheet = sheet
                .part(name, part, &[("inputs", "3")])
                .net("x0", &[&format!("{name}.a[0]")])
                .net("x1", &[&format!("{name}.a[1]")])
                .net("x2", &[&format!("{name}.a[2]")])
                .probe(&[&format!("{name}.y")]);
        }
        for (place, net) in ["x0", "x1", "x2", "x3"].iter().enumerate() {
            sheet = sheet.net(net, &[&format!("R.a[{place}]")]);
        }
        sheet.probe(&[
            "N.q",
            "J.bus",
            "M.y",
            "M1.y",
            "D.y[0]",
            "D.y[1]",
            "D.y[2]",
            "D.y[3]",
            "E.y[0]",
            "E.y[1]",
            "E.y[2]",
            "E.y[3]",
            "R.y",
            "R.valid",
            "A.sum",
            "A.carry_out",
            "S.difference",
            "S.borrow_out",
            "U.equal",
            "U.less",
            "U.greater",
            "V.less",
            "V.greater",
            "W.sum",
            "W.carry_out",
        ])
    }
}

#[test]
fn the_parts_with_no_memory_give_their_tables_over_splitters_and_joiners() {
    let curves = Curves::of(Combinational::sheet().drawing.design, "2m");
    let mut seen = std::collections::BTreeSet::new();
    for place in 0..16 {
        let now = Moment {
            curves: &curves,
            time: (f64::from(place) + 0.5) * 125e-6,
        };
        let n = now.number("N.q");
        seen.insert(n);
        let [x0, x1, x2, x3] = [0, 1, 2, 3].map(|bit| (n >> bit) & 1 == 1);
        let (a, b) = (n & 3, n >> 2);
        let ones = u8::from(x0) + u8::from(x1) + u8::from(x2);
        assert_eq!(now.level("G1.y"), !(x0 && x1 && x2), "NAND of {n}");
        assert_eq!(now.level("G2.y"), !(x0 || x1 || x2), "NOR of {n}");
        assert_eq!(now.level("G3.y"), ones % 2 == 1, "XOR of {n}");
        assert_eq!(now.level("G4.y"), ones % 2 == 0, "XNOR of {n}");
        assert_eq!(now.number("J.bus"), n, "split, sliced and joined");
        assert_eq!(now.number("M.y"), [a, b, 3, 1][b as usize], "multiplexer of {n}");
        assert_eq!(
            now.level("M1.y"),
            if x3 { x1 } else { x0 },
            "multiplexer of one bit, {n}"
        );
        for out in 0..4 {
            assert_eq!(
                now.level(&format!("D.y[{out}]")),
                x0 && a == out,
                "demultiplexer {out} of {n}"
            );
            assert_eq!(now.level(&format!("E.y[{out}]")), a != out, "decoder {out} of {n}");
        }
        let highest = [x3, x2, x1, x0]
            .iter()
            .position(|each| *each)
            .map_or(0, |found| 3 - found as u64);
        assert_eq!(
            (now.number("R.y"), now.level("R.valid")),
            (highest, n != 0),
            "encoder of {n}"
        );
        let carry = u64::from(x0);
        assert_eq!(now.number("A.sum"), (a + b + carry) % 4, "sum of {n}");
        assert_eq!(now.level("A.carry_out"), a + b + carry > 3, "carry of {n}");
        assert_eq!(now.number("S.difference"), (8 + a - b - carry) % 4, "difference of {n}");
        assert_eq!(now.level("S.borrow_out"), a < b + carry, "borrow of {n}");
        assert_eq!(
            [now.level("U.equal"), now.level("U.less"), now.level("U.greater")],
            [a == b, a < b, a > b],
            "comparison of {n}"
        );
        // Two bits in two's complement: 0, 1, -2, -1.
        let signed = |value: u64| [0_i8, 1, -2, -1][value as usize];
        assert_eq!(now.level("V.less"), signed(a) < signed(b), "signed, {n}");
        assert_eq!(now.level("V.greater"), signed(a) > signed(b), "signed, {n}");
        assert_eq!((now.number("W.sum"), now.level("W.carry_out")), (0, true), "32 bits");
    }
    assert_eq!(seen.len(), 16, "every pattern");
}

/// Parts with a memory on a clock whose edges are at 0.5 ms and each millisecond after, their inputs given by patterns
/// that change between the edges; beside them a copy of some on a clock that is high from the start; and a counter into
/// a ladder.
struct Sequential;

impl Sequential {
    fn pattern(sheet: Sheet, name: &str, levels: &str) -> Sheet {
        sheet
            .part(name, "bit-pattern", &[("pattern", levels), ("repeat", "false")])
            .net(&name.to_lowercase(), &[&format!("{name}.q")])
    }

    fn sheet() -> Sheet {
        let mut sheet = Sheet::new()
            .part("K", "clock", &[("delay", "500u")])
            .part("H", "logic-constant", &[("level", "High")])
            .part("L", "logic-constant", &[("level", "Low")])
            .net("tick", &["K.q"])
            .net("high", &["H.q"])
            .net("low", &["L.q"]);
        // Per edge:                        12345678
        sheet = Sequential::pattern(sheet, "P1", "01100110");
        sheet = Sequential::pattern(sheet, "P2", "00110101");
        sheet = Sequential::pattern(sheet, "P3", "00001000");
        sheet = Sequential::pattern(sheet, "P4", "00000010");
        sheet = Sequential::pattern(sheet, "P5", "00010000");
        let three = [("bits", "3")];
        sheet = sheet
            .part("C", "counter", &[("bits", "3"), ("counts_to", "5"), ("start", "2")])
            .net("tick", &["C.clk"])
            .net("low", &["C.reset"])
            .net("high", &["C.enable", "C.up"])
            .part("W", "counter-load", &three)
            .part("S", "bus-constant", &[("bits", "3"), ("value", "6")])
            .net("tick", &["W.clk"])
            .net("low", &["W.reset", "W.up"])
            .net("high", &["W.enable"])
            .net("p3", &["W.load"])
            .net("six", &["S.q", "W.data"])
            // Counts up to 5 and is loaded with 6: above its limit, the next edge goes around.
            .part("X", "counter-load", &[("bits", "3"), ("counts_to", "5")])
            .net("tick", &["X.clk"])
            .net("low", &["X.reset"])
            .net("high", &["X.enable", "X.up"])
            .net("p3", &["X.load"])
            .net("six", &["X.data"])
            .part("G", "register", &three)
            .net("counted", &["C.q", "G.d"])
            .net("tick", &["G.clk"])
            .net("p1", &["G.enable"])
            .net("p4", &["G.reset"])
            .part("SH", "shift-register", &[("bits", "4")])
            .part("SL", "shift-register", &[("bits", "4"), ("direction", "ToLow")])
            .net("p1", &["SH.serial", "SL.serial"])
            .net("tick", &["SH.clk", "SL.clk"])
            .net("low", &["SH.reset", "SL.reset"])
            .part("JK", "jk-flip-flop", &[])
            .net("p1", &["JK.j"])
            .net("p2", &["JK.k"])
            .net("tick", &["JK.clk"])
            .net("low", &["JK.reset"])
            .part("TF", "t-flip-flop", &[])
            .net("p1", &["TF.t"])
            .net("tick", &["TF.clk"])
            .net("p4", &["TF.reset"])
            .part("DE", "d-flip-flop-enable-set", &[])
            .net("p1", &["DE.d"])
            .net("p2", &["DE.enable"])
            .net("tick", &["DE.clk"])
            .net("p3", &["DE.set"])
            .net("p4", &["DE.reset"])
            .part("SR", "sr-latch", &[])
            .net("p1", &["SR.s"])
            .net("p5", &["SR.r"])
            .net("p2", &["SR.enable"])
            .part("DL", "d-latch", &[])
            .net("p1", &["DL.d"])
            .net("p2", &["DL.enable"])
            .part("PR", "pseudo-random", &[("length", "3")])
            .net("tick", &["PR.clk"])
            // Held high from the start: no edge, so nothing moves.
            .part("C0", "counter", &[("start", "5")])
            .part("T0", "t-flip-flop", &[])
            .part("R0", "pseudo-random", &[("length", "3")])
            .part("E0", "edge-detector", &[("width", "10m")])
            .part("M0", "monostable", &[("width", "10m")])
            .net(
                "high",
                &[
                    "C0.clk",
                    "C0.enable",
                    "C0.up",
                    "T0.t",
                    "T0.clk",
                    "R0.clk",
                    "E0.a",
                    "M0.trigger",
                ],
            )
            .net("low", &["C0.reset", "T0.reset"])
            .part("O", "one-shot", &[("starts_at", "1m"), ("width", "200u")])
            .part("LONG", "one-shot", &[("starts_at", "3m"), ("width", "1m")])
            .part("DT", "delay-line", &[("delay", "500u")])
            .part("DI", "delay-line", &[("delay", "500u"), ("kind", "DropShort")])
            .part("DO", "or", &[])
            .net("pulses", &["O.q", "DO.a[0]"])
            .net("longer", &["LONG.q", "DO.a[1]"])
            .net("both", &["DO.y", "DT.a", "DI.a"])
            .part("ED", "edge-detector", &[("edge", "Falling"), ("width", "100u")])
            .net("tick", &["ED.a"])
            .part("MO", "monostable", &[("width", "1.2m")])
            .net("tick", &["MO.trigger"]);
        // A pulse shorter than the delay, and edges closer than the delay: each edge keeps its own pulse.
        sheet = sheet
            .part(
                "E2",
                "edge-detector",
                &[("edge", "Both"), ("width", "100u"), ("delay", "2.5m")],
            )
            .net("pulses", &["E2.a"])
            .part("M2", "monostable", &[("width", "300u"), ("delay", "2.5m")])
            .net("tick", &["M2.trigger"]);
        // A counter of 4 bits into an R-2R ladder through logic outputs of next to no resistance.
        sheet = sheet
            .part("N", "counter", &[])
            .net("tick", &["N.clk"])
            .net("low", &["N.reset"])
            .net("high", &["N.enable", "N.up"])
            .part("O4", "bus-splitter", &[("bits", "4"), ("groups", "1,1,1,1")])
            .net("code", &["N.q", "O4.bus"])
            .part("RT", "resistor", &[("r", "2k")])
            .net("gnd", &["RT.n"])
            .net("n0", &["RT.p"]);
        for bit in 0..4 {
            let (driver, arm, series) = (format!("X{bit}"), format!("RA{bit}"), format!("RS{bit}"));
            sheet = sheet
                .part(&driver, "logic-output", &[("output_resistance", "1m")])
                .net(&format!("b{bit}"), &[&format!("O4.y[{bit}]"), &format!("{driver}.d")])
                .net(&format!("v{bit}"), &[&format!("{driver}.y")]);
            sheet = sheet
                .part(&arm, "resistor", &[("r", "2k")])
                .net(&format!("v{bit}"), &[&format!("{arm}.p")])
                .net(&format!("n{bit}"), &[&format!("{arm}.n")]);
            if bit < 3 {
                sheet = sheet
                    .part(&series, "resistor", &[("r", "1k")])
                    .net(&format!("n{bit}"), &[&format!("{series}.p")])
                    .net(&format!("n{}", bit + 1), &[&format!("{series}.n")]);
            }
        }
        sheet.probe(&[
            "C.q",
            "C.carry",
            "W.q",
            "X.q",
            "X.carry",
            "G.q",
            "SH.q",
            "SH.serial_out",
            "SL.q",
            "SL.serial_out",
            "JK.q",
            "TF.q",
            "DE.q",
            "SR.q",
            "DL.q",
            "PR.q",
            "C0.q",
            "T0.q",
            "R0.q",
            "E0.y",
            "M0.q",
            "DO.y",
            "DT.y",
            "DI.y",
            "ED.y",
            "MO.q",
            "N.q",
            "RA3.n",
            "E2.y",
            "M2.q",
        ])
    }
}

#[test]
fn the_parts_with_a_memory_follow_their_sequences_and_the_start_makes_no_edge() {
    let curves = Curves::of(Sequential::sheet().drawing.design, "8m");
    let at = |time: f64| Moment { curves: &curves, time };
    // After each edge, by the tables: the patterns above say what each input is at it.
    let columns: [(&str, [u64; 9]); 15] = [
        ("C.q", [2, 3, 4, 5, 0, 1, 2, 3, 4]),
        ("C.carry", [0, 0, 0, 1, 0, 0, 0, 0, 0]),
        ("W.q", [0, 7, 6, 5, 4, 6, 5, 4, 3]),
        ("X.q", [0, 1, 2, 3, 4, 6, 0, 1, 2]),
        ("X.carry", [0, 0, 0, 0, 0, 1, 0, 0, 0]),
        // Enabled at edges 2, 3, 6 and 7, cleared at 7: it takes what the counter showed before the edge.
        ("G.q", [0, 0, 3, 4, 4, 4, 1, 0, 0]),
        ("SH.q", [0, 0, 1, 3, 6, 12, 9, 3, 6]),
        ("SL.q", [0, 0, 8, 12, 6, 3, 9, 12, 6]),
        ("JK.q", [0, 0, 1, 0, 0, 0, 1, 1, 0]),
        ("TF.q", [0, 0, 1, 0, 0, 0, 1, 0, 0]),
        ("DE.q", [0, 0, 0, 1, 0, 1, 1, 0, 0]),
        ("PR.q", [0, 0, 1, 0, 1, 1, 1, 0, 0]),
        ("N.q", [0, 1, 2, 3, 4, 5, 6, 7, 8]),
        ("SH.serial_out", [0, 0, 0, 0, 0, 1, 1, 0, 0]),
        ("SL.serial_out", [0, 0, 0, 0, 0, 1, 1, 0, 0]),
    ];
    for (name, wanted) in columns {
        // Just after edge `edge`, at (edge - 0.2) ms, while its inputs still say what it took.
        let found: Vec<u64> = (0..9)
            .map(|edge| at((f64::from(edge) - 0.2).max(0.3) * 1e-3).number(name))
            .collect();
        assert_eq!(found, wanted, "{name} before the first edge and after each");
    }
    // The latches follow while enabled and keep while not: read between the changes of their inputs.
    let latched = |name: &str| -> Vec<u64> {
        (0..8)
            .map(|bit| at(f64::from(bit) * 1e-3 + 0.8e-3).number(name))
            .collect()
    };
    assert_eq!(latched("SR.q"), [0, 0, 1, 0, 0, 1, 1, 1]);
    assert_eq!(latched("DL.q"), [0, 0, 1, 0, 0, 1, 1, 0]);
    for (name, held) in [("C0.q", 5), ("T0.q", 0), ("R0.q", 0), ("E0.y", 0), ("M0.q", 0)] {
        assert!(
            curves
                .values(&Sheet::called(name))
                .iter()
                .all(|value| value.round() as u64 == held),
            "{name} is not moved by the start"
        );
    }
    // The times of the changes, in milliseconds.
    let edges = |name: &str| -> Vec<(f64, bool)> {
        let found = curves.edges(&Sheet::called(name));
        found
            .iter()
            .map(|(time, rises)| ((time * 1e4).round() / 10.0, *rises))
            .collect()
    };
    let pulses = [(1.0, true), (1.2, false), (3.0, true), (4.0, false)];
    assert_eq!(edges("DO.y"), pulses);
    assert_eq!(
        edges("DT.y"),
        pulses.map(|(time, rises)| (time + 0.5, rises)),
        "every pulse"
    );
    assert_eq!(edges("DI.y"), [(3.5, true), (4.5, false)], "the short pulse is dropped");
    assert_eq!(
        edges("ED.y")[..4],
        [(1.0, true), (1.1, false), (2.0, true), (2.1, false)]
    );
    // 1.2 ms from an edge, and not again from the one that comes while it is high.
    assert_eq!(
        edges("MO.q")[..4],
        [(0.5, true), (1.7, false), (2.5, true), (3.7, false)]
    );
    // `O` changes at 1 and at 1.2 ms; the clock rises each millisecond from 0.5 ms.
    assert_eq!(
        edges("E2.y")[..4],
        [(3.5, true), (3.6, false), (3.7, true), (3.8, false)]
    );
    assert_eq!(
        edges("M2.q")[..4],
        [(3.0, true), (3.3, false), (4.0, true), (4.3, false)]
    );
    for edge in [1, 5, 8] {
        let now = at((f64::from(edge) - 0.2) * 1e-3);
        let wanted = 5.0 * now.number("N.q") as f64 / 16.0;
        let found = curves.at(&Sheet::called("RA3.n"), now.time);
        assert!(
            (found - wanted).abs() < 1e-3,
            "the ladder at {edge}: {found} for {wanted}"
        );
    }
}

#[test]
fn joins_of_two_widths_and_shapes_that_do_not_add_up_are_told_and_a_sheet_of_buses_is_kept() {
    let sheet = Sheet::new()
        .part("N", "counter", &[("bits", "8")])
        .part("G", "register", &[("bits", "4")])
        .part("P", "bus-splitter", &[("groups", "4,3")])
        .part("T", "bit-select", &[("from", "5"), ("to", "2")])
        .part("K", "bus-constant", &[("bits", "4"), ("value", "1")])
        .part("B", "buffer", &[])
        .part("P2", "bus-splitter", &[("groups", "4294967295,9")])
        .net("wide", &["N.q", "G.d"])
        .net("four", &["K.q", "B.a"])
        .net("gnd", &["P.bus"]);
    let design = sheet.drawing.design;
    let issues: Vec<String> = Netlist::of(&design, Bench::catalog())
        .issues
        .into_iter()
        .map(|issue| issue.message)
        .collect();
    for wanted in [
        "`N.q` is 8 bits wide and `G.d` is 4 bits wide: a wire cannot join them; put Bus splitter between them",
        "`K.q` is 4 bits wide and `B.a` is 1 bit wide: a wire cannot join them; put Bus splitter between them",
    ] {
        assert!(issues.iter().any(|issue| issue == wanted), "{wanted}: {issues:#?}");
    }
    assert!(
        issues
            .iter()
            .any(|issue| issue.starts_with("`P.bus` is a digital input and a ground symbol")),
        "{issues:#?}"
    );
    let application = Bench::application();
    let folder = tempfile::tempdir().expect("a folder");
    let directory = Bench::project(application, folder.path(), "kept", &design);
    let kept = Bench::design(application, &directory);
    // Saving names and orders the parts; what each was given is what it was.
    let opened = kept["components"].as_array().expect("components");
    for component in &design.components {
        let found = opened.iter().find(|each| each["name"] == component.name);
        let params = found.map(|each| each["params"].clone());
        assert_eq!(
            params,
            serde_json::to_value(&component.params).ok(),
            "{}",
            component.name
        );
    }
    let checked = Bench::call(application, "analyze", serde_json::json!({ "design": design }));
    let told = checked.to_string();
    for wanted in [
        "P: the groups add up to 7 of 8 bits",
        "T: bits 5 to 2 are not bits of a bus of 8",
        "P2: the groups add up to 4294967304 of 8 bits",
    ] {
        assert!(told.contains(wanted), "{wanted}: {told}");
    }
    // A count the bits cannot hold is refused by name; a bus has its number in an operating point.
    for part in ["counter", "counter-load"] {
        let mut over = Sheet::new()
            .part("H", "logic-constant", &[("level", "High")])
            .part("N", part, &[("counts_to", "20")])
            .net("high", &["H.q", "N.clk", "N.reset", "N.enable", "N.up"]);
        if part == "counter-load" {
            over = over
                .net("high", &["N.load"])
                .part("D", "bus-constant", &[("bits", "4")])
                .net("data", &["D.q", "N.data"]);
        }
        let directory = Bench::project(application, folder.path(), part, &over.drawing.design);
        let start = Bench::call(
            application,
            "start_check",
            serde_json::json!({ "directory": directory }),
        );
        let answer = Bench::finish(application, &start);
        assert_eq!(answer["issues"][0]["element"], "N", "{part}: {answer}");
        let message = answer["issues"][0]["message"].as_str().expect("a message");
        assert!(
            message.ends_with("`counts_to` is 20: with 4 bits it goes up to 15"),
            "{answer}"
        );
    }
    let mut point = Sheet::new()
        .part("K", "bus-constant", &[("bits", "8"), ("value", "0x2A")])
        .probe(&["K.q"])
        .drawing
        .design;
    point.run.analysis = Analysis::Op;
    let directory = Bench::project(application, folder.path(), "point", &point);
    let read = Bench::result(application, &directory);
    assert_eq!(read["readings"][0]["value"], 42.0, "{read}");
}
