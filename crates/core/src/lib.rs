//! The core of Volterine: everything but the window.
//!
//! A drawing is a [`design::Design`]; [`netlist::Netlist`] finds its nets and faults, [`generator::Generator`] writes its
//! MSL, [`project_folder::ProjectFolder`] keeps both on disk, and [`simulation::Simulation`] has a child process check
//! and run it with Piperine. [`application::Application`] is the one door the shells use.

pub mod application;

pub mod catalog;
pub mod design;
pub mod issue;
pub mod netlist;
pub mod piperine;
pub mod refusal;
