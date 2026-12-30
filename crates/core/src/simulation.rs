//! Checks and runs as jobs of the application: each in a child process of its own group, so that cancel ends the compiler
//! too and a crash of generated code leaves the drawing alone.

use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::os::unix::process::CommandExt;
use std::path::PathBuf;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{Arc, Condvar, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant, SystemTime};

use crate::crash_report::CrashReports;
use crate::piperine::SimulationFault;
use crate::places::Places;
use crate::refusal::Refusal;
use crate::simulation_worker::{Answer, Job, MARK};
use crate::toolchain::Toolchain;

/// Where a job is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum JobState {
    /// Not ended.
    Running,
    /// Ended well.
    Done,
    /// Ended with faults.
    Failed,
    /// Ended by the user.
    Cancelled,
}

/// What is known of a job.
#[derive(Debug, Clone)]
pub struct JobStatus {
    /// Where it is.
    pub state: JobState,
    /// The last stage entered.
    pub stage: String,
    /// Seconds since it started, or that it took.
    pub elapsed: f64,
    /// Share done of a transient.
    pub share: Option<f64>,
    /// What a failed job found.
    pub faults: Vec<SimulationFault>,
}

/// One job and its process.
struct Running {
    /// The process group, the process id of the child.
    group: u32,
    /// Kept open while the job runs: the child ends when it closes.
    input: Mutex<Option<ChildStdin>>,
    /// What is known.
    status: Mutex<JobStatus>,
    /// When it started.
    started: Instant,
    /// Whether the process is gone: it writes no more.
    gone: (Mutex<bool>, Condvar),
}

impl Running {
    /// The status, also after a panic of a reader thread.
    fn status(&self) -> MutexGuard<'_, JobStatus> {
        self.status.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Waits until the process is gone, or gives up after `patience`.
    fn wait_gone(&self, patience: Duration) {
        let (gone, told) = &self.gone;
        let gone = gone.lock().unwrap_or_else(PoisonError::into_inner);
        drop(told.wait_timeout_while(gone, patience, |gone| !*gone));
    }

    /// Takes an answer of the child.
    fn take(&self, answer: Answer) {
        let mut status = self.status();
        if status.state != JobState::Running {
            return;
        }
        match answer {
            Answer::Stage { stage } => status.stage = stage,
            Answer::Share { share } => status.share = Some(share),
            Answer::Done => {
                status.state = JobState::Done;
                status.elapsed = self.started.elapsed().as_secs_f64();
            }
            Answer::Failed { faults } => {
                status.faults = faults;
                status.state = JobState::Failed;
                status.elapsed = self.started.elapsed().as_secs_f64();
            }
        }
    }

    /// Reads the child to its end; a child that ends without saying how is a failure.
    fn follow(&self, mut child: Child) {
        let complaints = child.stderr.take().map(|mut errors| {
            std::thread::spawn(move || {
                let mut text = Vec::new();
                let _read = errors.read_to_end(&mut text);
                String::from_utf8_lossy(&text).into_owned()
            })
        });
        if let Some(output) = child.stdout.take() {
            for line in BufReader::new(output).lines().map_while(Result::ok) {
                let answer = line.strip_prefix(MARK).map(serde_json::from_str::<Answer>);
                if let Some(Ok(answer)) = answer {
                    self.take(answer);
                }
            }
        }
        let ended = child
            .wait()
            .map_or_else(|error| error.to_string(), |status| status.to_string());
        *self.gone.0.lock().unwrap_or_else(PoisonError::into_inner) = true;
        self.gone.1.notify_all();
        let complaints = complaints.and_then(|reader| reader.join().ok()).unwrap_or_default();
        let lines: Vec<&str> = complaints.lines().rev().take(8).collect();
        let tail: Vec<&str> = lines.into_iter().rev().collect();
        let started = SystemTime::now().checked_sub(self.started.elapsed());
        let report = started.and_then(|started| CrashReports::of(&Places::here()).written_since(started));
        let report = report.map_or_else(String::new, |path| format!("\nA report is in `{}`.", path.display()));
        self.take(Answer::Failed {
            faults: vec![SimulationFault::new(
                "simulator",
                format!(
                    "The simulator stopped without an answer ({ended}).\n{}{report}",
                    tail.join("\n")
                ),
            )],
        });
    }
}

/// The jobs.
pub struct Simulation {
    /// The program that runs as the worker.
    program: PathBuf,
    /// Its arguments.
    arguments: Vec<String>,
    /// Variables of its environment besides ours.
    environment: Vec<(String, String)>,
    /// The jobs by number.
    jobs: Mutex<HashMap<u64, Arc<Running>>>,
}

impl Simulation {
    /// Jobs done by `program` called with `arguments`.
    pub fn new(program: PathBuf, arguments: Vec<String>) -> Simulation {
        Simulation {
            program,
            arguments,
            environment: Vec::new(),
            jobs: Mutex::new(HashMap::new()),
        }
    }

    /// Sets a variable of the environment of every job started from now.
    pub fn set_variable(&mut self, name: impl Into<String>, value: impl Into<String>) {
        self.environment.push((name.into(), value.into()));
    }

    /// The jobs by number.
    fn jobs(&self) -> MutexGuard<'_, HashMap<u64, Arc<Running>>> {
        self.jobs.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Starts `job` as number `number`.
    pub fn start(&self, number: u64, job: &Job) -> Result<(), Refusal> {
        let failed = |error: &dyn std::error::Error| Refusal::new(format!("the simulator did not start: {error}"));
        let line = serde_json::to_string(job).map_err(|error| failed(&error))?;
        let mut child = Command::new(&self.program)
            .args(&self.arguments)
            .env("PATH", Toolchain::search_path())
            .envs(self.environment.iter().map(|(name, value)| (name, value)))
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .process_group(0)
            .spawn()
            .map_err(|error| failed(&error))?;
        let mut input = child.stdin.take();
        if let Some(input) = &mut input {
            writeln!(input, "{line}").map_err(|error| failed(&error))?;
        }
        let running = Arc::new(Running {
            group: child.id(),
            input: Mutex::new(input),
            status: Mutex::new(JobStatus {
                state: JobState::Running,
                stage: "starting".to_string(),
                elapsed: 0.0,
                share: None,
                faults: Vec::new(),
            }),
            started: Instant::now(),
            gone: (Mutex::new(false), Condvar::new()),
        });
        self.jobs().insert(number, Arc::clone(&running));
        std::thread::spawn(move || running.follow(child));
        Ok(())
    }

    /// What is known of the job `number`.
    pub fn status(&self, number: u64) -> Option<JobStatus> {
        let running = self.jobs().get(&number).cloned()?;
        let mut status = running.status().clone();
        if status.state == JobState::Running {
            status.elapsed = running.started.elapsed().as_secs_f64();
        }
        Some(status)
    }

    /// The process group of the job `number`.
    pub fn group(&self, number: u64) -> Option<u32> {
        self.jobs().get(&number).map(|running| running.group)
    }

    /// Ends the job `number` and everything it started; returns once its process writes no more.
    pub fn cancel(&self, number: u64) {
        let Some(running) = self.jobs().get(&number).cloned() else {
            return;
        };
        {
            let mut status = running.status();
            if status.state != JobState::Running {
                return;
            }
            status.state = JobState::Cancelled;
            status.elapsed = running.started.elapsed().as_secs_f64();
        }
        let group = i32::try_from(running.group)
            .ok()
            .and_then(rustix::process::Pid::from_raw);
        if let Some(group) = group {
            let _killed = rustix::process::kill_process_group(group, rustix::process::Signal::KILL);
        }
        running.input.lock().unwrap_or_else(PoisonError::into_inner).take();
        running.wait_gone(Duration::from_secs(5));
    }
}

impl Drop for Simulation {
    fn drop(&mut self) {
        let numbers: Vec<u64> = self.jobs().keys().copied().collect();
        for number in numbers {
            self.cancel(number);
        }
    }
}
