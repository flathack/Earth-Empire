//! Great-circle travel on a single body. Distances are metres along the
//! surface. The simulation keeps an outward normal and a heading tangent to
//! it, so neither the poles nor a longitude seam need special transitions.
use std::f64::consts::TAU;
pub mod district;
pub mod field;
pub mod peaks;
pub mod sector;
pub mod settlement;
pub mod surface;
pub mod system;

pub type Vector = [f64; 3];

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Body {
    id: u32,
    radius: f64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Pose {
    body: Body,
    up: Vector,
    forward: Vector,
}

fn dot(a: Vector, b: Vector) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn cross([x, y, z]: Vector, [u, v, w]: Vector) -> Vector {
    [y * w - z * v, z * u - x * w, x * v - y * u]
}

fn unit(v: Vector) -> Option<Vector> {
    let length = dot(v, v).sqrt();
    if !length.is_finite() || length <= 32.0 * f64::EPSILON {
        return None;
    }
    Some(v.map(|x| x / length))
}

fn mix(a: Vector, b: Vector, ca: f64, cb: f64) -> Vector {
    std::array::from_fn(|i| a[i] * ca + b[i] * cb)
}

impl Body {
    pub fn new(id: u32, radius: f64) -> Option<Self> {
        (radius.is_normal() && radius > 0.0 && (TAU * radius).is_finite())
            .then_some(Self { id, radius })
    }
    pub fn id(self) -> u32 {
        self.id
    }
    pub fn radius(self) -> f64 {
        self.radius
    }

    pub fn pose(self, up: Vector, heading: Vector) -> Option<Pose> {
        let up = unit(up)?;
        let right = unit(cross(unit(heading)?, up))?;
        let forward = unit(cross(up, right))?;
        Some(Pose {
            body: self,
            up,
            forward,
        })
    }
}

impl Pose {
    pub fn body(self) -> Body {
        self.body
    }
    pub fn up(self) -> Vector {
        self.up
    }
    pub fn forward(self) -> Vector {
        self.forward
    }

    /// Positive angles turn to the right in the current local frame.
    pub fn turn(self, radians: f64) -> Option<Self> {
        if !radians.is_finite() {
            return None;
        }
        if radians == 0.0 {
            return Some(self);
        }
        let (s, c) = libm::sincos(radians);
        self.body.pose(
            self.up,
            mix(self.forward, cross(self.forward, self.up), c, s),
        )
    }

    /// Transport both axes through the same rotation, preserving heading
    /// through a pole. Negative distances walk backwards without turning.
    pub fn advance(self, metres: f64) -> Option<Self> {
        if !metres.is_finite() {
            return None;
        }
        let angle = (metres % (TAU * self.body.radius)) / self.body.radius;
        if angle == 0.0 {
            return Some(self);
        }
        let (s, c) = libm::sincos(angle);
        self.body.pose(
            mix(self.up, self.forward, c, s),
            mix(self.forward, self.up, c, -s),
        )
    }

    /// No implicit ground route, ranged attack or vision across bodies.
    pub fn distance(self, target: Self) -> Option<f64> {
        if self.body != target.body {
            return None;
        }
        let axis = cross(self.up, target.up);
        let angle = libm::atan2(dot(axis, axis).sqrt(), dot(self.up, target.up));
        Some(self.body.radius * angle)
    }

    /// Clamp a movement step to the destination. At exact antipodes every
    /// heading is shortest, so continue along the unit's own great circle.
    pub fn approach(self, target: Self, budget: f64) -> Option<Self> {
        let distance = self.distance(target)?;
        if !budget.is_finite() || budget < 0.0 {
            return None;
        }
        if budget == 0.0 || distance == 0.0 {
            return Some(self);
        }
        let axis = cross(self.up, target.up);
        let course = match unit(axis) {
            Some(normal) => self.body.pose(self.up, cross(normal, self.up))?,
            None => self,
        };
        let next = course.advance(budget.min(distance))?;
        if budget >= distance {
            let arrival = self.body.pose(target.up, next.forward)?;
            Some(Self {
                up: target.up,
                ..arrival
            })
        } else {
            Some(next)
        }
    }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::Cell;
    thread_local! { static OUTPUT:Cell<[f64;7]>=const {Cell::new([0.0;7])}; }

    // SAFETY: Unique kernel export. The result is a borrowed seven-f64
    // buffer (up, heading, remaining metres) until the next successful call.
    #[unsafe(no_mangle)]
    pub extern "C" fn globe_step(
        id: u32,
        radius: f64,
        x: f64,
        y: f64,
        z: f64,
        dx: f64,
        dy: f64,
        dz: f64,
        turn: f64,
        metres: f64,
    ) -> *const f64 {
        let next = Body::new(id, radius)
            .and_then(|b| b.pose([x, y, z], [dx, dy, dz]))
            .and_then(|p| p.turn(turn))
            .and_then(|p| p.advance(metres));
        output(next, 0.0)
    }

    // SAFETY: Unique export. Returns the same borrowed buffer as globe_step.
    #[unsafe(no_mangle)]
    pub extern "C" fn globe_approach(
        id: u32,
        radius: f64,
        x: f64,
        y: f64,
        z: f64,
        dx: f64,
        dy: f64,
        dz: f64,
        target_id: u32,
        tx: f64,
        ty: f64,
        tz: f64,
        budget: f64,
    ) -> *const f64 {
        let Some(body) = Body::new(id, radius) else {
            return std::ptr::null();
        };
        let Some(start) = body.pose([x, y, z], [dx, dy, dz]) else {
            return std::ptr::null();
        };
        let Some(up) = unit([tx, ty, tz]) else {
            return std::ptr::null();
        };
        if target_id != id {
            return std::ptr::null();
        }
        let reference = if up[1].abs() < 0.9 {
            [0., 1., 0.]
        } else {
            [1., 0., 0.]
        };
        let Some(target) = body.pose(up, reference) else {
            return std::ptr::null();
        };
        let Some(next) = start.approach(target, budget) else {
            return std::ptr::null();
        };
        output(Some(next), next.distance(target).unwrap())
    }

    fn output(pose: Option<Pose>, remaining: f64) -> *const f64 {
        let Some(pose) = pose else {
            return std::ptr::null();
        };
        let [x, y, z] = pose.up;
        let [dx, dy, dz] = pose.forward;
        OUTPUT.with(|buf| {
            buf.set([x, y, z, dx, dy, dz, remaining]);
            buf.as_ptr().cast()
        })
    }
}
