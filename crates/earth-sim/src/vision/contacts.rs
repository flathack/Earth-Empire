//! Revision 2 uses world positions for live contacts, including targets in
//! partially explored cells. The terrain mask remains 100 x 100 on the wire.
use super::{CELLS, EXPLORED, Mask, SIDE, VISIBLE, cell};
use earth_protocol::vision::{UNKNOWN, contact};

#[cfg_attr(target_arch = "wasm32", unsafe(no_mangle))]
pub extern "C" fn vision_distance(x: f64, z: f64, tx: f64, tz: f64, radius: u32) -> bool {
    (tx - x).powi(2) + (tz - z).powi(2) <= f64::from(radius).powi(2)
}

#[derive(Default)]
pub struct Contacts {
    width: u32,
    buckets: Vec<Vec<(f64, f64, u32)>>,
    touched: Vec<usize>,
}
impl Contacts {
    pub fn reset(&mut self, width: u32) {
        self.width = width;
        self.buckets.resize_with(CELLS, Vec::new);
        for i in self.touched.drain(..) {
            self.buckets[i].clear();
        }
    }
    pub fn add(&mut self, x: f64, z: f64, radius: u32, mut mask: Option<&mut Mask>) {
        let Some((cx, cz)) = cell(x, z, self.width) else {
            return;
        };
        let step = f64::from(self.width) / SIDE as f64;
        let r = f64::from(radius);
        let extent = (r / step).ceil().min(SIDE as f64) as usize;
        for row in cz.saturating_sub(extent)..=(cz + extent).min(SIDE - 1) {
            for col in cx.saturating_sub(extent)..=(cx + extent).min(SIDE - 1) {
                let mid = |k: usize| (k as f64 + 0.5 - SIDE as f64 / 2.) * step;
                let dx = (x - mid(col)).abs();
                let dz = (z - mid(row)).abs();
                let edge = |v: f64| (v - step * 0.5).max(0.).powi(2);
                // Keep tangent cells in the broad phase even at decimal boundaries.
                if edge(dx) + edge(dz) > r * r + 1e-8 {
                    continue;
                }
                let i = row * SIDE + col;
                if self.buckets[i].is_empty() {
                    self.touched.push(i);
                }
                self.buckets[i].push((x, z, radius));
                if let Some(grid) = mask.as_deref_mut() {
                    let level = if dx * dx + dz * dz <= r * r {
                        VISIBLE
                    } else {
                        EXPLORED
                    };
                    grid[i] = grid[i].max(level);
                }
            }
        }
    }
    /// One immutable position snapshot, queried separately against each seat's
    /// active index. Never use explored terrain to grant a live contact.
    /// Input columns are x, z, owner and footprint (-1 planned, 3 arena).
    pub fn classify(&self, targets: &[[f64; 4]], seat: u32, output: &mut Vec<u8>) {
        output.clear();
        output.extend(targets.iter().map(|&[x, z, owner, tag]| {
            let own = owner == f64::from(seat);
            let planned = tag == -1.;
            let seen = !own && !planned && self.sees_site(x, z, tag == 3., tag as u32);
            contact(if seen { VISIBLE } else { UNKNOWN }, own, planned, false) as u8
        }));
    }

    // A scout can see the edge of a continental building while its centre is
    // in the neighbouring bucket. Never expand sight for surrounding units.
    pub fn sees_site(&self, x: f64, z: f64, arena: bool, housing: u32) -> bool {
        let radius = if arena {
            crate::terrain::arena_radius() as u32
        } else {
            crate::terrain::housing_edge(housing)
        };
        if radius == 0 {
            return self.sees(x, z);
        }
        let Some((col, row)) = cell(x, z, self.width) else {
            return false;
        };
        let pad = (radius as usize * SIDE).div_ceil(self.width as usize);
        (row.saturating_sub(pad)..=(row + pad).min(SIDE - 1)).any(|j| {
            (col.saturating_sub(pad)..=(col + pad).min(SIDE - 1)).any(|i| {
                self.buckets[j * SIDE + i]
                    .iter()
                    .any(|&(sx, sz, r)| vision_distance(sx, sz, x, z, r.saturating_add(radius)))
            })
        })
    }
    pub fn sees(&self, x: f64, z: f64) -> bool {
        let Some((col, row)) = cell(x, z, self.width) else {
            return false;
        };
        self.buckets[row * SIDE + col]
            .iter()
            .any(|&(sx, sz, r)| vision_distance(sx, sz, x, z, r))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn batch_distinguishes_private_plans_edges_and_other_seats() {
        use earth_protocol::vision::Contact::{Hidden, Owner, Public};
        let mut c = Contacts::default();
        c.reset(2048);
        c.add(0., 0., 12, None);
        let rows = [
            [18., 0., 1., 2.],
            [18.001, 0., 1., 2.],
            [24., 0., 1., 3.],
            [0., 0., 1., -1.],
            [999., 0., 0., -1.],
            [12., 0., -1., 0.],
        ];
        let mut out = Vec::new();
        c.classify(&rows, 0, &mut out);
        assert_eq!(
            out,
            [Public, Hidden, Public, Hidden, Owner, Public].map(|a| a as u8)
        );
        c.reset(2048);
        c.classify(&rows, 1, &mut out);
        assert_eq!(
            out,
            [Owner, Owner, Owner, Owner, Hidden, Hidden].map(|a| a as u8)
        );
        c.classify(&[], 1, &mut out);
        assert!(out.is_empty());
    }
    #[test]
    fn arena_visibility_crosses_buckets_without_revealing_the_centre() {
        let mut c = Contacts::default();
        c.reset(2048);
        c.add(-13., 0., 12, None);
        assert!(c.sees_site(11., 0., true, 0));
        assert!(!c.sees_site(11.001, 0., true, 0));
        assert!(c.sees_site(3., 0., false, 1));
        assert!(!c.sees_site(3.001, 0., false, 1));
        assert!(!c.sees_site(3., 0., false, 0));
        assert!(c.sees_site(5., 0., false, 2));
        assert!(!c.sees_site(5.001, 0., false, 2));
        assert!(!c.sees_site(5., 0., false, 1));
        assert!(!c.sees_site(5., 0., false, 3));
        assert!(!c.sees(11., 0.));
    }
    #[test]
    fn exact_edges_and_seat_reset() {
        let mut contacts = Contacts::default();
        for width in [768, 1024] {
            contacts.reset(width);
            let mut mask = [b'0'; CELLS];
            let sources = [
                (-0.02, -0.01, 12),
                (21.2, -4., 17),
                (width as f64 / 2., 0., 12),
            ];
            for (x, z, r) in sources {
                contacts.add(x, z, r, Some(&mut mask));
            }
            for a in -90..120 {
                for b in -90..90 {
                    let (x, z) = (a as f64 * 0.32, b as f64 * 0.31);
                    assert_eq!(
                        contacts.sees(x, z),
                        sources
                            .iter()
                            .any(|&(sx, sz, r)| vision_distance(sx, sz, x, z, r))
                    );
                }
            }
            assert!(contacts.sees(width as f64 / 2. - 12., 0.));
            assert!(!contacts.sees(width as f64 / 2. - 12.00001, 0.));
            assert!(!contacts.sees(f64::NAN, 0.));
            contacts.reset(width);
            assert!(!contacts.sees(0., 0.));
        }
    }
}
