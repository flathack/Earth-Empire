//! Version 2 surface arrivals. Decisions depend only on the current tick,
//! never on the active camera, host scheduling or the order of browser reads.
use super::{EntityKind, EntityOrder, Pose, System, discs_collide, settlement};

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
                    && e.pose(body).is_some_and(|p| {
                        discs_collide(pose, radius, p, self.girth(e.kind, e.troop))
                    })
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
        for ring in 0..=if self.workshop() { 12 } else { 5 } {
            let count = (8 * ring).max(1);
            let distance = 1.4 * f64::from(ring);
            for slot in 0..count {
                let angle = f64::from(slot) * std::f64::consts::TAU / f64::from(count);
                let pose = settlement::offset(
                    centre,
                    distance * libm::cos(angle),
                    distance * libm::sin(angle),
                );
                let unit = &flight.passengers[sites.len()];
                let radius = self.girth(unit.kind, unit.troop);
                if self.open_for_unit(pose, radius)
                    && sites.iter().zip(&flight.passengers).all(|(&other, unit)| {
                        !discs_collide(pose, radius, other, self.girth(unit.kind, unit.troop))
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

    fn exit(&self, centre: Pose, site: EntityKind, radius: f64) -> Option<Pose> {
        // The extra term is exactly zero for people, as older replays expect.
        let distance = site.footprint() + 1.2 + (radius - EntityKind::Soldier.footprint());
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
            .find(|&p| self.open_for_unit(p, radius))
    }

    pub(super) fn spawn_recruit(
        &mut self,
        owner: u8,
        kind: EntityKind,
        pose: Pose,
        order: EntityOrder,
        girth: f64,
    ) {
        let body = pose.body();
        let mut next = EntityOrder::Idle;
        let wider = girth - kind.footprint();
        if let EntityOrder::Rally { target_up } = order
            && let Some(centre) = body.pose(target_up, super::default_tangent(target_up))
        {
            // Reserve destinations as well as standing positions so a batch
            // spreads around its flag even if the march outlasts training.
            let occupied: Vec<_> = self
                .entities
                .iter()
                .filter(|e| {
                    e.owner == Some(owner)
                        && e.body_id == body.id()
                        && e.hp > 0
                        && e.kind.is_mobile()
                })
                .filter_map(|e| {
                    let at = match e.order {
                        EntityOrder::MoveTo { target_up } => {
                            body.pose(target_up, super::default_tangent(target_up))
                        }
                        _ => e.pose(body),
                    };
                    Some((at?, self.girth(e.kind, e.troop).max(0.5)))
                })
                .filter(|(p, _)| p.distance(centre).is_some_and(|d| d < 7. + 4. * wider))
                .collect();
            'rings: for ring in 0..=4 {
                let slots = (ring * 8).max(1);
                for i in 0..slots {
                    let angle = std::f64::consts::TAU * f64::from(i) / f64::from(slots);
                    let radius = f64::from(ring) * (1.4 + wider);
                    let dest = settlement::offset(
                        centre,
                        radius * libm::cos(angle),
                        radius * libm::sin(angle),
                    );
                    if !occupied
                        .iter()
                        .any(|(p, other)| discs_collide(*p, *other, dest, girth.max(0.5)))
                        && self.is_dry_site(body.id(), dest.up(), girth)
                    {
                        next = EntityOrder::MoveTo {
                            target_up: dest.up(),
                        };
                        break 'rings;
                    }
                }
            }
        }
        let index = self.entities.len();
        self.spawn(Some(owner), kind, pose);
        if let EntityOrder::MoveTo { target_up } = next {
            // A disconnected rally destination leaves the recruit at the exit.
            let _ = self.march(index, target_up);
        }
    }

    pub(super) fn finish_training(&mut self) {
        // Only buildings present at tick start may produce. Commit each
        // arrival before searching the next exit, even for adjacent sites.
        for i in 0..self.entities.len() {
            let site = &mut self.entities[i];
            if site.hp <= 0 || site.queue.is_empty() {
                continue;
            }
            let (Some(owner), Some(job)) = (site.owner, site.queue.first_mut()) else {
                continue;
            };
            let due_now = job.ticks_left == 1;
            job.ticks_left = job.ticks_left.saturating_sub(1);
            if job.ticks_left > 0 || (!due_now && !self.tick.is_multiple_of(10)) {
                continue;
            }
            let paid = job.troop;
            if job.kind == super::JobKind::Upgrade {
                site.queue.remove(0);
                self.complete_upgrade(owner, paid.unwrap());
                continue;
            }
            if job.kind == super::JobKind::Research {
                site.queue.remove(0);
                self.complete_research(owner, paid.unwrap() as u8);
                continue;
            }
            let Some(kind) = job.kind.unit() else {
                site.queue.remove(0);
                let player = &mut self.players[usize::from(owner)];
                player.epoch += 1;
                player.space_flight = player.epoch == 15;
                continue;
            };
            let site = &self.entities[i];
            let Some(centre) = self.body(site.body_id).and_then(|b| site.pose(b)) else {
                continue;
            };
            let troop = paid.map(|object| self.players[owner as usize].equipped(object));
            let radius = self.girth(kind, troop);
            if let Some(pose) = self.exit(centre, site.kind, radius) {
                let order = site.order;
                self.entities[i].queue.remove(0);
                self.spawn_recruit(owner, kind, pose, order, radius);
                if let Some(object) = troop {
                    self.entities.last_mut().unwrap().equip(object);
                }
            }
        }
    }
}
