//! Volterine as a desktop program: the front end in a window of the system, and two commands to the core: `call`, whose
//! answer is JSON, and `bytes`, whose answer is numbers.
//!
//! The same program started with the argument `simulation-worker` is the process that runs the simulator; with
//! `--self-test` it opens no window and proves that it can run a circuit. With `VOLTERINE_TELL_CALLS` set, the name of
//! each command the window asks is printed, which is how a proof with no screen knows that the page is there.
//!
//! On Windows it is a program of no console: what it prints is seen where its output is taken, and what stops it from
//! starting is said in a box.

#![cfg_attr(windows, windows_subsystem = "windows")]

use std::process::ExitCode;
use std::sync::Arc;

use serde_json::Value;
use tauri::ipc::{Invoke, InvokeBody, Response};
use volterine_core::application::Application;
use volterine_core::crash_report::CrashReports;
use volterine_core::self_test::SelfTest;
use volterine_core::simulation_worker::SimulationWorker;

/// The answer to the window's calls.
struct Shell {
    /// The application.
    application: Application,
}

impl Shell {
    /// Carries out a call on a thread of its own: a command may wait for the catalog or write many files.
    fn handle(self: &Arc<Self>, invoke: Invoke) -> bool {
        let command = invoke.message.command().to_string();
        if command != "call" && command != "bytes" {
            return false;
        }
        let InvokeBody::Json(mut body) = invoke.message.payload().clone() else {
            invoke.resolver.reject("the call is not JSON");
            return true;
        };
        let shell = Arc::clone(self);
        let resolver = invoke.resolver;
        std::thread::spawn(move || {
            let arguments = body["arguments"].take();
            let name = body["name"].as_str().unwrap_or_default();
            if std::env::var_os("VOLTERINE_TELL_CALLS").is_some() {
                eprintln!("call: {name}");
            }
            // The end of a measure of speed: the figures are printed and the program ends.
            if name == "measured"
                && let Some(report) = shell.application.measured(&arguments)
            {
                println!("{report}");
                std::process::exit(0);
            }
            if command == "bytes" {
                match shell.application.bytes(name, arguments) {
                    Ok(numbers) => resolver.resolve(Response::new(numbers)),
                    Err(refusal) => resolver.reject(refusal.message),
                }
                return;
            }
            match shell.application.call(name, arguments) {
                Ok(value) => resolver.resolve::<Value>(value),
                Err(refusal) => resolver.reject(refusal.message),
            }
        });
        true
    }

    /// The program's own proof, with no window: one small circuit from a drawing to its numbers.
    fn self_test() -> Result<(), String> {
        let program = std::env::current_exe().map_err(|error| error.to_string())?;
        let application = Application::new(program, vec![SimulationWorker::ARGUMENT.to_string()]);
        let proven = SelfTest::run(&application).map_err(|refusal| refusal.message)?;
        println!("{}", proven.lines());
        Ok(())
    }

    /// Whether the system has what the window is drawn with: Windows may lack Microsoft's `WebView2`, and the window
    /// would then not open with nothing said.
    #[cfg(windows)]
    fn has_web_view() -> Result<(), String> {
        tauri::webview_version().map(|_| ()).map_err(|_| {
            "Volterine needs the Microsoft Edge WebView2 Runtime, which this computer does not have. Install it from \
             https://developer.microsoft.com/microsoft-edge/webview2/ and open Volterine again."
                .to_string()
        })
    }

    /// Elsewhere the starter of the package says what is lacking.
    #[cfg(not(windows))]
    fn has_web_view() -> Result<(), String> {
        Ok(())
    }

    /// Says why the program ends: on the terminal, and on Windows, where there is none, in a box when one is asked.
    #[cfg(windows)]
    fn say(message: &str, boxed: bool) {
        eprintln!("volterine: {message}");
        if boxed {
            rfd::MessageDialog::new()
                .set_level(rfd::MessageLevel::Error)
                .set_title("Volterine")
                .set_description(message)
                .show();
        }
    }

    /// Says why the program ends, on the terminal.
    #[cfg(not(windows))]
    fn say(message: &str, _boxed: bool) {
        eprintln!("volterine: {message}");
    }

    /// Opens the window and waits for it to close. With `measure`, rows and whether gestures are measured, the window
    /// measures itself on a result of that many rows, prints the figures and ends.
    fn run(measure: Option<(usize, bool)>) -> Result<(), String> {
        let program = std::env::current_exe().map_err(|error| error.to_string())?;
        let mut application = Application::new(program, vec![SimulationWorker::ARGUMENT.to_string()]);
        if let Some((rows, gestures)) = measure {
            println!("Writing a result of {rows} rows…");
            application.measure(rows, gestures).map_err(|refusal| refusal.message)?;
        }
        Shell::has_web_view()?;
        let shell = Arc::new(Shell { application });
        tauri::Builder::default()
            .plugin(tauri_plugin_dialog::init())
            .invoke_handler(move |invoke| shell.handle(invoke))
            .run(tauri::generate_context!())
            .map_err(|error| error.to_string())
    }
}

fn main() -> ExitCode {
    CrashReports::install();
    let arguments: Vec<String> = std::env::args().skip(1).collect();
    if arguments
        .first()
        .is_some_and(|argument| argument == SimulationWorker::ARGUMENT)
    {
        SimulationWorker::serve();
        return ExitCode::SUCCESS;
    }
    // `measure [rows]`, or `measure gestures [rows]`.
    let measure = match arguments.first().map(String::as_str) {
        Some("measure") => {
            let gestures = arguments.get(1).is_some_and(|argument| argument == "gestures");
            let rows = arguments
                .get(if gestures { 2 } else { 1 })
                .and_then(|rows| rows.parse().ok());
            Some((rows.unwrap_or(if gestures { 1_000_000 } else { 10_000_000 }), gestures))
        }
        _ => None,
    };
    let tested = arguments.first().is_some_and(|argument| argument == "--self-test");
    let ran = if tested {
        Shell::self_test()
    } else {
        Shell::run(measure)
    };
    match ran {
        Ok(()) => ExitCode::SUCCESS,
        Err(message) => {
            // A proof is run with nobody there to close a box.
            Shell::say(&message, !tested);
            ExitCode::FAILURE
        }
    }
}
