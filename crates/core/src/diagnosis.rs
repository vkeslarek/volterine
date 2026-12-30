//! A fault Piperine reports, said of the drawing: which parts and wires it names, a plain sentence for the codes that
//! have one, and Piperine's own text without the net names this application made up.

use std::collections::BTreeSet;

use crate::catalog::Catalog;
use crate::design::{Analysis, Design};
use crate::generator::GeneratedSource;
use crate::issue::Issue;
use crate::loops::Loops;
use crate::netlist::{NaturalOrder, Net, Netlist};
use crate::piperine::SimulationFault;

/// What a path of the generated top starts with.
const TOP: &str = "Top.";

/// The plain sentence of each code that has one, around what the fault concerns.
const SENTENCES: &[(&str, &str, &str)] = &[(
    "E0503",
    "These cannot be found: ",
    ". Often a missing ground or a loop of voltage sources.",
)];

/// The codes of values that change without end at one instant.
const RESTLESS: &[&str] = &["E0501", "E0506"];

/// The codes of a solution that was not found.
const UNSOLVED: &[&str] = &["E0503", "E0505"];

/// The code of values that each give the next at once, through parts that have no delay of their own.
const UNDELAYED: &str = "E0339";

/// The code of a param's value that its `where` condition does not allow.
const CONDITION: &str = "E0317";

/// The plain sentence of each code of a join or a drive: the drawing is checked for these before a run, so one that
/// comes from a run is said whole, on the element of its line.
const WIRING: &[(&str, &str)] = &[
    (
        "E0187",
        "A digital net here has no starting value: check that an output drives it.",
    ),
    ("E0220", "Two outputs drive one net: only one may."),
    ("E0242", "Two outputs drive one signal net: only one may."),
    (
        "E0250",
        "Terminals of different types are joined: a converter has to stand between them.",
    ),
    ("E0251", "Terminals of kinds that do not fit are joined."),
];

/// What the message of a periodic steady state that failed has from the simulator.
const PERIODIC: &str = "the pss analysis failed:";

/// The faults of a run of one drawing.
pub(crate) struct Diagnosis<'a> {
    /// The drawing that ran.
    design: &'a Design,
    /// Its nets.
    netlist: &'a Netlist,
    /// The source that ran: the element that wrote each line, and the meters' names.
    source: &'a GeneratedSource,
    /// The ways of its values.
    loops: Loops,
    /// The parts that switch by themselves, each with its model.
    switching: Vec<(String, String)>,
    /// What the params of each part are called and mean.
    catalog: Option<&'a Catalog>,
}

/// What a text names on the drawing.
#[derive(Default)]
struct Named<'a> {
    /// The components, once each.
    parts: Vec<String>,
    /// The nets.
    nets: Vec<&'a Net>,
}

impl<'a> Diagnosis<'a> {
    /// The faults of a run of `design`, whose nets are `netlist` and which ran `source`.
    pub(crate) fn new(design: &'a Design, netlist: &'a Netlist, source: &'a GeneratedSource) -> Diagnosis<'a> {
        Diagnosis {
            design,
            netlist,
            source,
            loops: Loops::default(),
            switching: Vec::new(),
            catalog: None,
        }
    }

    /// The same, told the closed loops of the drawing by `loops`.
    pub(crate) fn with_loops(self, loops: Loops) -> Diagnosis<'a> {
        Diagnosis { loops, ..self }
    }

    /// The same, told which parts switch by themselves, each with its model.
    pub(crate) fn with_switching(self, switching: Vec<(String, String)>) -> Diagnosis<'a> {
        Diagnosis { switching, ..self }
    }

    /// The same, told the params of its parts by `catalog`.
    pub(crate) fn with_catalog(self, catalog: &'a Catalog) -> Diagnosis<'a> {
        Diagnosis {
            catalog: Some(catalog),
            ..self
        }
    }

    /// What is said of `fault` when a value is outside what its param allows: the part, the field and what the field
    /// takes.
    fn outside(&self, fault: &SimulationFault) -> Option<String> {
        if fault.code.as_deref() != Some(CONDITION) && !fault.message.contains(CONDITION) {
            return None;
        }
        let (_, path) = fault.message.split_once(&format!("`{TOP}"))?;
        let (name, param) = path.split_once('`')?.0.split_once('.')?;
        let model = &self.design.component(name)?.model;
        let spec = self.catalog?.module(model)?.param(param)?;
        Some(format!(
            "{name}: {} does not take this value. {}",
            spec.title, spec.description
        ))
    }

    /// What is said of a periodic run that failed with parts that switch by themselves on the sheet.
    fn unsettled(&self) -> String {
        let named: Vec<String> = self
            .switching
            .iter()
            .map(|(name, model)| format!("{name} (a {model})"))
            .collect();
        let switches = if named.len() == 1 { "switches" } else { "switch" };
        format!(
            "No periodic state was found. {} {switches} by itself, and Piperine finds none with most of what does: \
             use a long transient.",
            named.join(", ")
        )
    }

    /// `fault` as it is shown.
    pub(crate) fn issue(&self, fault: &SimulationFault) -> Issue {
        let mut named = Named::default();
        for text in fault.names.iter().chain([&fault.message]) {
            self.read(text, &mut named);
        }
        let by_line = fault
            .line
            .and_then(|line| self.source.line_elements.get(line.checked_sub(1)?)?.clone());
        let periodic = fault.message.contains(PERIODIC) && !self.switching.is_empty();
        if periodic {
            named.parts = self.switching.iter().map(|(name, _)| name.clone()).collect();
        }
        let element = by_line.or_else(|| named.parts.first().cloned());
        let mut what: Vec<String> = Vec::new();
        for said in fault.names.iter().filter_map(|name| self.said(name)) {
            if !what.contains(&said) {
                what.push(said);
            }
        }
        let sentence = SENTENCES
            .iter()
            .find(|(code, ..)| fault.code.as_deref() == Some(*code))
            .filter(|_| !what.is_empty());
        let own = self.unnamed(&fault.message);
        let wiring = WIRING.iter().find(|(code, _)| fault.code.as_deref() == Some(*code));
        let restless = Diagnosis::is_restless(fault);
        let undelayed = fault.code.as_deref() == Some(UNDELAYED) || fault.message.contains(UNDELAYED);
        let unsolved = self.unsolved(fault, &named);
        let outside = self.outside(fault);
        let (message, detail) = match (sentence, wiring) {
            _ if outside.is_some() => (outside.unwrap_or_default(), Some(own)),
            _ if unsolved.is_some() => (unsolved.unwrap_or_default(), Some(own)),
            _ if periodic => (self.unsettled(), Some(own)),
            _ if undelayed && !named.parts.is_empty() => (Diagnosis::undelayed(named.parts.clone()), Some(own)),
            _ if restless && !named.parts.is_empty() => (self.restless(fault, &mut named.parts), Some(own)),
            (Some((_, before, after)), _) => (format!("{before}{}{after}", what.join("; ")), Some(own)),
            (None, Some((_, said))) => (said.to_string(), Some(own)),
            (None, None) => (own, None),
        };
        let mut wires: Vec<usize> = named.nets.iter().flat_map(|net| net.wires.iter().copied()).collect();
        wires.sort_unstable();
        wires.dedup();
        Issue {
            at: element
                .as_ref()
                .and_then(|name| self.design.component(name))
                .map(|component| component.at),
            element,
            parts: named.parts,
            wires,
            detail,
            ..Issue::sheet(message)
        }
    }

    /// What the types of the nets that `fault` names say of a solution not found, when one of them says something.
    fn unsolved(&self, fault: &SimulationFault, named: &Named<'a>) -> Option<String> {
        let found = |code: &&str| fault.code.as_deref() == Some(*code) || fault.message.contains(code);
        if !UNSOLVED.iter().any(found) {
            return None;
        }
        let said = |net: &&Net| self.source.unsolved.get(&net.name);
        let sentence = named.nets.iter().find_map(said)?;
        let names = named.nets.iter().filter(|net| said(net) == Some(sentence)).map(|net| {
            if net.made {
                net.terminals.join(" and ")
            } else {
                format!("`{}`", net.name)
            }
        });
        Some(sentence.replace("{nets}", &names.collect::<Vec<_>>().join(", ")))
    }

    /// What is said of a loop through `parts` none of which has a delay to give it.
    fn undelayed(mut parts: Vec<String>) -> String {
        parts.sort_by_key(|name| NaturalOrder::key(name));
        let (feed, own) = if parts.len() == 1 {
            ("feeds itself", "it has no delay")
        } else {
            ("feed one another", "none of them has a delay")
        };
        format!(
            "{} {feed} without time passing, and {own}: put a buffer with a delay, such as 10n, in the loop.",
            parts.join(", ")
        )
    }

    /// What is said of `fault`, of values that change without end at one instant, on `parts`: that they are on a loop,
    /// or fed by one, only when they are.
    fn restless(&self, fault: &SimulationFault, parts: &mut Vec<String>) -> String {
        let named = Diagnosis::places(&self.loops, &[fault]);
        // The fault names what kept changing: every part of the loop it lies on is told.
        for round in self.loops.rounds(&BTreeSet::new()) {
            if !round.is_disjoint(&named) {
                let names = round.iter().map(|place| &self.loops.place(*place).name);
                let more: Vec<String> = names
                    .filter(|name| !name.is_empty() && !parts.contains(name))
                    .cloned()
                    .collect();
                parts.extend(more);
            }
        }
        parts.sort_by_key(|name| NaturalOrder::key(name));
        let keep = if parts.len() == 1 { "keeps" } else { "keep" };
        let parts = parts.join(", ");
        let reached = |held: &BTreeSet<usize>| {
            let rounds = self.loops.rounds(held);
            let mut beyond = rounds.iter().map(|round| self.loops.beyond(round, held));
            beyond.any(|beyond| !beyond.is_disjoint(&named))
        };
        if !reached(&BTreeSet::new()) {
            format!(
                "The simulator gave up before the values settled, {parts} still changing. There is no loop here: at one \
                 instant it follows only so many logic outputs and inputs one after another. Make the chain shorter."
            )
        } else if reached(&self.loops.delayed()) {
            format!(
                "{parts} {keep} changing without time passing. No part of this loop has a delay: {}.",
                self.delaying(&named)
            )
        } else {
            format!(
                "{parts} {keep} changing without time passing. This loop was found no resting state: {}.",
                self.starting(&named)
            )
        }
    }

    /// What can be done about a loop with a delay that was found no resting state: a transient starts one that has a
    /// part able to hold its level through the start; otherwise such a part needs a delay.
    fn starting(&self, named: &BTreeSet<usize>) -> String {
        let rounds = self.loops.rounds(&BTreeSet::new());
        let on_loop = rounds.iter().filter(|round| !round.is_disjoint(named)).flatten();
        let on_loop: Vec<_> = on_loop.map(|place| self.loops.place(*place)).collect();
        let started = on_loop.iter().any(|place| place.hold.is_some());
        if started && self.design.run.analysis != Analysis::Transient {
            return "run it as a transient, which starts it".to_string();
        }
        let holders = on_loop.iter().filter(|place| place.can_hold && place.delay <= 0.0);
        let mut holders: Vec<&str> = holders.map(|place| place.name.as_str()).collect();
        holders.sort_by_key(|name| NaturalOrder::key(name));
        match holders.split_last() {
            // A Buffer is one bit wide: a loop of buses alone takes a part that works with numbers or buses.
            None if rounds
                .iter()
                .any(|round| !round.is_disjoint(named) && self.loops.has_narrow(round)) =>
            {
                "put a Buffer with a delay, such as 10n, in the loop, which can start it".to_string()
            }
            None => {
                "put a Unit delay on one of its signals or a Register on one of its buses, which pass a value on only \
                     at their time"
                    .to_string()
            }
            Some((only, [])) => format!("type a delay, such as 10n, in {only}, which can start it"),
            Some((last, others)) => {
                let others = others.join(", ");
                format!("type a delay, such as 10n, in {others} or {last}, which can start it")
            }
        }
    }

    /// What a person can do to give the loop through `named` a delay: type one in a part of it that takes one, else
    /// put in a part that has one.
    fn delaying(&self, named: &BTreeSet<usize>) -> String {
        let rounds = self.loops.rounds(&BTreeSet::new());
        let on_loop = rounds.iter().filter(|round| !round.is_disjoint(named)).flatten();
        let takers = on_loop
            .map(|place| self.loops.place(*place))
            .filter(|place| place.takes_delay);
        let mut takers: Vec<&str> = takers.map(|place| place.name.as_str()).collect();
        takers.sort_by_key(|name| NaturalOrder::key(name));
        match takers.split_last() {
            None => "put a part with a delay in it, such as a Unit delay on one of its signals".to_string(),
            Some((only, [])) => format!("type one, such as 10n, in {only}"),
            Some((last, others)) => format!("type one, such as 10n, in {} or {last}", others.join(", ")),
        }
    }

    /// The places of `loops` that `faults` name.
    pub(crate) fn places(loops: &Loops, faults: &[&SimulationFault]) -> BTreeSet<usize> {
        let texts = faults
            .iter()
            .flat_map(|fault| fault.names.iter().chain([&fault.message]));
        loops.named(
            &texts
                .flat_map(|text| Diagnosis::paths(text))
                .map(|(first, _)| first)
                .collect(),
        )
    }

    /// Whether `fault` is of values that change without end at one instant.
    pub(crate) fn is_restless(fault: &SimulationFault) -> bool {
        RESTLESS
            .iter()
            .any(|code| fault.code.as_deref() == Some(*code) || fault.message.contains(code))
    }

    /// The paths under the top that `text` holds, each as its first name and what follows.
    fn paths(text: &str) -> impl Iterator<Item = (&str, &str)> {
        text.split(TOP).skip(1).map(|rest| {
            let end = rest
                .find(|each: char| !each.is_ascii_alphanumeric() && each != '_' && each != '.')
                .unwrap_or(rest.len());
            let path = rest[..end].trim_end_matches('.');
            path.split_once('.').unwrap_or((path, ""))
        })
    }

    /// The net called `name` in the source.
    fn net(&self, name: &str) -> Option<&'a Net> {
        let behind = self
            .metered(name)
            .and_then(|terminal| self.netlist.terminal_nets.get(terminal));
        let name = behind.map_or(name, String::as_str);
        self.netlist.nets.iter().find(|net| net.name == name)
    }

    /// The terminal whose meter or meter's net is `name`.
    fn metered(&self, name: &str) -> Option<&'a str> {
        let found = self
            .source
            .meters
            .iter()
            .find(|meter| meter.instance == name || meter.metered == name);
        found.map(|meter| meter.terminal.as_str())
    }

    /// The element that wrote the instance `name`, for one that is not called as its element is: one of the several
    /// that a part is written as.
    fn writer(&self, name: &str) -> Option<&'a str> {
        let declared = format!("let {name} = ");
        let line = self
            .source
            .text
            .lines()
            .position(|line| line.trim_start().starts_with(&declared))?;
        self.source.line_elements.get(line)?.as_deref()
    }

    /// Adds what `text` names: a part with the net of the terminal named, or a net with its parts.
    fn read(&self, text: &str, named: &mut Named<'a>) {
        for (first, port) in Diagnosis::paths(text) {
            // A meter and its net are the terminal they are in series with.
            let (first, port) = match self.metered(first).and_then(|terminal| terminal.split_once('.')) {
                Some(terminal) => terminal,
                None => (first, port),
            };
            let (parts, net) = if self.design.component(first).is_some() {
                let net = self.netlist.terminal_nets.get(&format!("{first}.{port}"));
                (vec![first.to_string()], net.and_then(|name| self.net(name)))
            } else if let Some(net) = self.net(first) {
                let owners = net.terminals.iter().filter_map(|id| id.split('.').next());
                (owners.map(str::to_string).collect(), Some(net))
            } else if let Some(part) = self.writer(first) {
                (vec![part.to_string()], None)
            } else {
                continue;
            };
            for part in parts {
                if !named.parts.contains(&part) {
                    named.parts.push(part);
                }
            }
            if let Some(net) = net
                && !named.nets.iter().any(|other| other.name == net.name)
            {
                named.nets.push(net);
            }
        }
    }

    /// One name of a diagnosis in the words of the drawing; none when it names nothing of it.
    fn said(&self, name: &str) -> Option<String> {
        let mut named = Named::default();
        self.read(name, &mut named);
        if name.starts_with("flow ") {
            let part = named.parts.first()?;
            return Some(format!("the current of {part}"));
        }
        let net = named.nets.first()?;
        Some(if net.made {
            format!("the voltage at {}", net.terminals.join(" and "))
        } else {
            format!("the voltage of `{}`", net.name)
        })
    }

    /// `text` as the drawing names things: without the top before a name, and without the net names made up here, so that
    /// a node is left with its pins and any other mention says a terminal.
    fn unnamed(&self, text: &str) -> String {
        let mut said = String::new();
        let mut rest = text;
        while let Some(start) = rest.find(TOP) {
            said.push_str(&rest[..start]);
            let after = &rest[start + TOP.len()..];
            let end = after
                .find(|each: char| !each.is_ascii_alphanumeric() && each != '_')
                .unwrap_or(after.len());
            let name = &after[..end];
            let made = self.net(name).filter(|net| net.made || self.metered(name).is_some());
            rest = &after[end..];
            match made {
                Some(_) if rest.starts_with(" (") => {
                    said.truncate(said.trim_end().len());
                    rest = &rest[1..];
                    said.push(' ');
                }
                Some(net) => {
                    said.push_str("the net of ");
                    said.push_str(&net.called());
                }
                None => said.push_str(name),
            }
        }
        said.push_str(rest);
        said
    }
}

#[cfg(test)]
mod tests {
    use super::{Diagnosis, WIRING};
    use crate::design::Design;
    use crate::netlist::Netlist;
    use crate::piperine::Piperine;

    /// Sources Piperine refuses for a join or a drive, each with its code. The drawing is checked for these before a
    /// run, so they are written here by hand.
    struct Refused;

    impl Refused {
        /// The modules every source has.
        const PARTS: &str = "use std::spice::passive::Resistor;\n\
            module Gives(out q: Bit) { q = true; }\n\
            module Takes(in a: Bit) {}\n\
            module Wide(in a: Bit<UInt<4>>) {}\n\
            module Level(y: VSignal) {}\n\
            analog for Level { v(y) +> 1.0; }\n";

        /// Each code with the body of a top that earns it.
        const BODIES: &[(&str, &str)] = &[
            ("E0187", "signal n: Bit; let u = Takes(n);"),
            ("E0220", "signal n: Bit; let a = Gives(n); let b = Gives(n);"),
            ("E0242", "signal n: VSignal; let a = Level(n); let b = Level(n);"),
            (
                "E0250",
                "signal n: Bit; let a = Gives(n); let r = Resistor(n, gnd) { r: 1k };",
            ),
            ("E0251", "signal n: Bit; let a = Gives(n); let w = Wide(n);"),
        ];

        /// The faults Piperine finds in a project whose top is `body`.
        fn faults(body: &str) -> Vec<crate::piperine::SimulationFault> {
            let folder = tempfile::tempdir().expect("a folder");
            std::fs::create_dir(folder.path().join("src")).expect("a folder");
            let manifest = "[package]\nname = \"wiring\"\nversion = \"0.1.0\"\n\n[run.main]\ntop = \"Top\"\n\
                            analysis = \"op\"\n";
            std::fs::write(folder.path().join("Piperine.toml"), manifest).expect("written");
            let source = format!("{}pub module Top() {{ {body} }}\n", Refused::PARTS);
            std::fs::write(folder.path().join("src/lib.msl"), source).expect("written");
            Piperine::check(folder.path()).err().unwrap_or_default()
        }
    }

    #[test]
    fn a_fault_of_wiring_from_the_simulator_is_said_in_plain_words() {
        assert_eq!(Refused::BODIES.len(), WIRING.len());
        let (design, netlist) = (Design::empty(), Netlist::default());
        let source = crate::generator::GeneratedSource::default();
        for (code, body) in Refused::BODIES {
            let faults = Refused::faults(body);
            let fault = faults
                .iter()
                .find(|fault| fault.code.as_deref() == Some(*code))
                .unwrap_or_else(|| panic!("{code}: {faults:?}"));
            let issue = Diagnosis::new(&design, &netlist, &source).issue(fault);
            let (_, said) = WIRING.iter().find(|(known, _)| known == code).expect("a sentence");
            assert_eq!(issue.message, *said, "{code}");
            assert!(issue.detail.is_some_and(|detail| !detail.is_empty()), "{code}");
        }
    }
}
