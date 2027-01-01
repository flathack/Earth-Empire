//! Private request channel on the simulation child's inherited pipes.
//! Single writer, one outstanding operation. A failed operation leaves the
//! channel usable. Broken framing ends the session without logging credentials.
use earth_store::Directory;
use serde::Deserialize;
use serde_json::{Value, json};
use std::io::{self, BufRead, Read, Write};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
enum Request {
    Read([String; 1]),
    Register(String, String),
    Commit(String, u64, String, bool),
    Remove([String; 1]),
    Authenticate(String, String),
    Bind(String, u32, String),
    Disconnect(String, u32, u32),
    Bindings([String; 1]),
    Team(String, u32),
}
impl Request {
    fn apply(self, d: &mut Directory, payload: &str, measure: bool) -> io::Result<Value> {
        use Request::*;
        Ok(match self {
            Read([name]) => json!(d.read(&name)?),
            Register(name, raw) => {
                d.register(&name, &raw)?;
                Value::Null
            }
            Commit(name, _, format, rotate) => {
                let start = measure.then(std::time::Instant::now);
                d.commit(&name, payload, &format, rotate)?;
                json!(start.map_or(0., |t| t.elapsed().as_secs_f64() * 1000.))
            }
            Remove([name]) => json!(d.remove(&name)),
            Authenticate(name, key) => json!(d.authenticate(&name, &key).map_or(-1, i64::from)),
            Bind(name, seat, key) => json!(d.bind(&name, seat, &key)?),
            Disconnect(name, seat, id) => json!(d.disconnect(&name, seat, id)),
            Bindings([name]) => json!(
                d.bindings(&name)
                    .iter()
                    .flat_map(|&(s, id)| [s, id])
                    .collect::<Vec<_>>()
            ),
            Team(name, seat) => json!(d.team(&name, seat)),
        })
    }
}

pub fn serve(
    mut directory: Directory,
    mut input: impl BufRead,
    mut output: impl Write,
) -> io::Result<()> {
    let measure = std::env::var("EARTH_TICK_METRICS").as_deref() == Ok("1");
    let mut line = String::new();
    let mut payload = String::new();
    while input.read_line(&mut line)? != 0 {
        let request: Request =
            serde_json::from_str(&line).map_err(|_| io::ErrorKind::InvalidData)?;
        // The commit body is the original UTF-8 payload, with no trailing
        // delimiter. Drain it even for a rejected room before replying.
        if let Request::Commit(_, length, _, _) = &request {
            payload.clear();
            let count = input.by_ref().take(*length).read_to_string(&mut payload)?;
            if count as u64 != *length {
                return Err(io::ErrorKind::UnexpectedEof.into());
            }
        }
        let reply = match request.apply(&mut directory, &payload, measure) {
            Ok(value) => json!({"value":value}),
            Err(err) => json!({"error":err.kind().to_string()}),
        };
        let bytes = serde_json::to_vec(&reply)?;
        let size = u32::try_from(bytes.len()).map_err(|_| io::ErrorKind::InvalidData)?;
        output.write_all(&size.to_be_bytes())?;
        output.write_all(&bytes)?;
        output.flush()?;
        line.clear();
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn short_commit_never_acknowledges_or_publishes() {
        let root = tempfile::tempdir().unwrap();
        let mut replies = vec![];
        let error = serve(
            Directory::new(root.path().into()),
            &b"{\"commit\":[\"a\",10,\"{}\",true]}\n{}"[..],
            &mut replies,
        )
        .unwrap_err();
        assert_eq!(error.kind(), io::ErrorKind::UnexpectedEof);
        assert!(replies.is_empty());
        assert_eq!(root.path().read_dir().unwrap().count(), 0);
    }

    #[test]
    fn failed_operation_preserves_reply_order() {
        let root = tempfile::tempdir().unwrap();
        let mut replies = vec![];
        let body = "{\n\"name\":\"Flussüberquerung\"}";
        let input = format!(
            "{{\"read\":[\"../x\"]}}\n{{\"commit\":[\"missing\",{},\"{{}}\",true]}}\n{body}{{\"read\":[\"valid\"]}}\n",
            body.len()
        );
        serve(
            Directory::new(root.path().into()),
            input.as_bytes(),
            &mut replies,
        )
        .unwrap();
        let mut bytes = &replies[..];
        for key in ["error", "error", "value"] {
            let n = u32::from_be_bytes(bytes[..4].try_into().unwrap()) as usize;
            let v: Value = serde_json::from_slice(&bytes[4..4 + n]).unwrap();
            assert!(v.get(key).is_some());
            bytes = &bytes[4 + n..];
        }
        assert!(bytes.is_empty());
    }
}
