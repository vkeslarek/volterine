//! The small-signal values of the models that take up to a minute each to compile (BSIM, HiSIM, SOI), against the
//! circuit. Outside the gate, because no test of it compiles one; run by name, in release:
//! `cargo test --release -p volterine-core --test heavy_models -- --nocapture`.

#![cfg(test)]

#[path = "core/proof.rs"]
mod proof;
#[path = "core/support.rs"]
mod support;

use proof::Proofs;

#[test]
fn every_small_signal_value_of_the_heavy_models_agrees() {
    let mut wrong = Vec::new();
    for proof in Proofs::of("heavy") {
        let found = proof.disagreements();
        println!("{}: {} disagreements", proof.model, found.len());
        for one in &found {
            println!("  {one}");
        }
        wrong.extend(found);
    }
    assert!(wrong.is_empty(), "\n{}", wrong.join("\n"));
}
