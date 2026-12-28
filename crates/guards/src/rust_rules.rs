//! What the syntax tree of a Rust file shows: free functions, macros, suppressions and abbreviated names.

use proc_macro2::Span;
use syn::visit::{self, Visit};

use crate::source_tree::SourceFile;

/// Short forms that are not allowed as a word of a declared name.
const ABBREVIATIONS: &[&str] = &[
    "arg", "args", "attr", "buf", "calc", "cfg", "cmd", "coord", "ctx", "cur", "def", "desc", "dir", "elem", "err",
    "evt", "expr", "fmt", "func", "idx", "impl", "init", "iter", "len", "mgr", "msg", "num", "obj", "param", "pos",
    "prev", "ptr", "ref", "req", "res", "ret", "src", "str", "sym", "temp", "tmp", "util", "val", "var", "vec",
];

/// The terms Piperine and SPICE spell in short form.
const TERMS: &[&str] = &["param"];

/// Reads one Rust file and collects its findings.
pub struct RustRules<'file> {
    /// The file read.
    file: &'file SourceFile,
    /// What was found, each as `path:line: message`.
    findings: Vec<String>,
}

impl<'file> RustRules<'file> {
    /// The findings of `file`; a file that does not parse is a finding.
    pub fn findings(file: &'file SourceFile) -> Vec<String> {
        let mut rules = RustRules {
            file,
            findings: Vec::new(),
        };
        match syn::parse_file(&file.text) {
            Ok(syntax) => rules.visit_file(&syntax),
            Err(error) => rules.add(error.span(), &format!("does not parse: {error}")),
        }
        rules.findings
    }

    /// Adds a finding at `span`.
    fn add(&mut self, span: Span, message: &str) {
        self.findings
            .push(format!("{}:{}: {message}", self.file.path, span.start().line));
    }

    /// Checks the words of a declared name.
    fn check_name(&mut self, name: &syn::Ident) {
        let text = name.to_string();
        let short = text
            .split('_')
            .find(|word| ABBREVIATIONS.contains(word) && !TERMS.contains(word));
        if let Some(word) = short {
            self.add(name.span(), &format!("the name `{text}` holds the short form `{word}`"));
        }
    }

    /// Whether the language itself asks for `function` to be free.
    fn may_be_free(function: &syn::ItemFn) -> bool {
        let is_test = function.attrs.iter().any(|attribute| attribute.path().is_ident("test"));
        function.sig.ident == "main" || function.sig.abi.is_some() || is_test
    }
}

impl<'syntax> Visit<'syntax> for RustRules<'_> {
    fn visit_item_fn(&mut self, function: &'syntax syn::ItemFn) {
        if !RustRules::may_be_free(function) {
            let message = format!("`{}` is a free function: give it an owner type", function.sig.ident);
            self.add(function.sig.ident.span(), &message);
        }
        visit::visit_item_fn(self, function);
    }

    fn visit_signature(&mut self, signature: &'syntax syn::Signature) {
        self.check_name(&signature.ident);
        visit::visit_signature(self, signature);
    }

    fn visit_field(&mut self, field: &'syntax syn::Field) {
        if let Some(name) = &field.ident {
            self.check_name(name);
        }
        visit::visit_field(self, field);
    }

    fn visit_item_macro(&mut self, item: &'syntax syn::ItemMacro) {
        if item.mac.path.is_ident("macro_rules") {
            self.add(item.mac.path.segments[0].ident.span(), "defines a macro");
        }
    }

    fn visit_attribute(&mut self, attribute: &'syntax syn::Attribute) {
        let Some(name) = attribute.path().get_ident() else {
            return;
        };
        let is_inner = matches!(attribute.style, syn::AttrStyle::Inner(_));
        if name == "allow" || name == "ignore" || (name == "expect" && is_inner) {
            self.add(name.span(), &format!("`{name}` switches a rule or a test off"));
        }
    }
}
