//! Volterine as a desktop program: the front end in a window of the system, and one command, `call`, to the core.
//!
//! The same program started with the argument `simulation-worker` is the process that runs the simulator.

use std::process::ExitCode;
use std::sync::Arc;

use serde_json::Value;
use tauri::ipc::{Invoke, InvokeBody};
use volterine_core::application::Application;
use volterine_core::simulation_worker::SimulationWorker;

/// The answer to the window's calls.
struct Shell {
    /// The application.
    application: Application,
}

impl Shell {
    /// Carries out a call on a thread of its own: a command may wait for the catalog or write many files.
    fn handle(self: &Arc<Self>, invoke: Invoke) -> bool {
        if invoke.message.command() != "call" {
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
            match shell.application.call(name, arguments) {
                Ok(value) => resolver.resolve::<Value>(value),
                Err(refusal) => resolver.reject(refusal.message),
            }
        });
        true
    }

    /// Opens the window and waits for it to close.
    fn run() -> Result<(), String> {
        let program = std::env::current_exe().map_err(|error| error.to_string())?;
        let application = Application::new(program, vec![SimulationWorker::ARGUMENT.to_string()]);
        let shell = Arc::new(Shell { application });
        tauri::Builder::default()
            .plugin(tauri_plugin_dialog::init())
            .invoke_handler(move |invoke| shell.handle(invoke))
            .run(tauri::generate_context!())
            .map_err(|error| error.to_string())
    }
}

fn main() -> ExitCode {
    if std::env::args()
        .nth(1)
        .is_some_and(|argument| argument == SimulationWorker::ARGUMENT)
    {
        SimulationWorker::serve();
        return ExitCode::SUCCESS;
    }
    match Shell::run() {
        Ok(()) => ExitCode::SUCCESS,
        Err(message) => {
            eprintln!("volterine: {message}");
            ExitCode::FAILURE
        }
    }
}
