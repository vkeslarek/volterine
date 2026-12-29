//! The small-signal values of the models that compile in seconds, against the circuit.

use crate::proof::Proofs;

#[test]
fn every_small_signal_value_agrees_with_the_difference_of_the_current() {
    let wrong: Vec<String> = Proofs::of("light")
        .iter()
        .flat_map(|proof| proof.disagreements())
        .collect();
    assert!(wrong.is_empty(), "\n{}", wrong.join("\n"));
}
