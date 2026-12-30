//! Volterine in a browser: `cargo run -p volterine-browser`, then open the printed address. `--port N` chooses the port.

use std::process::ExitCode;

use volterine_browser::Server;
use volterine_core::application::Application;
use volterine_core::crash_report::CrashReports;
use volterine_core::simulation_worker::SimulationWorker;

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
    let mut measure = None;
    let port = match arguments.as_slice() {
        [] => Ok(0),
        [flag, port] if flag == "--port" => port.parse().map_err(|_| "the port is not a number".to_string()),
        [word, rows] if word == "measure" => {
            measure = rows.parse::<usize>().ok();
            Ok(0)
        }
        _ => Err("usage: volterine-browser [--port N | measure ROWS]".to_string()),
    };
    let started = port.and_then(|port| {
        let program = std::env::current_exe().map_err(|error| error.to_string())?;
        let mut application = Application::new(program, vec![SimulationWorker::ARGUMENT.to_string()]);
        if let Some(rows) = measure {
            application.measure(rows, false).map_err(|refusal| refusal.message)?;
        }
        Server::start(port, application)
    });
    match started {
        Ok(server) => {
            println!("Volterine is open at {}", server.address());
            server.serve();
            ExitCode::SUCCESS
        }
        Err(message) => {
            eprintln!("volterine-browser: {message}");
            ExitCode::FAILURE
        }
    }
}
