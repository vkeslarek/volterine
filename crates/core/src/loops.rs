//! Which parts of a drawing are on a closed loop of parts with no memory. At time 0 a part with a delay gives its
//! settled output at once, except on such a loop: nothing there is settled, and the delay is what starts it.

use std::collections::{BTreeMap, BTreeSet};

use crate::catalog::Catalog;
use crate::design::{Component, Design};
use crate::netlist::{GROUND, Netlist, Terminal};
use crate::wire_types::Drivers;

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
    /// The names of the supplies, which join nothing, as the ground does.
    supplies: BTreeSet<&'drawing str>,
    /// The net that each analog net has been joined under.
    joined: BTreeMap<&'drawing str, &'drawing str>,
}

impl<'drawing> Ways<'drawing> {
    /// The net of `terminal`, when it is one of the analog circuit that joins what is on it.
    fn analog(&self, terminal: &Terminal, catalog: &Catalog) -> Option<&'drawing str> {
        let found = catalog.wire_types.of(&terminal.wire_type)?;
        let net = self.netlist.terminal_nets.get(&terminal.id)?.as_str();
        let fixed = net == GROUND || self.supplies.contains(net);
        (found.drivers == Drivers::Any && !fixed).then_some(net)
    }

    /// The net that stands for those joined with `net`.
    fn island(&self, mut net: &'drawing str) -> &'drawing str {
        while let Some(next) = self.joined.get(net) {
            net = next;
        }
        net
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

/// The parts on closed loops.
pub(crate) struct Loops;

impl Loops {
    /// The names of the parts of `design`, whose nets are `netlist`, that a value leaves and comes back to through
    /// parts with no memory. A part keeps its memory by its data in the palette; every other one passes values on.
    pub(crate) fn of(design: &Design, netlist: &Netlist, catalog: &Catalog) -> BTreeSet<String> {
        let supplies = catalog.palette.supplies.iter().map(|each| each.label.as_str());
        let mut ways = Ways {
            netlist,
            supplies: supplies.collect(),
            joined: BTreeMap::new(),
        };
        let placed: Vec<(&Component, Vec<Terminal>)> = design
            .components
            .iter()
            .map(|component| (component, Netlist::terminals(component, catalog)))
            .collect();
        for (_, terminals) in &placed {
            let nets: Vec<&str> = terminals
                .iter()
                .filter_map(|terminal| ways.analog(terminal, catalog))
                .collect();
            ways.join(&nets);
        }
        let next = Loops::next(&placed, &ways, catalog);
        placed
            .iter()
            .map(|(component, _)| component.name.as_str())
            .filter(|name| Loops::returns(Node::Part(name), &next))
            .map(str::to_string)
            .collect()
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

    /// Whether a way from `start` leads back to it.
    fn returns(start: Node<'_>, next: &BTreeMap<Node<'_>, Vec<Node<'_>>>) -> bool {
        let mut seen = BTreeSet::new();
        let mut open = vec![start];
        while let Some(node) = open.pop() {
            for &each in next.get(&node).into_iter().flatten() {
                if each == start {
                    return true;
                }
                if seen.insert(each) {
                    open.push(each);
                }
            }
        }
        false
    }
}
