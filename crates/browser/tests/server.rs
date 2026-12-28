//! The local server: who it answers, and every command through `POST /call`.

#![cfg(test)]

use std::io::{Read, Write};
use std::net::TcpStream;
use std::path::PathBuf;
use std::sync::Arc;

use serde_json::{Value, json};
use volterine_browser::{Server, TOKEN_HEADER};
use volterine_core::application::Application;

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
