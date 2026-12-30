//! The child process: it reads one job, has Piperine do it and answers line by line. It ends when its input closes.

use std::collections::HashMap;
use std::io::{BufRead, Write};
use std::ops::ControlFlow;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

use crate::diagnosis::Diagnosis;
use crate::loop_start::LoopStart;
use crate::loops::Loops;
use crate::piperine::{OutputColumn, Piperine, RowSink, RunControl, RunEvent, RunOrder, SimulationFault};
use crate::refusal::Refusal;
use crate::rest_search::RestSearch;
use crate::results::ResultFolder;
use crate::results::device_plan::ValuePlan;
use crate::results::manifest::Manifest;
use crate::results::operating::{OperatingFile, ValuesFile};
use crate::results::reader::ResultReader;
use crate::results::recording::{Recording, ResultRecorder};
use crate::start_probe::StartProbe;

/// The analysis whose models' values are asked for.
const ANALYSIS: &str = "op";

/// What marks a line of the protocol among what else may be printed.
pub const MARK: &str = "@volterine ";

/// A job for the worker.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Job {
    /// The project's folder.
    pub directory: PathBuf,
    /// The run to do and what to record of it; none for a check.
    pub run: Option<(RunOrder, Recording)>,
    /// The source an operating point runs, which has its meters, in place of the project's.
    #[serde(default)]
    pub circuit: Option<String>,
    /// The run of the operating point whose models' values are asked for.
    #[serde(default)]
    pub values_of: Option<String>,
    /// The ways of the values, whose closed loops may need a start looked for.
    #[serde(default)]
    pub loops: Loops,
}

/// What a run of the values gives, which has no rows.
struct NoRows;

impl RowSink for NoRows {
    fn columns(&mut self, _columns: &[OutputColumn]) {}

    fn row(&mut self, _values: &[f64]) -> ControlFlow<()> {
        ControlFlow::Continue(())
    }

    fn change(&mut self, _time: f64, _stream: &str, _value: f64) -> ControlFlow<()> {
        ControlFlow::Continue(())
    }
}

/// A line the worker answers.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "event", rename_all = "lowercase")]
pub enum Answer {
    /// The stage entered.
    Stage {
        /// What is being done.
        stage: String,
    },
    /// How much of a transient is done, from 0 to 1.
    Share {
        /// The share.
        share: f64,
    },
    /// A transient holds at `at` seconds.
    Paused {
        /// The time it holds at.
        at: f64,
    },
    /// A transient that held goes on.
    Going,
    /// The pace a transient reaches.
    Pace {
        /// Simulated seconds in a second.
        reached: f64,
    },
    /// The job ended well; a run has written its result into the project.
    Done,
    /// The job failed.
    Failed {
        /// What Piperine found.
        faults: Vec<SimulationFault>,
    },
}

/// A line the application writes to a run under way.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(tag = "command", rename_all = "lowercase")]
pub enum Command {
    /// Hold a transient where it is.
    Pause,
    /// Let a held transient go on.
    Continue,
    /// End the run with what it has made.
    Stop,
    /// Keep so much of a live run.
    Keep {
        /// Simulated seconds.
        seconds: f64,
    },
    /// Hold a transient to a pace.
    Pace {
        /// Simulated seconds in a second; none goes as fast as it can.
        rate: Option<f64>,
    },
}

/// The worker.
pub struct SimulationWorker;

impl SimulationWorker {
    /// The argument that makes the application run as the worker.
    pub const ARGUMENT: &'static str = "simulation-worker";

    /// Does the job on standard input and ends.
    pub fn serve() {
        let mut line = String::new();
        if std::io::stdin().lock().read_line(&mut line).is_err() {
            return;
        }
        let job: Job = match serde_json::from_str(&line) {
            Ok(job) => job,
            Err(error) => {
                SimulationWorker::answer(&Answer::Failed {
                    faults: vec![SimulationFault::new(
                        "host",
                        format!("the job was not understood: {error}"),
                    )],
                });
                return;
            }
        };
        let control = Arc::new(RunControl::default());
        let heard = Arc::clone(&control);
        std::thread::spawn(move || SimulationWorker::listen(&heard));
        SimulationWorker::answer(&SimulationWorker::work(&job, &control));
    }

    /// Takes what the application says to the run; once the input closes, ends this process and what it started.
    fn listen(control: &RunControl) {
        for line in std::io::stdin().lock().lines().map_while(Result::ok) {
            match serde_json::from_str::<Command>(&line) {
                Ok(Command::Pause) => control.hold(),
                Ok(Command::Continue) => control.go(),
                Ok(Command::Stop) => control.end(),
                Ok(Command::Pace { rate }) => control.pace(rate),
                Ok(Command::Keep { seconds }) => control.keep(seconds),
                // A line that is no command is from another version of the application: it asks nothing.
                Err(_) => {}
            }
        }
        let group = rustix::process::getpgrp();
        if group == rustix::process::getpid() {
            let _killed = rustix::process::kill_process_group(group, rustix::process::Signal::KILL);
        }
        std::process::exit(1);
    }

    /// Writes one line of the protocol; a closed pipe ends the process through the watcher of the input.
    fn answer(answer: &Answer) {
        let Ok(text) = serde_json::to_string(answer) else {
            return;
        };
        let mut output = std::io::stdout().lock();
        let _written = writeln!(output, "{MARK}{text}").and_then(|()| output.flush());
    }

    /// Does the job.
    fn work(job: &Job, control: &RunControl) -> Answer {
        let done = match &job.values_of {
            Some(run) => SimulationWorker::values(job, run).map(|()| Answer::Done),
            None => SimulationWorker::run(job, control),
        };
        done.unwrap_or_else(|faults| Answer::Failed { faults })
    }

    /// Tells the stage entered.
    fn stage(stage: &str) {
        SimulationWorker::answer(&Answer::Stage {
            stage: stage.to_string(),
        });
    }

    /// Checks the project and does its run.
    fn run(job: &Job, control: &RunControl) -> Result<Answer, Vec<SimulationFault>> {
        SimulationWorker::stage("checking");
        let directory = match &job.circuit {
            Some(source) => {
                let operating = job.run.as_ref().is_none_or(|(order, _)| order.analysis == ANALYSIS);
                SimulationWorker::metered(&job.directory, source, if operating { "operating" } else { "periodic" })?
            }
            None => job.directory.clone(),
        };
        Piperine::check(&directory)?;
        let Some((order, recording)) = &job.run else {
            return Ok(Answer::Done);
        };
        SimulationWorker::stage("preparing");
        let mut told = Instant::now();
        let mut events = |event: RunEvent| match event {
            RunEvent::Compiling => SimulationWorker::stage("compiling"),
            RunEvent::Preparing => SimulationWorker::stage("preparing"),
            RunEvent::Running => SimulationWorker::stage("running"),
            RunEvent::Paused(at) => SimulationWorker::answer(&Answer::Paused { at }),
            RunEvent::Going => SimulationWorker::answer(&Answer::Going),
            RunEvent::Pace(reached) => SimulationWorker::answer(&Answer::Pace { reached }),
            RunEvent::Share(share) => {
                if told.elapsed() > Duration::from_millis(100) {
                    told = Instant::now();
                    SimulationWorker::answer(&Answer::Share { share });
                }
            }
        };
        Ok(SimulationWorker::attempt(
            job,
            &directory,
            order,
            recording,
            &mut events,
            control,
        ))
    }

    /// Runs the order. It first starts with nothing held; when its loops do not settle and nothing is written yet, a
    /// start is looked for and it is run again from there. Only a transient can start a loop that does not rest.
    fn attempt(
        job: &Job,
        directory: &Path,
        order: &RunOrder,
        recording: &Recording,
        events: &mut dyn FnMut(RunEvent),
        control: &RunControl,
    ) -> Answer {
        let (ran, answer) = SimulationWorker::record(job, directory, order, recording.clone(), events, control);
        let Some(faults) = ran else {
            return answer;
        };
        let transient = order.stop.is_some();
        let mut tries = 1;
        let mut probe = |start: &LoopStart<'_>| {
            tries += 1;
            SimulationWorker::answer(&Answer::Stage {
                stage: format!("looking for a start, try {tries}"),
            });
            StartProbe::levels(directory, order, start, transient)
        };
        let start = match RestSearch::run(&job.loops, faults.clone(), &mut probe) {
            Ok(start) if transient || !start.is_restless() => start,
            Ok(_) => return Answer::Failed { faults },
            Err(faults) => return Answer::Failed { faults },
        };
        let mut told = recording.clone();
        told.notes.extend(start.note());
        let order = StartProbe::order(order, &start);
        SimulationWorker::record(job, directory, &order, told, events, control).1
    }

    /// Runs the order once and records it: the answer, and apart the faults of a start that did not settle.
    fn record(
        job: &Job,
        directory: &Path,
        order: &RunOrder,
        recording: Recording,
        events: &mut dyn FnMut(RunEvent),
        control: &RunControl,
    ) -> (Option<Vec<SimulationFault>>, Answer) {
        let mut recorder = ResultRecorder::new(&job.directory, order, recording);
        recorder.follow(control);
        let since = Instant::now();
        let ran = Piperine::run(directory, order, events, &mut recorder, control);
        let restless = ran.as_ref().err().filter(|faults| {
            let restless = faults.iter().any(Diagnosis::is_restless);
            restless && !recorder.has_rows()
        });
        if let Some(faults) = restless {
            let answer = Answer::Failed { faults: faults.clone() };
            return (Some(faults.clone()), answer);
        }
        let written = recorder.finish(ran.as_ref().ok(), since.elapsed().as_secs_f64());
        let done = match (ran, written) {
            (Err(faults), _) => Err(faults),
            (Ok(_), Err(fault)) => Err(vec![fault]),
            (Ok(_), Ok(())) => SimulationWorker::keep_circuit(job, order),
        };
        let answer = match done {
            Ok(()) => Answer::Done,
            Err(faults) => Answer::Failed { faults },
        };
        (None, answer)
    }

    /// Keeps, beside the result of an operating point, the circuit that ran it, for the values asked of it later.
    fn keep_circuit(job: &Job, order: &RunOrder) -> Result<(), Vec<SimulationFault>> {
        let Some(source) = job.circuit.as_ref().filter(|_| order.analysis == ANALYSIS) else {
            return Ok(());
        };
        let folder = ResultFolder::of(&job.directory, &order.analysis);
        SimulationWorker::project(&job.directory, &ResultFolder::circuit(&folder), source)
    }

    /// Reads every value the models report from the circuit that the run `run` kept, and writes `values.json`.
    fn values(job: &Job, run: &str) -> Result<(), Vec<SimulationFault>> {
        SimulationWorker::stage("preparing");
        let refused = |refusal: Refusal| vec![SimulationFault::new("host", refusal.message)];
        let folder = ResultReader::named(&job.directory, ANALYSIS, run).map_err(refused)?.0;
        let operating = OperatingFile::read(&folder, run).map_err(refused)?;
        let manifest = Manifest::read(&folder).map_err(refused)?;
        let manifest = manifest.ok_or_else(|| refused(Refusal::new("the operating point is gone")))?;
        let circuit = ResultFolder::circuit(&folder);
        let mut order = manifest.order;
        order.held.clone_from(&operating.start.held);
        order.levels.clone_from(&operating.start.levels);
        let variables = Piperine::model_variables(&circuit, &order)?;
        let plan = ValuePlan::ask(&operating.parts, &mut order, variables);
        let numbers = if order.print.is_empty() {
            HashMap::new()
        } else {
            let mut events = |event: RunEvent| match event {
                RunEvent::Compiling => SimulationWorker::stage("compiling the models"),
                RunEvent::Preparing => SimulationWorker::stage("preparing"),
                RunEvent::Running => SimulationWorker::stage("solving"),
                RunEvent::Share(_) | RunEvent::Paused(_) | RunEvent::Going | RunEvent::Pace(_) => {}
            };
            Piperine::run(&circuit, &order, &mut events, &mut NoRows, &RunControl::default())?.numbers()
        };
        let values = ValuesFile {
            run: run.to_string(),
            parts: plan.values(|print| numbers.get(&print).copied()),
        };
        // A later run has the folder by now.
        OperatingFile::read(&folder, run).map_err(refused)?;
        values.write(&folder).map_err(refused)
    }

    /// Writes the project of a circuit that is not the saved one under `target/name`, and gives its folder.
    fn metered(directory: &Path, source: &str, name: &str) -> Result<PathBuf, Vec<SimulationFault>> {
        let circuit = directory.join("target").join(name);
        SimulationWorker::project(directory, &circuit, source)?;
        Ok(circuit)
    }

    /// Writes at `circuit` a project that has the manifest of the one at `directory`, the files beside its source and
    /// `source`.
    fn project(directory: &Path, circuit: &Path, source: &str) -> Result<(), Vec<SimulationFault>> {
        let failed = |error: std::io::Error| {
            let message = format!("the circuit cannot be written in `{}`: {error}", circuit.display());
            vec![SimulationFault::new("host", message)]
        };
        std::fs::create_dir_all(circuit.join("src")).map_err(failed)?;
        for entry in std::fs::read_dir(directory.join("src")).map_err(failed)? {
            let file = entry.map_err(failed)?.path();
            if let Some(name) = file.file_name().filter(|_| file.is_file()) {
                std::fs::copy(&file, circuit.join("src").join(name)).map_err(failed)?;
            }
        }
        std::fs::copy(directory.join("Piperine.toml"), circuit.join("Piperine.toml")).map_err(failed)?;
        std::fs::write(circuit.join("src").join("lib.msl"), source).map_err(failed)
    }
}
