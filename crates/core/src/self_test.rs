//! The program proves itself with no window: the RC of the welcome, made in a temporary folder, its operating point and
//! a transient through the worker, three numbers held to their formulas.

use std::path::PathBuf;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use serde_json::{Value, json};

use crate::application::Application;
use crate::compiler::Compilers;
use crate::host::linking::Linking;
use crate::refusal::Refusal;
use crate::toolchain::Toolchain;

/// The circuit: a source that steps from 1 V to 2 V at 1 µs into 1 kΩ and 1 nF.
const DESIGN: &str = include_str!("../sample/rc.json");

/// The longest a run is waited for: the first one on a machine builds what every circuit shares.
const PATIENCE: Duration = Duration::from_secs(600);

/// What a self-test that passed measured.
#[derive(Debug, Clone, PartialEq)]
pub struct Proven {
    /// The time of the first run, the operating point.
    pub first: Duration,
    /// The time of the second, the transient.
    pub second: Duration,
    /// The linker that linked.
    pub linker: String,
}

impl Proven {
    /// What is printed of it.
    pub fn lines(&self) -> String {
        format!(
            "self-test passed\nfirst run: {:.1} s\nsecond run: {:.1} s\nlinker: {}",
            self.first.as_secs_f64(),
            self.second.as_secs_f64(),
            self.linker
        )
    }
}

/// The project of one self-test, removed when the test ends.
pub struct SelfTest<'a> {
    /// What carries it out.
    application: &'a Application,
    /// The temporary folder.
    folder: PathBuf,
}

impl Drop for SelfTest<'_> {
    fn drop(&mut self) {
        // A folder left in the temporary folder is the system's to clear.
        let _removed = std::fs::remove_dir_all(&self.folder);
    }
}

impl<'a> SelfTest<'a> {
    /// Runs the self-test with `application`; the refusal says what failed.
    pub fn run(application: &'a Application) -> Result<Proven, Refusal> {
        let since = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_or(0, |since| since.as_nanos());
        let folder = std::env::temp_dir().join(format!("volterine-self-test-{}-{since}", std::process::id()));
        std::fs::create_dir(&folder).map_err(|error| Refusal::file(&folder, &error))?;
        SelfTest { application, folder }.prove()
    }

    /// Makes the project, runs it twice and holds the numbers.
    fn prove(&self) -> Result<Proven, Refusal> {
        let made = self.call("create_project", json!({ "parent": self.folder, "name": "self_test" }))?;
        let directory = made["directory"].clone();
        let design: Value = serde_json::from_str(DESIGN).map_err(|error| Refusal::new(error.to_string()))?;
        self.call("save_project", json!({ "directory": directory, "design": design }))?;

        let (first, rest) = self.ran(&directory, &design, "op")?;
        let reading = rest["readings"]
            .as_array()
            .and_then(|readings| readings.iter().find(|each| each["signal"]["name"] == "filtered"));
        SelfTest::held(
            "the operating point",
            reading.and_then(|each| each["value"].as_f64()),
            1.0,
            1e-6,
        )?;

        let (second, transient) = self.ran(&directory, &design, "transient")?;
        let column = transient["signals"]
            .as_array()
            .and_then(|signals| signals.iter().find(|each| each["name"] == "filtered"))
            .and_then(|each| each["column"].as_u64())
            .ok_or_else(|| Refusal::new("the transient has no `filtered`"))?;
        // One time constant after the step, and seven.
        for (time, expected) in [(2.0005e-6, 2.0 - (-1.0_f64).exp()), (8e-6, 2.0 - (-7.0_f64).exp())] {
            let value = self.value_at(&directory, &transient, column, time)?;
            SelfTest::held(&format!("the transient at {time} s"), value, expected, 0.01)?;
        }
        Ok(Proven {
            first,
            second,
            linker: SelfTest::linker(),
        })
    }

    /// What linked: a package's runs name the compiler's own linker, which Piperine uses or refuses; from source it is
    /// the machine's `cc` when there is one.
    fn linker() -> String {
        let own = || Linking::PACKAGED_NAME.to_string();
        if Compilers::here().packaged() {
            return own();
        }
        let cc = Toolchain::look().linker;
        cc.map_or_else(own, |path| path.display().to_string())
    }

    /// Runs `analysis` to its end: how long it took, and what the result says of itself.
    fn ran(&self, directory: &Value, design: &Value, analysis: &str) -> Result<(Duration, Value), Refusal> {
        let began = Instant::now();
        let started = self.call("start_run", json!({ "directory": directory, "analysis": analysis }))?;
        loop {
            let status = self.call("poll_job", json!({ "job": started["job"] }))?;
            match status["state"].as_str() {
                Some("done") => break,
                Some("running") if began.elapsed() < PATIENCE => std::thread::sleep(Duration::from_millis(50)),
                _ => {
                    return Err(Refusal::new(format!(
                        "the {analysis} run failed: {}",
                        SelfTest::said(&status)
                    )));
                }
            }
        }
        let took = began.elapsed();
        let listed = self.call("results", json!({ "directory": directory, "design": design }))?;
        let summary = listed["results"]
            .as_array()
            .and_then(|results| results.iter().find(|each| each["analysis"] == analysis));
        let summary = summary.ok_or_else(|| Refusal::new(format!("the {analysis} run left no result")))?;
        Ok((took, summary.clone()))
    }

    /// The value of the column `column` of a result at `time`.
    fn value_at(&self, directory: &Value, summary: &Value, column: u64, time: f64) -> Result<Option<f64>, Refusal> {
        let asked = json!({
            "directory": directory, "analysis": summary["analysis"], "run": summary["run"], "columns": [column],
            "from": time,
        });
        Ok(self.call("values", asked)?[0].as_f64())
    }

    /// Carries out one command.
    fn call(&self, name: &str, arguments: Value) -> Result<Value, Refusal> {
        self.application.call(name, arguments)
    }

    /// The faults of a job, or where it stands.
    fn said(status: &Value) -> String {
        let faults = status["issues"].as_array().into_iter().flatten();
        let said: Vec<&str> = faults
            .flat_map(|fault| [fault["message"].as_str(), fault["detail"].as_str()])
            .flatten()
            .collect();
        if said.is_empty() {
            status.to_string()
        } else {
            said.join("\n")
        }
    }

    /// Refuses a `value` of `what` that is not `expected` within `tolerance`.
    fn held(what: &str, value: Option<f64>, expected: f64, tolerance: f64) -> Result<(), Refusal> {
        match value {
            Some(value) if (value - expected).abs() <= tolerance => Ok(()),
            Some(value) => Err(Refusal::new(format!("{what} gives {value} V instead of {expected} V"))),
            None => Err(Refusal::new(format!("{what} gives no number"))),
        }
    }
}
