# Analyses and results, delivery 1: verification 3

Verdict: **PASS**. G1 of verification 2 is repaired, and the HTTP reader that replaces `tiny_http` holds.

Judged: `feature/results-area` at d2d5a8b, by an agent that wrote none of it, in headless Chrome and with raw
connections. AR-41 to AR-44 in the native window stay **open**, not judged: no window was opened. The gate was not
repeated: the author reports it green on this commit.

## G1: repeated identities

R2 of 1 kΩ and R3 of 2 kΩ in parallel take 2 mA and 1 mA; `mid` is 2 V and `vin` 5 V. The file was edited beside a result
made before the edit. Each case was opened, run (operating point and transient), saved after a change, and reopened.

| Identities in the file | Opened over the old result | After a run, and reopened |
|---|---|---|
| R3 has that of R2, copy last | `i2`, `i3`: "not in this result"; `mid`, `vin` right | all four right |
| The same, copy first | the same | all four right |
| R1, R2 and R3 alike | the same | all four right |
| The four probes alike | no value | all four right |
| The four probes and R2 alike | no value | all four right |
| Repeated, missing, empty, with a point, and equal to one that would be made | no wrong value | all four right |

No wrong number in any. After the save every identity in the file is unique, and the second reading keeps them. That the
first element loses its identity too (AD-032) is accepted.

## The HTTP reader

- **Address.** It listens on 127.0.0.1 alone; the network address of the machine refuses the connection.
- **Malformed.** 21 requests: noise, bytes that are no text, bare newlines, a first line of 3 MB, 50,000 headers, a
  length that is negative, too large or past the limit, a body in pieces or cut short, JSON nested 200,000 deep, wrong or
  two hosts, no token or an empty one, a path outside the front end, `OPTIONS`. Each is refused or closed, except the
  body cut short, which waits on its own connection. After each one a normal request was answered in 1 ms.
- **Endless.** With 1,500 unfinished requests held, with 30 promised bodies of 33 MB, and with a client that never reads,
  a normal request is answered in 1 to 2 ms. The threads go when the connections do, and the memory does not grow from
  round to round.
- **Another web page.** A page of another origin cannot read the page, a call or a frame. Its calls, plain, `no-cors` or
  with the header, and a WebSocket get nothing; no project was made. A foreign name that leads to 127.0.0.1 gets 403.
- **The stuck request of verification 2.** 40 starts, 520 requests: none unanswered. It was 16.

## Speed, `npm run speed` once, in headless Chrome

| Measure | Value | Target |
|---|---|---|
| AR-41 opening 10 million rows | 275 ms | 300 ms |
| AR-41 after the last row of a run | at most 45 ms | 300 ms |
| AR-42 frame, 95th percentile | 16.7 ms, the worst 133.3 ms | 33 ms at the 95th |
| AR-43 memory of a signal | 11.1 MB | 15 MB |
| AR-44 simulating process | 54 MB, flat to 1.8 million points | flat |

## Friction, which does not fail the delivery

After an identity shared by *probes* is given anew, the open plot says "removed from the drawing" of probes that are on
it, and a run does not put them back; a reopen does.
