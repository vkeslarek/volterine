//! Arithmetic and measurements over the signals of one result: text to a curve or to one number.
//!
//! [`syntax`] reads the text, [`evaluation`] walks it over [`names`], [`value`] does the arithmetic with its [`unit`],
//! and the measurements are those of [`waveform`] (time and levels) and [`response`] (frequency). Every measurement
//! reads the computed points; nothing is computed by the page.

pub mod evaluation;
pub mod function;
pub mod names;
pub mod response;
pub mod syntax;
pub mod unit;
pub mod value;
pub mod waveform;

use serde::Serialize;

/// Why a text cannot be computed, and the part of it at fault.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Fault {
    /// Where the part at fault begins, in UTF-16 units as the page counts.
    pub from: usize,
    /// Where it ends.
    pub to: usize,
    /// What is wrong, in words for a person.
    pub message: String,
}

impl Fault {
    /// A fault of the whole text or of a part of it.
    pub fn at(span: syntax::Span, message: impl Into<String>) -> Fault {
        Fault {
            from: span.from,
            to: span.to,
            message: message.into(),
        }
    }
}
