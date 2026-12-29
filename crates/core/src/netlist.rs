//! The nets of a drawing: which terminals, wires, labels and grounds touch, and what is wrong with them.

use std::collections::{BTreeMap, BTreeSet, HashMap};

use serde::Serialize;

use crate::catalog::{Catalog, Part};
use crate::design::{Component, Design, Label, Measures};
use crate::issue::Issue;
use crate::piperine::PortDirection;
use crate::sizing::Sizing;
use crate::wire_check::WireCheck;
use crate::wire_types::Drivers;

/// The name of the reference net.
pub const GROUND: &str = "gnd";

/// One terminal of a placed part.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Terminal {
    /// `component.port`.
    pub id: String,
    /// The component.
    pub component: String,
    /// The port of its module.
    pub port: String,
    /// The name the symbol draws at it, else that of the port.
    pub shown: String,
    /// Its place.
    pub at: [i32; 2],
    /// The id of its wire type.
    pub wire_type: String,
    /// Whether it gives the value of its net, as an output of a type with a direction does.
    pub drives: bool,
    /// The bits its wire carries: 1 but for a bus.
    pub width: u32,
}

/// A net: what is joined.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Net {
    /// Its name in the generated source.
    pub name: String,
    /// Whether that name was made up, no label or ground giving it one: a person is never shown it.
    pub made: bool,
    /// The ids of its terminals.
    pub terminals: Vec<String>,
    /// The terminal of what drives it: an output of its part.
    pub driver: Option<String>,
    /// The places of its wires in the design.
    pub wires: Vec<usize>,
    /// The id of its wire type, the highest rank among what is on it.
    pub wire_type: String,
    /// The bits its wires carry: those of what drives it, else the most among its terminals.
    pub width: u32,
}

impl Net {
    /// Whether no direction applies to the net, so that a lone terminal on it is a fault of connection alone.
    fn wire_type_drivers_none(&self, catalog: &Catalog) -> bool {
        catalog
            .wire_types
            .of(&self.wire_type)
            .is_none_or(|found| found.drivers == Drivers::Any)
    }

    /// What the net is called to a person: its label, else the terminal that drives it, else its first one.
    pub fn called(&self) -> String {
        match self.driver.as_ref().or(self.terminals.first()) {
            Some(terminal) if self.made => terminal.clone(),
            _ => self.name.clone(),
        }
    }
}

/// The nets of a design.
#[derive(Debug, Clone, Default, Serialize)]
pub struct Netlist {
    /// The nets that have a terminal.
    pub nets: Vec<Net>,
    /// The net of each terminal, by its id.
    #[serde(skip)]
    pub terminal_nets: HashMap<String, String>,
    /// The net of each voltage probe, by its name.
    #[serde(skip)]
    pub probe_nets: HashMap<String, String>,
    /// The faults of the connections.
    #[serde(skip)]
    pub issues: Vec<Issue>,
}

/// Sets of points that are joined.
#[derive(Default)]
struct Joins {
    /// The set each node belongs to, as a forest.
    parents: Vec<usize>,
    /// The node of each place.
    nodes: HashMap<[i32; 2], usize>,
}

impl Joins {
    /// The node of `at`, made when it is new.
    fn node(&mut self, at: [i32; 2]) -> usize {
        let next = self.parents.len();
        let node = *self.nodes.entry(at).or_insert(next);
        if node == next {
            self.parents.push(next);
        }
        node
    }

    /// The representative of the set of `node`.
    fn root(&mut self, node: usize) -> usize {
        let mut node = node;
        while self.parents[node] != node {
            self.parents[node] = self.parents[self.parents[node]];
            node = self.parents[node];
        }
        node
    }

    /// Joins two nodes.
    fn join(&mut self, left: usize, right: usize) {
        let (left, right) = (self.root(left), self.root(right));
        self.parents[left] = right;
    }
}

/// What one set of joined points holds.
#[derive(Default)]
pub(crate) struct Group {
    /// Places of terminals in the list of terminals.
    pub(crate) terminals: Vec<usize>,
    /// Places of wires.
    pub(crate) wires: Vec<usize>,
    /// Places of labels.
    pub(crate) labels: Vec<usize>,
    /// Whether a ground is on it.
    pub(crate) grounded: bool,
}

/// The sets as they are filled, in the order they are first met.
#[derive(Default)]
struct Groups {
    /// The place of the group of each representative.
    places: HashMap<usize, usize>,
    /// The groups.
    groups: Vec<Group>,
}

impl Groups {
    /// The group of the point `at`.
    fn at(&mut self, joins: &mut Joins, at: [i32; 2]) -> &mut Group {
        let node = joins.node(at);
        let root = joins.root(node);
        let next = self.groups.len();
        let place = *self.places.entry(root).or_insert(next);
        if place == next {
            self.groups.push(Group::default());
        }
        &mut self.groups[place]
    }
}

/// The order of names as a person reads it: `R2` before `R10`.
pub struct NaturalOrder;

impl NaturalOrder {
    /// The key of `name`: its letters, then its number.
    pub fn key(name: &str) -> (String, u64, String) {
        let letters = name.trim_end_matches(|character: char| character.is_ascii_digit());
        let number = name[letters.len()..].parse().unwrap_or(0);
        (letters.to_string(), number, name.to_string())
    }
}

impl Terminal {
    /// The terminal with its part, as a list of them names it.
    pub fn whole(&self) -> String {
        match self.shown.eq_ignore_ascii_case(&self.port) {
            true => format!("`{}.{}`", self.component, self.shown),
            false => format!("`{}.{}` (`{}`)", self.component, self.shown, self.port),
        }
    }

    /// The terminal as a fault names it: as its symbol draws it, then by the name of its port when that says more.
    pub fn called(&self) -> String {
        match self.shown.eq_ignore_ascii_case(&self.port) {
            true => format!("`{}`", self.shown),
            false => format!("`{}` (`{}`)", self.shown, self.port),
        }
    }
}

impl Netlist {
    /// Whether the part of `terminal` names it as one that gives, where its type cannot say it.
    fn is_output(design: &Design, catalog: &Catalog, terminal: &Terminal) -> bool {
        let placed = design.component(&terminal.component);
        let part = placed.and_then(|placed| catalog.part(&placed.part));
        part.is_some_and(|part| part.outputs.contains(&terminal.port))
    }

    /// Whether a current flows into the terminal `id`, by the type of its wire.
    pub fn carries_current(&self, id: &str, catalog: &Catalog) -> bool {
        let net = self.terminal_nets.get(id);
        let wire = net.and_then(|name| self.nets.iter().find(|net| net.name == *name));
        let kind = wire.and_then(|wire| catalog.wire_types.of(&wire.wire_type));
        kind.is_none_or(|kind| kind.probe.current)
    }

    /// Whether `component` has one current: two terminals, both carrying it, and no tie.
    pub fn has_one_current(&self, component: &Component, catalog: &Catalog) -> bool {
        let two = catalog.part(&component.part).is_some_and(Part::has_two_terminals);
        let mut terminals = Netlist::terminals(component, catalog).into_iter();
        two && terminals.all(|terminal| self.carries_current(&terminal.id, catalog))
    }

    /// The nets a run records whatever else it does, as a part shows their value on the sheet.
    pub fn shown_nets(&self, design: &Design, catalog: &Catalog) -> BTreeSet<&str> {
        let shown = design.components.iter().filter_map(|component| {
            let shows = catalog.part(&component.part)?.shows.as_ref()?;
            self.terminal_nets.get(&format!("{}.{}", component.name, shows.output))
        });
        shown.map(String::as_str).collect()
    }

    /// The terminals of `component`, in the order of its symbol's pins; none for an unknown part.
    pub fn terminals(component: &Component, catalog: &Catalog) -> Vec<Terminal> {
        let module = catalog.module(&component.model);
        let sizing = catalog
            .part(&component.part)
            .map(|part| Sizing::of(part, &component.params));
        let symbol = catalog
            .part(&component.part)
            .and_then(|part| catalog.symbols.get(&part.symbol));
        catalog
            .pins(component)
            .into_iter()
            .map(|(port, pin)| {
                let spec = module.and_then(|module| module.port(&port));
                let wire_type = spec.and_then(|spec| catalog.wire_types.named_by(&spec.nature));
                let drives = wire_type.is_some_and(|found| found.drivers == Drivers::One)
                    && spec.is_some_and(|spec| spec.direction == Some(PortDirection::Out));
                let width = sizing
                    .as_ref()
                    .zip(spec)
                    .map_or(1, |(sizing, spec)| sizing.width(&port, &spec.nature));
                // The pins of a repeated port are written beside them by their places, not by the symbol.
                let said = symbol.and_then(|symbol| symbol.said(pin));
                Terminal {
                    width,
                    shown: said.map_or_else(|| port.clone(), str::to_string),
                    id: format!("{}.{port}", component.name),
                    component: component.name.clone(),
                    at: Netlist::placed(component, pin),
                    port,
                    wire_type: wire_type.map_or_else(
                        || catalog.wire_types.grounds_and_supplies.clone(),
                        |found| found.id.clone(),
                    ),
                    drives,
                }
            })
            .collect()
    }

    /// The place on the sheet of a point of a symbol: mirrored, turned, then moved.
    pub fn placed(component: &Component, point: [i32; 2]) -> [i32; 2] {
        let mut x = if component.mirror { -point[0] } else { point[0] };
        let mut y = point[1];
        for _ in 0..component.turn % 4 {
            (x, y) = (-y, x);
        }
        [component.at[0] + x, component.at[1] + y]
    }

    /// Whether `point` lies on the wire `wire`, ends included.
    fn lies_on(wire: [i32; 4], point: [i32; 2]) -> bool {
        let [x1, y1, x2, y2] = wire;
        let within = |value: i32, one: i32, other: i32| value >= one.min(other) && value <= one.max(other);
        let cross = i64::from(x2 - x1) * i64::from(point[1] - y1) - i64::from(y2 - y1) * i64::from(point[0] - x1);
        cross == 0 && within(point[0], x1, x2) && within(point[1], y1, y2)
    }

    /// The place of the wire read by what only looks at `at`, and so joins nothing there (SE-15): the upright one
    /// through it, else a level one. The front end's `Connectivity.netAt` is its twin.
    fn wire_read(design: &Design, at: [i32; 2]) -> Option<usize> {
        let through = || (0..design.wires.len()).filter(|place| Netlist::lies_on(design.wires[*place], at));
        let upright = through().find(|place| design.wires[*place][0] == design.wires[*place][2]);
        upright.or_else(|| through().next())
    }

    /// The nets of `design`.
    pub fn of(design: &Design, catalog: &Catalog) -> Netlist {
        let mut components: Vec<&Component> = design.components.iter().collect();
        components.sort_by_key(|component| NaturalOrder::key(&component.name));
        let terminals: Vec<Terminal> = components
            .iter()
            .flat_map(|component| Netlist::terminals(component, catalog))
            .collect();
        let groups = Netlist::groups(design, &terminals, true);
        let mut netlist = Netlist::default();
        netlist.name_nets(design, catalog, &terminals, groups);
        netlist.find_faults(design, catalog, &terminals);
        netlist
    }

    /// The sets of joined points, those with terminals first and in their order; `named` joins too what labels of one
    /// name and grounds join.
    pub(crate) fn groups(design: &Design, terminals: &[Terminal], named: bool) -> Vec<Group> {
        let points: Vec<[i32; 2]> = terminals
            .iter()
            .map(|terminal| terminal.at)
            .chain(design.labels.iter().map(|label| label.at))
            .chain(design.grounds.iter().copied())
            .chain(
                design
                    .wires
                    .iter()
                    .flat_map(|wire| [[wire[0], wire[1]], [wire[2], wire[3]]]),
            )
            .collect();
        let mut joins = Joins::default();
        for wire in &design.wires {
            let start = joins.node([wire[0], wire[1]]);
            for point in points.iter().filter(|point| Netlist::lies_on(*wire, **point)) {
                let node = joins.node(*point);
                joins.join(start, node);
            }
        }
        if named {
            Netlist::join_names(design, &mut joins);
        }
        Netlist::collect(design, terminals, &mut joins)
    }

    /// Joins labels of one name, and all grounds.
    fn join_names(design: &Design, joins: &mut Joins) {
        let mut named: BTreeMap<&str, usize> = BTreeMap::new();
        for label in &design.labels {
            let node = joins.node(label.at);
            let first = *named.entry(&label.name).or_insert(node);
            joins.join(first, node);
        }
        if let Some(first) = design.grounds.first() {
            let first = joins.node(*first);
            for ground in &design.grounds {
                let node = joins.node(*ground);
                joins.join(first, node);
            }
        }
    }

    /// What each set holds.
    fn collect(design: &Design, terminals: &[Terminal], joins: &mut Joins) -> Vec<Group> {
        let mut groups = Groups::default();
        for (place, terminal) in terminals.iter().enumerate() {
            groups.at(joins, terminal.at).terminals.push(place);
        }
        for (place, wire) in design.wires.iter().enumerate() {
            groups.at(joins, [wire[0], wire[1]]).wires.push(place);
        }
        for (place, label) in design.labels.iter().enumerate() {
            groups.at(joins, label.at).labels.push(place);
        }
        for ground in &design.grounds {
            groups.at(joins, *ground).grounded = true;
        }
        groups.groups
    }

    /// Names every set that has a terminal, and notes what names each voltage probe and terminal.
    fn name_nets(&mut self, design: &Design, catalog: &Catalog, terminals: &[Terminal], groups: Vec<Group>) {
        let mut used: Vec<&str> = design.labels.iter().map(|label| label.name.as_str()).collect();
        used.extend(design.components.iter().map(|component| component.name.as_str()));
        let mut number = 0;
        for group in groups {
            let labels: Vec<&Label> = group.labels.iter().map(|place| &design.labels[*place]).collect();
            self.check_labels(&labels, group.grounded);
            if group.terminals.is_empty() {
                continue;
            }
            let made = !group.grounded && labels.is_empty();
            let name = match (group.grounded, labels.first()) {
                (true, _) => GROUND.to_string(),
                (false, Some(label)) => label.name.clone(),
                (false, None) => loop {
                    number += 1;
                    let name = format!("n{number}");
                    if !used.contains(&name.as_str()) {
                        break name;
                    }
                },
            };
            let wire_type = WireCheck::type_of(design, catalog, terminals, &group);
            let members = group.terminals.iter().map(|place| &terminals[*place]);
            let driver = members.clone().find(|terminal| terminal.drives);
            let widest = members.map(|terminal| terminal.width).max();
            let width = driver.map(|terminal| terminal.width).or(widest).unwrap_or(1);
            let giving = group.terminals.iter().map(|place| &terminals[*place]);
            let giver = giving
                .clone()
                .find(|terminal| terminal.drives || Netlist::is_output(design, catalog, terminal));
            let net = Net {
                driver: giver.map(|terminal| terminal.id.clone()),
                name,
                width,
                wire_type,
                made,
                terminals: group
                    .terminals
                    .iter()
                    .map(|place| terminals[*place].id.clone())
                    .collect(),
                wires: group.wires,
            };
            for terminal in &net.terminals {
                self.terminal_nets.insert(terminal.clone(), net.name.clone());
            }
            let grounds = design.grounds.iter().copied().filter(|_| group.grounded);
            let points: Vec<[i32; 2]> = group
                .terminals
                .iter()
                .map(|place| terminals[*place].at)
                .chain(labels.iter().map(|label| label.at))
                .chain(grounds)
                .collect();
            self.note_probes(design, &points, &net);
            self.nets.push(net);
        }
    }

    /// Notes the voltage probes that read `net`, whose terminals, labels and grounds are at `points`.
    fn note_probes(&mut self, design: &Design, points: &[[i32; 2]], net: &Net) {
        let on_net = |at: [i32; 2]| match Netlist::wire_read(design, at) {
            Some(wire) => net.wires.contains(&wire),
            None => points.contains(&at),
        };
        for probe in design.probes.iter().filter(|probe| probe.measures == Measures::Voltage) {
            if probe.at.is_some_and(on_net) {
                self.probe_nets.insert(probe.name.clone(), net.name.clone());
            }
        }
    }

    /// One set may have one name, and none when it is grounded.
    fn check_labels(&mut self, labels: &[&Label], grounded: bool) {
        for (place, label) in labels.iter().enumerate() {
            let message = if grounded {
                format!("Label `{}` is on the ground net, which is `gnd`", label.name)
            } else if labels[..place].iter().any(|other| other.name != label.name) {
                format!("Label `{}`: the net is already named `{}`", label.name, labels[0].name)
            } else {
                continue;
            };
            self.issues.push(Issue::element(&label.name, message).placed(label.at));
        }
    }

    /// Faults of types and of drive, terminals joined to nothing, no ground, and labels and probes on nothing.
    fn find_faults(&mut self, design: &Design, catalog: &Catalog, terminals: &[Terminal]) {
        let check = WireCheck::new(design, catalog, terminals);
        let joined = Netlist::groups(design, terminals, true);
        self.issues.extend(check.joins(&joined));
        self.issues.extend(check.drives(&joined));
        for net in &self.nets {
            if net.name == GROUND || net.terminals.len() > 1 || !net.wire_type_drivers_none(catalog) {
                continue;
            }
            let found = terminals.iter().find(|terminal| terminal.id == net.terminals[0]);
            if let Some(terminal) = found.filter(|terminal| !Netlist::may_be_open(design, catalog, terminal)) {
                let message = format!(
                    "{}: terminal {} is not connected",
                    terminal.component,
                    terminal.called()
                );
                self.issues
                    .push(Issue::element(&terminal.component, message).placed(terminal.at));
            }
        }
        if check.needs_ground()
            && !design
                .grounds
                .iter()
                .any(|ground| Netlist::touches(design, terminals, *ground))
        {
            self.issues.push(Issue::sheet("The design has no ground"));
        }
        self.find_loose_marks(design, catalog, terminals);
    }

    /// Whether the part of `terminal` may be left with nothing on it.
    fn may_be_open(design: &Design, catalog: &Catalog, terminal: &Terminal) -> bool {
        let part = design
            .component(&terminal.component)
            .and_then(|component| catalog.part(&component.part));
        part.is_some_and(|part| part.may_be_open.contains(&terminal.port))
    }

    /// Whether a wire or a terminal is at `at`.
    fn touches(design: &Design, terminals: &[Terminal], at: [i32; 2]) -> bool {
        design.wires.iter().any(|wire| Netlist::lies_on(*wire, at))
            || terminals.iter().any(|terminal| terminal.at == at)
    }

    /// Current probes on terminals through which no current flows.
    fn refused_currents(design: &Design, catalog: &Catalog, terminals: &[Terminal]) -> Vec<Issue> {
        let probes = design.probes.iter().filter(|probe| probe.measures == Measures::Current);
        probes
            .filter_map(|probe| {
                let id = probe.terminal.as_ref()?;
                let terminal = terminals.iter().find(|terminal| &terminal.id == id)?;
                let found = catalog.wire_types.of(&terminal.wire_type)?;
                if found.probe.current {
                    return None;
                }
                let title = found.title.to_lowercase();
                let message = format!("Probe `{}`: no current flows in a {title} wire", probe.name);
                Some(Issue::element(&probe.name, message).placed(terminal.at))
            })
            .collect()
    }

    /// Grounds, labels and probes that touch nothing.
    fn find_loose_marks(&mut self, design: &Design, catalog: &Catalog, terminals: &[Terminal]) {
        let touches = |at: [i32; 2]| Netlist::touches(design, terminals, at);
        for ground in design.grounds.iter().filter(|ground| !touches(**ground)) {
            self.issues
                .push(Issue::sheet("Ground is on no wire or terminal").placed(*ground));
        }
        for label in design.labels.iter().filter(|label| !touches(label.at)) {
            let message = format!("Label `{}` is on no wire or terminal", label.name);
            self.issues.push(Issue::element(&label.name, message).placed(label.at));
        }
        self.issues
            .extend(Netlist::refused_currents(design, catalog, terminals));
        for probe in &design.probes {
            let found = match probe.measures {
                Measures::Voltage => self.probe_nets.contains_key(&probe.name),
                Measures::Current => probe
                    .terminal
                    .as_ref()
                    .is_some_and(|id| self.terminal_nets.contains_key(id)),
            };
            if !found {
                let message = format!("Probe `{}` reads nothing", probe.name);
                let issue = Issue::element(&probe.name, message);
                self.issues.push(match probe.at {
                    Some(at) => issue.placed(at),
                    None => issue,
                });
            }
        }
    }
}
