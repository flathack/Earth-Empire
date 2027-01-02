//! Woods around the starting towns of matches with landscape 1. Every tree
//! is an ordinary wood supply. The ground next to the town stays open.
use super::{EntityKind, System, settlement};
use crate::globe::settlement::Camp;
use crate::terrain::mix;

const GROVES: u32 = 6;
const TREES: u32 = 12;
/// Metres between two trunks of a grove.
const GAP: f64 = 2.1;

impl System {
    pub(super) fn plant_woods(&mut self, planets: &[&[Camp]]) {
        if self.landscape == 0 {
            return;
        }
        for (planet, camps) in planets.iter().enumerate() {
            for (seat, camp) in camps.iter().enumerate() {
                let key = mix(self.seed ^ mix(0x574f_4f44 + 64 * planet as u32 + seat as u32));
                let draw = |lane: u32| f64::from(mix(key.wrapping_add(lane))) / 4294967296.;
                let outer = camp.half_width - 14.;
                for grove in 0..GROVES {
                    let lane = 1000 * (grove + 1);
                    let angle = (f64::from(grove) + 0.2 + 0.6 * draw(lane)) * std::f64::consts::TAU
                        / f64::from(GROVES);
                    let far = 40. + (outer - 40.).max(0.) * draw(lane + 1);
                    let (s, c) = libm::sincos(angle);
                    let mut trunks: Vec<[f64; 2]> = Vec::new();
                    for attempt in 0..TREES * 12 {
                        if trunks.len() == TREES as usize {
                            break;
                        }
                        let a = std::f64::consts::TAU * draw(lane + 10 + 2 * attempt);
                        let d = 8.5 * draw(lane + 11 + 2 * attempt).sqrt();
                        let (v, u) = libm::sincos(a);
                        let at = [far * c + d * u, far * s + 0.72 * d * v];
                        if trunks
                            .iter()
                            .all(|t| (t[0] - at[0]).hypot(t[1] - at[1]) >= GAP)
                        {
                            trunks.push(at);
                        }
                    }
                    for [x, z] in trunks {
                        self.spawn(
                            None,
                            EntityKind::Tree,
                            settlement::offset(camp.centre, x, z),
                        );
                    }
                }
            }
        }
    }
}
