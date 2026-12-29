extends SceneTree

const MatchState = preload("res://game/match.gd")
var failed := false

func check(ok, description):
	if not ok:
		push_error(description)
		failed = true

func _initialize():
	call_deferred("run")

func run():
	var loss = MatchState.new()
	for i in 2000: loss.tick(0.1)
	check(loss.health==0 and loss.outcome!="","Undefended base should fall")
	var state = MatchState.new()
	check(not state.buy("age") and state.wood==60,"Reject unaffordable upgrade")
	check(not state.buy("tower",Vector2(-6,0)),"Protect base footprint")
	state.order([0,1],Vector2(-9,-3),"wood")
	state.order([2],Vector2(-9,3),"stone")
	for i in 480: state.tick(0.1)
	check(state.buy("age") and not state.buy("age"),"One age upgrade")
	check(state.buy("tower",Vector2(3,1)),"First tower")
	for i in 120: state.tick(0.1)
	check(not state.buy("tower",Vector2(3,1)),"Reject overlap")
	check(state.buy("tower",Vector2(0,-1)),"Second tower")
	for i in 1600: state.tick(0.1)
	check(state.wave==3 and state.health>0 and state.outcome.begins_with("Sieg"),"Survive all waves")
	var world = load("res://game/world.tscn").instantiate()
	root.add_child(world)
	await process_frame
	world.purchase("tower",Vector2(1,1))
	world.sync()
	check(world.towers.size()==1,"Render purchased tower")
	world.toggle_pause()
	var before = world.sim.time
	world._process(0.1)
	check(world.sim.time==before,"Pause")
	world.toggle_pause()
	var click = InputEventMouseButton.new()
	click.button_index = MOUSE_BUTTON_RIGHT
	click.pressed = true
	click.position = world.camera.unproject_position(Vector3(-9,2.65,-3))
	world._unhandled_input(click)
	check(world.sim.units[0].job=="wood","Click wood label")
	click.position = world.camera.unproject_position(Vector3(-9,2.65,4))
	world._unhandled_input(click)
	check(world.sim.units[0].job=="stone","Click stone label")
	if not failed: print("All checks passed")
	quit(1 if failed else 0)
