//! What a person is shown of a model at an operating point: `catalog/readings.json` says which values of each model come
//! first, their titles and units, and the rule that names its region. Nothing here names a model: it is all data.

use serde::{Deserialize, Serialize};

use crate::refusal::Refusal;
use crate::results::operating::{DeviceValue, DeviceValues};

/// The text of the file.
const READINGS: &str = include_str!("../../../catalog/readings.json");

/// The prefixes a model's own names carry, which a person is not shown.
const PREFIXES: [&str; 2] = ["analog.", "device."];

/// A value shown first.
#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct FirstValue {
    /// The name engineers know it by.
    pub name: String,
    /// What the panel calls it.
    pub title: String,
    /// Its unit.
    pub unit: String,
    /// How it is made of the model's values; the value of `name` when not given.
    pub value: Option<String>,
}

impl FirstValue {
    /// How it is made of the model's values.
    pub fn formula(&self) -> &str {
        self.value.as_deref().unwrap_or(&self.name)
    }
}

/// One region, with what must hold for it.
#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Region {
    /// What it is called.
    pub say: String,
    /// Comparisons such as `vds < vdsat`, all of which must hold.
    #[serde(default)]
    pub when: Vec<String>,
}

/// The entry of some models.
#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ModelEntry {
    /// The modules it is for.
    pub modules: Vec<String>,
    /// The values shown first, in order.
    pub first: Vec<FirstValue>,
    /// The regions, the first that holds being said.
    #[serde(default)]
    pub region: Vec<Region>,
}

/// One value shown first, with its number.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Main {
    /// The name engineers know it by.
    pub name: String,
    /// What the panel calls it.
    pub title: String,
    /// Its unit.
    pub unit: String,
    /// The number.
    pub value: f64,
}

/// What a person is shown of one part.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Readout {
    /// The values shown first.
    pub main: Vec<Main>,
    /// The region, when the model has a rule and its values are there.
    pub region: Option<String>,
    /// Every value the model reports.
    pub all: Vec<DeviceValue>,
}

/// An expression over the values of one part: terms joined by ` + ` and ` - `, each a product of names and numbers.
struct Formula<'part>(&'part DeviceValues);

impl Formula<'_> {
    /// The number `text` gives; none when a value it names is not there.
    fn number(&self, text: &str) -> Option<f64> {
        let mut total = 0.0;
        let mut sign = 1.0;
        for word in text.split(' ') {
            match word {
                "+" => sign = 1.0,
                "-" => sign = -1.0,
                term => total += sign * self.product(term)?,
            }
        }
        Some(total)
    }

    /// The product of the factors of `term`.
    fn product(&self, term: &str) -> Option<f64> {
        term.split('*').try_fold(1.0, |product, factor| {
            let number = factor.parse().ok().or_else(|| self.0.number(factor))?;
            Some(product * number)
        })
    }

    /// Whether the comparison `text` holds; none when a value it names is not there or it is no comparison.
    fn holds(&self, text: &str) -> Option<bool> {
        if let Some((left, right)) = text.split_once(" <= ") {
            return Some(self.number(left)? <= self.number(right)?);
        }
        let (left, right) = text.split_once(" < ")?;
        Some(self.number(left)? < self.number(right)?)
    }

    /// The first region all of whose comparisons hold; none when one cannot be told before it is found.
    fn region(&self, regions: &[Region]) -> Option<String> {
        for region in regions {
            let mut all = true;
            for comparison in &region.when {
                all &= self.holds(comparison)?;
            }
            if all {
                return Some(region.say.clone());
            }
        }
        None
    }
}

/// The entries of the file.
pub struct ModelReadings {
    /// The entries.
    pub entries: Vec<ModelEntry>,
}

impl ModelReadings {
    /// The file as written.
    pub fn written() -> Result<ModelReadings, Refusal> {
        let entries = serde_json::from_str(READINGS)
            .map_err(|error| Refusal::new(format!("`catalog/readings.json`: {error}")))?;
        Ok(ModelReadings { entries })
    }

    /// The entry of the module `model`.
    pub fn entry(&self, model: &str) -> Option<&ModelEntry> {
        self.entries
            .iter()
            .find(|entry| entry.modules.iter().any(|each| each == model))
    }

    /// The names of the model's values that the entry of `model` reads.
    pub fn names(&self, model: &str) -> Vec<String> {
        let Some(entry) = self.entry(model) else {
            return Vec::new();
        };
        let formulas = entry.first.iter().map(FirstValue::formula);
        let comparisons = entry.region.iter().flat_map(|region| &region.when).map(String::as_str);
        formulas
            .chain(comparisons)
            .flat_map(|text| text.split([' ', '*']))
            .filter(|word| !matches!(*word, "+" | "-" | "<" | "<=") && word.parse::<f64>().is_err())
            .map(str::to_string)
            .collect()
    }

    /// What a person is shown of a part with `values`: a value that is not there is not shown.
    pub fn readout(&self, values: &DeviceValues) -> Readout {
        let formula = Formula(values);
        let entry = self.entry(&values.model);
        let main = entry
            .into_iter()
            .flat_map(|entry| &entry.first)
            .filter_map(|first| {
                Some(Main {
                    name: first.name.clone(),
                    title: first.title.clone(),
                    unit: first.unit.clone(),
                    // `+ 0.0` writes a negative zero as zero.
                    value: formula.number(first.formula())? + 0.0,
                })
            })
            .collect();
        let region = entry.and_then(|entry| formula.region(&entry.region));
        let all = values
            .values
            .iter()
            .map(|value| DeviceValue {
                name: PREFIXES
                    .iter()
                    .find_map(|prefix| value.name.strip_prefix(prefix))
                    .unwrap_or(&value.name)
                    .to_string(),
                ..value.clone()
            })
            .collect();
        Readout { main, region, all }
    }
}
