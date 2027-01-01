//! Revision 2 uses world positions for live contacts, including targets in
//! partially explored cells. The terrain mask remains 100 x 100 on the wire.
use super::{CELLS, EXPLORED, Mask, SIDE, VISIBLE, cell};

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
