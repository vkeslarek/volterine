//! What is wrong with the types on the nets of a drawing: types that do not join, and nets that nothing or two drive.

use std::collections::{BTreeMap, BTreeSet};

use crate::catalog::Catalog;
use crate::design::Design;
use crate::issue::{Issue, Offer};
use crate::netlist::{Group, Netlist, Terminal};
use crate::wire_types::{Drivers, WireType};

/// The check of one drawing.
pub(crate) struct WireCheck<'drawing> {
    /// The drawing.
    design: &'drawing Design,
    /// Its parts and types.
    catalog: &'drawing Catalog,
    /// Its terminals.
    terminals: &'drawing [Terminal],
}

impl<'drawing> WireCheck<'drawing> {
    /// The check of `design`, whose terminals are `terminals`.
    pub(crate) fn new(
        design: &'drawing Design,
        catalog: &'drawing Catalog,
        terminals: &'drawing [Terminal],
    ) -> WireCheck<'drawing> {
        WireCheck {
            design,
            catalog,
            terminals,
        }
    }

    /// The id of the type of the net of `group`: the highest rank among its terminals, grounds and supplies.
    pub(crate) fn type_of(design: &Design, catalog: &Catalog, terminals: &[Terminal], group: &Group) -> String {
        let check = WireCheck::new(design, catalog, terminals);
        let found = check.net_type(group);
        found.map_or_else(
            || catalog.wire_types.grounds_and_supplies.clone(),
            |each| each.id.clone(),
        )
    }

    /// Whether a sheet with these terminals needs a ground: one with none says so too, having nothing that could say
    /// otherwise.
    pub(crate) fn needs_ground(&self) -> bool {
        self.terminals.is_empty()
            || self.terminals.iter().any(|terminal| {
                let found = self.catalog.wire_types.of(&terminal.wire_type);
                found.is_some_and(|each| each.needs_ground)
            })
    }

    /// Whether `name` is the label of a supply.
    fn is_supply(&self, name: &str) -> bool {
        self.catalog.palette.supplies.iter().any(|supply| supply.label == name)
    }

    /// The first supply label of `group`.
    fn supply(&self, group: &Group) -> Option<&str> {
        let names = group
            .labels
            .iter()
            .map(|place| self.design.labels[*place].name.as_str());
        names.into_iter().find(|name| self.is_supply(name))
    }

    /// Whether a ground or a supply is on `group`.
    fn marked(&self, group: &Group) -> bool {
        group.grounded || self.supply(group).is_some()
    }

    /// The type of the net of `group`; none when nothing on it has one.
    fn net_type(&self, group: &Group) -> Option<&'drawing WireType> {
        let types = &self.catalog.wire_types;
        let terminals = group
            .terminals
            .iter()
            .map(|place| self.terminals[*place].wire_type.as_str());
        let marks = self.marked(group).then_some(types.grounds_and_supplies.as_str());
        types.of_net(terminals.chain(marks))
    }

    /// The members of `group` that its net type cannot hold.
    fn strangers(&self, group: &Group, net: &WireType) -> Vec<&'drawing Terminal> {
        let members = group.terminals.iter().map(|place| &self.terminals[*place]);
        members.filter(|terminal| !net.holds(&terminal.wire_type)).collect()
    }

    /// Whether some member of `group` cannot be on its net.
    fn mixed(&self, group: &Group) -> bool {
        let marks = &self.catalog.wire_types.grounds_and_supplies;
        self.net_type(group)
            .is_some_and(|net| !self.strangers(group, net).is_empty() || (self.marked(group) && !net.holds(marks)))
    }

    /// The faults of nets that hold types that do not join; `groups` are the nets.
    pub(crate) fn joins(&self, groups: &[Group]) -> Vec<Issue> {
        let named = self.names_on_two_types();
        let mut issues = Vec::new();
        for (name, titles) in &named {
            let message = format!("Label `{name}` names {}", WireCheck::listed_nets(titles));
            for label in self.design.labels.iter().filter(|label| &label.name == name) {
                issues.push(Issue::element(name, message.clone()).placed(label.at));
            }
        }
        for group in groups {
            let explained = group
                .labels
                .iter()
                .any(|place| named.contains_key(&self.design.labels[*place].name));
            if !explained && self.mixed(group) {
                issues.extend(self.join_fault(group));
            } else if !self.mixed(group) {
                issues.extend(self.width_fault(group));
            }
        }
        issues
    }

    /// The fault of a net whose terminals carry different numbers of bits: both are said, and the part that would join
    /// them.
    fn width_fault(&self, group: &Group) -> Option<Issue> {
        let types = &self.catalog.wire_types;
        let members = group.terminals.iter().map(|place| &self.terminals[*place]);
        let typed: Vec<&Terminal> = members.filter(|each| types.of(&each.wire_type).is_some()).collect();
        let first = typed.iter().find(|each| each.drives).or_else(|| typed.first())?;
        let other = typed.iter().find(|each| each.width != first.width)?;
        // A type with a part that takes bits apart or puts them together says which would join the two.
        let parts = types.of(&first.wire_type)?.resize.as_ref().map(|resize| {
            if first.width > other.width {
                &resize.wider
            } else {
                &resize.narrower
            }
        });
        let part = parts
            .and_then(|parts| parts.first())
            .and_then(|id| self.catalog.part(id));
        let way_out = part.map_or_else(String::new, |part| format!("; put {} between them", part.title));
        let said = |terminal: &Terminal| {
            let noun = if terminal.width == 1 { "bit" } else { "bits" };
            format!("`{}` is {} {noun} wide", terminal.id, terminal.width)
        };
        let message = format!("{} and {}: a wire cannot join them{way_out}", said(first), said(other));
        let mut issue = self.on_net(group, message);
        issue.at = Some(other.at);
        issue.element = Some(other.component.clone());
        Some(issue)
    }

    /// The names whose labels lie on nets that may not be one, each with the titles of their types.
    fn names_on_two_types(&self) -> BTreeMap<String, Vec<String>> {
        let physical = Netlist::groups(self.design, self.terminals, false);
        let mut types: BTreeMap<&str, Vec<&WireType>> = BTreeMap::new();
        for group in &physical {
            let Some(net) = self.net_type(group) else {
                continue;
            };
            for place in &group.labels {
                let found = types.entry(self.design.labels[*place].name.as_str()).or_default();
                if !found.iter().any(|each| each.id == net.id) {
                    found.push(net);
                }
            }
        }
        types
            .into_iter()
            .filter(|(_, found)| {
                let highest = found.iter().max_by_key(|each| each.rank);
                highest.is_some_and(|highest| found.iter().any(|each| !highest.holds(&each.id)))
            })
            .map(|(name, found)| {
                let titles = found.iter().map(|each| each.title.to_lowercase()).collect();
                (name.to_string(), titles)
            })
            .collect()
    }

    /// `a digital net and an electrical net`.
    fn listed_nets(titles: &[String]) -> String {
        let nets: Vec<String> = titles
            .iter()
            .map(|title| format!("{} {title} net", WireCheck::article(title)))
            .collect();
        nets.join(" and ")
    }

    /// `a` or `an` before `word`.
    fn article(word: &str) -> &'static str {
        let first = word.chars().next().unwrap_or_default();
        if "aeiou".contains(first) { "an" } else { "a" }
    }

    /// What `terminal` is, such as `` `U1.y` is a digital output ``.
    fn described(&self, terminal: &Terminal) -> String {
        let title = self
            .catalog
            .wire_types
            .of(&terminal.wire_type)
            .map_or_else(String::new, |each| each.title.to_lowercase());
        let directed = self
            .catalog
            .wire_types
            .of(&terminal.wire_type)
            .is_some_and(|each| each.drivers == Drivers::One);
        match (directed, terminal.drives) {
            (true, true) => format!("`{}` is {} {title} output", terminal.id, WireCheck::article(&title)),
            (true, false) => format!("`{}` is {} {title} input", terminal.id, WireCheck::article(&title)),
            (false, _) => format!("`{}` is {title}", terminal.id),
        }
    }

    /// The fault of a net whose members do not join: what the two are, and what would join them. The second is taken
    /// from what a wire or a pin joins the first to, when something there makes the net what it is: a part that only a
    /// ground or a name joins to it comes after, so that the two said are those the person put together.
    fn join_fault(&self, group: &Group) -> Option<Issue> {
        let net = self.net_type(group)?;
        let members: Vec<&Terminal> = group.terminals.iter().map(|place| &self.terminals[*place]).collect();
        let stranger = self.strangers(group, net).first().copied();
        let marks = &self.catalog.wire_types.grounds_and_supplies;
        let held = || members.iter().find(|terminal| terminal.wire_type != *marks).copied();
        let offender = stranger.or_else(held)?;
        let drawn = Netlist::groups(self.design, self.terminals, false);
        let near = drawn.iter().find(|each| {
            let mut places = each.terminals.iter();
            places.any(|place| self.terminals[*place].id == offender.id)
        })?;
        let beside = near.terminals.iter().map(|place| &self.terminals[*place]);
        let strong = stranger.and_then(|_| {
            let close = beside
                .filter(|terminal| terminal.wire_type == net.id)
                .min_by_key(|terminal| &terminal.id);
            let far = members.iter().find(|terminal| terminal.wire_type == net.id).copied();
            close.or_else(|| far.filter(|_| !self.marked(near)))
        });
        let marked = if self.marked(near) { near } else { group };
        let mark = if marked.grounded {
            "a ground symbol".to_string()
        } else {
            format!("the supply `{}`", self.supply(marked).unwrap_or_default())
        };
        let second = strong.map_or_else(
            || format!("{mark} is {}", self.title_of(marks)),
            |terminal| self.described(terminal),
        );
        // The whole net: a name joins an output to it as a wire does.
        let driven = members.iter().any(|terminal| terminal.drives);
        let way_out = match strong {
            Some(strong) => self.converted(offender, &strong.wire_type, strong.drives),
            None => self.held(offender, driven, marked.grounded),
        };
        let message = format!(
            "{} and {second}: a wire cannot join them{way_out}",
            self.described(offender)
        );
        let mut issue = self.on_net(group, message);
        issue.at = Some(offender.at);
        issue.element = Some(offender.component.clone());
        Some(issue)
    }

    /// The title of the type `id`, in lower case.
    fn title_of(&self, id: &str) -> String {
        let found = self.catalog.wire_types.of(id);
        found.map_or_else(String::new, |each| each.title.to_lowercase())
    }

    /// What to do with `offender` on a ground or a supply: hold its wire at a level with the constant of its type, or
    /// take the mark away when something drives the wire already.
    fn held(&self, offender: &Terminal, driven: bool, grounded: bool) -> String {
        let constant = self.catalog.wire_types.of(&offender.wire_type).and_then(|own| {
            let part = self.catalog.part(own.constant.as_deref()?)?;
            Some(part.title.clone())
        });
        match constant {
            Some(constant) if !driven => format!("; to hold it at a level use {constant}"),
            Some(_) => {
                let mark = if grounded { "ground symbol" } else { "supply" };
                format!("; take the {mark} away")
            }
            None => self.converted(offender, &self.catalog.wire_types.grounds_and_supplies, false),
        }
    }

    /// The converter that joins `offender` to a net of the type `other`, on which something gives a value if `given`.
    /// The side whose type takes one output says which way the value goes, when the other takes several.
    fn converted(&self, offender: &Terminal, other: &str, given: bool) -> String {
        let types = &self.catalog.wire_types;
        let one = |id: &str| types.of(id).is_some_and(|each| each.drivers == Drivers::One);
        let turned = !one(&offender.wire_type) && one(other);
        let (first, second, drives) = if turned {
            (other, offender.wire_type.as_str(), given)
        } else {
            (offender.wire_type.as_str(), other, offender.drives)
        };
        let converter = types
            .of(first)
            .and_then(|own| own.converters.get(second))
            .and_then(|found| {
                let list = if drives { &found.from } else { &found.to };
                Some(self.catalog.part(list.first()?)?.title.clone())
            });
        converter.map_or_else(String::new, |name| format!("; put {name} between them"))
    }

    /// A fault on the net of `group`, naming its parts and wires.
    fn on_net(&self, group: &Group, message: String) -> Issue {
        let parts: BTreeSet<&str> = group
            .terminals
            .iter()
            .map(|place| self.terminals[*place].component.as_str())
            .collect();
        Issue {
            parts: parts.into_iter().map(str::to_string).collect(),
            wires: group.wires.clone(),
            ..Issue::sheet(message)
        }
    }

    /// The faults of drive of the nets whose type wants one output.
    pub(crate) fn drives(&self, groups: &[Group]) -> Vec<Issue> {
        let mut issues = Vec::new();
        for group in groups {
            let Some(net) = self.net_type(group) else {
                continue;
            };
            if self.mixed(group) || group.terminals.is_empty() {
                continue;
            }
            let members: Vec<&Terminal> = group.terminals.iter().map(|place| &self.terminals[*place]).collect();
            // An output drives whatever its net is: two on one circuit node are two ideal sources.
            let drivers: Vec<&Terminal> = members.iter().copied().filter(|terminal| terminal.drives).collect();
            match drivers.as_slice() {
                [] if net.drivers == Drivers::One => issues.extend(self.undriven(group, net, &members)),
                [] => {}
                [only] if self.marked(group) => issues.push(self.shorted(group, only)),
                [_] => {}
                [_, second, ..] => {
                    let names: Vec<String> = drivers.iter().map(|each| format!("`{}`", each.id)).collect();
                    let message = format!("{} drive one net: only one output may", names.join(" and "));
                    let mut issue = self.on_net(group, message);
                    issue.at = Some(second.at);
                    issue.element = Some(second.component.clone());
                    issues.push(issue);
                }
            }
        }
        issues
    }

    /// The fault of an output joined to a ground or a supply, which it would have to hold at another voltage.
    fn shorted(&self, group: &Group, output: &Terminal) -> Issue {
        let mark = if group.grounded { "the ground" } else { "a supply" };
        let message = format!("`{}` is an output on {mark}: it would be shorted", output.id);
        let mut issue = self.on_net(group, message);
        issue.at = Some(output.at);
        issue.element = Some(output.component.clone());
        issue
    }

    /// The fault of a net that nothing drives, with the offer of a constant.
    fn undriven(&self, group: &Group, net: &WireType, members: &[&Terminal]) -> Option<Issue> {
        let first = members.first().copied()?;
        let alone = members.len() == 1 && group.wires.is_empty() && group.labels.is_empty();
        let message = if alone {
            format!(
                "{}: terminal {} is not connected: nothing drives it",
                first.component,
                first.called()
            )
        } else {
            let names: Vec<String> = members.iter().map(|each| each.whole()).collect();
            format!("Nothing drives this net: {}", names.join(", "))
        };
        let mut issue = self.on_net(group, message);
        issue.at = Some(first.at);
        issue.element = Some(first.component.clone());
        let widest = members.iter().map(|each| each.width).max().unwrap_or(1);
        let wide = net.wide_constant.as_ref().filter(|_| widest > 1);
        let part = wide.map(|each| each.part.clone()).or_else(|| net.constant.clone());
        issue.offer = part.map(|part| Offer {
            part,
            terminal: first.id.clone(),
            params: wide
                .map(|each| (each.bits.clone(), widest.to_string()))
                .into_iter()
                .collect(),
        });
        Some(issue)
    }
}
