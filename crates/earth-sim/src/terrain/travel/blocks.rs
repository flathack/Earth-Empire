//! Per-search broad phase for the eight neighbouring edges of a lattice point.
//! Intersections still use the original floating-point segment test.
use crate::navigation::Obstacle;

const TILE: usize = 8; // Eight lattice cells, i.e. 16 metres.
const SPAN: f64 = 2. * TILE as f64;

pub(super) struct Blocks {
    side: usize,
    offsets: Vec<usize>,
    entries: Vec<Obstacle>,
}

impl Blocks {
    pub(super) fn build(n: usize, blocks: &[Obstacle]) -> Option<Self> {
        // Bound memory even for unusual native callers. An unsupported input
        // takes the original full scan without silently dropping any circles.
        if blocks.is_empty() || blocks.len() > 4096 {
            return None;
        }
        let side = n.div_ceil(TILE);
        let half = n as f64;
        let tile = |v: f64| (((v + half) / SPAN) as usize).min(side - 1);
        // From the centre of the departure cell each endpoint differs by
        // at most 2 m per axis, including a free start anywhere in that cell.
        // Add the body radius and leave more than half a metre of slack for
        // rounding. A 12 m arena plus the ocean lane needs 18.3 m.
        // With r <= 19, at most four tiles per axis are covered.
        let bins = |[x, z, r]: Obstacle| {
            let pad = r + 3.;
            let xs = tile(x - pad)..=tile(x + pad);
            (tile(z - pad)..=tile(z + pad))
                .flat_map(move |row| xs.clone().map(move |col| row * side + col))
        };
        let mut offsets = vec![0; side * side + 1];
        for &block @ [x, z, r] in blocks {
            if !(x.abs() <= half && z.abs() <= half && (0. ..=19.).contains(&r)) {
                return None;
            }
            for bin in bins(block) {
                offsets[bin] += 1;
            }
        }
        // Prefix ends become starts by filling backwards in input order.
        for i in 1..offsets.len() {
            offsets[i] += offsets[i - 1];
        }
        let mut entries = vec![[0.; 3]; offsets[side * side]];
        for &block in blocks.iter().rev() {
            for bin in bins(block) {
                offsets[bin] -= 1;
                entries[offsets[bin]] = block;
            }
        }
        Some(Self {
            side,
            offsets,
            entries,
        })
    }

    pub(super) fn nearby(&self, x: usize, z: usize) -> &[Obstacle] {
        let bin = z / TILE * self.side + x / TILE;
        &self.entries[self.offsets[bin]..self.offsets[bin + 1]]
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::navigation::clear;
    use crate::terrain::RING;

    #[test]
    fn neighbouring_edges_match_full_scan_at_tile_boundaries() {
        let n = 512;
        for radius in [0., 0.35, 2.4, 12.] {
            for [dx, dz] in RING {
                for x in [-497., -495., -1., 1., 495., 497.] {
                    let goal = [x + 2. * dx, 1. + 2. * dz];
                    let tangent = goal[0] + radius + 0.35;
                    for ox in [tangent.next_down(), tangent, tangent.next_up(), goal[0]] {
                        let obstacles =
                            [[ox, goal[1], radius], [-401., 411., 1.], [283., -200., 4.]];
                        let index = Blocks::build(n, &obstacles).unwrap();
                        let near = index.nearby(((x + 512.) / 2.) as usize, 256);
                        for start in [[x, 1.], [x - 0.99999, 0.001], [x + 0.99999, 1.999]] {
                            assert_eq!(
                                clear(start, goal, near, false),
                                clear(start, goal, &obstacles, false)
                            );
                        }
                    }
                }
            }
        }
    }

    #[test]
    fn storage_and_fallback_are_bounded() {
        let obstacles = vec![[8., 8., 12.]; 4096];
        let index = Blocks::build(512, &obstacles).unwrap();
        assert_eq!(index.offsets.len(), 4097);
        assert_eq!(index.entries.len(), 9 * obstacles.len());
        assert_eq!(index.nearby(256, 256), obstacles);
        assert!(index.nearby(128, 128).is_empty());
        assert!(Blocks::build(512, &vec![[0.; 3]; 4097]).is_none());
        let large = Blocks::build(1024, &[[0., 0., 18.3]]).unwrap();
        assert_eq!(large.entries.len(), 16);
        for block in [
            [0., 0., 19.01],
            [f64::NAN, 0., 1.],
            [0., 0., -1.],
            [513., 0., 2.],
        ] {
            assert!(Blocks::build(512, &[block]).is_none());
        }
    }
}
