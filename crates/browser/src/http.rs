//! As much of HTTP/1.1 as a page asks of this server: each connection is read by a thread of its own, one request after
//! another, so that no request waits for a thread that another connection holds.

use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpStream;

/// The most bytes of the lines before a body.
const LARGEST_HEAD: u64 = 64 * 1024;

/// The most bytes of a body.
const LARGEST_BODY: usize = 32 * 1024 * 1024;

/// One request of a connection.
pub struct Request {
    /// `GET`, `POST`, ...
    pub method: String,
    /// The path asked for, with what follows it.
    pub target: String,
    /// The headers, each with its name and value.
    headers: Vec<(String, String)>,
    /// The body.
    pub body: Vec<u8>,
}

impl Request {
    /// The value of the header `name`, in any case of letters.
    pub fn header(&self, name: &str) -> Option<&str> {
        let found = self.headers.iter().find(|(each, _)| each.eq_ignore_ascii_case(name));
        found.map(|(_, value)| value.as_str())
    }

    /// Whether the other side asks for the connection to end with the answer.
    pub fn closes(&self) -> bool {
        self.header("Connection")
            .is_some_and(|value| value.eq_ignore_ascii_case("close"))
    }
}

/// The answer to one request.
pub struct Answer {
    /// The status code.
    pub status: u16,
    /// The content type.
    pub kind: &'static str,
    /// The body.
    pub body: Vec<u8>,
}

/// A connection a browser opened.
pub struct Connection {
    /// The stream, read through a buffer and written directly.
    stream: BufReader<TcpStream>,
}

impl Connection {
    /// The connection over `stream`.
    pub fn over(stream: TcpStream) -> Connection {
        Connection {
            stream: BufReader::new(stream),
        }
    }

    /// The next request; none when the other side has closed, or says what is not read here: the connection is then
    /// done with.
    pub fn next(&mut self) -> Option<Request> {
        let mut head = (&mut self.stream).take(LARGEST_HEAD);
        let first = Connection::line(&mut head)?;
        let mut words = first.split(' ');
        let (method, target) = (words.next()?.to_string(), words.next()?.to_string());
        let mut headers = Vec::new();
        loop {
            let line = Connection::line(&mut head)?;
            if line.is_empty() {
                break;
            }
            let (name, value) = line.split_once(':')?;
            headers.push((name.to_string(), value.trim().to_string()));
        }
        let mut request = Request {
            method,
            target,
            headers,
            body: Vec::new(),
        };
        request.body = self.body(&request)?;
        Some(request)
    }

    /// Sends `answer`; whether it went.
    pub fn send(&mut self, answer: &Answer) -> bool {
        let head = format!(
            "HTTP/1.1 {} {}\r\nContent-Type: {}\r\nContent-Length: {}\r\n\r\n",
            answer.status,
            if answer.status == 200 { "OK" } else { "Refused" },
            answer.kind,
            answer.body.len()
        );
        // In one write: a head sent alone waits for the other side to acknowledge it before the body follows.
        let mut whole = head.into_bytes();
        whole.extend_from_slice(&answer.body);
        self.stream.get_mut().write_all(&whole).is_ok()
    }

    /// One line of the head, without its end.
    fn line(head: &mut impl BufRead) -> Option<String> {
        let mut line = String::new();
        head.read_line(&mut line).ok()?;
        line.strip_suffix("\r\n").map(str::to_string)
    }

    /// The body of `request`, as long as its header says; a body in pieces is not read.
    fn body(&mut self, request: &Request) -> Option<Vec<u8>> {
        if request.header("Transfer-Encoding").is_some() {
            return None;
        }
        let length = match request.header("Content-Length") {
            Some(length) => length.parse::<usize>().ok()?,
            None => 0,
        };
        if length > LARGEST_BODY {
            return None;
        }
        let mut body = vec![0; length];
        self.stream.read_exact(&mut body).ok()?;
        Some(body)
    }
}
