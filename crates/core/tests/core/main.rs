//! The tests of the core, Piperine inside, as one program so that they share the catalog.

#![cfg(test)]

mod analyses;
mod board;
mod catalog_files;
mod checked;
mod drawing;
mod faults;
mod gate_flip_flops;
mod generator;
mod interfaces;
mod live;
mod logic;
mod logic_library;
mod logic_start;
mod measure;
mod mixed_analyses;
mod netlist;
mod operating;
mod parts;
mod phasor;
mod power;
mod project;
mod proof;
mod reading_rules;
mod results;
mod self_test;
mod shared_thermal;
mod signals;
mod simulation;
mod small_signal;
mod steps;
mod support;
mod tables;
mod titles;
mod types;
