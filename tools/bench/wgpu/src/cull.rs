//! Conservative world-space bounds shared by the three river views.
use glam::{Mat4, Vec3, Vec4};

pub struct Bounds {
    center: Vec3,
    half: Vec3,
    gust: f32,
}

impl Bounds {
    pub fn from_vertices(vertices: &[f32]) -> Self {
        let mut min = Vec3::splat(f32::INFINITY);
        let mut max = -min;
        for v in vertices.as_chunks::<12>().0 {
            let p = Vec3::from_slice(v);
            min = min.min(p);
            max = max.max(p);
        }
        let y = min.y.abs().max(max.y.abs());
        Self {
            center: (min + max) * 0.5,
            half: (max - min) * 0.5,
            // Matches transform() in river.wgsl, including the second gust.
            gust: 0.105 * 1.36 * y * y,
        }
    }

    pub fn sphere(&self, row: &[f32; 20]) -> Vec4 {
        let m = Mat4::from_cols_slice(row);
        // Match the conservative local rig sphere in web/rig.js. The
        // bind pose alone excludes extended arms and weapons.
        if row[19] == 17. {
            let scale = m
                .x_axis
                .length()
                .max(m.y_axis.length())
                .max(m.z_axis.length());
            return m.transform_point3(Vec3::Y * 1.12).extend(2.75 * scale);
        }
        let mut half = self.half;
        if row[19] == 3. {
            half.x += self.gust;
        }
        let world = m.x_axis.truncate().abs() * half.x
            + m.y_axis.truncate().abs() * half.y
            + m.z_axis.truncate().abs() * half.z;
        m.transform_point3(self.center)
            .extend(world.length() + 0.001)
    }
}

pub struct Frustum([Vec4; 6]);

impl Frustum {
    pub fn new(clip: Mat4) -> Self {
        let [x, y, z, w] = clip.transpose().to_cols_array_2d().map(Vec4::from_array);
        // wgpu clip space uses 0 <= z <= w, including the GL backend.
        Self([w + x, w - x, w + y, w - y, z, w - z].map(|p| p / p.truncate().length()))
    }

    pub fn intersects(&self, sphere: Vec4) -> bool {
        let center = sphere.with_w(1.);
        self.0.iter().all(|plane| plane.dot(center) >= -sphere.w)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn keeps_intersections_and_rejects_points_outside_all_six_planes() {
        let frustum = Frustum::new(Mat4::IDENTITY);
        for axis in [Vec3::X, Vec3::Y, Vec3::Z] {
            for sign in [-1., 1.] {
                let p = Vec3::Z * 0.5 + axis * sign * (if axis == Vec3::Z { 0.51 } else { 1.01 });
                assert!(!frustum.intersects(p.extend(0.)));
                assert!(frustum.intersects(p.extend(0.02)));
            }
        }
    }
    #[test]
    fn rig_bounds_include_reaching_arms_outside_the_bind_pose() {
        let bounds = Bounds::from_vertices(&[0.; 12]);
        let mut row = [0.; 20];
        let m = Mat4::from_translation(Vec3::X * 5.) * Mat4::from_scale(Vec3::splat(0.6));
        row[..16].copy_from_slice(&m.to_cols_array());
        row[19] = 17.;
        let sphere = bounds.sphere(&row);
        for x in [-2., 2.] {
            assert!(
                m.transform_point3(Vec3::new(x, 1.5, 0.))
                    .distance(sphere.truncate())
                    < sphere.w
            );
        }
    }

    #[test]
    fn rotated_non_uniform_grass_bounds_include_both_wind_extremes() {
        let mut vertices = [0.; 24];
        vertices[13] = 2.;
        let bounds = Bounds::from_vertices(&vertices);
        let mut row = [0.; 20];
        let m = Mat4::from_translation(Vec3::Y)
            * Mat4::from_rotation_y(0.7)
            * Mat4::from_scale(Vec3::new(4., 0.2, 0.3));
        row[..16].copy_from_slice(&m.to_cols_array());
        row[19] = 3.;
        let sphere = bounds.sphere(&row);
        for sign in [-1., 1.] {
            let end = m.transform_point3(Vec3::new(0.105 * 1.36 * 4. * sign, 2., 0.));
            assert!(end.distance(sphere.truncate()) < sphere.w);
        }
    }
}
