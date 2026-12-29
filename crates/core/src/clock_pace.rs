//! Whether the parts that keep a value keep pace with their clocks, where the drawing says how fast those are.

use std::collections::BTreeSet;

use crate::catalog::{Catalog, Part};
use crate::design::{Component, Design};
use crate::netlist::{NaturalOrder, Netlist, Terminal};
use crate::quantity::Quantity;

/// The clocks of a drawing.
pub(crate) struct ClockPace<'drawing> {
    /// The parts and models.
    catalog: &'drawing Catalog,
    /// The placed parts, each with its terminals.
    placed: Vec<(&'drawing Component, &'drawing Part, Vec<Terminal>)>,
    /// The nets.
    netlist: &'drawing Netlist,
}

impl<'drawing> ClockPace<'drawing> {
    /// The clocks of `design`, whose nets are `netlist`.
    pub(crate) fn new(design: &'drawing Design, netlist: &'drawing Netlist, catalog: &'drawing Catalog) -> Self {
        let placed = design.components.iter().filter_map(|component| {
            let part = catalog.part(&component.part)?;
            Some((component, part, Netlist::terminals(component, catalog)))
        });
        ClockPace {
            catalog,
            placed: placed.collect(),
            netlist,
        }
    }

    /// What is told of the parts whose delay is not below half the period of their clock.
    pub(crate) fn note(&self) -> Option<String> {
        let slow = self
            .placed
            .iter()
            .filter(|(component, part, _)| self.is_slow(component, part));
        let mut names: Vec<&str> = slow.map(|(component, ..)| component.name.as_str()).collect();
        names.sort_by_key(|name| NaturalOrder::key(name));
        let told = match names.len() {
            0 => return None,
            1 => "its delay is not below half the period of its clock, so it may miss edges",
            _ => "their delays are not below half the periods of their clocks, so they may miss edges",
        };
        Some(format!("{}: {told}. Make the delay smaller.", names.join(", ")))
    }

    /// Whether the delay of `component` is half the period of its fastest known clock or more.
    fn is_slow(&self, component: &Component, part: &Part) -> bool {
        let (Some(port), Some(delay)) = (&part.clock_port, &part.delay_param) else {
            return false;
        };
        let net = self.netlist.terminal_nets.get(&format!("{}.{port}", component.name));
        let rate = net.and_then(|net| self.rate(net));
        let delay = self.number(component, delay);
        rate.zip(delay).is_some_and(|(rate, delay)| delay * rate >= 0.5)
    }

    /// The frequency of the fastest clock that gets to `net` through parts that keep nothing.
    fn rate(&self, net: &'drawing str) -> Option<f64> {
        let mut seen = BTreeSet::from([net]);
        let mut open = vec![net];
        let mut fastest: Option<f64> = None;
        while let Some(net) = open.pop() {
            let on = |terminal: &&Terminal| {
                self.netlist
                    .terminal_nets
                    .get(&terminal.id)
                    .is_some_and(|each| each == net)
            };
            let drives = |terminals: &[Terminal]| terminals.iter().filter(on).any(|each| each.drives);
            for (component, part, terminals) in self.placed.iter().filter(|(_, _, each)| drives(each)) {
                let own = part.rate_param.as_ref().and_then(|param| self.number(component, param));
                fastest = fastest.into_iter().chain(own).reduce(f64::max);
                if part.memory {
                    continue;
                }
                let read = terminals.iter().filter(|each| !each.drives);
                let read = read.filter_map(|each| self.netlist.terminal_nets.get(&each.id));
                open.extend(read.map(String::as_str).filter(|each| seen.insert(each)));
            }
        }
        fastest
    }

    /// The number the param `name` of `component` is.
    fn number(&self, component: &Component, name: &str) -> Option<f64> {
        let written = self.catalog.written_value(component, name)?;
        Some(Quantity::read(&written)?.value())
    }
}
