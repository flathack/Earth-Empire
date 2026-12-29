extends Node3D

var cam = Camera3D.new()
var focus = Vector3(-1,1,1)
var yaw = .26
var tilt = .83
var distance = 35.0
var fire = OmniLight3D.new()
var sparks = []
var walking = false
var clock = 0.0
var help = Label.new()

func _ready():
	var village = preload("res://settlement/village.glb").instantiate()
	add_child(village)
	var noise = FastNoiseLite.new()
	noise.frequency = .054
	noise.fractal_octaves = 6
	noise.fractal_gain = .62
	var tex = ImageTexture.create_from_image(noise.get_seamless_image(512,512))
	var img = tex.get_image()
	img.generate_mipmaps()
	tex = ImageTexture.create_from_image(img)
	for obj in village.get_children():
		var mat = ShaderMaterial.new()
		mat.shader = preload("res://settlement/surface.gdshader")
		mat.set_shader_parameter("grain",tex)
		mat.set_shader_parameter("kind",["Land","Timber","Reed","Green"].find(str(obj.name)))
		obj.material_override=mat
	var water = MeshInstance3D.new()
	water.mesh = PlaneMesh.new()
	water.mesh.size = Vector2(80,80)
	var river = ShaderMaterial.new()
	river.shader = preload("res://settlement/water.gdshader")
	river.set_shader_parameter("grain",tex)
	water.material_override=river
	add_child(water)
	var plume=MeshInstance3D.new()
	plume.mesh=QuadMesh.new()
	plume.mesh.size=Vector2(3.2,5.5)
	var smoke=ShaderMaterial.new()
	smoke.shader=preload("res://settlement/smoke.gdshader")
	smoke.set_shader_parameter("grain",tex)
	plume.material_override=smoke
	plume.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(plume)
	plume.position=Vector3(.58,3.8,4)
	var sun = DirectionalLight3D.new()
	add_child(sun)
	sun.rotation_degrees=Vector3(-39,38,0)
	sun.light_color=Color("ffe1b3")
	sun.light_energy=.59
	sun.shadow_enabled=true
	sun.shadow_bias=.035
	sun.directional_shadow_max_distance=90
	sun.shadow_blur=1.6
	var env=Environment.new()
	env.background_mode=Environment.BG_COLOR
	env.background_color=Color("d4d7cb")
	env.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color=Color("c5dcf4")
	env.ambient_light_energy=.45
	env.fog_enabled=true
	env.fog_density=.0022
	env.fog_light_color=Color("c1c6b6")
	env.fog_sky_affect=.1
	add_child(cam)
	cam.fov=43
	cam.environment=env
	add_child(fire)
	fire.position=Vector3(0,1.42,4)
	fire.light_color=Color("ff7b26")
	fire.omni_range=4
	for i in 26:
		var spark=MeshInstance3D.new()
		spark.mesh=SphereMesh.new()
		spark.mesh.radial_segments=6
		spark.mesh.rings=3
		var m=StandardMaterial3D.new()
		m.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
		m.albedo_color=Color("ffbf43") if i%2 else Color("ff6723")
		spark.material_override=m
		add_child(spark)
		sparks.append(spark)
	var ui=CanvasLayer.new()
	add_child(ui)
	ui.add_child(help)
	help.position=Vector2(24,18)
	help.add_theme_constant_override("outline_size",6)
	help.text="FLUSSDORF     /     1   Überblick     2   Halle     3   Ufer      ·      F   Rundgang     WASD   Bewegen     Maus rechts   Drehen     Rad   Zoom     H   Ausblenden"
	update_view()

func preset(n):
	walking=false
	match n:
		1: focus=Vector3(-1,1,1); distance=35; tilt=.83; yaw=.26
		2: focus=Vector3(-4,2.7,-3); distance=16; tilt=.26; yaw=.32
		3: focus=Vector3(5,1.3,1); distance=18; tilt=.4; yaw=1.18
	update_view()

func _unhandled_input(e):
	if e is InputEventKey and e.pressed:
		if e.keycode==KEY_F and not e.echo:
			if walking: preset(1)
			else:
				walking=true
				focus=Vector3(-1,2,7)
				yaw=.25
				tilt=.02
		if e.keycode==KEY_H: help.visible=!help.visible
		if e.keycode in [KEY_1,KEY_2,KEY_3]: preset(e.keycode-KEY_0)
	if e is InputEventMouseMotion and e.button_mask & MOUSE_BUTTON_MASK_RIGHT:
		yaw-=e.relative.x*.005
		tilt=clamp(tilt+e.relative.y*.005,-.9 if walking else .16,1.36)
	if not walking and e is InputEventMouseButton and e.pressed:
		if e.button_index==MOUSE_BUTTON_WHEEL_UP: distance=max(5,distance*.9)
		if e.button_index==MOUSE_BUTTON_WHEEL_DOWN: distance=min(46,distance*1.11)

func update_view():
	if walking:
		var x=focus.x
		var z=focus.z
		var y=2.1+.14*sin(x*.67+z*.35)+.12*cos(z*.65)+.07*sin(1.7*x-.8*z)
		cam.position=Vector3(x,y,z)
		cam.rotation=Vector3(-tilt,yaw,0)
		return
	cam.position=focus+Vector3(sin(yaw)*cos(tilt),sin(tilt),cos(yaw)*cos(tilt))*distance
	cam.look_at(focus)

func _process(dt):
	clock+=dt
	var x=int(Input.is_key_pressed(KEY_D))-int(Input.is_key_pressed(KEY_A))
	var z=int(Input.is_key_pressed(KEY_S))-int(Input.is_key_pressed(KEY_W))
	focus+=Vector3(x,0,z).rotated(Vector3.UP,yaw)*dt*(3.4 if walking else distance*.45)
	if walking:
		focus=focus.clamp(Vector3(-12,1,-12),Vector3(8,3,13))
	else:
		focus=focus.clamp(Vector3(-15,1,-14),Vector3(16,3,14))
	update_view()
	fire.light_energy=2.4+.55*sin(clock*16)+.28*sin(clock*23)
	for i in sparks.size():
		var t=fmod(clock*(.83+i*.019)+i*.719,1.)
		var s=.23*(1.-t)
		sparks[i].position=Vector3(sin(i*5.)*s*1.4+t*t*.27,.79+t*1.08,4+cos(i*8.)*s*1.4)
		sparks[i].scale=Vector3(s,s*1.85,s)
