//! Thin adapter for the transitional Node simulation host.
use super::Directory;
use napi::{Error, Result};
use napi_derive::napi;

fn failure(e: std::io::Error) -> Error {
    Error::from_reason(e.kind().to_string())
}

#[napi]
pub struct Rooms(Directory);
#[napi]
impl Rooms {
    #[napi(constructor)]
    pub fn new(root: String) -> Self {
        Self(Directory::new(root.into()))
    }
    #[napi]
    pub fn read(&self, name: String) -> Result<Option<String>> {
        self.0.read(&name).map_err(failure)
    }
    #[napi]
    pub fn register(&mut self, name: String, json: String) -> Result<()> {
        self.0.register(&name, &json).map_err(failure)
    }
    #[napi]
    pub fn remove(&mut self, name: String) -> bool {
        self.0.remove(&name)
    }
    #[napi]
    pub fn commit(
        &mut self,
        name: String,
        payload: String,
        format: String,
        rotate: bool,
    ) -> Result<()> {
        self.0
            .commit(&name, &payload, &format, rotate)
            .map_err(failure)
    }
    #[napi]
    pub fn authenticate(&self, name: String, key: String) -> i32 {
        self.0.authenticate(&name, &key).map_or(-1, |i| i as i32)
    }
    #[napi]
    pub fn bind(&mut self, name: String, seat: u32, key: String) -> Result<u32> {
        self.0.bind(&name, seat, &key).map_err(failure)
    }
    #[napi]
    pub fn disconnect(&mut self, name: String, seat: u32, id: u32) -> bool {
        self.0.disconnect(&name, seat, id)
    }
    #[napi]
    pub fn bindings(&self, name: String) -> Vec<u32> {
        self.0
            .bindings(&name)
            .iter()
            .flat_map(|&(seat, id)| [seat, id])
            .collect()
    }
    #[napi]
    pub fn team(&self, name: String, seat: u32) -> Option<u32> {
        self.0.team(&name, seat).map(u32::from)
    }
}
