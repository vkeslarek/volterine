//! The simulation worker on its own, for the tests of the core; the shells run the same code in their own program.

use volterine_core::simulation_worker::SimulationWorker;

fn main() {
    SimulationWorker::serve();
}
