//! The local server: who it answers, and every command through `POST /call`.

#![cfg(test)]

use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpStream;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Arc;
use std::time::Duration;

use serde_json::{Value, json};
use volterine_browser::{Server, TOKEN_HEADER};
use volterine_core::application::Application;

/// Starts of the server tried: one in four left a request unanswered when the server's threads were a shared pool.
const STARTS: usize = 100;

/// The connections a browser keeps to one host.
const KEPT: usize = 6;

/// How long an answer is waited for.
const PATIENCE: Duration = Duration::from_secs(6);

/// A server running in a thread, and how to ask it.
struct Running {
    /// The server.
    server: Arc<Server>,
}

impl Running {
    /// Starts a server whose jobs are never done: no command here needs a worker to finish.
    fn start() -> Running {
        let application = Application::new(PathBuf::from("true"), Vec::new());
        let server = Arc::new(Server::start(0, application).expect("it starts"));
        let serving = Arc::clone(&server);
        std::thread::spawn(move || serving.serve());
        Running { server }
    }

    /// Sends a `POST /call` for `host` with `token`, and gives the status and the body.
    fn send(&self, host: &str, token: Option<&str>, name: &str, arguments: &Value) -> (u16, Value) {
        let body = json!({ "name": name, "arguments": arguments }).to_string();
        let token = token.map_or_else(String::new, |token| format!("{TOKEN_HEADER}: {token}\r\n"));
        let request = format!(
            "POST /call HTTP/1.1\r\nHost: {host}\r\n{token}Content-Length: {}\r\nConnection: close\r\n\r\n{body}",
            body.len()
        );
        let mut stream = TcpStream::connect(("127.0.0.1", self.server.port)).expect("connects");
        stream.write_all(request.as_bytes()).expect("sent");
        let mut answer = String::new();
        stream.read_to_string(&mut answer).expect("read");
        let status = answer[9..12].parse().expect("a status");
        let body = answer.split_once("\r\n\r\n").map_or("", |parts| parts.1);
        (status, serde_json::from_str(body).unwrap_or(Value::Null))
    }

    /// A call as the front end makes it.
    fn call(&self, name: &str, arguments: Value) -> Value {
        let host = format!("127.0.0.1:{}", self.server.port);
        let (status, body) = self.send(&host, Some(self.server.token()), name, &arguments);
        assert_eq!(status, 200, "{name}: {body}");
        body
    }
}

#[test]
fn a_call_without_the_token_is_refused() {
    let running = Running::start();
    let parent = tempfile::tempdir().expect("a folder");
    let host = format!("127.0.0.1:{}", running.server.port);
    let create = json!({ "parent": parent.path(), "name": "stolen" });
    let token = running.server.token();
    for (host, token) in [
        (host.as_str(), None),
        (host.as_str(), Some("0000")),
        ("evil.example", Some(token)),
    ] {
        let (status, body) = running.send(host, token, "create_project", &create);
        assert_eq!(status, 403, "{body}");
    }
    assert_eq!(std::fs::read_dir(parent.path()).expect("the folder").count(), 0);
}

#[test]
fn every_command_answers_through_the_server() {
    let running = Running::start();
    let parent = tempfile::tempdir().expect("a folder");
    assert!(running.call("catalog", json!({}))["parts"].is_array());
    let made = running.call("create_project", json!({ "parent": parent.path(), "name": "one" }));
    let directory = made["directory"].clone();
    let opened = running.call("open_project", json!({ "directory": directory }));
    let design = opened["design"].clone();
    let saved = running.call("save_project", json!({ "directory": directory, "design": design }));
    assert_eq!(saved["issues"][0]["message"], "The design has no ground");
    let analyzed = running.call("analyze", json!({ "design": design }));
    assert_eq!(analyzed["nets"], json!([]));
    for command in ["start_check", "start_run"] {
        let job = running.call(command, json!({ "directory": directory }))["job"].clone();
        assert_eq!(running.call("poll_job", json!({ "job": job }))["state"], "failed");
        running.call("cancel_job", json!({ "job": job }));
    }
    assert!(running.call("toolchain", json!({}))["advice"].is_array());
    let folders = running.call("list_folders", json!({ "directory": parent.path() }));
    assert_eq!(folders["folders"], json!([{ "name": "one", "project": true }]));
}

/// A start of the program, ended when dropped, and what a page knows of it.
struct Started {
    /// The process.
    program: Child,
    /// The port it listens on.
    port: u16,
    /// The token of this start.
    token: String,
}

impl Started {
    /// Starts the program and reads the address it prints.
    fn new() -> Started {
        let mut program = Command::new(env!("CARGO_BIN_EXE_volterine-browser"))
            .stdout(Stdio::piped())
            .spawn()
            .expect("it starts");
        let mut line = String::new();
        let output = program.stdout.take().expect("its output");
        BufReader::new(output).read_line(&mut line).expect("the address");
        let address = line.trim().rsplit_once(':').expect("a port").1;
        let (port, token) = address.split_once("/#").expect("a token");
        Started {
            program,
            port: port.parse().expect("a number"),
            token: token.to_string(),
        }
    }

    /// A connection that waits for no answer longer than [`PATIENCE`].
    fn connect(&self) -> TcpStream {
        let stream = TcpStream::connect(("127.0.0.1", self.port)).expect("connects");
        stream.set_read_timeout(Some(PATIENCE)).expect("a time limit");
        stream
    }

    /// A call that leaves its connection open, of a command that starts no program: what is timed is the server.
    fn kept_request(&self) -> String {
        let folder = json!({ "directory": env!("CARGO_MANIFEST_DIR") });
        let body = json!({ "name": "list_folders", "arguments": folder }).to_string();
        format!(
            "POST /call HTTP/1.1\r\nHost: 127.0.0.1:{}\r\n{TOKEN_HEADER}: {}\r\nContent-Length: {}\r\n\r\n{body}",
            self.port,
            self.token,
            body.len()
        )
    }

    /// Sends `request` and reads its whole answer; whether it came.
    fn exchange(stream: &mut TcpStream, request: &str) -> bool {
        if stream.write_all(request.as_bytes()).is_err() {
            return false;
        }
        let mut reader = BufReader::new(stream);
        let mut length = 0;
        loop {
            let mut line = String::new();
            if reader.read_line(&mut line).map_or(true, |read| read == 0) {
                return false;
            }
            if let Some((name, value)) = line.split_once(':')
                && name.eq_ignore_ascii_case("content-length")
            {
                length = value.trim().parse().expect("a length");
            }
            if line == "\r\n" {
                break;
            }
        }
        reader.read_exact(&mut vec![0; length]).is_ok()
    }
}

impl Drop for Started {
    fn drop(&mut self) {
        let _ended = self.program.kill();
        let _reaped = self.program.wait();
    }
}

#[test]
fn no_request_of_a_page_that_keeps_its_connections_goes_unanswered() {
    for start in 0..STARTS {
        let program = Started::new();
        let request = program.kept_request();
        let mut first = program.connect();
        assert!(
            Started::exchange(&mut first, &request),
            "start {start}: the first request"
        );
        let asking: Vec<_> = std::iter::once(first)
            .chain((1..KEPT).map(|_| program.connect()))
            .map(|mut connection| {
                let request = request.clone();
                std::thread::spawn(move || {
                    let answered = (0..2).filter(|_| Started::exchange(&mut connection, &request)).count();
                    (answered, connection)
                })
            })
            .collect();
        // Each connection stays open until all have been answered, as a browser's do.
        let done: Vec<_> = asking.into_iter().map(|asked| asked.join().expect("asked")).collect();
        let answered: usize = done.iter().map(|(answered, _)| answered).sum();
        assert_eq!(answered, 2 * KEPT, "start {start}: requests left unanswered");
    }
}
