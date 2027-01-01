//! A straight edge in one building's local plane curves on the globe.
//! Compare the two curves in 3D so neither building defines the other's frame.
use super::{Footprint, Pose, Structure, Vector, cross, dot, offset};
use crate::globe::{mix, sector::Address};

fn delta(a: Vector, b: Vector) -> Vector {
    mix(a, b, 1., -1.)
}

fn point_gap(p: Vector, a: Vector, b: Vector) -> f64 {
    let d = delta(b, a);
    let r = delta(p, a);
    let t = if dot(d, d) == 0. {
        0.
    } else {
        (dot(r, d) / dot(d, d)).clamp(0., 1.)
    };
    let v = mix(r, d, 1., -t);
    dot(v, v)
}

// The closest pair either includes an endpoint or is the perpendicular
// between the supporting lines, with both parameters inside the segments.
fn chord_gap([a, b]: [Vector; 2], [c, d]: [Vector; 2]) -> f64 {
    let u = delta(b, a);
    let v = delta(d, c);
    let w = delta(c, a);
    let n = cross(u, v);
    let n2 = dot(n, n);
    if n2 > 0. {
        let s = dot(cross(w, v), n);
        let t = dot(cross(w, u), n);
        if (0.0..=n2).contains(&s) && (0.0..=n2).contains(&t) {
            return dot(w, n).abs() / n2.sqrt();
        }
    }
    point_gap(a, c, d)
        .min(point_gap(b, c, d))
        .min(point_gap(c, a, b))
        .min(point_gap(d, a, b))
        .sqrt()
}

#[derive(Clone, Copy)]
struct Edge {
    centre: Pose,
    local: [[f64; 2]; 2],
    chord: [Vector; 2],
    error: f64,
}

impl Edge {
    fn split(self) -> [Self; 2] {
        let [[x, z], [u, v]] = self.local;
        let mid = [(x + u) * 0.5, (z + v) * 0.5];
        let up = offset(self.centre, mid[0], mid[1]).up();
        let mut sides = [self; 2];
        for (i, side) in sides.iter_mut().enumerate() {
            side.local[1 - i] = mid;
            side.chord[1 - i] = up;
            side.error *= 0.25;
        }
        sides
    }
}

fn edges(centre: Pose, w: f64, l: f64) -> [Edge; 4] {
    let corners = [[-w, -l], [w, -l], [w, l], [-w, l]];
    let points = corners.map(|[x, z]| offset(centre, x, z).up());
    std::array::from_fn(|i| {
        let j = (i + 1) % 4;
        let length = if i % 2 == 0 { 2. * w } else { 2. * l };
        // The spherical exponential map is a rotation with a generator
        // linear in the local offset. Along a unit-speed line its second
        // derivative in metres is bounded by 1/R. Linear interpolation
        // therefore deviates by at most length²/(8R).
        Edge {
            centre,
            local: [corners[i], corners[j]],
            chord: [points[i], points[j]],
            error: length * length / (8. * centre.body().radius()),
        }
    })
}

fn contains(s: Structure, p: Pose) -> bool {
    let Footprint::OrientedBox {
        half_width,
        half_length,
    } = s.footprint
    else {
        unreachable!()
    };
    Address::from(p)
        .local(s.pose)
        .is_some_and(|[x, z]| x.abs() <= half_width && z.abs() <= half_length)
}

pub(super) fn boxes_overlap(a: Structure, b: Structure, clearance: f64) -> bool {
    let Some(distance) = a.pose.distance(b.pose) else {
        return false;
    };
    if distance >= a.footprint.bounding_radius() + b.footprint.bounding_radius() + clearance {
        return false;
    }
    if contains(a, b.pose) || contains(b, a.pose) {
        return true;
    }
    let radius = a.pose.body().radius();
    let limit = 2. * radius * libm::sin(clearance / (2. * radius));
    let [first, second] = [a, b].map(|s| {
        let Footprint::OrientedBox {
            half_width,
            half_length,
        } = s.footprint
        else {
            unreachable!()
        };
        edges(s.pose, half_width, half_length)
    });
    let mut stack = Vec::new();
    for left in first {
        for right in second {
            stack.push((left, right));
            while let Some((x, y)) = stack.pop() {
                let gap = radius * chord_gap(x.chord, y.chord);
                let error = x.error + y.error;
                if gap - error >= limit {
                    continue;
                }
                // Treat unresolved contacts conservatively. At this point
                // the maximum excess clearance is 0.1 mm.
                if gap + error < limit || error <= 0.00005 {
                    return true;
                }
                if x.error == y.error {
                    // Refine ties symmetrically, even at the tolerance boundary.
                    let halves = y.split();
                    for part in x.split() {
                        stack.extend(halves.map(|other| (part, other)));
                    }
                } else if x.error > y.error {
                    stack.extend(x.split().map(|part| (part, y)));
                } else {
                    stack.extend(y.split().map(|part| (x, part)));
                }
            }
        }
    }
    false
}
