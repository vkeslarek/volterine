//! The text of an expression as a tree, each node with the place of the text it came from.
//!
//! `sum := product (('+' | '-') product)*`, `product := signed (('*' | '/') signed)*`, `signed := '-' signed | power`,
//! `power := atom ('^' signed)?`, `atom := number | name | name '(' sum (',' sum)* ')' | '(' sum ')'`. A name that
//! is not a plain word, as one with a space, is written between `"` quotes.

use crate::expression::Fault;
use crate::quantity::Quantity;

/// A part of a text, in UTF-16 units.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Span {
    /// Where it begins.
    pub from: usize,
    /// Where it ends.
    pub to: usize,
}

/// The two-sided operators.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Operator {
    /// `+`
    Add,
    /// `-`
    Subtract,
    /// `*`
    Multiply,
    /// `/`
    Divide,
    /// `^`
    Power,
}

/// What a node is.
#[derive(Debug, Clone, PartialEq)]
pub enum Term {
    /// A number as typed.
    Number(f64),
    /// A name, such as `time`, a probe or `R1.p`.
    Name(String),
    /// A function with its arguments.
    Call(String, Vec<Node>),
    /// A minus before a term.
    Negated(Box<Node>),
    /// Two terms joined by an operator.
    Joined(Operator, Box<Node>, Box<Node>),
}

/// A term and where it stands.
#[derive(Debug, Clone, PartialEq)]
pub struct Node {
    /// What it is.
    pub term: Term,
    /// Where it stands.
    pub span: Span,
}

/// The deepest nesting a text may have, so that no text overflows the stack.
const DEEPEST: usize = 100;

/// Reads a text.
pub struct Parser<'text> {
    /// What is left, with the place of its first character.
    text: &'text str,
    /// The byte read next.
    at: usize,
    /// The nesting now.
    depth: usize,
}

impl<'text> Parser<'text> {
    /// The tree of `text`.
    pub fn read(text: &'text str) -> Result<Node, Fault> {
        let mut parser = Parser { text, at: 0, depth: 0 };
        let node = parser.sum()?;
        parser.blank();
        if parser.at < text.len() {
            let rest = Span {
                from: parser.place(parser.at),
                to: parser.place(text.len()),
            };
            return Err(Fault::at(rest, "Nothing was expected here. Is an operator missing?"));
        }
        Ok(node)
    }

    /// The place of byte `at` in UTF-16 units.
    fn place(&self, at: usize) -> usize {
        self.text.get(..at).map_or(0, |head| head.encode_utf16().count())
    }

    /// Skips spaces.
    fn blank(&mut self) {
        let rest = self.rest();
        self.at += rest.len() - rest.trim_start().len();
    }

    /// What is left.
    fn rest(&self) -> &'text str {
        self.text.get(self.at..).unwrap_or_default()
    }

    /// Takes `symbol` when it is next.
    fn take(&mut self, symbol: char) -> bool {
        self.blank();
        let next = self.rest().starts_with(symbol);
        if next {
            self.at += symbol.len_utf8();
        }
        next
    }

    /// The first of `operators` that is next.
    fn operator(&mut self, operators: &[(char, Operator)]) -> Option<Operator> {
        operators
            .iter()
            .find(|(symbol, _)| self.take(*symbol))
            .map(|each| each.1)
    }

    /// The node of `term` from the node's start to here.
    fn node(&self, term: Term, from: usize) -> Node {
        let span = Span {
            from,
            to: self.place(self.at),
        };
        Node { term, span }
    }

    /// Operands joined by `operators`, each read by `next`.
    fn chain(
        &mut self,
        operators: &[(char, Operator)],
        next: fn(&mut Parser<'text>) -> Result<Node, Fault>,
    ) -> Result<Node, Fault> {
        let mut left = next(self)?;
        let mut joined = 0;
        while let Some(operator) = self.operator(operators) {
            let right = next(self)?;
            let from = left.span.from;
            left = self.node(Term::Joined(operator, Box::new(left), Box::new(right)), from);
            joined += 1;
            if joined > DEEPEST {
                return Err(Fault::at(left.span, "The expression is too long."));
            }
        }
        Ok(left)
    }

    /// A sum.
    fn sum(&mut self) -> Result<Node, Fault> {
        self.chain(&[('+', Operator::Add), ('-', Operator::Subtract)], Parser::product)
    }

    /// A product.
    fn product(&mut self) -> Result<Node, Fault> {
        self.chain(&[('*', Operator::Multiply), ('/', Operator::Divide)], Parser::signed)
    }

    /// A term with its sign.
    fn signed(&mut self) -> Result<Node, Fault> {
        self.blank();
        let from = self.place(self.at);
        self.depth += 1;
        if self.depth > DEEPEST {
            let here = Span { from, to: from + 1 };
            return Err(Fault::at(here, "The expression is nested too deeply."));
        }
        let node = if self.take('-') {
            let inner = self.signed()?;
            self.node(Term::Negated(Box::new(inner)), from)
        } else {
            self.power()?
        };
        self.depth -= 1;
        Ok(node)
    }

    /// An atom and its power.
    fn power(&mut self) -> Result<Node, Fault> {
        let base = self.atom()?;
        if !self.take('^') {
            return Ok(base);
        }
        let exponent = self.signed()?;
        let from = base.span.from;
        Ok(self.node(Term::Joined(Operator::Power, Box::new(base), Box::new(exponent)), from))
    }

    /// A number, a name, a call or a bracket.
    fn atom(&mut self) -> Result<Node, Fault> {
        self.blank();
        let from = self.place(self.at);
        if self.take('(') {
            let inner = self.sum()?;
            self.close()?;
            return Ok(self.node(inner.term, from));
        }
        match self.rest().chars().next() {
            Some('"') => self.quoted(from),
            Some(first) if first.is_ascii_digit() || first == '.' => self.number(from),
            Some(first) if first.is_alphabetic() || first == '_' => self.named(from),
            _ => {
                let here = Span { from, to: from + 1 };
                Err(Fault::at(here, "A number, a name or `(` is expected here."))
            }
        }
    }

    /// The closing bracket.
    fn close(&mut self) -> Result<(), Fault> {
        if self.take(')') {
            return Ok(());
        }
        let here = self.place(self.at);
        let span = Span {
            from: here,
            to: here + 1,
        };
        Err(Fault::at(span, "A `)` is missing."))
    }

    /// A number with an exponent or a suffix of MSL.
    fn number(&mut self, from: usize) -> Result<Node, Fault> {
        let start = self.at;
        let mut before = ' ';
        for symbol in self.rest().chars() {
            let signed = matches!(symbol, '+' | '-') && matches!(before, 'e' | 'E');
            if !(symbol.is_alphanumeric() || symbol == '.' || signed) {
                break;
            }
            before = symbol;
            self.at += symbol.len_utf8();
        }
        let text = self.text.get(start..self.at).unwrap_or_default();
        let span = Span {
            from,
            to: self.place(self.at),
        };
        let read = Quantity::read(text);
        let number = read.ok_or_else(|| Fault::at(span, format!("`{text}` is no number.")))?;
        Ok(Node {
            term: Term::Number(number.value()),
            span,
        })
    }

    /// A name between quotes.
    fn quoted(&mut self, from: usize) -> Result<Node, Fault> {
        self.at += 1;
        let Some((name, _)) = self.rest().split_once('"') else {
            let span = Span { from, to: from + 1 };
            return Err(Fault::at(span, "A `\"` is missing."));
        };
        self.at += name.len() + 1;
        Ok(self.node(Term::Name(name.to_string()), from))
    }

    /// A name, and its arguments when a bracket follows.
    fn named(&mut self, from: usize) -> Result<Node, Fault> {
        let start = self.at;
        let length = self
            .rest()
            .find(|symbol: char| !(symbol.is_alphanumeric() || symbol == '_' || symbol == '.'))
            .unwrap_or(self.rest().len());
        self.at += length;
        let name = self.text.get(start..self.at).unwrap_or_default().to_string();
        if !self.take('(') {
            return Ok(self.node(Term::Name(name), from));
        }
        let mut arguments = Vec::new();
        while !self.take(')') {
            arguments.push(self.sum()?);
            if !self.take(',') {
                self.close()?;
                break;
            }
        }
        Ok(self.node(Term::Call(name, arguments), from))
    }
}
