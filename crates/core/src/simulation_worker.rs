//! The child process: it reads one job, has Piperine do it and answers line by line. It ends when its input closes.

use std::io::{BufRead, Write};
use std::path::PathBuf;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

use crate::piperine::{Piperine, RunEvent, RunOrder, RunOutput, SimulationFault};

/// What marks a line of the protocol among what else may be printed.
pub const MARK: &str = "@volterine ";

/// The most rows a result carries to the window.
const MOST_ROWS: usize = 100_000;

/// A job for the worker.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Job {
    /// The project's folder.
    pub directory: PathBuf,
    /// The run to do; none for a check.
    pub order: Option<RunOrder>,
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
    /// The job ended well.
    Done {
        /// The table of a run.
        output: Option<RunOutput>,
        /// Whether rows were left out.
        thinned: bool,
    },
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
                    faults: vec![SimulationFault {
                        stage: "host".to_string(),
                        message: format!("the job was not understood: {error}"),
                        line: None,
                    }],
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
        let Some(order) = &job.order else {
            return Answer::Done {
                output: None,
                thinned: false,
            };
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
        match Piperine::run(&job.directory, order, &mut events) {
            Ok(mut output) => {
                let thinned = SimulationWorker::thin(&mut output);
                Answer::Done {
                    output: Some(output),
                    thinned,
                }
            }
            Err(faults) => Answer::Failed { faults },
        }
    }

    /// Keeps every k-th row and the last when there are too many.
    fn thin(output: &mut RunOutput) -> bool {
        let count = output.rows.len();
        if count <= MOST_ROWS {
            return false;
        }
        let step = count.div_ceil(MOST_ROWS);
        let mut place = 0;
        output.rows.retain(|_| {
            let kept = place % step == 0 || place == count - 1;
            place += 1;
            kept
        });
        output.row_prints.truncate(output.rows.len());
        true
    }
}
