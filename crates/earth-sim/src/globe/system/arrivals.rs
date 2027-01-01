//! Version 2 surface arrivals. Decisions depend only on the current tick,
//! never on the active camera, host scheduling or the order of browser reads.
use super::{EntityKind, Pose, System, discs_collide, settlement};

impl System {
    fn open_for_unit(&self, pose: Pose, radius: f64) -> bool {
        let body = pose.body();
        self.surface(body.id())
            .is_some_and(|s| s.walk_disc(pose, 0., radius).is_some())
            && self.site_clear_on_body(body.id(), pose.up(), radius)
            && !self.entities.iter().any(|e| {
                e.hp > 0
                    && e.body_id == body.id()
                    && e.kind.is_mobile()
                    && e.pose(body)
                        .is_some_and(|p| discs_collide(pose, radius, p, e.kind.footprint()))
            })
    }

    fn landing_sites(&self, index: usize) -> Option<Vec<Pose>> {
        let flight = &self.transfers[index];
        let centre = self
            .body(flight.to_body)?
            .pose(flight.landing_up, flight.landing_forward)?;
        let mut sites: Vec<Pose> = Vec::with_capacity(flight.passengers.len());
        // Concentric rings on the local tangent plane. Each point is mapped
        // back along a great circle, including at the poles and sector seams.
        for ring in 0..=5 {
            let count = (8 * ring).max(1);
            let distance = 1.4 * f64::from(ring);
            for slot in 0..count {
                let angle = f64::from(slot) * std::f64::consts::TAU / f64::from(count);
                let pose = settlement::offset(
                    centre,
                    distance * libm::cos(angle),
                    distance * libm::sin(angle),
                );
                let radius = flight.passengers[sites.len()].kind.footprint();
                if self.open_for_unit(pose, radius)
                    && sites.iter().zip(&flight.passengers).all(|(&other, unit)| {
                        !discs_collide(pose, radius, other, unit.kind.footprint())
                    })
                {
                    sites.push(pose);
                    if sites.len() == flight.passengers.len() {
                        return Some(sites);
                    }
                }
            }
        }
        None
    }

    pub(super) fn land_transfers(&mut self) {
        let mut index = 0;
        while index < self.transfers.len() {
            let flight = &mut self.transfers[index];
            let due_now = flight.ticks_left == 1;
            flight.ticks_left = flight.ticks_left.saturating_sub(1);
            // Retry blocked groups once a second. Keep them intact in transit
            // and in saves until the entire party can disembark.
            if flight.ticks_left > 0 || (!due_now && !self.tick.is_multiple_of(10)) {
                index += 1;
                continue;
            }
            let Some(sites) = self.landing_sites(index) else {
                index += 1;
                continue;
            };
            let flight = self.transfers.remove(index);
            self.launch_sites.remove(&flight.id);
            for (mut unit, pose) in flight.passengers.into_iter().zip(sites) {
                unit.body_id = flight.to_body;
                unit.up = pose.up();
                unit.forward = pose.forward();
                unit.order = super::EntityOrder::Idle;
                self.entities.push(unit);
            }
        }
    }

    fn exit(&self, centre: Pose, kind: EntityKind) -> Option<Pose> {
        let distance = EntityKind::TownCentre.footprint() + 1.2;
        // Prefer the original doorway, then alternate left and right.
        (0..32)
            .map(|i| {
                let step = if i % 2 == 0 { i / 2 } else { -(i + 1) / 2 };
                let angle = f64::from(step) * std::f64::consts::TAU / 32.;
                settlement::offset(
                    centre,
                    distance * libm::sin(angle),
                    -distance * libm::cos(angle),
                )
            })
            .find(|&p| self.open_for_unit(p, kind.footprint()))
    }

    pub(super) fn finish_training(&mut self) {
        // Only buildings present at tick start may produce. Commit each
        // arrival before searching the next exit, even for adjacent towns.
        for i in 0..self.entities.len() {
            let town = &mut self.entities[i];
            if town.hp <= 0 || town.kind != EntityKind::TownCentre {
                continue;
            }
            let (Some(owner), Some(job)) = (town.owner, town.queue.first_mut()) else {
                continue;
            };
            let due_now = job.ticks_left == 1;
            job.ticks_left = job.ticks_left.saturating_sub(1);
            if job.ticks_left > 0 || (!due_now && !self.tick.is_multiple_of(10)) {
                continue;
            }
            let Some(kind) = job.kind.unit() else {
                town.queue.remove(0);
                let player = &mut self.players[usize::from(owner)];
                player.epoch += 1;
                player.space_flight = player.epoch == 15;
                continue;
            };
            let town = &self.entities[i];
            let Some(centre) = self.body(town.body_id).and_then(|b| town.pose(b)) else {
                continue;
            };
            if let Some(pose) = self.exit(centre, kind) {
                self.entities[i].queue.remove(0);
                self.spawn(Some(owner), kind, pose);
            }
        }
    }
}
