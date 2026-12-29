//! Private request channel on the simulation child's inherited pipes.
//! Single writer, one outstanding operation. A failed operation leaves the
//! channel usable. Broken framing ends the session without logging credentials.
use earth_store::Directory;
use serde::Deserialize;
use serde_json::{Value, json};
use std::io::{self, BufRead, Write};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
enum Request {
    Read([String; 1]),
    Register(String, String),
    Commit(String, String, String, bool),
    Remove([String; 1]),
    Authenticate(String, String),
    Bind(String, u32, String),
    Disconnect(String, u32, u32),
    Bindings([String; 1]),
    Team(String, u32),
}
impl Request {
    fn apply(self, d: &mut Directory) -> io::Result<Value> {
        use Request::*;
        Ok(match self {
            Read([name]) => json!(d.read(&name)?),
            Register(name, raw) => {
                d.register(&name, &raw)?;
                Value::Null
            }
            Commit(name, payload, format, rotate) => {
                d.commit(&name, &payload, &format, rotate)?;
                Value::Null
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
    let mut line = String::new();
    while input.read_line(&mut line)? != 0 {
        let request: Request =
            serde_json::from_str(&line).map_err(|_| io::ErrorKind::InvalidData)?;
        let reply = match request.apply(&mut directory) {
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
    fn failed_operation_preserves_reply_order() {
        let root = tempfile::tempdir().unwrap();
        let mut replies = vec![];
        serve(
            Directory::new(root.path().into()),
            &b"{\"read\":[\"../x\"]}\n{\"read\":[\"valid\"]}\n"[..],
            &mut replies,
        )
        .unwrap();
        let mut bytes = &replies[..];
        for key in ["error", "value"] {
            let n = u32::from_be_bytes(bytes[..4].try_into().unwrap()) as usize;
            let v: Value = serde_json::from_slice(&bytes[4..4 + n]).unwrap();
            assert!(v.get(key).is_some());
            bytes = &bytes[4 + n..];
        }
        assert!(bytes.is_empty());
    }
}
