//! A group receives one replayable command. Validate every destination
//! before replacing anyone's job, cargo route or existing march.
use super::{CommandError, EntityOrder, Formation, Pose, System};
use crate::globe::field::formation_slots;

impl System {
    // Limit expensive land searches per command. Older saves don't know
    // building clearance and continue to support only individual orders.
    pub fn formation_limit(&self) -> usize {
        if self.navigation >= Some(4) { 12 } else { 0 }
    }

    pub(super) fn group_march(
        &mut self,
        player: u8,
        ids: &[u32],
        dest: Pose,
        formation: Formation,
    ) -> Result<(), CommandError> {
        if !(2..=self.formation_limit()).contains(&ids.len()) {
            return Err(CommandError::InvalidUnit);
        }
        let body = dest.body().id();
        let slots =
            formation_slots(dest, formation, ids.len(), 1.8).ok_or(CommandError::InvalidTarget)?;
        let mut plans = Vec::with_capacity(ids.len());
        for (i, (&id, slot)) in ids.iter().zip(slots).enumerate() {
            if ids[..i].contains(&id) {
                return Err(CommandError::InvalidUnit);
            }
            let idx = self
                .entities
                .iter()
                .position(|e| e.id == id && e.hp > 0)
                .ok_or(CommandError::UnknownEntity)?;
            let e = &self.entities[idx];
            if e.owner != Some(player) {
                return Err(CommandError::NotOwned);
            }
            if e.body_id != body {
                return Err(CommandError::WrongBody);
            }
            if !e.kind.is_mobile() {
                return Err(CommandError::InvalidUnit);
            }
            if !self.is_dry_site(body, slot.up(), e.kind.footprint()) {
                return Err(CommandError::NotDryLand);
            }
            plans.push((idx, slot.up(), Vec::new()));
        }
        for (idx, slot, path) in &mut plans {
            let (end, route) = self.route(*idx, *slot, 0.)?;
            // A redirected individual move could collapse several slots onto the same entrance.
            if end != *slot {
                return Err(CommandError::BlockedSite);
            }
            *path = route;
        }
        for (idx, target_up, waypoints) in plans {
            self.release_site(idx);
            self.entities[idx].waypoints = waypoints;
            self.entities[idx].order = EntityOrder::MoveTo { target_up };
        }
        Ok(())
    }
}
