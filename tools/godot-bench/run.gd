extends SceneTree

const WARMUP := 12
const SAMPLES := 60
const RESOLUTION := Vector2i(1920, 1080)
var viewport := SubViewport.new()
var camera := Camera3D.new()
var units := MultiMesh.new()
var poses := PackedFloat32Array()
var paint := StandardMaterial3D.new()

func load_glb(path: String) -> Node3D:
	var doc := GLTFDocument.new()
	var state := GLTFState.new()
	var err := doc.append_from_file(ProjectSettings.globalize_path("res://" + path).simplify_path(), state)
	if err != OK:
		push_error("GLB load failed: %s (%d)" % [path, err])
		return null
	return doc.generate_scene(state) as Node3D

func terrain_box(builder: SurfaceTool, center: Vector3, size: Vector3, color: Color):
	var box := BoxMesh.new()
	box.size = size
	var arrays := box.get_mesh_arrays()
	for i in arrays[Mesh.ARRAY_INDEX]:
		builder.set_color(color)
		builder.set_normal(arrays[Mesh.ARRAY_NORMAL][i])
		builder.add_vertex(arrays[Mesh.ARRAY_VERTEX][i] + center)

func terrain() -> ArrayMesh:
	var builder := SurfaceTool.new()
	builder.begin(Mesh.PRIMITIVE_TRIANGLES)
	for side in [-1, 1]:
		terrain_box(builder, Vector3(0, -0.4, side * 27), Vector3(100, 0.8, 46), Color("758047"))
	terrain_box(builder, Vector3(0, -0.39, 0), Vector3(100, 0.14, 8), Color("326366"))
	for i in 32:
		var color := Color("9d764a" if i % 2 else "aa865d")
		terrain_box(builder, Vector3(0, -0.066, (i - 15.5) * 0.25), Vector3(10, 0.132, 0.243), color)
	return builder.commit()

func merge(model: Node3D) -> ArrayMesh:
	viewport.add_child(model)
	var builder := SurfaceTool.new()
	builder.begin(Mesh.PRIMITIVE_TRIANGLES)
	for part in model.find_children("*", "MeshInstance3D", true, false):
		for surface in part.mesh.get_surface_count():
			builder.append_from(part.mesh, surface, part.global_transform)
	model.free()
	return builder.commit()

func batch(mesh: ArrayMesh, count: int) -> MultiMesh:
	var instances := MultiMesh.new()
	instances.transform_format = MultiMesh.TRANSFORM_3D
	instances.mesh = mesh
	instances.instance_count = count
	var node := MultiMeshInstance3D.new()
	node.multimesh = instances
	node.material_override = paint
	viewport.add_child(node)
	return instances

func animate(frame: int):
	var a := TAU * frame / SAMPLES
	camera.position = Vector3(35 * sin(a), 31, 35 * cos(a))
	camera.look_at(Vector3.ZERO)
	var offset := 2 * sin(a)
	for i in 200:
		poses[i * 12 + 3] = (-7 if i < 100 else 7) + i % 10 - 4.5 + offset
	units.buffer = poses

func _initialize():
	run.call_deferred()

func run():
	var start := Time.get_ticks_usec()
	if DisplayServer.get_name() == "headless":
		push_error("The headless display driver cannot benchmark real GPU rendering.")
		quit(1)
		return
	viewport.size = RESOLUTION
	viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	viewport.own_world_3d = true
	root.add_child(viewport)
	camera.fov = 42
	camera.near = 0.1
	camera.far = 360
	viewport.add_child(camera)
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color("dce6e6")
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("dde5ef")
	env.ambient_light_energy = 0.28
	camera.environment = env
	var sun := DirectionalLight3D.new()
	viewport.add_child(sun)
	sun.position = Vector3(-34, 46, 22)
	sun.look_at(Vector3.ZERO)
	sun.shadow_enabled = true
	sun.light_color = Color("ffe6bd")
	sun.light_energy = 0.84
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	sun.directional_shadow_max_distance = 72.0
	var lodge := load_glb("../../web/lodge.glb")
	var soldier := load_glb("../bench/soldier.glb")
	if lodge == null or soldier == null:
		quit(1)
		return
	paint.vertex_color_use_as_albedo = true
	paint.roughness = 0.89
	paint.cull_mode = BaseMaterial3D.CULL_DISABLED
	batch(terrain(), 1).set_instance_transform(0, Transform3D.IDENTITY)
	var houses := batch(merge(lodge), 2)
	houses.set_instance_transform(0, Transform3D(Basis.IDENTITY, Vector3(-10, 0, 16)))
	houses.set_instance_transform(1, Transform3D(Basis.IDENTITY, Vector3(10, 0, -16)))
	units = batch(merge(soldier), 200)
	for i in 200:
		var rot := Basis(Vector3.UP, PI if i < 100 else 0.0)
		var z := (10 if i < 100 else -10) + floori((i % 100) / 10.0) - 4.5
		units.set_instance_transform(i, Transform3D(rot, Vector3(0, 0, z)))
	poses = units.buffer
	var samples := PackedFloat64Array()
	var previous := start
	var first := 0
	for frame in range(-WARMUP, SAMPLES):
		animate(frame)
		await RenderingServer.frame_post_draw
		var now := Time.get_ticks_usec()
		if frame == -WARMUP:
			first = now - start
		if frame >= 0:
			samples.append((now - previous) / 1000.0)
		previous = now
	samples.sort()
	var result := {
		"engine": Engine.get_version_info().string,
		"renderer": RenderingServer.get_current_rendering_method(),
		"device": RenderingServer.get_video_adapter_name(),
		"display": DisplayServer.get_name(),
		"resolution": str(viewport.size),
		"frames": SAMPLES,
		"first_frame_ms": first / 1000.0,
		"p50_ms": samples[29], "p95_ms": samples[56], "worst_ms": samples[-1],
		"draw_calls": viewport.get_render_info(Viewport.RENDER_INFO_TYPE_VISIBLE, Viewport.RENDER_INFO_DRAW_CALLS_IN_FRAME),
		"primitives": viewport.get_render_info(Viewport.RENDER_INFO_TYPE_VISIBLE, Viewport.RENDER_INFO_PRIMITIVES_IN_FRAME),
		"vram_bytes": RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_VIDEO_MEM_USED),
	}
	print(JSON.stringify(result))
	if OS.get_environment("BENCH_PNG"):
		viewport.get_texture().get_image().save_png(OS.get_environment("BENCH_PNG"))
	quit()
