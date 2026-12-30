//! Separate pipeline for the river comparison. Keep the 200-unit workload
//! unchanged. Terrain, vegetation and models share indexed instance batches.
use super::*;
use cull::{Bounds, Frustum};
use glam::Vec4;
use std::sync::{
    Arc,
    atomic::{AtomicBool, Ordering},
};

// Terrain, foliage, wood, reeds, boat, three minerals and bark.
const MATERIAL_LAYERS: u32 = 17;
// Keep Scene including its 44 camera/light floats below WebGL2's 16 KiB limit.
const JOINTS: usize = 252;

// Each pass has its own compact instance list. Never cull shadow casters
// against the camera: a tree outside the image may still shadow the bank.
struct Draw {
    buffer: Buffer,
    rows: Vec<f32>,
    clip: Option<Mat4>,
}

impl Draw {
    fn new(device: &Device, rows: &[f32]) -> Self {
        Self {
            buffer: buffer(device, rows, BufferUsages::VERTEX | BufferUsages::COPY_DST),
            rows: Vec::with_capacity(rows.len()),
            clip: None,
        }
    }
}

struct Mesh {
    geometry: Buffer,
    indices: Buffer,
    source: Vec<f32>,
    bounds: Bounds,
    spheres: Vec<Vec4>,
    draws: [Draw; 3],
    first: u32,
    count: u32,

    cast: bool,
    water: bool,
}

impl Mesh {
    // Reuse a static view until either its clip matrix or the poses change.
    // Diagnostic frames replace the tint, so the following draw also uploads.
    fn prepare(
        &mut self,
        queue: &Queue,
        pass: usize,
        clip: Mat4,
        frustum: &Frustum,
        ids: bool,
        encode: f32,
    ) {
        let draw = &mut self.draws[pass.min(2)];
        if draw.clip != Some(clip) || ids {
            draw.clip = if ids { None } else { Some(clip) };
            draw.rows.clear();
            for (id, (&sphere, row)) in self
                .spheres
                .iter()
                .zip(self.source.as_chunks::<20>().0)
                .enumerate()
            {
                if !frustum.intersects(sphere) || (pass == 1 && sphere.y + sphere.w < -0.32) {
                    continue;
                }
                let mut row = *row;
                if ids {
                    let code = self.first + id as u32;
                    let channel = |byte: u32| {
                        let c = byte as f32 / 255.;
                        if encode != 0. {
                            c
                        } else if c <= 0.04045 {
                            c / 12.92
                        } else {
                            ((c + 0.055) / 1.055).powf(2.4)
                        }
                    };
                    row[16] = channel(code & 255);
                    row[17] = channel(code >> 8);
                    row[18] = 0.;
                }
                draw.rows.extend(row);
            }
            if !draw.rows.is_empty() {
                queue.write_buffer(&draw.buffer, 0, bytemuck::cast_slice(&draw.rows));
            }
        }
    }
}

#[wasm_bindgen]
pub struct River {
    lost: Arc<AtomicBool>,
    surface: Surface<'static>,
    device: Device,
    queue: Queue,
    uniforms: Buffer,
    target: TextureView,
    layers: Texture,
    passes: Vec<Pass>,
    meshes: Vec<Mesh>,
    aspect: f32,
    encode: f32,
    adapter: String,
}

fn pipeline(
    device: &Device,
    shader: &ShaderModule,
    fragment: Option<&str>,
    format: TextureFormat,
) -> RenderPipeline {
    let mesh = vertex_attr_array![0=>Float32x3,1=>Float32x3,2=>Float32x3,3=>Float32x3];
    let pose = vertex_attr_array![4=>Float32x4,5=>Float32x4,6=>Float32x4,7=>Float32x4,8=>Float32x4];
    let targets = [Some(format.into())];
    device.create_render_pipeline(&RenderPipelineDescriptor {
        label: fragment,
        layout: None,
        vertex: VertexState {
            module: shader,
            entry_point: Some(match fragment {
                None => "shadow",
                Some("mirror") => "reflected",
                _ => "vertex",
            }),
            compilation_options: Default::default(),
            buffers: &[
                Some(VertexBufferLayout {
                    array_stride: 48,
                    step_mode: VertexStepMode::Vertex,
                    attributes: &mesh,
                }),
                Some(VertexBufferLayout {
                    array_stride: 80,
                    step_mode: VertexStepMode::Instance,
                    attributes: &pose,
                }),
            ],
        },
        primitive: PrimitiveState::default(),
        depth_stencil: Some(DepthStencilState {
            format: DEPTH,
            depth_write_enabled: Some(true),
            depth_compare: Some(CompareFunction::LessEqual),
            stencil: Default::default(),
            bias: Default::default(),
        }),
        multisample: MultisampleState::default(),
        fragment: Some(FragmentState {
            module: shader,
            entry_point: Some(fragment.unwrap_or("leafDepth")),
            targets: if fragment.is_some() { &targets } else { &[] },
            compilation_options: Default::default(),
        }),
        multiview_mask: None,
        cache: None,
    })
}

fn texture(
    device: &Device,
    width: u32,
    height: u32,
    layers: u32,
    mips: u32,
    usage: TextureUsages,
) -> Texture {
    device.create_texture(&TextureDescriptor {
        label: None,
        size: Extent3d {
            width,
            height,
            depth_or_array_layers: layers,
        },
        mip_level_count: mips,
        sample_count: 1,
        dimension: TextureDimension::D2,
        format: TextureFormat::Rgba8Unorm,
        usage: usage | TextureUsages::TEXTURE_BINDING,
        view_formats: &[],
        texture_binding_view_dimension: None,
    })
}

#[wasm_bindgen]
impl River {
    pub async fn create(canvas: HtmlCanvasElement, gpu: bool) -> Result<River, JsValue> {
        let (surface, device, queue, config, adapter) = backend(canvas, gpu).await?;
        let lost = Arc::new(AtomicBool::new(false));
        if gpu {
            let flag = Arc::clone(&lost);
            device.set_device_lost_callback(move |_, _| flag.store(true, Ordering::Relaxed));
        }
        let (width, height) = (config.width, config.height);
        let shader = device.create_shader_module(include_wgsl!("river.wgsl"));
        let uniforms = buffer(
            &device,
            &[0.; 44 + 16 * JOINTS],
            BufferUsages::UNIFORM | BufferUsages::COPY_DST,
        );
        // Keep the full reflection and colour targets. GL is shadow-bound on RADV.
        let side = if gpu { 2048 } else { 1536 };
        let shadows = depth(&device, side, side, true);
        let target = texture(
            &device,
            width / 2,
            height / 2,
            1,
            1,
            TextureUsages::RENDER_ATTACHMENT,
        )
        .create_view(&Default::default());
        let layers = texture(
            &device,
            1024,
            1024,
            MATERIAL_LAYERS,
            11,
            TextureUsages::COPY_DST,
        );
        let array = layers.create_view(&Default::default());
        let compare = device.create_sampler(&SamplerDescriptor {
            compare: Some(CompareFunction::LessEqual),
            mag_filter: FilterMode::Linear,
            min_filter: FilterMode::Linear,
            ..Default::default()
        });
        let repeat = device.create_sampler(&SamplerDescriptor {
            address_mode_u: AddressMode::Repeat,
            address_mode_v: AddressMode::Repeat,
            mag_filter: FilterMode::Linear,
            min_filter: FilterMode::Linear,
            mipmap_filter: MipmapFilterMode::Linear,
            ..Default::default()
        });
        let entries = [
            BindGroupEntry {
                binding: 0,
                resource: uniforms.as_entire_binding(),
            },
            BindGroupEntry {
                binding: 1,
                resource: BindingResource::TextureView(&shadows),
            },
            BindGroupEntry {
                binding: 2,
                resource: BindingResource::Sampler(&compare),
            },
            BindGroupEntry {
                binding: 3,
                resource: BindingResource::TextureView(&array),
            },
            BindGroupEntry {
                binding: 4,
                resource: BindingResource::Sampler(&repeat),
            },
            BindGroupEntry {
                binding: 5,
                resource: BindingResource::TextureView(&target),
            },
        ];
        let foliage = [entries[0].clone(), entries[3].clone(), entries[4].clone()];
        let stage = |name, format, depth, count| {
            let pipeline = pipeline(&device, &shader, name, format);
            let group = device.create_bind_group(&BindGroupDescriptor {
                label: name,
                layout: &pipeline.get_bind_group_layout(0),
                entries: if name.is_none() {
                    &foliage
                } else {
                    &entries[..count]
                },
            });
            Pass {
                pipeline,
                group,
                depth,
            }
        };
        let z = depth(&device, width, height, false);
        let passes = vec![
            stage(None, config.format, shadows.clone(), 1),
            stage(
                Some("mirror"),
                TextureFormat::Rgba8Unorm,
                depth(&device, width / 2, height / 2, false),
                5,
            ),
            stage(Some("paint"), config.format, z.clone(), 5),
            stage(Some("water"), config.format, z, 6),
        ];
        Ok(Self {
            lost,
            surface,
            device,
            queue,
            uniforms,
            target,
            layers,
            passes,
            meshes: vec![],
            aspect: width as f32 / height as f32,
            encode: if config.format.has_srgb_suffix() {
                0.
            } else {
                1.
            },
            adapter,
        })
    }

    pub fn device_lost(&self) -> bool {
        self.lost.load(Ordering::Relaxed)
    }

    pub fn adapter(&self) -> String {
        self.adapter.clone()
    }

    pub fn layer(&self, layer: u32, mip: u32, rgba: &[u8]) -> Result<(), JsValue> {
        if layer >= MATERIAL_LAYERS || mip > 10 {
            return Err("Invalid material layer".into());
        }
        let size = 1024 >> mip;
        if rgba.len() != 4 * size * size {
            return Err("Invalid material size".into());
        }
        let w = size as u32;
        self.queue.write_texture(
            TexelCopyTextureInfo {
                texture: &self.layers,
                mip_level: mip,
                origin: Origin3d {
                    x: 0,
                    y: 0,
                    z: layer,
                },
                aspect: TextureAspect::All,
            },
            rgba,
            TexelCopyBufferLayout {
                offset: 0,
                bytes_per_row: Some(w * 4),
                rows_per_image: None,
            },
            Extent3d {
                width: w,
                height: w,
                depth_or_array_layers: 1,
            },
        );
        Ok(())
    }

    pub fn add(
        &mut self,
        geometry: &[f32],
        indices: &[u32],
        poses: &[f32],
        cast: bool,
        water: bool,
    ) -> Result<usize, JsValue> {
        if geometry.is_empty()
            || !geometry.len().is_multiple_of(12)
            || poses.is_empty()
            || !poses.len().is_multiple_of(20)
            || indices.is_empty()
            || !indices.len().is_multiple_of(3)
            || indices.iter().any(|&i| i as usize >= geometry.len() / 12)
        {
            return Err("Invalid river geometry".into());
        }
        let id = self.meshes.len();
        let bounds = Bounds::from_vertices(geometry);
        let spheres = poses
            .as_chunks::<20>()
            .0
            .iter()
            .map(|row| bounds.sphere(row))
            .collect();
        let first = self
            .meshes
            .last()
            .map_or(1, |m| m.first + m.spheres.len() as u32);
        self.meshes.push(Mesh {
            geometry: buffer(&self.device, geometry, BufferUsages::VERTEX),
            indices: self.device.create_buffer_init(&util::BufferInitDescriptor {
                label: None,
                contents: bytemuck::cast_slice(indices),
                usage: BufferUsages::INDEX,
            }),
            source: poses.to_vec(),
            bounds,
            spheres,
            first,
            draws: std::array::from_fn(|_| Draw::new(&self.device, poses)),
            count: indices.len() as u32,
            cast,
            water,
        });
        Ok(id)
    }

    pub fn animate(&mut self, id: usize, poses: &[f32]) -> Result<(), JsValue> {
        let mesh = self.meshes.get_mut(id).ok_or("Unknown river batch")?;
        if poses.len() != mesh.source.len() {
            return Err("Changed river batch size".into());
        }
        mesh.source.copy_from_slice(poses);
        for (sphere, row) in mesh.spheres.iter_mut().zip(poses.as_chunks::<20>().0) {
            *sphere = mesh.bounds.sphere(row);
        }
        for draw in &mut mesh.draws {
            draw.clip = None;
        }
        Ok(())
    }

    /// One shared palette for the shadow, reflection and colour passes.
    pub fn joints(&self, matrices: &[f32]) -> Result<(), JsValue> {
        if matrices.is_empty()
            || !matrices.len().is_multiple_of(16)
            || matrices.len() > JOINTS * 16
            || !matrices.iter().all(|v| v.is_finite())
        {
            return Err("Invalid river joint palette".into());
        }
        self.queue
            .write_buffer(&self.uniforms, 44 * 4, bytemuck::cast_slice(matrices));
        Ok(())
    }

    pub fn render(
        &mut self,
        eye: &[f32],
        focus: &[f32],
        seconds: f32,
        ids: bool,
    ) -> Result<(), JsValue> {
        if self.device_lost() {
            return Err("WebGPU device lost".into());
        }
        if eye.len() != 3
            || focus.len() != 3
            || !eye.iter().chain(focus).all(|v| v.is_finite())
            || !seconds.is_finite()
        {
            return Err("Invalid camera".into());
        }
        let eye = Vec3::from_slice(eye);
        let focus = Vec3::from_slice(focus);
        if (eye - focus).cross(Vec3::Y).length_squared() < 1e-8 {
            return Err("Missing camera direction".into());
        }
        let view = Mat4::perspective_rh(42f32.to_radians(), self.aspect, 0.1, 360.)
            * Mat4::look_at_rh(eye, focus, Vec3::Y);
        let sun = Vec3::new(-34. + 12. * (seconds * 0.07).sin(), 46., 22.);
        let light = Mat4::orthographic_rh(-36., 36., -36., 36., 1., 150.)
            * Mat4::look_at_rh(focus + sun, focus, Vec3::Y);
        let reflected = Mat4::from_translation(Vec3::new(0., -0.64, 0.))
            * Mat4::from_scale(Vec3::new(1., -1., 1.));
        let clips = [light, view * reflected, view];
        let mut data = [0.; 44];
        data[42] = f32::from(ids);
        data[..16].copy_from_slice(&view.to_cols_array());
        data[16..32].copy_from_slice(&light.to_cols_array());
        data[32..36].copy_from_slice(&eye.extend(seconds).to_array());
        data[36..40].copy_from_slice(&sun.normalize().extend(self.encode).to_array());
        let frame = match self.surface.get_current_texture() {
            CurrentSurfaceTexture::Success(f) | CurrentSurfaceTexture::Suboptimal(f) => f,
            error => return Err(format!("Surface: {error:?}").into()),
        };
        data[40] = frame.texture.width() as f32;
        data[41] = frame.texture.height() as f32;
        self.queue
            .write_buffer(&self.uniforms, 0, bytemuck::cast_slice(&data));
        let output = frame.texture.create_view(&Default::default());
        let mut encoder = self.device.create_command_encoder(&Default::default());
        for (i, stage) in self.passes.iter().enumerate() {
            let clip = clips[i.min(2)];
            let frustum = Frustum::new(clip);
            let color = [Some(RenderPassColorAttachment {
                view: if i == 1 { &self.target } else { &output },
                resolve_target: None,
                depth_slice: None,
                ops: Operations {
                    load: if i == 3 {
                        LoadOp::Load
                    } else if ids {
                        LoadOp::Clear(Color::BLACK)
                    } else {
                        LoadOp::Clear(Color {
                            r: 0.73,
                            g: 0.81,
                            b: 0.87,
                            a: 1.,
                        })
                    },
                    store: StoreOp::Store,
                },
            })];
            let mut pass = encoder.begin_render_pass(&RenderPassDescriptor {
                color_attachments: if i == 0 { &[] } else { &color },
                depth_stencil_attachment: Some(RenderPassDepthStencilAttachment {
                    view: &stage.depth,
                    depth_ops: Some(Operations {
                        load: if i == 3 {
                            LoadOp::Load
                        } else {
                            LoadOp::Clear(1.)
                        },
                        store: StoreOp::Store,
                    }),
                    stencil_ops: None,
                }),
                ..Default::default()
            });
            pass.set_pipeline(&stage.pipeline);
            pass.set_bind_group(0, &stage.group, &[]);
            for m in &mut self.meshes {
                if (i == 0 && !m.cast) || m.water != (i == 3) {
                    continue;
                }
                m.prepare(&self.queue, i, clip, &frustum, ids, self.encode);
                let draw = &m.draws[i.min(2)];
                if draw.rows.is_empty() {
                    continue;
                }
                pass.set_vertex_buffer(0, m.geometry.slice(..));
                pass.set_vertex_buffer(1, draw.buffer.slice(..));
                pass.set_index_buffer(m.indices.slice(..), IndexFormat::Uint32);
                pass.draw_indexed(0..m.count, 0, 0..(draw.rows.len() / 20) as u32);
            }
        }
        self.queue.submit([encoder.finish()]);
        self.queue.present(frame);
        Ok(())
    }
}
