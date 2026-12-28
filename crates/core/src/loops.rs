//! The closed loops of parts with no memory in a drawing. At time 0 a part with a delay gives its settled output at
//! once, except on such a loop that does not settle by itself: there the delay is what starts it.

use std::collections::{BTreeMap, BTreeSet};

use serde::{Deserialize, Serialize};

use crate::catalog::Catalog;
use crate::design::{Component, Design};
use crate::netlist::{GROUND, Netlist, Terminal};
use crate::wire_types::Drivers;

/// A part with a delay on a closed loop.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Gate {
    /// Its name.
    pub part: String,
    /// The param that tells it that it is on a loop.
    pub told: String,
}

/// Parts that a value goes round, each reaching every other, at least one of them with a delay.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct ClosedLoop {
    /// The names of its parts.
    pub parts: BTreeSet<String>,
    /// Those with a delay.
    pub gates: Vec<Gate>,
    /// The nets its parts drive.
    pub nets: BTreeSet<String>,
    /// The places, among the loops of the drawing, of those that a value of this one reaches.
    pub feeds: BTreeSet<usize>,
}

/// A node of the way values go.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Node<'drawing> {
    /// A placed part.
    Part(&'drawing str),
    /// The nets of the analog circuit that are joined through parts, by the one that stands for them.
    Island(&'drawing str),
}

/// The ways of a drawing: from each output to the inputs on its net, and through the analog circuit from the parts that
/// drive it to the parts that read it.
struct Ways<'drawing> {
    /// The nets.
    netlist: &'drawing Netlist,
    /// The nets that are held at a voltage and join nothing: the ground, the supplies and what ideal sources hold
    /// against them.
    held: BTreeSet<&'drawing str>,
    /// The net that each analog net has been joined under.
    joined: BTreeMap<&'drawing str, &'drawing str>,
}

impl<'drawing> Ways<'drawing> {
    /// The net of `terminal`, when it is one of the analog circuit that joins what is on it.
    fn analog(&self, terminal: &Terminal, catalog: &Catalog) -> Option<&'drawing str> {
        let found = catalog.wire_types.of(&terminal.wire_type)?;
        let net = self.netlist.terminal_nets.get(&terminal.id)?.as_str();
        (found.drivers == Drivers::Any && !self.held.contains(net)).then_some(net)
    }

    /// The net that stands for those joined with `net`.
    fn island(&self, mut net: &'drawing str) -> &'drawing str {
        while let Some(next) = self.joined.get(net) {
            net = next;
        }
        net
    }

    /// Adds to the held nets those that the parts of `placed` which hold a voltage join to them.
    fn hold(&mut self, placed: &[(&Component, Vec<Terminal>)], catalog: &Catalog) {
        let sources: Vec<Vec<&'drawing str>> = placed
            .iter()
            .filter(|(component, _)| catalog.part(&component.part).is_some_and(|part| part.holds_voltage))
            .map(|(_, terminals)| {
                let nets = terminals
                    .iter()
                    .filter_map(|each| self.netlist.terminal_nets.get(&each.id));
                nets.map(String::as_str).collect()
            })
            .collect();
        let mut grew = true;
        while grew {
            grew = false;
            for nets in &sources {
                if nets.iter().any(|net| self.held.contains(net)) {
                    for net in nets {
                        grew |= self.held.insert(net);
                    }
                }
            }
        }
    }

    /// Joins the analog nets that one part is on.
    fn join(&mut self, nets: &[&'drawing str]) {
        for pair in nets.windows(2) {
            let (one, other) = (self.island(pair[0]), self.island(pair[1]));
            if one != other {
                self.joined.insert(one, other);
            }
        }
    }
}

/// The finder of closed loops.
pub(crate) struct Loops;

/// Where a value of each node can get to.
type Reach<'drawing> = BTreeMap<Node<'drawing>, BTreeSet<Node<'drawing>>>;

impl Loops {
    /// The closed loops of `design`, whose nets are `netlist`: of parts that a value leaves and comes back to through
    /// parts with no memory. A part keeps its memory by its data in the palette; every other one passes values on.
    pub(crate) fn of(design: &Design, netlist: &Netlist, catalog: &Catalog) -> Vec<ClosedLoop> {
        let supplies = catalog.palette.supplies.iter().map(|each| each.label.as_str());
        let mut ways = Ways {
            netlist,
            held: supplies.chain([GROUND]).collect(),
            joined: BTreeMap::new(),
        };
        let placed: Vec<(&Component, Vec<Terminal>)> = design
            .components
            .iter()
            .map(|component| (component, Netlist::terminals(component, catalog)))
            .collect();
        ways.hold(&placed, catalog);
        for (_, terminals) in &placed {
            let nets: Vec<&str> = terminals
                .iter()
                .filter_map(|terminal| ways.analog(terminal, catalog))
                .collect();
            ways.join(&nets);
        }
        let next = Loops::next(&placed, &ways, catalog);
        let reach: Reach<'_> = next.keys().map(|node| (*node, Loops::reach(*node, &next))).collect();
        let (mut loops, starts): (Vec<ClosedLoop>, Vec<Node<'_>>) =
            Loops::found(&placed, &reach, netlist, catalog).into_iter().unzip();
        for (place, found) in loops.iter_mut().enumerate() {
            let reached = reach.get(&starts[place]);
            let fed = starts
                .iter()
                .enumerate()
                .filter(|(other, start)| *other != place && reached.is_some_and(|reached| reached.contains(start)));
            found.feeds = fed.map(|(other, _)| other).collect();
        }
        loops
    }

    /// Each loop that has a part with a delay, with one of its nodes.
    fn found<'drawing>(
        placed: &'drawing [(&'drawing Component, Vec<Terminal>)],
        reach: &Reach<'drawing>,
        netlist: &Netlist,
        catalog: &Catalog,
    ) -> Vec<(ClosedLoop, Node<'drawing>)> {
        let mut grouped = BTreeSet::new();
        let mut found = Vec::new();
        for (component, _) in placed {
            let start = Node::Part(&component.name);
            let back = |node: &Node<'_>| reach.get(node).is_some_and(|each| each.contains(&start));
            if grouped.contains(&start) || !back(&start) {
                continue;
            }
            let members: BTreeSet<Node<'_>> = reach[&start].iter().copied().filter(back).collect();
            grouped.extend(members.iter().copied());
            let mut round = ClosedLoop::default();
            for (component, terminals) in placed {
                if !members.contains(&Node::Part(&component.name)) {
                    continue;
                }
                round.parts.insert(component.name.clone());
                let driven = terminals.iter().filter(|each| each.drives);
                let driven = driven.filter_map(|each| netlist.terminal_nets.get(&each.id));
                round.nets.extend(driven.cloned());
                let told = catalog.part(&component.part).and_then(|part| part.loop_param.clone());
                round.gates.extend(told.map(|told| Gate {
                    part: component.name.clone(),
                    told,
                }));
            }
            if !round.gates.is_empty() {
                found.push((round, start));
            }
        }
        found
    }

    /// Where a value goes from each node.
    fn next<'drawing>(
        placed: &'drawing [(&'drawing Component, Vec<Terminal>)],
        ways: &Ways<'drawing>,
        catalog: &Catalog,
    ) -> BTreeMap<Node<'drawing>, Vec<Node<'drawing>>> {
        let directed = |terminal: &Terminal| {
            let found = catalog.wire_types.of(&terminal.wire_type);
            found.is_some_and(|each| each.drivers == Drivers::One)
        };
        let mut readers: BTreeMap<&str, Vec<&str>> = BTreeMap::new();
        for (component, terminals) in placed {
            for terminal in terminals.iter().filter(|each| directed(each) && !each.drives) {
                if let Some(net) = ways.netlist.terminal_nets.get(&terminal.id) {
                    readers.entry(net).or_default().push(&component.name);
                }
            }
        }
        let mut next: BTreeMap<Node<'drawing>, Vec<Node<'drawing>>> = BTreeMap::new();
        for (component, terminals) in placed {
            let part = Node::Part(&component.name);
            let memory = catalog.part(&component.part).is_some_and(|found| found.memory);
            let island = terminals.iter().find_map(|terminal| ways.analog(terminal, catalog));
            let island = island.map(|net| Node::Island(ways.island(net)));
            let takes = terminals.iter().any(|each| directed(each) && !each.drives);
            if let Some(island) = island.filter(|_| takes && !memory) {
                next.entry(part).or_default().push(island);
            }
            if let Some(island) = island.filter(|_| terminals.iter().any(|each| directed(each) && each.drives)) {
                next.entry(island).or_default().push(part);
            }
            if memory {
                continue;
            }
            for terminal in terminals.iter().filter(|each| each.drives) {
                let net = ways.netlist.terminal_nets.get(&terminal.id);
                let read = net.and_then(|net| readers.get(net.as_str()));
                let read = read.into_iter().flatten().map(|name| Node::Part(name));
                next.entry(part).or_default().extend(read);
            }
        }
        next
    }

    /// The nodes that a way from `start` leads to.
    fn reach<'drawing>(
        start: Node<'drawing>,
        next: &BTreeMap<Node<'drawing>, Vec<Node<'drawing>>>,
    ) -> BTreeSet<Node<'drawing>> {
        let mut seen = BTreeSet::new();
        let mut open = vec![start];
        while let Some(node) = open.pop() {
            for &each in next.get(&node).into_iter().flatten() {
                if seen.insert(each) {
                    open.push(each);
                }
            }
        }
        seen
    }
}
