//! The child process: it reads one job, has Piperine do it and answers line by line. It ends when its input closes.

use std::io::{BufRead, Write};
use std::path::PathBuf;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

use crate::diagnosis::Diagnosis;
use crate::loop_start::LoopStart;
use crate::loops::Loops;
use crate::piperine::{Piperine, RunEvent, RunOrder, SimulationFault};
use crate::rest_search::RestSearch;
use crate::results::recording::{Recording, ResultRecorder};
use crate::start_probe::StartProbe;

/// What marks a line of the protocol among what else may be printed.
pub const MARK: &str = "@volterine ";

/// A job for the worker.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Job {
    /// The project's folder.
    pub directory: PathBuf,
    /// The run to do and what to record of it; none for a check.
    pub run: Option<(RunOrder, Recording)>,
    /// The ways of the values, whose closed loops may need a start looked for.
    #[serde(default)]
    pub loops: Loops,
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
    /// The job ended well; a run has written its result into the project.
    Done,
    /// The job failed.
    Failed {
        /// What Piperine found.
        faults: Vec<SimulationFault>,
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
        std::thread::spawn(SimulationWorker::end_with_the_application);
        SimulationWorker::answer(&SimulationWorker::work(&job));
    }

    /// Waits for the input to close, then ends this process and what it started.
    fn end_with_the_application() {
        let mut rest = Vec::new();
        let _closed = std::io::Read::read_to_end(&mut std::io::stdin().lock(), &mut rest);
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
    fn work(job: &Job) -> Answer {
        SimulationWorker::answer(&Answer::Stage {
            stage: "checking".to_string(),
        });
        if let Err(faults) = Piperine::check(&job.directory) {
            return Answer::Failed { faults };
        }
        let Some((order, recording)) = &job.run else {
            return Answer::Done;
        };
        SimulationWorker::answer(&Answer::Stage {
            stage: "preparing".to_string(),
        });
        let mut told = Instant::now();
        let mut events = |event: RunEvent| match event {
            RunEvent::Compiling => SimulationWorker::answer(&Answer::Stage {
                stage: "compiling".to_string(),
            }),
            RunEvent::Running => SimulationWorker::answer(&Answer::Stage {
                stage: "running".to_string(),
            }),
            RunEvent::Share(share) => {
                if told.elapsed() > Duration::from_millis(100) {
                    told = Instant::now();
                    SimulationWorker::answer(&Answer::Share { share });
                }
            }
        };
        SimulationWorker::run(job, order, recording, &mut events)
    }

    /// Runs the order. It first starts with nothing held; when its loops do not settle and nothing is written yet, a
    /// start is looked for and it is run again from there. Only a transient can start a loop that does not rest.
    fn run(job: &Job, order: &RunOrder, recording: &Recording, events: &mut dyn FnMut(RunEvent)) -> Answer {
        let (ran, answer) = SimulationWorker::record(job, order, recording.clone(), events);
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
            StartProbe::levels(&job.directory, order, start, transient)
        };
        let start = match RestSearch::run(&job.loops, faults.clone(), &mut probe) {
            Ok(start) if transient || !start.is_restless() => start,
            Ok(_) => return Answer::Failed { faults },
            Err(faults) => return Answer::Failed { faults },
        };
        let mut told = recording.clone();
        told.notes.extend(start.note());
        SimulationWorker::record(job, &StartProbe::order(order, &start), told, events).1
    }

    /// Runs the order once and records it: the answer, and apart the faults of a start that did not settle.
    fn record(
        job: &Job,
        order: &RunOrder,
        recording: Recording,
        events: &mut dyn FnMut(RunEvent),
    ) -> (Option<Vec<SimulationFault>>, Answer) {
        let mut recorder = ResultRecorder::new(&job.directory, order, recording);
        let since = Instant::now();
        let ran = Piperine::run(&job.directory, order, events, &mut recorder);
        let restless = ran.as_ref().err().filter(|faults| {
            let restless = faults.iter().any(Diagnosis::is_restless);
            restless && !recorder.has_rows()
        });
        if let Some(faults) = restless {
            let answer = Answer::Failed { faults: faults.clone() };
            return (Some(faults.clone()), answer);
        }
        let written = recorder.finish(ran.as_ref().ok(), since.elapsed().as_secs_f64());
        let answer = match (ran, written) {
            (Err(faults), _) => Answer::Failed { faults },
            (Ok(_), Err(fault)) => Answer::Failed { faults: vec![fault] },
            (Ok(_), Ok(())) => Answer::Done,
        };
        (None, answer)
    }
}
