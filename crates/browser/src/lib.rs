//! The application behind a local web server: the front end as files, each command as `POST /call`, and those whose
//! answer is numbers as `POST /bytes`.
//!
//! The server listens on 127.0.0.1 only. A call must carry the token printed at start and name this server as its host:
//! any page open in the same browser could otherwise write files and start programs.

mod http;

use std::net::{Ipv4Addr, TcpListener};
use std::sync::Arc;

use include_dir::{Dir, include_dir};
use serde_json::{Value, json};
use volterine_core::application::Application;

use crate::http::{Answer, Connection, Request};

/// The built front end.
static FRONT_END: Dir<'_> = include_dir!("$CARGO_MANIFEST_DIR/../../ui/dist");

/// The header that carries the token.
pub const TOKEN_HEADER: &str = "X-Volterine-Token";

/// What every request is judged by.
struct Door {
    /// The application.
    application: Application,
    /// The token of this start.
    token: String,
    /// The hosts that name this server.
    hosts: [String; 2],
}

impl Door {
    /// The answer to one request.
    fn answer(&self, request: &Request) -> Answer {
        let named = request
            .header("Host")
            .is_some_and(|host| self.hosts.iter().any(|ours| ours == host));
        if !named {
            return Door::refused(403, "this server is not that host");
        }
        let path = request.target.split(['?', '#']).next().unwrap_or("/");
        match (request.method.as_str(), path) {
            ("POST", "/call") => self.command(request, false),
            ("POST", "/bytes") => self.command(request, true),
            ("GET", _) => Door::file(path),
            _ => Door::refused(405, "not a method of this server"),
        }
    }

    /// Carries out the command in the body; `numbers` says which kind of answer it gives.
    fn command(&self, request: &Request, numbers: bool) -> Answer {
        if request.header(TOKEN_HEADER) != Some(&self.token) {
            return Door::refused(403, "the token is missing or wrong: open the address printed at start");
        }
        let Ok(mut call) = serde_json::from_slice::<Value>(&request.body) else {
            return Door::refused(400, "the call is not JSON");
        };
        let arguments = call["arguments"].take();
        let Some(name) = call["name"].as_str() else {
            return Door::refused(400, "the call has no name");
        };
        if numbers {
            return match self.application.bytes(name, arguments) {
                Ok(body) => Door::typed(200, body, "application/octet-stream"),
                Err(refusal) => Door::refused(400, &refusal.message),
            };
        }
        // The end of a measure of speed: the figures are printed for whoever started the server.
        if name == "measured"
            && let Some(report) = self.application.measured(&arguments)
        {
            println!("{report}\nmeasured");
            return Door::json(200, &json!({}));
        }
        match self.application.call(name, arguments) {
            Ok(value) => Door::json(200, &value),
            Err(refusal) => Door::refused(400, &refusal.message),
        }
    }

    /// A file of the front end.
    fn file(path: &str) -> Answer {
        let name = match path.trim_start_matches('/') {
            "" => "index.html",
            name => name,
        };
        let Some(file) = FRONT_END.get_file(name) else {
            return Door::refused(404, "no such file");
        };
        let kind = match name.rsplit('.').next() {
            Some("html") => "text/html; charset=utf-8",
            Some("js") => "text/javascript; charset=utf-8",
            Some("css") => "text/css; charset=utf-8",
            Some("svg") => "image/svg+xml",
            Some("woff2") => "font/woff2",
            Some("woff") => "font/woff",
            _ => "application/octet-stream",
        };
        Door::typed(200, file.contents().to_vec(), kind)
    }

    /// A refusal as JSON.
    fn refused(status: u16, message: &str) -> Answer {
        Door::json(status, &json!({ "error": message }))
    }

    /// A JSON answer.
    fn json(status: u16, value: &Value) -> Answer {
        Door::typed(status, value.to_string().into_bytes(), "application/json")
    }

    /// A body of the type `kind`.
    fn typed(status: u16, body: Vec<u8>, kind: &'static str) -> Answer {
        Answer { status, kind, body }
    }
}

/// The local server.
pub struct Server {
    /// The listener.
    listener: TcpListener,
    /// What answers.
    door: Arc<Door>,
    /// The port it listens on.
    pub port: u16,
}

impl Server {
    /// Listens on 127.0.0.1 at `port`, 0 for a free one, for `application`.
    pub fn start(port: u16, application: Application) -> Result<Server, String> {
        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, port)).map_err(|error| error.to_string())?;
        let port = listener.local_addr().map_err(|error| error.to_string())?.port();
        let mut random = [0_u8; 24];
        getrandom::fill(&mut random).map_err(|error| error.to_string())?;
        let token = random.iter().map(|byte| format!("{byte:02x}")).collect();
        let hosts = [format!("127.0.0.1:{port}"), format!("localhost:{port}")];
        Ok(Server {
            listener,
            door: Arc::new(Door {
                application,
                token,
                hosts,
            }),
            port,
        })
    }

    /// The token of this start.
    pub fn token(&self) -> &str {
        &self.door.token
    }

    /// The address to open.
    pub fn address(&self) -> String {
        format!("http://127.0.0.1:{}/#{}", self.port, self.token())
    }

    /// Answers requests until the process ends.
    pub fn serve(&self) {
        for stream in self.listener.incoming().filter_map(Result::ok) {
            let door = Arc::clone(&self.door);
            // A thread for each connection: a browser keeps few, and a long command holds only its own.
            std::thread::spawn(move || {
                let mut connection = Connection::over(stream);
                while let Some(request) = connection.next() {
                    if !connection.send(&door.answer(&request)) || request.closes() {
                        break;
                    }
                }
            });
        }
    }
}
