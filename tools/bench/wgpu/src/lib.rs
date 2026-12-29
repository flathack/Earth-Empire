//! Isolated browser benchmark. Geometry and animation come from scene.js.
use glam::{Mat4, Vec3};
use wasm_bindgen::prelude::*;
use web_sys::HtmlCanvasElement;
use wgpu::{util::DeviceExt, *};

const DEPTH: TextureFormat = TextureFormat::Depth24Plus;

struct Batch {
    geometry: Buffer,
    transforms: Buffer,
    vertices: u32,
    instances: u32,
}

struct Pass {
    pipeline: RenderPipeline,
    group: BindGroup,
    depth: TextureView,
}

#[wasm_bindgen]
pub struct Renderer {
    surface: Surface<'static>,
    device: Device,
    queue: Queue,
    uniforms: Buffer,
    shadow: Pass,
    scene: Pass,
    batches: Vec<Batch>,
    adapter: String,
}

fn depth(device: &Device, width: u32, height: u32, sampled: bool) -> TextureView {
    let mut usage = TextureUsages::RENDER_ATTACHMENT;
    if sampled {
        usage |= TextureUsages::TEXTURE_BINDING;
    }
    device
        .create_texture(&TextureDescriptor {
            label: None,
            size: Extent3d {
                width,
                height,
                depth_or_array_layers: 1,
            },
            mip_level_count: 1,
            sample_count: 1,
            dimension: TextureDimension::D2,
            format: DEPTH,
            usage,
            view_formats: &[],
            texture_binding_view_dimension: None,
        })
        .create_view(&Default::default())
}

fn pipeline(
    device: &Device,
    shader: &ShaderModule,
    format: Option<TextureFormat>,
) -> RenderPipeline {
    let targets = [format.map(Into::into)];
    let mesh = vertex_attr_array![0 => Float32x3, 1 => Float32x3, 2 => Float32x3];
    let pose = vertex_attr_array![3 => Float32x4, 4 => Float32x4, 5 => Float32x4, 6 => Float32x4];
    device.create_render_pipeline(&RenderPipelineDescriptor {
        label: None,
        layout: None,
        vertex: VertexState {
            module: shader,
            entry_point: Some(if format.is_some() { "vertex" } else { "caster" }),
            compilation_options: Default::default(),
            buffers: &[
                Some(VertexBufferLayout {
                    array_stride: 36,
                    step_mode: VertexStepMode::Vertex,
                    attributes: &mesh,
                }),
                Some(VertexBufferLayout {
                    array_stride: 64,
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
        multisample: Default::default(),
        fragment: format.map(|_| FragmentState {
            module: shader,
            entry_point: Some("paint"),
            targets: &targets,
            compilation_options: Default::default(),
        }),
        multiview_mask: None,
        cache: None,
    })
}

fn buffer(device: &Device, data: &[f32], usage: BufferUsages) -> Buffer {
    device.create_buffer_init(&util::BufferInitDescriptor {
        label: None,
        contents: bytemuck::cast_slice(data),
        usage,
    })
}

#[wasm_bindgen]
impl Renderer {
    pub async fn create(canvas: HtmlCanvasElement, gpu: bool) -> Result<Renderer, JsValue> {
        let (surface, device, queue, config, name) = backend(canvas, gpu).await?;
        let (width, height) = (config.width, config.height);
        let shader = device.create_shader_module(include_wgsl!("scene.wgsl"));
        let light = Mat4::orthographic_rh(-36., 36., -36., 36., 1., 150.)
            * Mat4::look_at_rh(Vec3::new(-34., 46., 22.), Vec3::ZERO, Vec3::Y);
        let mut initial = [0f32; 36];
        initial[16..32].copy_from_slice(&light.to_cols_array());
        if !config.format.has_srgb_suffix() {
            initial[32] = 1.;
        }
        let uniforms = buffer(
            &device,
            &initial,
            BufferUsages::UNIFORM | BufferUsages::COPY_DST,
        );
        let uniform = BindGroupEntry {
            binding: 0,
            resource: uniforms.as_entire_binding(),
        };
        let caster = pipeline(&device, &shader, None);
        let shadow = Pass {
            group: device.create_bind_group(&BindGroupDescriptor {
                label: None,
                layout: &caster.get_bind_group_layout(0),
                entries: std::slice::from_ref(&uniform),
            }),
            pipeline: caster,
            depth: depth(&device, 1024, 1024, true),
        };
        let sampler = device.create_sampler(&SamplerDescriptor {
            compare: Some(CompareFunction::LessEqual),
            ..Default::default()
        });
        let paint = pipeline(&device, &shader, Some(config.format));
        let scene = Pass {
            group: device.create_bind_group(&BindGroupDescriptor {
                label: None,
                layout: &paint.get_bind_group_layout(0),
                entries: &[
                    uniform,
                    BindGroupEntry {
                        binding: 1,
                        resource: BindingResource::TextureView(&shadow.depth),
                    },
                    BindGroupEntry {
                        binding: 2,
                        resource: BindingResource::Sampler(&sampler),
                    },
                ],
            }),
            pipeline: paint,
            depth: depth(&device, width, height, false),
        };
        Ok(Self {
            surface,
            device,
            queue,
            uniforms,
            shadow,
            scene,
            batches: vec![],
            adapter: name,
        })
    }

    pub async fn finish(&self) -> Result<(), JsValue> {
        let (done, completion) = futures_channel::oneshot::channel();
        self.queue.on_submitted_work_done(move || {
            let _ = done.send(());
        });
        completion
            .await
            .map_err(|_| "Submission interrupted".into())
    }

    pub fn adapter(&self) -> String {
        self.adapter.clone()
    }

    pub fn add(&mut self, geometry: &[f32], poses: &[f32]) -> Result<(), JsValue> {
        if geometry.is_empty()
            || poses.is_empty()
            || !geometry.len().is_multiple_of(27)
            || !poses.len().is_multiple_of(16)
        {
            return Err("Incomplete triangle or transform".into());
        }
        self.batches.push(Batch {
            geometry: buffer(&self.device, geometry, BufferUsages::VERTEX),
            transforms: buffer(
                &self.device,
                poses,
                BufferUsages::VERTEX | BufferUsages::COPY_DST,
            ),
            vertices: (geometry.len() / 9) as u32,
            instances: (poses.len() / 16) as u32,
        });
        Ok(())
    }

    pub fn render(&self, x: f32, y: f32, z: f32, poses: &[f32]) -> Result<(), JsValue> {
        let units = self.batches.last().ok_or("No geometry")?;
        if poses.len() != units.instances as usize * 16 {
            return Err("Instance count changed".into());
        }
        let projection = Mat4::perspective_rh(42f32.to_radians(), 16. / 9., 0.1, 360.);
        let view = projection * Mat4::look_at_rh(Vec3::new(x, y, z), Vec3::ZERO, Vec3::Y);
        self.queue.write_buffer(
            &self.uniforms,
            0,
            bytemuck::cast_slice(&view.to_cols_array()),
        );
        self.queue
            .write_buffer(&units.transforms, 0, bytemuck::cast_slice(poses));
        let frame = match self.surface.get_current_texture() {
            CurrentSurfaceTexture::Success(f) | CurrentSurfaceTexture::Suboptimal(f) => f,
            error => return Err(format!("Surface: {error:?}").into()),
        };
        let output = frame.texture.create_view(&Default::default());
        let mut encoder = self.device.create_command_encoder(&Default::default());
        let color = [Some(RenderPassColorAttachment {
            view: &output,
            resolve_target: None,
            depth_slice: None,
            ops: Operations {
                load: LoadOp::Clear(Color {
                    r: 0.863,
                    g: 0.902,
                    b: 0.902,
                    a: 1.,
                }),
                store: StoreOp::Store,
            },
        })];
        for (stage, attachments) in [(&self.shadow, &[][..]), (&self.scene, &color[..])] {
            let mut pass = encoder.begin_render_pass(&RenderPassDescriptor {
                color_attachments: attachments,
                depth_stencil_attachment: Some(RenderPassDepthStencilAttachment {
                    view: &stage.depth,
                    depth_ops: Some(Operations {
                        load: LoadOp::Clear(1.),
                        store: StoreOp::Store,
                    }),
                    stencil_ops: None,
                }),
                ..Default::default()
            });
            pass.set_pipeline(&stage.pipeline);
            pass.set_bind_group(0, &stage.group, &[]);
            for batch in &self.batches {
                pass.set_vertex_buffer(0, batch.geometry.slice(..));
                pass.set_vertex_buffer(1, batch.transforms.slice(..));
                pass.draw(0..batch.vertices, 0..batch.instances);
            }
        }
        self.queue.submit([encoder.finish()]);
        self.queue.present(frame);
        Ok(())
    }
}

mod cull;
mod river;

async fn backend(
    canvas: HtmlCanvasElement,
    gpu: bool,
) -> Result<
    (
        Surface<'static>,
        Device,
        Queue,
        SurfaceConfiguration,
        String,
    ),
    JsValue,
> {
    let mut descriptor = InstanceDescriptor::new_without_display_handle();
    descriptor.backends = if gpu {
        Backends::BROWSER_WEBGPU
    } else {
        Backends::GL
    };
    let instance = Instance::new(descriptor);
    let width = canvas.width();
    let height = canvas.height();
    let surface = canvas_surface(&instance, canvas)?;
    let adapter = instance
        .request_adapter(&RequestAdapterOptions {
            compatible_surface: Some(&surface),
            ..Default::default()
        })
        .await
        .map_err(|e| e.to_string())?;
    let info = adapter.get_info();
    if info.backend
        != if gpu {
            Backend::BrowserWebGpu
        } else {
            Backend::Gl
        }
    {
        return Err("Unexpected wgpu backend".into());
    }
    let (device, queue) = adapter
        .request_device(&DeviceDescriptor {
            required_limits: Limits::downlevel_webgl2_defaults(),
            ..Default::default()
        })
        .await
        .map_err(|e| e.to_string())?;
    let config = surface
        .get_default_config(&adapter, width, height)
        .ok_or("Unsupported surface")?;
    surface.configure(&device, &config);
    Ok((
        surface,
        device,
        queue,
        config,
        format!("{:?} {}", info.backend, info.name),
    ))
}

#[cfg(target_arch = "wasm32")]
fn canvas_surface(
    instance: &Instance,
    canvas: HtmlCanvasElement,
) -> Result<Surface<'static>, JsValue> {
    instance
        .create_surface(SurfaceTarget::Canvas(canvas))
        .map_err(|e| e.to_string().into())
}

#[cfg(not(target_arch = "wasm32"))]
fn canvas_surface(_: &Instance, _: HtmlCanvasElement) -> Result<Surface<'static>, JsValue> {
    Err(JsValue::NULL)
}
