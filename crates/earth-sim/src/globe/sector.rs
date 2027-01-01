//! Cube-face sectors on a sphere. Face ties prefer X, then Y, then Z.
//! Coordinates within a cell are continuous, including at the poles.
use super::{Pose, Vector, cross, dot, unit};

#[derive(Debug, Clone, Copy, PartialEq, serde::Serialize)]
pub struct Address {
    body: u32,
    radius: f64,
    sector: [u32; 3],
    uv: [f64; 2],
}

fn side(radius: f64) -> f64 {
    f64::from(
        ((radius / 32.).ceil() as u32)
            .clamp(1, 1 << 30)
            .next_power_of_two(),
    )
}

impl From<Pose> for Address {
    fn from(p: Pose) -> Self {
        let n = p.up();
        let axis = (1..3).fold(0, |a, b| if n[b].abs() > n[a].abs() { b } else { a });
        let face = 2 * axis as u32 + u32::from(n[axis] < 0.);
        let radius = p.body().radius();
        let size = side(radius);
        let coord = |j: usize| {
            let x = (1. + n[(axis + j) % 3] / n[axis].abs()) * size * 0.5;
            let cell = x.floor().min(size - 1.);
            (cell as u32, x - cell)
        };
        let (col, u) = coord(1);
        let (row, v) = coord(2);
        Self {
            body: p.body().id(),
            radius,
            sector: [face, col, row],
            uv: [u, v],
        }
    }
}

impl Address {
    pub fn sector(self) -> [u32; 3] {
        self.sector
    }
    pub fn up(self) -> Vector {
        let [face, col, row] = self.sector;
        let a = (face / 2) as usize;
        let mut v = [0.; 3];
        v[a] = if face.is_multiple_of(2) { 1. } else { -1. };
        for (i, c) in [col, row].into_iter().enumerate() {
            v[(a + i + 1) % 3] = (f64::from(c) + self.uv[i]) * 2. / side(self.radius) - 1.;
        }
        unit(v).unwrap()
    }
    pub fn distance(self, other: Self) -> Option<f64> {
        if self.body != other.body || self.radius != other.radius {
            return None;
        }
        let (a, b) = (self.up(), other.up());
        let axis = cross(a, b);
        Some(self.radius * libm::atan2(dot(axis, axis).sqrt(), dot(a, b)))
    }
    /// Inverse of settlement::offset for a local navigation chart.
    pub fn local(self, centre: Pose) -> Option<[f64; 2]> {
        let d = self.distance(centre.into())?;
        let n = self.up();
        let x = dot(n, cross(centre.forward(), centre.up()));
        let z = dot(n, centre.forward());
        let h = libm::hypot(x, z);
        if h < 1e-14 {
            return (d < self.radius).then_some([0.; 2]);
        }
        Some([d * x / h, d * z / h])
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn crosses_poles_and_cube_edges() {
        let body = super::super::Body::new(0, 2048.).unwrap();
        for n in [[0., 1., 0.], [0., -1., 0.], [1., 1., 0.], [-1., -1., 0.]] {
            let centre = body.pose(n, [1., 0., 0.]).unwrap();
            let a = Address::from(centre.advance(-1.).unwrap());
            let b = Address::from(centre.advance(1.).unwrap());
            assert_ne!(a.sector, b.sector);
            assert!((a.distance(b).unwrap() - 2.).abs() < 1e-9);
            assert!((b.local(centre).unwrap()[1] - 1.).abs() < 1e-9);
            let other = super::super::Body::new(1, 2048.)
                .unwrap()
                .pose(n, [1., 0., 0.])
                .unwrap();
            assert!(a.local(other).is_none());
        }
    }
}
