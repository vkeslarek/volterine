//! The core of Volterine: everything but the window.
//!
//! A drawing is a [`design::Design`]; [`netlist::Netlist`] finds its nets and faults, [`generator::Generator`] writes its
//! MSL, [`project_folder::ProjectFolder`] keeps both on disk, and [`simulation::Simulation`] has a child process check
//! and run it with Piperine. [`application::Application`] is the one door the shells use.

pub mod analysis;
pub mod application;
pub mod catalog;
pub mod catalog_files;
mod clock_pace;
pub mod compiler;
pub mod crash_report;
pub mod design;
pub mod design_file;
mod diagnosis;
mod edges;
pub mod expression;
mod fast_detail;
pub mod generator;
pub mod host;
mod identities;
pub mod installation;
pub mod issue;
pub mod kept_names;
pub mod library;
mod loop_start;
mod loops;
pub mod menu_entry;
pub mod model_readings;
pub mod netlist;
pub mod number_block;
mod pacer;
pub mod param_title;
pub mod piperine;
pub mod places;
pub mod plots_file;
pub mod project_folder;
mod project_holds;
pub mod quantity;
pub mod refusal;
mod rest_search;
pub mod results;
pub mod run_plan;
pub mod sample_result;
pub mod self_test;
pub mod settings_file;
pub mod simulation;
pub mod simulation_worker;
pub mod sizing;
mod start_probe;
pub mod table_file;
pub mod table_grid;
pub mod time_step;
pub mod toolchain;
mod wire_check;
pub mod wire_types;
