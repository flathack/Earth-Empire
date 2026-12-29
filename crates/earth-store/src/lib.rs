//! Durable room directory. Connection numbers are process-local. Only digests,
//! never connection numbers or bearer tokens, belong in the persisted roster.
#![cfg(unix)]
use earth_protocol::save::{VERSION, autosave_slot};
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::{
    collections::HashMap,
    fs::{self, File},
    io::{self, Write},
    path::{Path, PathBuf},
};
use tempfile::NamedTempFile;

#[cfg(feature = "node")]
mod node;

#[derive(Deserialize)]
struct Header {
    version: u32,
    seats: Vec<Option<String>>,
    lobby: Option<Vec<u8>>,
    game: Game,
}
#[derive(Deserialize)]
struct Game {
    tick: u64,
    teams: Option<Vec<u8>>,
}

struct Room {
    keys: Vec<Option<String>>,
    teams: Option<Vec<u8>>,
    bindings: Vec<(u32, u32)>,
}
impl Header {
    fn validate(&self) -> io::Result<()> {
        let n = self.seats.len();
        if !(1..=8).contains(&n)
            || !matches!(self.version, 1 | VERSION)
            || self.game.tick > earth_protocol::save::MAX_TICK
            || (self.lobby.is_some() && self.game.teams.is_some())
            || self
                .lobby
                .as_ref()
                .or(self.game.teams.as_ref())
                .is_some_and(|teams| {
                    teams.len() != n || teams.iter().any(|&team| usize::from(team) >= n)
                })
        {
            return Err(io::ErrorKind::InvalidData.into());
        }
        Ok(())
    }
}

pub struct Directory {
    root: PathBuf,
    rooms: HashMap<String, Room>,
    next: u32,
}

fn path(root: &Path, name: &str) -> io::Result<PathBuf> {
    if !(1..=48).contains(&name.len())
        || !name
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'-' | b'_'))
    {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    Ok(root.join(format!("{name}.json")))
}

fn stage(root: &Path, bytes: &[u8]) -> io::Result<NamedTempFile> {
    let mut tmp = NamedTempFile::new_in(root)?;
    tmp.write_all(bytes)?;
    tmp.as_file().sync_all()?;
    Ok(tmp)
}

impl Directory {
    pub fn new(root: PathBuf) -> Self {
        Self {
            root,
            rooms: HashMap::new(),
            next: 0,
        }
    }
    pub fn read(&self, name: &str) -> io::Result<Option<String>> {
        let file = path(&self.root, name)?;
        match fs::symlink_metadata(&file) {
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(e),
            Ok(info) if info.is_file() => fs::read_to_string(file).map(Some),
            Ok(_) => Err(io::ErrorKind::InvalidData.into()),
        }
    }

    /// The caller checks the profile, replay and v2 checksum before registering.
    pub fn register(&mut self, name: &str, json: &str) -> io::Result<()> {
        path(&self.root, name)?;
        if self.rooms.len() >= 32 || self.rooms.contains_key(name) {
            return Err(io::ErrorKind::AlreadyExists.into());
        }
        let h: Header = serde_json::from_str(json)?;
        h.validate()?;
        self.rooms.insert(
            name.to_owned(),
            Room {
                keys: h.seats,
                teams: h.lobby.or(h.game.teams),
                bindings: vec![],
            },
        );
        Ok(())
    }

    pub fn remove(&mut self, name: &str) -> bool {
        if self.rooms.get(name).is_some_and(|r| r.bindings.is_empty()) {
            self.rooms.remove(name);
            return true;
        }
        false
    }

    /// Preserve the worker's exact JSON number spelling and key order. The
    /// v2 checksum covers the payload before the final format field is appended.
    pub fn commit(
        &mut self,
        name: &str,
        payload: &str,
        manifest: &str,
        rotate: bool,
    ) -> io::Result<()> {
        let file = path(&self.root, name)?;
        let room = self.rooms.get_mut(name).ok_or(io::ErrorKind::NotFound)?;
        let h: Header = serde_json::from_str(payload)?;
        h.validate()?;
        #[derive(Deserialize)]
        struct Manifest {
            checksum: String,
        }
        let m: Manifest = serde_json::from_str(manifest)?;
        if h.version != VERSION
            || h.seats.len() != room.keys.len()
            || m.checksum != format!("{:x}", Sha256::digest(payload.as_bytes()))
        {
            return Err(io::ErrorKind::InvalidData.into());
        }
        let prefix = payload
            .strip_suffix('}')
            .ok_or(io::ErrorKind::InvalidData)?;
        let text = format!("{prefix},\"format\":{manifest}}}");
        let directory = File::open(&self.root)?;
        let primary = stage(&self.root, text.as_bytes())?;
        if rotate && let Some(slot) = autosave_slot(h.game.tick) {
            let backup = self.root.join(format!("{name}.json.auto-{slot}"));
            stage(&self.root, text.as_bytes())?.persist(backup)?;
        }
        primary.persist(file)?;
        // Rename commits the roster. A subsequent directory sync error must
        // never roll live credentials back behind the visible file.
        room.keys = h.seats;
        room.teams = h.lobby.or(h.game.teams);
        if let Err(e) = directory.sync_all() {
            eprintln!("room directory sync failed: {}", e.kind())
        }
        Ok(())
    }

    pub fn authenticate(&self, name: &str, key: &str) -> Option<u32> {
        let digest = format!("{:x}", Sha256::digest(key.as_bytes()));
        self.rooms
            .get(name)?
            .keys
            .iter()
            .position(|v| v.as_ref() == Some(&digest))
            .map(|i| i as u32)
    }

    /// Replacement retains the previous broadcast order. A late close must
    /// present its original connection number to detach the current binding.
    pub fn bind(&mut self, name: &str, seat: u32, key: &str) -> io::Result<u32> {
        if self.authenticate(name, key) != Some(seat) {
            return Err(io::ErrorKind::PermissionDenied.into());
        }
        let room = self.rooms.get_mut(name).ok_or(io::ErrorKind::NotFound)?;
        self.next = self.next.checked_add(1).ok_or(io::ErrorKind::InvalidData)?;
        if let Some((_, id)) = room.bindings.iter_mut().find(|(s, _)| *s == seat) {
            *id = self.next
        } else {
            room.bindings.push((seat, self.next))
        }
        Ok(self.next)
    }
    pub fn disconnect(&mut self, name: &str, seat: u32, id: u32) -> bool {
        let Some(room) = self.rooms.get_mut(name) else {
            return false;
        };
        let Some(index) = room.bindings.iter().position(|&pair| pair == (seat, id)) else {
            return false;
        };
        room.bindings.remove(index);
        true
    }
    pub fn bindings(&self, name: &str) -> &[(u32, u32)] {
        self.rooms.get(name).map_or(&[], |r| r.bindings.as_slice())
    }
    pub fn team(&self, name: &str, seat: u32) -> Option<u8> {
        self.rooms
            .get(name)?
            .teams
            .as_ref()?
            .get(seat as usize)
            .copied()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::os::unix::fs::PermissionsExt;
    use tempfile::tempdir;
    fn payload(tick: u32, key: &str) -> String {
        let hash = format!("{:x}", Sha256::digest(key.as_bytes()));
        format!(
            r#"{{"version":2,"seats":["{hash}",null],"game":{{"tick":{tick},"teams":[0,1],"x":-62.51732,"z":1e-7}}}}"#
        )
    }
    fn manifest(raw: &str) -> String {
        format!(r#"{{"checksum":"{:x}"}}"#, Sha256::digest(raw.as_bytes()))
    }
    #[test]
    fn rotation_preserves_raw_numbers_and_private_permissions() {
        let temp = tempdir().unwrap();
        let mut d = Directory::new(temp.path().into());
        d.register("a", &payload(0, "host")).unwrap();
        for tick in [100, 200, 300, 400, 410] {
            let raw = payload(tick, "host");
            d.commit("a", &raw, &manifest(&raw), true).unwrap();
            let text = d.read("a").unwrap().unwrap();
            assert!(text.starts_with(raw.strip_suffix('}').unwrap()));
        }
        for (slot, tick) in [(1, 400), (2, 200), (3, 300)] {
            let file = temp.path().join(format!("a.json.auto-{slot}"));
            assert!(
                fs::read_to_string(&file)
                    .unwrap()
                    .contains(&format!("\"tick\":{tick}"))
            );
            assert_eq!(fs::metadata(file).unwrap().permissions().mode() & 0o077, 0);
        }
    }
    #[test]
    fn failed_replacement_preserves_key_team_and_connection() {
        let temp = tempdir().unwrap();
        let mut d = Directory::new(temp.path().into());
        let raw = payload(0, "host");
        d.register("a", &raw).unwrap();
        let first = d.bind("a", 0, "host").unwrap();
        let next = d.bind("a", 0, "host").unwrap();
        assert!(!d.disconnect("a", 0, first));
        assert!(!d.remove("a"));
        let changed = payload(100, "guest").replace("[0,1]", "[1,0]");
        assert!(d.commit("a", &changed, &manifest(&raw), false).is_err());
        fs::create_dir(temp.path().join("a.json")).unwrap();
        assert!(d.commit("a", &changed, &manifest(&changed), false).is_err());
        assert_eq!(d.authenticate("a", "host"), Some(0));
        assert!(d.bind("a", 0, "guest").is_err());
        assert_eq!(d.bindings("a"), &[(0, next)]);
        assert_eq!(d.team("a", 0), Some(0));
        assert_eq!(fs::read_dir(temp.path()).unwrap().count(), 1);
        assert!(d.disconnect("a", 0, next));
        assert!(d.remove("a"));
    }
    #[test]
    fn backup_failure_does_not_replace_primary() {
        let temp = tempdir().unwrap();
        let mut d = Directory::new(temp.path().into());
        let raw = payload(0, "host");
        d.register("r", &raw).unwrap();
        d.commit("r", &raw, &manifest(&raw), false).unwrap();
        let prior = d.read("r").unwrap();
        fs::create_dir(temp.path().join("r.json.auto-1")).unwrap();
        let candidate = payload(100, "host");
        assert!(
            d.commit("r", &candidate, &manifest(&candidate), true)
                .is_err()
        );
        assert_eq!(d.read("r").unwrap(), prior);
    }
    #[test]
    fn restrict_room_names_and_reject_duplicate_live_rooms() {
        let temp = tempdir().unwrap();
        let mut d = Directory::new(temp.path().into());
        for name in ["", "../match", "/etc", "x.json", "abc/def"] {
            assert!(d.read(name).is_err())
        }
        std::os::unix::fs::symlink("missing", temp.path().join("link.json")).unwrap();
        assert!(d.read("link").is_err());
        for i in 0..32 {
            d.register(&i.to_string(), &payload(0, "guest")).unwrap()
        }
        assert!(d.register("other", &payload(0, "guest")).is_err());
        assert!(d.remove("0"));
        assert!(d.register("1", &payload(0, "guest")).is_err());
    }
}
