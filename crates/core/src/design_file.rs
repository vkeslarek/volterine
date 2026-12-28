//! `design.json`: one element to a line, in a fixed order, so that a change of one part is a change of one line.

use serde::Serialize;
use serde_json::Value;

use crate::catalog::Catalog;
use crate::design::Design;
use crate::identities::Identities;
use crate::refusal::Refusal;

/// The reader and writer of `design.json`.
pub struct DesignFile;

impl DesignFile {
    /// Reads the text of a file, refusing what is not a design of this version; each element has an identity of its own.
    pub fn read(text: &str) -> Result<Design, Refusal> {
        let broken = |error: serde_json::Error| Refusal::new(format!("`design.json` is not valid: {error}"));
        let value: Value = serde_json::from_str(text).map_err(broken)?;
        let format = value.get("format").and_then(Value::as_str);
        if format != Some(Design::FORMAT) {
            return Err(Refusal::new("`design.json` is not a Volterine design"));
        }
        let version = value.get("version").and_then(Value::as_u64);
        if version.is_none_or(|version| version > u64::from(Design::VERSION)) {
            return Err(Refusal::new(
                "`design.json` was written by a newer Volterine: it is left as it is",
            ));
        }
        let mut design: Design = serde_json::from_str(text).map_err(broken)?;
        Identities::give(&mut design);
        Ok(design)
    }

    /// The text of `design`: elements sorted, params in the order of the catalog; a design with no component needs none.
    pub fn write(design: &Design, catalog: Option<&Catalog>) -> Result<String, Refusal> {
        let ordered = DesignFile::ordered(design, catalog);
        let sections = [
            DesignFile::line("format", &ordered.format)?,
            DesignFile::line("version", &ordered.version)?,
            DesignFile::list("components", &ordered.components)?,
            DesignFile::list("wires", &ordered.wires)?,
            DesignFile::list("grounds", &ordered.grounds)?,
            DesignFile::list("labels", &ordered.labels)?,
            DesignFile::list("probes", &ordered.probes)?,
            DesignFile::line("run", &ordered.run)?,
        ];
        Ok(format!("{{\n{}\n}}\n", sections.join(",\n")))
    }

    /// `design` in the order of the file.
    fn ordered(design: &Design, catalog: Option<&Catalog>) -> Design {
        let mut ordered = design.clone();
        for (component, catalog) in ordered
            .components
            .iter_mut()
            .filter_map(|component| Some((component, catalog?)))
        {
            catalog.order_params(&component.model, &mut component.params);
            if let Some(waveform) = &mut component.waveform {
                catalog.order_params(&waveform.model, &mut waveform.params);
            }
        }
        ordered.components.sort_by(|left, right| left.name.cmp(&right.name));
        ordered.wires.sort_unstable();
        ordered.grounds.sort_unstable();
        ordered
            .labels
            .sort_by(|left, right| (&left.name, left.at).cmp(&(&right.name, right.at)));
        ordered.probes.sort_by(|left, right| left.name.cmp(&right.name));
        ordered
    }

    /// `"key": value` on one line.
    fn line(key: &str, value: &impl Serialize) -> Result<String, Refusal> {
        Ok(format!("  \"{key}\": {}", DesignFile::inline(value)?))
    }

    /// `"key": [` with one element to a line.
    fn list(key: &str, elements: &[impl Serialize]) -> Result<String, Refusal> {
        if elements.is_empty() {
            return Ok(format!("  \"{key}\": []"));
        }
        let lines = elements
            .iter()
            .map(|element| Ok(format!("    {}", DesignFile::inline(element)?)));
        let lines: Vec<String> = lines.collect::<Result<_, Refusal>>()?;
        Ok(format!("  \"{key}\": [\n{}\n  ]", lines.join(",\n")))
    }

    /// `value` on one line, with a space after each `,` and `:`.
    fn inline(value: &impl Serialize) -> Result<String, Refusal> {
        let value = serde_json::to_value(value).map_err(|error| Refusal::new(error.to_string()))?;
        Ok(DesignFile::spaced(&value))
    }

    /// The text of one JSON value.
    fn spaced(value: &Value) -> String {
        match value {
            Value::Array(elements) => {
                let elements: Vec<String> = elements.iter().map(DesignFile::spaced).collect();
                format!("[{}]", elements.join(", "))
            }
            Value::Object(fields) => {
                let fields: Vec<String> = fields
                    .iter()
                    .map(|(name, field)| format!("{}: {}", Value::from(name.as_str()), DesignFile::spaced(field)))
                    .collect();
                format!("{{{}}}", fields.join(", "))
            }
            Value::Null | Value::Bool(_) | Value::Number(_) | Value::String(_) => value.to_string(),
        }
    }
}
