//! The ways of values through a drawing, and the closed loops of parts with no memory among them. A gate with a delay
//! starts settled; a loop that cannot settle is started by one of its gates, which this file chooses.

use std::collections::{BTreeMap, BTreeSet};

use serde::{Deserialize, Serialize};

use crate::catalog::{Catalog, Part};
use crate::design::{Component, Design};
use crate::netlist::{GROUND, NaturalOrder, Netlist};
use crate::quantity::Quantity;
use crate::wire_types::{Drivers, Records};

/// How a part holds a level through the start of a run.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Hold {
    /// The param that makes it hold, such as `U1.looped`.
    pub flag: String,
    /// The param that is the level it holds, such as `U1.starts`.
    pub level: String,
    /// The level it holds when that is not set.
    pub declared: bool,
    /// The signal of the level its inputs call for, such as `Top.U1.value`.
    pub signal: String,
}

impl Hold {
    /// How `component` holds a level, when its part can.
    fn of(component: &Component, part: &Part, catalog: &Catalog) -> Option<Hold> {
        let own = |name: &String| format!("{}.{name}", component.name);
        let level = part.level_param.as_ref()?;
        let declared = catalog.run_params.get(&format!("{}.{level}", component.model))?;
        Some(Hold {
            flag: own(part.loop_param.as_ref()?),
            level: own(level),
            declared: declared == "true",
            signal: format!("Top.{}", own(part.level_signal.as_ref()?)),
        })
    }
}

/// Where a value stops on its way: a part, or the nets of the analog circuit that parts join.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Place {
    /// The name of the part; empty for the analog circuit.
    pub name: String,
    /// What the part is, by its id in the palette.
    pub kind: String,
    /// Its delay [s].
    pub delay: f64,
    /// Whether a person can type a delay in it.
    pub takes_delay: bool,
    /// Whether, with a delay, it can hold a level through the start of a run.
    #[serde(default)]
    pub can_hold: bool,
    /// How it holds a level through the start, for a part with a delay that can.
    pub hold: Option<Hold>,
    /// The nets it drives, or those the analog circuit is made of.
    pub nets: BTreeSet<String>,
    /// The places its value goes to.
    pub next: BTreeSet<usize>,
}

impl Place {
    /// The place of `component` with no net and no way yet.
    fn of(component: &Component, part: &Part, catalog: &Catalog) -> Place {
        let delay = part.delay_param.as_deref().and_then(|param| {
            let written = catalog.written_value(component, param)?;
            Some(Quantity::read(&written)?.value())
        });
        let delay = delay.unwrap_or_default();
        Place {
            name: component.name.clone(),
            kind: part.id.clone(),
            delay,
            takes_delay: part.delay_param.is_some(),
            can_hold: part.loop_param.is_some(),
            hold: Hold::of(component, part, catalog).filter(|_| delay > 0.0),
            ..Place::default()
        }
    }
}

/// A placed part with the nets at its terminals.
struct Placed<'drawing> {
    /// The component.
    component: &'drawing Component,
    /// The part.
    part: &'drawing Part,
    /// The nets it reads levels from.
    inputs: Vec<&'drawing str>,
    /// The nets it drives.
    outputs: Vec<&'drawing str>,
    /// Its nets of the analog circuit, which it joins.
    analog: Vec<&'drawing str>,
    /// Nets of the analog circuit it reads or drives without joining them to its others: those of a signal, and those of
    /// a part that says which of its electrical ports it drives.
    reads: Vec<&'drawing str>,
    /// Those it drives so.
    drives: Vec<&'drawing str>,
}

impl<'drawing> Placed<'drawing> {
    /// `component` with its nets in `netlist`; none when its part is unknown.
    fn of(component: &'drawing Component, netlist: &'drawing Netlist, catalog: &'drawing Catalog) -> Option<Self> {
        let mut placed = Placed {
            component,
            part: catalog.part(&component.part)?,
            inputs: Vec::new(),
            outputs: Vec::new(),
            analog: Vec::new(),
            reads: Vec::new(),
            drives: Vec::new(),
        };
        let part = placed.part;
        // A part that holds a level and says which electrical port it drives repeats a node: it conducts nothing.
        let repeats = part.level_signal.is_some() && !part.outputs.is_empty();
        let directed_type = |id: &str| {
            let found = catalog.wire_types.of(id);
            found.is_some_and(|each| each.drivers == Drivers::One)
        };
        for terminal in Netlist::terminals(component, catalog) {
            let Some(net) = netlist.terminal_nets.get(&terminal.id) else {
                continue;
            };
            let directed = directed_type(&terminal.wire_type);
            let of_circuit = netlist
                .nets
                .iter()
                .any(|each| each.name == *net && !directed_type(&each.wire_type));
            let driving = if directed {
                terminal.drives
            } else {
                part.outputs
                    .iter()
                    .any(|port| terminal.id.ends_with(&format!(".{port}")))
            };
            if directed && of_circuit || !directed && repeats {
                let way = if driving { &mut placed.drives } else { &mut placed.reads };
                way.push(net);
            }
            if terminal.drives {
                placed.outputs.push(net);
            } else if directed {
                placed.inputs.push(net);
            }
            if !directed && !repeats {
                placed.analog.push(net);
            }
        }
        Some(placed)
    }
}

/// The nets of the analog circuit, joined where a part joins them.
struct Islands<'drawing> {
    /// The nets that are held at a voltage and join nothing: the ground, the supplies and what ideal sources hold
    /// against them.
    held: BTreeSet<&'drawing str>,
    /// The net that each net has been joined under.
    joined: BTreeMap<&'drawing str, &'drawing str>,
}

impl<'drawing> Islands<'drawing> {
    /// The islands of `parts`, each with its analog nets.
    fn of(parts: &[Placed<'drawing>], catalog: &'drawing Catalog) -> Islands<'drawing> {
        let supplies = catalog.palette.supplies.iter().map(|each| each.label.as_str());
        let mut islands = Islands {
            held: supplies.chain([GROUND]).collect(),
            joined: BTreeMap::new(),
        };
        let sources = parts.iter().filter(|each| each.part.holds_voltage);
        islands.hold(&sources.map(|each| each.analog.as_slice()).collect::<Vec<_>>());
        for part in parts {
            let nets = &part.analog;
            let free: Vec<&str> = nets.iter().copied().filter(|net| !islands.held.contains(net)).collect();
            for pair in free.windows(2) {
                let (one, other) = (islands.first(pair[0]), islands.first(pair[1]));
                if one != other {
                    islands.joined.insert(one, other);
                }
            }
        }
        islands
    }

    /// Adds to the held nets those that `sources`, which hold the voltage between their nets, join to them.
    fn hold(&mut self, sources: &[&[&'drawing str]]) {
        let mut grew = true;
        while grew {
            grew = false;
            for nets in sources {
                if nets.iter().any(|net| self.held.contains(net)) {
                    for net in *nets {
                        grew |= self.held.insert(net);
                    }
                }
            }
        }
    }

    /// The net that stands for those joined with `net`; none for a net that is held.
    fn island(&self, net: &'drawing str) -> Option<&'drawing str> {
        (!self.held.contains(net)).then(|| self.first(net))
    }

    /// The net that stands for those joined with `net`.
    fn first(&self, mut net: &'drawing str) -> &'drawing str {
        while let Some(next) = self.joined.get(net) {
            net = next;
        }
        net
    }
}

impl Loops {
    /// The nets of `netlist` held at a voltage: the ground, the supplies and what ideal sources hold against them.
    pub(crate) fn held_nets(design: &Design, netlist: &Netlist, catalog: &Catalog) -> BTreeSet<String> {
        let placed = design.components.iter();
        let placed: Vec<Placed<'_>> = placed.filter_map(|each| Placed::of(each, netlist, catalog)).collect();
        let held = Islands::of(&placed, catalog).held;
        held.into_iter().map(ToString::to_string).collect()
    }
}

/// The ways of the values of a drawing: from each output to the inputs on its net, and through the analog circuit from
/// the parts that drive it to the parts that read it. A part that keeps a value passes nothing on.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Loops {
    /// The places.
    places: Vec<Place>,
    /// The ways that are a wire of logic, each from a place to one that reads it.
    logic: BTreeSet<(usize, usize)>,
    /// Those of them of one bit, where a part of one bit can stand.
    #[serde(default)]
    narrow: BTreeSet<(usize, usize)>,
}

impl Loops {
    /// The ways of `design`, whose nets are `netlist`.
    pub(crate) fn of(design: &Design, netlist: &Netlist, catalog: &Catalog) -> Loops {
        let placed = design.components.iter();
        let placed: Vec<Placed<'_>> = placed.filter_map(|each| Placed::of(each, netlist, catalog)).collect();
        let islands = Islands::of(&placed, catalog);
        let mut loops = Loops::default();
        let circuit = loops.circuit(&placed, &islands);
        let mut readers: BTreeMap<&str, Vec<usize>> = BTreeMap::new();
        let mut drivers: Vec<(usize, &str)> = Vec::new();
        for each in &placed {
            let place = loops.add(Place::of(each.component, each.part, catalog));
            let among = |nets: &[&str]| -> BTreeSet<usize> {
                let around = nets.iter().filter_map(|net| islands.island(net));
                around.map(|island| circuit[island]).collect()
            };
            loops.reach_circuit(place, each, &among(&each.analog));
            if !each.part.memory {
                for island in among(&each.reads) {
                    loops.places[island].next.insert(place);
                }
                loops.places[place].next.extend(among(&each.drives));
            }
            for net in &each.inputs {
                readers.entry(net).or_default().push(place);
            }
            let driven = each.outputs.iter().filter(|_| !each.part.memory);
            drivers.extend(driven.map(|net| (place, *net)));
        }
        let changing = netlist.nets.iter().filter(|net| {
            let found = catalog.wire_types.of(&net.wire_type);
            found.is_some_and(|kind| kind.records == Records::Changes)
        });
        let changing: BTreeMap<&str, u32> = changing.map(|net| (net.name.as_str(), net.width)).collect();
        for (place, net) in drivers {
            let read = readers.get(net).into_iter().flatten();
            loops.places[place].next.extend(read.clone());
            if let Some(width) = changing.get(net) {
                loops.logic.extend(read.clone().map(|reader| (place, *reader)));
                loops
                    .narrow
                    .extend(read.filter(|_| *width == 1).map(|reader| (place, *reader)));
            }
            // A terminal of the circuit may read the net too, as that of a converter on a signal does.
            let around = islands.island(net).and_then(|island| circuit.get(island));
            loops.places[place].next.extend(around);
        }
        loops
    }

    /// Adds a place for each of `islands`, and gives where each is.
    fn circuit<'drawing>(
        &mut self,
        placed: &[Placed<'drawing>],
        islands: &Islands<'drawing>,
    ) -> BTreeMap<&'drawing str, usize> {
        let mut circuit = BTreeMap::new();
        for net in placed
            .iter()
            .flat_map(|each| [&each.analog, &each.reads, &each.drives])
            .flatten()
        {
            if let Some(island) = islands.island(net) {
                let place = *circuit.entry(island).or_insert_with(|| self.add(Place::default()));
                self.places[place].nets.insert((*net).to_string());
            }
        }
        circuit
    }

    /// Joins `placed`, which is at `place`, with the islands `around` it: it acts on them by the levels it reads, and
    /// they on what it drives.
    fn reach_circuit(&mut self, place: usize, placed: &Placed<'_>, around: &BTreeSet<usize>) {
        if !placed.inputs.is_empty() && !placed.part.memory {
            self.places[place].next.extend(around);
        }
        if !placed.outputs.is_empty() {
            for island in around {
                self.places[*island].next.insert(place);
            }
        }
        let outputs = placed.outputs.iter().map(ToString::to_string);
        self.places[place].nets.extend(outputs);
    }

    /// Adds a place and gives where it is.
    fn add(&mut self, place: Place) -> usize {
        self.places.push(place);
        self.places.len() - 1
    }

    /// The place at `place`.
    pub(crate) fn place(&self, place: usize) -> &Place {
        &self.places[place]
    }

    /// The places whose part or one of whose nets is in `names`.
    pub(crate) fn named(&self, names: &BTreeSet<&str>) -> BTreeSet<usize> {
        let named = |place: &Place| {
            names.contains(place.name.as_str()) || place.nets.iter().any(|net| names.contains(net.as_str()))
        };
        (0..self.places.len())
            .filter(|each| named(&self.places[*each]))
            .collect()
    }

    /// The closed loops once the places of `held` pass nothing on: each the places that all reach one another.
    pub(crate) fn rounds(&self, held: &BTreeSet<usize>) -> Vec<BTreeSet<usize>> {
        self.rounds_among((0..self.places.len()).filter(|place| !held.contains(place)).collect())
    }

    /// The closed loops among `places`.
    fn rounds_among(&self, places: BTreeSet<usize>) -> Vec<BTreeSet<usize>> {
        let left = self.turning(places);
        let before = self.before(&left);
        let mut seen = BTreeSet::<usize>::new();
        let mut found = Vec::new();
        for start in &left {
            if seen.contains(start) {
                continue;
            }
            let ahead = Loops::reached(*start, |place| {
                self.places[place]
                    .next
                    .iter()
                    .copied()
                    .filter(|each| left.contains(each))
                    .collect()
            });
            let behind = Loops::reached(*start, |place| before[&place].clone());
            let round: BTreeSet<usize> = ahead.intersection(&behind).copied().collect();
            seen.extend(&round);
            if !round.is_empty() {
                found.push(round);
            }
        }
        found
    }

    /// What the parts on closed loops are, each by its id in the palette.
    pub(crate) fn looped_kinds(&self) -> BTreeSet<&str> {
        let rounds = self.rounds(&BTreeSet::new());
        let places = rounds.iter().flatten();
        places.map(|place| self.places[*place].kind.as_str()).collect()
    }

    /// The names of the parts on closed loops that a wire of logic is part of: those that can keep a level by
    /// themselves, as the gates of a latch do. A loop of signals or of the circuit holds none.
    pub(crate) fn latching_names(&self) -> BTreeSet<&str> {
        let rounds = self.rounds(&BTreeSet::new()).into_iter();
        let latching = rounds.filter(|round| {
            let within = |(from, to): &(usize, usize)| round.contains(from) && round.contains(to);
            self.logic.iter().any(within)
        });
        let names = latching.flatten().map(|place| self.places[place].name.as_str());
        names.filter(|name| !name.is_empty()).collect()
    }

    /// Whether a wire of one bit is part of `round`.
    pub(crate) fn has_narrow(&self, round: &BTreeSet<usize>) -> bool {
        let within = |(from, to): &(usize, usize)| round.contains(from) && round.contains(to);
        self.narrow.iter().any(within)
    }

    /// Gates of `round` that leave no loop in it that has a gate with a delay, the first being its `starter`.
    pub(crate) fn cut(&self, round: &BTreeSet<usize>) -> Vec<usize> {
        let mut cut = Vec::new();
        let mut left = vec![round.clone()];
        while let Some(mut round) = left.pop() {
            if let Some(gate) = self.starter(&round) {
                cut.push(gate);
                round.remove(&gate);
                left.extend(self.rounds_among(round));
            }
        }
        cut
    }

    /// The places that pass a value on only after a time.
    pub(crate) fn delayed(&self) -> BTreeSet<usize> {
        let delayed = (0..self.places.len()).filter(|place| self.places[*place].delay > 0.0);
        delayed.collect()
    }

    /// The gates of `held` in the order in which a loop is settled: as `starter` tells gates apart.
    pub(crate) fn in_turn(&self, round: &BTreeSet<usize>, held: &BTreeSet<usize>) -> Vec<usize> {
        let alike = self.ranks(round);
        let mut gates: Vec<usize> = round.intersection(held).copied().collect();
        gates.sort_by_key(|gate| (alike[gate], NaturalOrder::key(&self.places[*gate].name)));
        gates
    }

    /// The places a value of `round` gets to, those of `held` passing nothing on.
    pub(crate) fn beyond(&self, round: &BTreeSet<usize>, held: &BTreeSet<usize>) -> BTreeSet<usize> {
        let Some(start) = round.first() else {
            return BTreeSet::new();
        };
        Loops::reached(*start, |place| {
            let passes = !held.contains(&place);
            self.places[place].next.iter().copied().filter(|_| passes).collect()
        })
    }

    /// The gate of `round` to hold so that the loop starts: the one without which the fewest places are left going
    /// round; of those, by what each is, its delay and what stands before and after it all along the loop. Only gates
    /// alike in all of that, any of which would do, are told apart by their names.
    pub(crate) fn starter(&self, round: &BTreeSet<usize>) -> Option<usize> {
        let alike = self.ranks(round);
        let gates = round.iter().copied().filter(|place| self.places[*place].hold.is_some());
        gates.min_by_key(|gate| {
            let rest = round.iter().copied().filter(|place| place != gate).collect();
            (
                self.turning(rest).len(),
                alike[gate],
                NaturalOrder::key(&self.places[*gate].name),
            )
        })
    }

    /// A number for each place of `round`, the same for places that are alike: first by what they are, then again and
    /// again by the numbers of those before and after them, until that tells no more of them apart.
    fn ranks(&self, round: &BTreeSet<usize>) -> BTreeMap<usize, usize> {
        let before = self.before(round);
        let mut ranks = Loops::numbered(round.iter().map(|place| {
            let Place { kind, delay, .. } = &self.places[*place];
            (*place, (kind.as_str(), delay.to_bits()))
        }));
        loop {
            let sorted = |places: &mut dyn Iterator<Item = &usize>| {
                let mut found: Vec<usize> = places.filter_map(|place| ranks.get(place)).copied().collect();
                found.sort_unstable();
                found
            };
            let finer = Loops::numbered(round.iter().map(|place| {
                let after = sorted(&mut self.places[*place].next.iter());
                (*place, (ranks[place], after, sorted(&mut before[place].iter())))
            }));
            if finer.values().max() == ranks.values().max() {
                return ranks;
            }
            ranks = finer;
        }
    }

    /// The place of each key among the different ones, in their order.
    fn numbered<Key: Ord>(keys: impl Iterator<Item = (usize, Key)>) -> BTreeMap<usize, usize> {
        let keys: Vec<(usize, Key)> = keys.collect();
        let different: BTreeSet<&Key> = keys.iter().map(|(_, key)| key).collect();
        let order: BTreeMap<&Key, usize> = different.into_iter().zip(0..).collect();
        keys.iter().map(|(place, key)| (*place, order[key])).collect()
    }

    /// The places of `among` that go to each of them.
    fn before(&self, among: &BTreeSet<usize>) -> BTreeMap<usize, Vec<usize>> {
        let mut before: BTreeMap<usize, Vec<usize>> = among.iter().map(|place| (*place, Vec::new())).collect();
        for place in among {
            for next in &self.places[*place].next {
                if let Some(found) = before.get_mut(next) {
                    found.push(*place);
                }
            }
        }
        before
    }

    /// What is left of `places` when those that nothing of them reaches, or that reach nothing of them, are taken away
    /// for as long as there are any: nothing when no loop is among them.
    fn turning(&self, mut places: BTreeSet<usize>) -> BTreeSet<usize> {
        loop {
            let reached: BTreeSet<usize> = places
                .iter()
                .flat_map(|place| self.places[*place].next.iter().copied())
                .collect();
            let left: BTreeSet<usize> = places
                .iter()
                .copied()
                .filter(|place| reached.contains(place) && !self.places[*place].next.is_disjoint(&places))
                .collect();
            if left.len() == places.len() {
                return left;
            }
            places = left;
        }
    }

    /// The places that a way from `start` along `next` leads to.
    fn reached(start: usize, next: impl Fn(usize) -> Vec<usize>) -> BTreeSet<usize> {
        let mut seen = BTreeSet::new();
        let mut open = vec![start];
        while let Some(place) = open.pop() {
            open.extend(next(place).into_iter().filter(|each| seen.insert(*each)));
        }
        seen
    }
}
