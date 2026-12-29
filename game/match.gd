extends RefCounted

const COST = {"worker": [25,0], "tower": [50,20], "age": [90,50]}
const LIMIT = 7
var wood := 60
var stone := 25
var age := 1
var units := []
var towers := []
var enemies := []
var health := 150.0
var time := 0.0
var wave := 0
var next_wave := 45.0
var outcome := ""
var shots := []

func _init():
	for i in 3:
		recruit()

func recruit():
	units.append({"pos":Vector2(-6 + units.size()%4, 2 + floor(units.size()/4.0)), "target":Vector2.ZERO, "job":"idle", "work":0.0})

func order(indices, target, job):
	for i in indices:
		var u = units[i]
		var offset = Vector2.from_angle(i * 2.4) * 0.68 if indices.size()>1 else Vector2.ZERO
		u.target = (target + offset).clamp(Vector2(-12,-7),Vector2(12,7))
		u.job = job
		u.work = 0.0

func buy(item, pos = Vector2.ZERO):
	if outcome != "": return false
	var cost = COST[item]
	if wood < cost[0] or stone < cost[1]: return false
	match item:
		"worker":
			if units.size() >= LIMIT: return false
			recruit()
		"tower":
			if pos.x < -2 or pos.x > 8 or abs(pos.y)>5: return false
			for t in towers:
				if t.pos.distance_to(pos)<1.6: return false
			towers.append({"pos":pos,"cool":0.0})
		"age":
			if age == 2: return false
			age = 2
	wood -= cost[0]
	stone -= cost[1]
	return true

func tick(dt):
	if outcome != "": return
	time += dt
	shots.clear()
	for u in units:
		if u.job == "idle": continue
		u.pos = u.pos.move_toward(u.target, dt*3.2)
		if u.pos != u.target: continue
		if u.job == "move":
			u.job = "idle"
			continue
		u.work += dt
		if u.work >= 1.0:
			u.work -= 1.0
			if u.job == "wood": wood += 2*age
			if u.job == "stone": stone += age
	if wave < 3 and time >= next_wave:
		wave += 1
		next_wave += 45
		for i in 3+wave*2:
			enemies.append({"pos":Vector2(12, (i%3-1)*1.25),"delay":i*1.2,"hp":18.0+wave*8})
	for t in towers:
		t.cool -= dt
		if t.cool > 0: continue
		for e in enemies:
			if e.delay <= 0 and e.hp > 0 and t.pos.distance_to(e.pos)<4.8:
				e.hp -= 9*age
				t.cool = 0.65
				shots.append([t.pos,e.pos])
				break
	for i in range(enemies.size()-1,-1,-1):
		var e = enemies[i]
		if e.delay > 0:
			e.delay -= dt
			continue
		if e.hp <= 0:
			enemies.remove_at(i)
			continue
		e.pos = e.pos.move_toward(Vector2(-6,0), dt*1.05)
		if e.pos.distance_to(Vector2(-6,0)) < 1.1:
			health = max(0, health-dt*4)
	if health <= 0: outcome = "Die Halle ist gefallen"
	elif wave == 3 and enemies.is_empty(): outcome = "Sieg · Die Küste ist sicher"
