//! The program's own proof: it passes with the build's compiler, and says what is wrong without one.

use volterine_core::self_test::SelfTest;

use crate::support::Bench;

#[test]
fn the_self_test_passes_and_fails_saying_why() {
    let proven = SelfTest::run(Bench::application()).expect("the self-test passes");
    assert!(
        proven.lines().starts_with("self-test passed\nfirst run: "),
        "{}",
        proven.lines()
    );

    let cache = tempfile::tempdir().expect("a folder");
    let mut application = Bench::own_application();
    let simulation = application.simulation_mut();
    simulation.set_variable("PIPERINE_CACHE_DIR", cache.path().to_str().expect("a path"));
    simulation.set_variable("PIPERINE_RUSTC", "/nowhere/rustc");
    let refused = SelfTest::run(&application).expect_err("no compiler");
    assert!(refused.message.contains("/nowhere/rustc"), "{}", refused.message);
}
