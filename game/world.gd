extends Node3D

var sim = preload("res://game/match.gd").new()
var art = preload("res://assets/models.gd").new()
var camera := Camera3D.new()
var selected = [0,1,2]
var placing := false
var paused := false
var workers = []
var rings = []
var foes = []
var towers = []
var hall
var zone
var ghost
var info := Label.new()
var hint := Label.new()
var pause_button
var age_button
var message := ""
var message_time := 0.0
const WOOD = Vector2(-9,-3)
const ROCK = Vector2(-9,4)

func xyz(p, h=0.0):
	return Vector3(p.x,h,p.y)

func _ready():
	add_child(camera)
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 21
	camera.position = Vector3(4,26,22)
	camera.look_at(Vector3.ZERO)
	var sun = DirectionalLight3D.new()
	add_child(sun)
	sun.rotation_degrees = Vector3(-52,-38,0)
	sun.shadow_enabled = true
	sun.light_energy = 0.39
	var env = Environment.new()
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("fff3db")
	env.ambient_light_energy = 0.31
	camera.environment = env
	art.box(self,Vector3(0,-0.65,0),Vector3(100,0.2,100),"388898")
	art.box(self,Vector3(0,-0.36,0),Vector3(27,0.42,16.5),"e4c28a")
	art.box(self,Vector3(0,-0.14,0),Vector3(26,0.28,15.5),"8aac63")
	art.box(self,Vector3(4,0.012,0),Vector3(18,0.02,2.1),"d3ae74")
	zone = art.box(self,Vector3(3,0.033,0),Vector3(10,0.01,10),"a8cd78")
	ghost = art.model(self,"tower",Vector2.ZERO)
	zone.hide()
	ghost.hide()
	var rng = RandomNumberGenerator.new()
	rng.seed = 2027
	for i in 145:
		var p = Vector2(rng.randf_range(-12.4,12.4),rng.randf_range(-7.3,7.3))
		if abs(p.y)>1.4:
			art.cone(self,xyz(p),rng.randf_range(0.12,0.48),0.11,0.035,"7fa45c",6)
	for i in 18:
		var p = Vector2(-11.8+i%6*1.03,-5.7+floor(i/6.0)*1.15)
		art.model(self,"tree",p).scale *= rng.randf_range(0.65,1.18)
	for i in 7:
		art.model(self,"stone",Vector2(-11+i%4*1.2,4.4+floor(i/4.0)))
	for x in [-12,11,12,10,9]:
		art.model(self,"tree",Vector2(x,-6.5))
	hall = art.model(self,"hall",Vector2(-6,0))
	for data in [[WOOD,"HOLZ"],[ROCK,"STEIN"],[Vector2(11,0),"← ANGRIFF"]]:
		var tag = Label3D.new()
		add_child(tag)
		tag.position = xyz(data[0],2.65)
		tag.text = data[1]
		tag.font_size = 48
		tag.pixel_size = 0.009
		tag.outline_size = 14
		tag.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		tag.no_depth_test = true
	setup_ui()
	sync()

func bar(layer, bottom):
	var panel = PanelContainer.new()
	layer.add_child(panel)
	panel.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE if bottom else Control.PRESET_TOP_WIDE)
	panel.grow_vertical = Control.GROW_DIRECTION_BEGIN if bottom else Control.GROW_DIRECTION_END
	var style = StyleBoxFlat.new()
	style.bg_color = Color("102738")
	style.set_content_margin_all(12)
	panel.add_theme_stylebox_override("panel",style)
	var row = HBoxContainer.new()
	panel.add_child(row)
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation",16)
	return row

func button(row,title,action):
	var b = Button.new()
	b.text = title
	b.custom_minimum_size = Vector2(110,40)
	b.focus_mode = Control.FOCUS_NONE
	b.pressed.connect(action)
	row.add_child(b)
	return b

func setup_ui():
	var layer = CanvasLayer.new()
	add_child(layer)
	var top = bar(layer,false)
	top.add_child(info)
	info.add_theme_color_override("font_color",Color("ffda8b"))
	info.add_theme_font_size_override("font_size",16)
	pause_button = button(top,"Pause",toggle_pause)
	button(top,"Neustart",func(): get_tree().reload_current_scene())
	var bottom = bar(layer,true)
	button(bottom,"Alle wählen",func(): selected = range(sim.units.size()); placing=false)
	button(bottom,"Siedler · 25 Holz",func(): purchase("worker"))
	button(bottom,"Turm · 50 Holz / 20 Stein",func(): placing=true; message_time=0)
	age_button = button(bottom,"Eisenzeit · 90 Holz / 50 Stein",func(): purchase("age"))
	layer.add_child(hint)
	hint.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
	hint.grow_horizontal = Control.GROW_DIRECTION_BOTH
	hint.position.y = 76
	hint.add_theme_font_size_override("font_size",19)
	hint.add_theme_constant_override("outline_size",7)

func toggle_pause():
	paused = !paused
	pause_button.text = "Weiter" if paused else "Pause"

func purchase(item,p=Vector2.ZERO):
	if paused or sim.outcome!="": return
	if not sim.buy(item,p):
		message = "Kosten, Bauabstand oder Siedlerlimit prüfen"
		message_time = 2
		return
	placing = false
	message_time = 0
	if item=="age":
		age_button.disabled = true
		hall.queue_free()
		hall = art.model(self,"hall",Vector2(-6,0),2)
		for t in towers: t.queue_free()
		towers.clear()

func ground(screen):
	var origin = camera.project_ray_origin(screen)
	var dir = camera.project_ray_normal(screen)
	var point = origin-dir*origin.y/dir.y
	return Vector2(point.x,point.z)

func _unhandled_input(event):
	if event.is_action_pressed("ui_cancel"): placing=false
	if event is InputEventKey and event.pressed and not event.echo:
		if event.keycode == KEY_SPACE: toggle_pause()
		if event.keycode == KEY_A: selected=range(sim.units.size())
	if paused or sim.outcome!="": return
	if not event is InputEventMouseButton or not event.pressed: return
	var p = ground(event.position)
	match event.button_index:
		MOUSE_BUTTON_WHEEL_UP: camera.size=max(13,camera.size-1)
		MOUSE_BUTTON_WHEEL_DOWN: camera.size=min(26,camera.size+1)
		MOUSE_BUTTON_LEFT:
			if placing:
				purchase("tower",p)
				return
			var distance = 33.0
			var idx = -1
			for i in sim.units.size():
				var d = camera.unproject_position(xyz(sim.units[i].pos,0.55)).distance_to(event.position)
				if d < distance:
					distance = d
					idx = i
			if not event.shift_pressed: selected=[]
			if idx>=0 and not selected.has(idx): selected.append(idx)
		MOUSE_BUTTON_RIGHT:
			if placing:
				placing=false
			elif p.distance_to(WOOD)<4.4 and p.y < -0.5:
				sim.order(selected,WOOD,"wood")
			elif p.distance_to(ROCK)<3.5 and p.y > 1:
				sim.order(selected,ROCK-Vector2(0,0.8),"stone")
			else: sim.order(selected,p,"move")

func sync():
	while workers.size()<sim.units.size():
		var w = art.model(self,"worker",Vector2.ZERO)
		workers.append(w)
		var mesh = TorusMesh.new()
		mesh.inner_radius=0.4
		mesh.outer_radius=0.48
		rings.append(art.part(w,mesh,Vector3(0,0.067,0),"fff19b"))
	for i in workers.size():
		var u = sim.units[i]
		workers[i].position = xyz(u.pos)
		workers[i].rotation.z = 0.18*sin(sim.time*8+i) if u.job!="idle" else 0
		rings[i].visible = selected.has(i)
	while towers.size()<sim.towers.size():
		towers.append(art.model(self,"tower",sim.towers[towers.size()].pos,sim.age))
	while foes.size()<sim.enemies.size(): foes.append(art.model(self,"enemy",Vector2.ZERO))
	while foes.size()>sim.enemies.size(): foes.pop_back().queue_free()
	for i in foes.size():
		foes[i].visible = sim.enemies[i].delay <= 0
		foes[i].position = xyz(sim.enemies[i].pos)
	zone.visible=placing
	ghost.visible=placing
	ghost.position=xyz(ground(get_viewport().get_mouse_position()))
	var wave = "Welle %d/3" % sim.wave
	if sim.wave<3: wave = "Welle %d/3 in %d s" % [sim.wave+1,ceil(sim.next_wave-sim.time)]
	info.text = "DAWN TO ORBIT  ·  2027      %s      Holz %d      Stein %d      Siedler %d/7      Halle %d/150      %s" % ["Bronzezeit" if sim.age==1 else "Eisenzeit",sim.wood,sim.stone,workers.size(),ceil(sim.health),wave]
	hint.text="%d gewählt   ·   Linksklick zum Auswählen   ·   Rechtsklick auf Holz, Stein oder Boden" % selected.size()
	if placing: hint.text="Turm auf hellgrüner Fläche platzieren   ·   Esc zum Abbrechen"
	if message_time>0: hint.text=message
	if paused: hint.text="Pausiert   ·   Leertaste zum Fortsetzen"
	if sim.outcome!="": hint.text=sim.outcome

func _process(dt):
	message_time -= dt
	if not paused and sim.outcome=="":
		sim.tick(min(dt,0.1))
		for pair in sim.shots:
			var bolt = art.cone(self,xyz(pair[0],2.4),0.1,0.1,0.23,"ffe778")
			var tween = create_tween()
			tween.tween_property(bolt,"position",xyz(pair[1],0.7),0.15)
			tween.tween_callback(bolt.queue_free)
	sync()
