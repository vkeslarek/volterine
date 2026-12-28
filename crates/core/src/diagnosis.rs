//! A fault Piperine reports, said of the drawing: which parts and wires it names, a plain sentence for the codes that
//! have one, and Piperine's own text without the net names this application made up.

use crate::design::Design;
use crate::generator::GeneratedSource;
use crate::issue::Issue;
use crate::netlist::{Net, Netlist};
use crate::piperine::SimulationFault;

/// What a path of the generated top starts with.
const TOP: &str = "Top.";

/// The plain sentence of each code that has one, around what the fault concerns.
const SENTENCES: &[(&str, &str, &str)] = &[(
    "E0503",
    "These cannot be found: ",
    ". Often a missing ground or a loop of voltage sources.",
)];

/// The faults of a run of one drawing.
pub(crate) struct Diagnosis<'a> {
    /// The drawing that ran.
    design: &'a Design,
    /// Its nets.
    netlist: &'a Netlist,
    /// The source that ran: the element that wrote each line, and the meters' names.
    source: &'a GeneratedSource,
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
        }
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
        let (message, detail) = match sentence {
            Some((_, before, after)) => (format!("{before}{}{after}", what.join("; ")), Some(own)),
            None => (own, None),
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

    /// `text` without the net names made up here: a node is left with its pins, any other mention says a terminal.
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
                None => {
                    said.push_str(TOP);
                    said.push_str(&after[..end]);
                }
            }
        }
        said.push_str(rest);
        said
    }
}
