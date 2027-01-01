use super::{Address, BTreeMap, Deserialize, Entity, EntityKind, Pose, Serialize, System};

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum MoraleMode {
    #[default]
    Scenario,
    Standard,
    Tournament,
}

impl System {
    pub fn with_morale(mut self, mode: MoraleMode) -> Option<Self> {
        if self.tick != 0 || !self.shared_sites {
            return None;
        }
        self.morale_mode = Some(mode);
        Some(self)
    }

    pub fn morale_mode(&self) -> Option<MoraleMode> {
        self.morale_mode
    }

    /// Tangent axes follow the town, even at the poles. The strongest
    /// overlapping zone applies once. A foundation is still a worker order.
    pub fn morale_levels(&self) -> BTreeMap<u32, u32> {
        let mut levels = BTreeMap::new();
        let Some(mode) = self.morale_mode else {
            return levels;
        };
        let cap = crate::settings::morale_cap(2, mode as u32);
        let houses: Vec<_> = self
            .entities
            .iter()
            .filter(|e| e.kind == EntityKind::House && e.hp > 0)
            .collect();
        if houses.is_empty() {
            return levels;
        }
        for town in self
            .entities
            .iter()
            .filter(|e| e.kind == EntityKind::TownCentre && e.hp > 0)
        {
            let Some(centre) = self.body(town.body_id).and_then(|b| town.pose(b)) else {
                continue;
            };
            let near = |e: &Entity| {
                e.owner == town.owner && e.body_id == town.body_id && inside(e, centre)
            };
            let level = houses.iter().filter(|e| near(e)).take(cap as usize).count() as u32;
            if level == 0 {
                continue;
            }
            levels.insert(town.id, level);
            for unit in self
                .entities
                .iter()
                .filter(|e| e.kind.is_mobile() && e.hp > 0 && near(e))
            {
                let entry = levels.entry(unit.id).or_default();
                *entry = level.max(*entry);
            }
        }
        levels
    }
}

fn inside(e: &Entity, centre: Pose) -> bool {
    e.pose(centre.body())
        .and_then(|pose| Address::from(pose).local(centre))
        .is_some_and(|axes| axes.iter().all(|v| v.abs() <= 10. + 1e-8))
}

#[cfg(test)]
mod tests {
    use super::super::{Command, EntityKind::*};
    use super::*;
    fn scenario(mode: MoraleMode) -> System {
        System::standard(42, 2, 0, 1)
            .unwrap()
            .with_shared_sites(true)
            .unwrap()
            .with_morale(mode)
            .unwrap()
    }
    #[test]
    fn local_square_at_poles_is_owner_and_body_specific() {
        for (mode, cap) in [
            (MoraleMode::Scenario, 2),
            (MoraleMode::Tournament, 2),
            (MoraleMode::Standard, 4),
        ] {
            let mut s = scenario(mode);
            s.entities.clear();
            let north = s.body(0).unwrap().pose([0., 1., 0.], [1., 0., 0.]).unwrap();
            let town = s.spawn(Some(0), TownCentre, north);
            let corner = north
                .turn(std::f64::consts::FRAC_PI_4)
                .unwrap()
                .advance(13.)
                .unwrap();
            let unit = s.spawn(Some(0), Villager, corner);
            let enemy = s.spawn(Some(1), Soldier, corner);
            let outside = s.spawn(Some(0), Soldier, north.advance(10.01).unwrap());
            s.spawn(Some(1), House, corner);
            s.spawn(
                Some(0),
                House,
                s.body(1)
                    .unwrap()
                    .pose(north.up(), north.forward())
                    .unwrap(),
            );
            assert!(s.morale_levels().is_empty());
            for i in 0..4 {
                s.spawn(
                    Some(0),
                    House,
                    north
                        .turn(i as f64 * std::f64::consts::FRAC_PI_2)
                        .unwrap()
                        .advance(9.)
                        .unwrap(),
                );
            }
            let levels = s.morale_levels();
            assert_eq!(levels[&town], cap);
            assert_eq!(levels[&unit], cap);
            assert!(!levels.contains_key(&outside) && !levels.contains_key(&enemy));
        }
    }

    #[test]
    fn houses_protect_units_and_lost_houses_stop_protecting() {
        let mut game = scenario(MoraleMode::Scenario);
        let town = game
            .entities
            .iter()
            .find(|e| e.owner == Some(0) && e.kind == TownCentre)
            .unwrap();
        let centre = town.pose(game.body(0).unwrap()).unwrap();
        let unit = game.spawn(Some(0), Villager, centre.advance(5.).unwrap());
        let attacker = game.spawn(Some(1), Soldier, centre.advance(6.).unwrap());
        let house = game.spawn(
            Some(0),
            House,
            centre
                .turn(std::f64::consts::FRAC_PI_2)
                .unwrap()
                .advance(9.)
                .unwrap(),
        );
        let attack = Command::Attack {
            unit_id: attacker,
            target_id: unit,
        };
        game.command(1, attack).unwrap();
        let mut unprotected = game.clone();
        unprotected.entities.retain(|e| e.id != house);
        game.step();
        unprotected.step();
        assert_eq!(game.entity(unit).unwrap().hp, Villager.max_hp() - 22);
        assert_eq!(unprotected.entity(unit).unwrap().hp, Villager.max_hp() - 24);
    }
}
