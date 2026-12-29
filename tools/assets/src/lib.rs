//! Import the closed subset emitted by export.py. These are local build
//! products, not a loader for arbitrary user uploads or remote glTF URLs.
use glam::{Mat4, Quat, Vec3};
use gltf::animation::{Interpolation, util::ReadOutputs};
use std::io::Cursor;
use wasm_bindgen::prelude::*;

const FRAMES: usize = 25;
const RATE: f64 = 25.;
const PERIOD: f64 = (FRAMES - 1) as f64 / RATE;
const SIDE: usize = 256;
const MIB: usize = 1024 * 1024;

struct Mesh {
    vertices: Vec<f32>,
    indices: Vec<u32>,
    maps: [usize; 3],
}

struct Instance {
    mesh: usize,
    name: String,
    offsets: [Vec3; FRAMES],
    rotations: [Quat; FRAMES],
}

#[wasm_bindgen]
pub struct Asset {
    meshes: Vec<Mesh>,
    instances: Vec<Instance>,
    images: Vec<Vec<u8>>,
    budget: usize,
    animated: bool,
}

fn image(bytes: &[u8]) -> Result<Vec<u8>, String> {
    let mut reader = png::Decoder::new(Cursor::new(bytes))
        .read_info()
        .map_err(|e| e.to_string())?;
    let info = reader.info();
    if info.width != SIDE as u32
        || info.height != SIDE as u32
        || info.bit_depth != png::BitDepth::Eight
        || !matches!(info.color_type, png::ColorType::Rgb | png::ColorType::Rgba)
    {
        return Err("Expected 256 × 256 RGB(A)".into());
    }
    let mut raw = vec![0; reader.output_buffer_size()];
    let decoded = reader.next_frame(&mut raw).map_err(|e| e.to_string())?;
    if decoded.color_type == png::ColorType::Rgb {
        Ok(raw
            .as_chunks::<3>()
            .0
            .iter()
            .flat_map(|c| [c[0], c[1], c[2], 255])
            .collect())
    } else {
        Ok(raw)
    }
}

fn mesh(primitive: gltf::Primitive, bin: &[u8]) -> Result<Mesh, String> {
    let material = primitive.material();
    let pbr = material.pbr_metallic_roughness();
    let albedo = pbr.base_color_texture().ok_or("Missing albedo")?;
    let normal = material.normal_texture().ok_or("Missing normal")?;
    let orm = pbr
        .metallic_roughness_texture()
        .ok_or("Missing roughness")?;
    let ao = material.occlusion_texture().ok_or("Missing occlusion")?;
    if ao.texture().index() != orm.texture().index()
        || [
            albedo.tex_coord(),
            normal.tex_coord(),
            orm.tex_coord(),
            ao.tex_coord(),
        ] != [0; 4]
    {
        return Err("Expected packed ORM and UV0".into());
    }
    let maps = [albedo.texture(), normal.texture(), orm.texture()].map(|t| t.source().index());
    if maps[0] == maps[1] || maps[1] == maps[2] || maps[0] == maps[2] {
        return Err("Expected distinct PBR maps".into());
    }
    let reader = primitive.reader(|_| Some(bin));
    let points = reader.read_positions().ok_or("Missing positions")?;
    let normals = reader.read_normals().ok_or("Missing normals")?;
    let colors = reader.read_colors(0).ok_or("Missing tints")?.into_rgb_f32();
    let uvs = reader.read_tex_coords(0).ok_or("Missing UVs")?.into_f32();
    let count = points.len();
    if count == 0 || count > 100_000 || [normals.len(), colors.len(), uvs.len()] != [count; 3] {
        return Err("Invalid vertex streams".into());
    }
    let mut vertices = Vec::with_capacity(count * 11);
    for (((point, normal), color), uv) in points.zip(normals).zip(colors).zip(uvs) {
        vertices.extend(point);
        vertices.extend(normal);
        vertices.extend(color);
        vertices.extend(uv);
    }
    let indices: Vec<_> = reader
        .read_indices()
        .ok_or("Missing indices")?
        .into_u32()
        .collect();
    if primitive.mode() != gltf::mesh::Mode::Triangles
        || indices.is_empty()
        || !indices.len().is_multiple_of(3)
        || indices.iter().any(|&i| i as usize >= count)
        || vertices.iter().any(|x| !x.is_finite())
    {
        return Err("Invalid triangle stream".into());
    }
    Ok(Mesh {
        vertices,
        indices,
        maps,
    })
}

fn animation(clip: gltf::Animation, bin: &[u8], nodes: &mut [Instance]) -> Result<(), String> {
    let mut tracks = 0;
    for channel in clip.channels() {
        let node = &mut nodes[channel.target().node().index()];
        let reader = channel.reader(|_| Some(bin));
        let times = reader.read_inputs().ok_or("No frame times")?;
        if channel.sampler().interpolation() != Interpolation::Linear
            || times.len() != FRAMES
            || times
                .enumerate()
                .any(|(i, t)| !t.is_finite() || (t - i as f32 / RATE as f32).abs() > 0.00001)
        {
            return Err("Expected one 25 Hz clip".into());
        }
        match reader.read_outputs().ok_or("No frame values")? {
            ReadOutputs::Translations(values) if values.len() == FRAMES => {
                for (p, value) in node.offsets.iter_mut().zip(values) {
                    *p = Vec3::from_array(value);
                }
                tracks += 1;
            }
            ReadOutputs::Rotations(values) if values.clone().into_f32().len() == FRAMES => {
                for (q, value) in node.rotations.iter_mut().zip(values.into_f32()) {
                    *q = Quat::from_array(value);
                }
                tracks += 1;
            }
            ReadOutputs::Scales(values)
                if values.len() == FRAMES
                    && values
                        .clone()
                        .all(|v| Vec3::from_array(v).abs_diff_eq(Vec3::ONE, 0.00001)) => {}
            _ => return Err("Unsupported animation track".into()),
        }
    }
    if tracks == 0 {
        return Err("Empty animation".into());
    }
    Ok(())
}

#[wasm_bindgen]
impl Asset {
    #[wasm_bindgen(constructor)]
    pub fn new(bytes: &[u8]) -> Result<Asset, String> {
        if bytes.len() > 3 * MIB {
            return Err("GLB file budget".into());
        }
        let doc = gltf::Gltf::from_slice(bytes).map_err(|e| e.to_string())?;
        let bin = doc.blob.as_deref().ok_or("Missing GLB payload")?;
        if doc.buffers().len() != 1
            || doc.images().len() > 9
            || doc.meshes().len() > 16
            || doc.nodes().len() > 32
            || doc.animations().len() > 1
            || doc.skins().len() != 0
            || doc
                .accessors()
                .any(|a| a.count() > 100_000 || a.sparse().is_some())
        {
            return Err("Outside asset profile".into());
        }
        let mut images = vec![];
        for img in doc.images() {
            let gltf::image::Source::View {
                view,
                mime_type: "image/png",
            } = img.source()
            else {
                return Err("Only embedded PNG maps".into());
            };
            let bytes = bin
                .get(view.offset()..)
                .and_then(|b| b.get(..view.length()))
                .ok_or("Image range")?;
            images.push(image(bytes)?);
        }
        let mut meshes = vec![];
        let mut budget = images.len() * ((SIDE * SIDE * 4 - 1) / 3) * 4;
        let mut triangles = 0;
        for shape in doc.meshes() {
            if shape.primitives().len() != 1 {
                return Err("Expected one material per part".into());
            }
            let geom = mesh(shape.primitives().next().ok_or("Empty mesh")?, bin)?;
            budget += 4 * (geom.vertices.len() + geom.indices.len());
            triangles += geom.indices.len() / 3;
            if budget > 6 * MIB || triangles > 32_000 {
                return Err("Geometry or texture budget".into());
            }
            meshes.push(geom);
        }
        let mut instances = vec![];
        for node in doc.nodes() {
            let (t, r, s) = node.transform().decomposed();
            if node.children().len() != 0 || !Vec3::from_array(s).abs_diff_eq(Vec3::ONE, 0.00001) {
                return Err("Expected flat nodes with applied scale".into());
            }
            instances.push(Instance {
                mesh: node.mesh().ok_or("Missing mesh")?.index(),
                name: node.name().ok_or("Missing part name")?.into(),
                offsets: [Vec3::from_array(t); FRAMES],
                rotations: [Quat::from_array(r); FRAMES],
            });
        }
        let clip = doc.animations().next();
        let animated = clip.is_some();
        if let Some(clip) = clip {
            animation(clip, bin, &mut instances)?;
        }
        if instances.is_empty()
            || instances.iter().any(|n| {
                n.offsets.iter().any(|p| !p.is_finite())
                    || n.rotations.iter().any(|q| !q.is_normalized())
            })
        {
            return Err("Invalid node transforms".into());
        }
        Ok(Self {
            meshes,
            images,
            instances,
            budget,
            animated,
        })
    }

    pub fn budget(&self) -> usize {
        self.budget
    }
    pub fn animated(&self) -> bool {
        self.animated
    }
    pub fn count(&self) -> usize {
        self.instances.len()
    }
    pub fn name(&self, i: usize) -> Result<String, String> {
        self.instances
            .get(i)
            .map(|p| p.name.clone())
            .ok_or("Unknown instance".into())
    }
    pub fn geometry(&self, i: usize) -> Result<usize, String> {
        self.instances
            .get(i)
            .map(|p| p.mesh)
            .ok_or("Unknown instance".into())
    }
    pub fn vertices(&self, i: usize) -> Result<Vec<f32>, String> {
        self.meshes
            .get(i)
            .map(|m| m.vertices.clone())
            .ok_or("Unknown mesh".into())
    }
    pub fn indices(&self, i: usize) -> Result<Vec<u32>, String> {
        self.meshes
            .get(i)
            .map(|m| m.indices.clone())
            .ok_or("Unknown mesh".into())
    }
    pub fn maps(&self, i: usize) -> Result<Vec<u32>, String> {
        self.meshes
            .get(i)
            .map(|m| m.maps.map(|index| index as u32).to_vec())
            .ok_or("Unknown mesh".into())
    }
    pub fn map(&self, i: usize, channel: usize) -> Result<Vec<u8>, String> {
        self.meshes
            .get(i)
            .and_then(|m| m.maps.get(channel))
            .and_then(|&id| self.images.get(id))
            .cloned()
            .ok_or("Unknown material channel".into())
    }
    /// Walk and march are exported with world-space joint tracks. Translate
    /// every joint equally when the clip wraps, preserving hand/tool contact.
    pub fn stride_pose(&self, seconds: f64) -> Result<Vec<f32>, String> {
        if !seconds.is_finite() || seconds < 0. || !self.animated {
            return Err("Invalid locomotion sample".into());
        }
        let torso = self
            .instances
            .iter()
            .find(|node| node.name == "joint6")
            .ok_or("Missing torso")?;
        let stride = torso.offsets[FRAMES - 1].z - torso.offsets[0].z;
        let cycles = seconds / PERIOD;
        let advance = cycles.floor() as f32 * stride;
        if !advance.is_finite() || stride <= 0. {
            return Err("Invalid stride".into());
        }
        let mut pose = self.pose((cycles.fract() * PERIOD) as f32)?;
        for transform in pose.as_chunks_mut::<16>().0 {
            transform[14] += advance;
        }
        Ok(pose)
    }

    pub fn pose(&self, seconds: f32) -> Result<Vec<f32>, String> {
        if !seconds.is_finite() {
            return Err("Invalid time".into());
        }
        let frame = (seconds * RATE as f32).clamp(0., (FRAMES - 1) as f32);
        let a = frame.floor() as usize;
        let b = frame.ceil() as usize;
        let t = frame.fract();
        Ok(self
            .instances
            .iter()
            .flat_map(|node| {
                let p = node.offsets[a].lerp(node.offsets[b], t);
                let q = node.rotations[a].slerp(node.rotations[b], t);
                Mat4::from_rotation_translation(q, p).to_cols_array()
            })
            .collect())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn locomotion_uses_the_exported_stride_for_all_joints() {
        let joint = |name: &str, z: f32| Instance {
            mesh: 0,
            name: name.into(),
            offsets: std::array::from_fn(|i| Vec3::new(0., 1., z + i as f32 / 12.)),
            rotations: [Quat::IDENTITY; FRAMES],
        };
        let asset = Asset {
            instances: vec![joint("joint2", 0.5), joint("joint6", 0.)],
            animated: true,
            meshes: vec![],
            images: vec![],
            budget: 0,
        };
        for time in [-1., f64::NAN, f64::INFINITY, f64::MAX] {
            assert!(asset.stride_pose(time).is_err());
        }
        for i in 0..=1500 {
            let time = i as f64 / 50.;
            let pose = asset.stride_pose(time).unwrap();
            assert!((pose[30] - (time * 2. / PERIOD) as f32).abs() < 1e-5);
            assert!((pose[14] - pose[30] - 0.5).abs() < 1e-5);
        }
    }

    #[test]
    fn rejects_incomplete_and_over_budget_assets() {
        assert!(Asset::new(b"glTF").is_err());
        assert_eq!(
            Asset::new(&vec![0; 3 * MIB + 1]).err().unwrap(),
            "GLB file budget"
        );
        assert!(image(b"not a PNG").is_err());
    }
}
