//! The licences a package may carry, and whether an expression such as `(MIT OR Apache-2.0) AND Unicode-3.0` can be
//! met with them.

/// The licences that allow giving the files on with their notices.
const ALLOWED: &[&str] = &[
    "MIT",
    "MIT-0",
    "Apache-2.0",
    "BSD-2-Clause",
    "BSD-3-Clause",
    "ISC",
    "Zlib",
    "Unicode-3.0",
    "MPL-2.0",
    "CC0-1.0",
    "OFL-1.1",
    "CDLA-Permissive-2.0",
];

/// A licence expression being read, word by word.
pub struct Licence {
    /// The words and brackets.
    words: Vec<String>,
    /// The next one.
    at: usize,
}

impl Licence {
    /// Whether the licences of the list are enough for `expression`; an expression that does not read is not.
    pub fn allowed(expression: &str) -> bool {
        let spaced = expression.replace('/', " OR ").replace('(', " ( ").replace(')', " ) ");
        let mut licence = Licence {
            words: spaced.split_whitespace().map(str::to_string).collect(),
            at: 0,
        };
        licence.either() == Some(true) && licence.at == licence.words.len()
    }

    /// Terms joined by `OR`: one of them is enough.
    fn either(&mut self) -> Option<bool> {
        let mut met = self.all()?;
        while self.took("OR") {
            met = self.all()? || met;
        }
        Some(met)
    }

    /// Terms joined by `AND`: each is needed.
    fn all(&mut self) -> Option<bool> {
        let mut met = self.one()?;
        while self.took("AND") {
            met = self.one()? && met;
        }
        Some(met)
    }

    /// One licence, with the exception it may be given `WITH`, or an expression in brackets.
    fn one(&mut self) -> Option<bool> {
        if self.took("(") {
            let met = self.either()?;
            return self.took(")").then_some(met);
        }
        let name = self.words.get(self.at)?.clone();
        self.at += 1;
        if self.took("WITH") {
            // An exception only adds permissions.
            self.at += 1;
        }
        Some(ALLOWED.contains(&name.as_str()))
    }

    /// Whether the next word is `word`, which is then passed.
    fn took(&mut self, word: &str) -> bool {
        let found = self.words.get(self.at).is_some_and(|next| next == word);
        self.at += usize::from(found);
        found
    }
}
