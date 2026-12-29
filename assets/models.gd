extends RefCounted

var materials = {}
func part(root, mesh, pos, color):
	var n = MeshInstance3D.new()
	n.mesh = mesh
	if not materials.has(color):
		var mat = StandardMaterial3D.new()
		mat.albedo_color = Color(color)
		mat.roughness = 0.92
		materials[color] = mat
	n.material_override = materials[color]
	root.add_child(n)
	n.position = pos
	return n

func box(root, pos, size, color):
	var mesh = BoxMesh.new()
	mesh.size = size
	return part(root, mesh, pos, color)

func cone(root, pos, bottom, top, height, color, sides=8):
	var mesh = CylinderMesh.new()
	mesh.radial_segments = sides
	mesh.bottom_radius = bottom
	mesh.top_radius = top
	mesh.height = height
	return part(root, mesh, pos, color)

func model(root, kind, p, age=1):
	var n = Node3D.new()
	root.add_child(n)
	n.position = Vector3(p.x,0,p.y)
	var blue = "186783" if age==1 else "273f74"
	match kind:
		"tree":
			cone(n,Vector3(0,0.5,0),0.14,0.1,1,"754730")
			cone(n,Vector3(0,1.1,0),0.82,0.05,1.5,"215943",7)
			cone(n,Vector3(0,1.7,0),0.62,0,1.45,"37805b",7)
		"stone":
			cone(n,Vector3(0,0.36,0),0.85,0.52,0.85,"89959b",5).rotation.z=0.25
			cone(n,Vector3(0.5,0.22,0.36),0.48,0.21,0.55,"c0c6be",6)
		"hall","tower":
			var hall = kind=="hall"
			var r = 1.42 if hall else 0.72
			var h = 1.5 if hall else 2.05
			cone(n,Vector3(0,h/2,0),r,r*0.85,h,"dab680" if age==1 else "ccd7d3")
			cone(n,Vector3(0,0.15,0),r*1.08,r,0.3,"73645a")
			cone(n,Vector3(0,h,0),r*1.15,r*1.15,0.24,"744631")
			cone(n,Vector3(0,h+0.52,0),r*1.26,0.12,0.93,blue)
			box(n,Vector3(0,0.46,r*0.91),Vector3(r*0.48,0.92,0.18),"563427")
			box(n,Vector3(0,h+1.23,0),Vector3(0.06,1.2,0.06),"51382d")
			box(n,Vector3(0.32,h+1.62,0),Vector3(0.62,0.35,0.06),"ffbc48")
			if age==2:
				for i in 8:
					var a = i*PI/4
					box(n,Vector3(cos(a)*r,h+0.2,sin(a)*r),Vector3(0.24,0.38,0.24),"efe1c0")
		"worker","enemy":
			var foe = kind=="enemy"
			for x in [-0.11,0.11]:
				box(n,Vector3(x,0.15,0),Vector3(0.14,0.3,0.18),"412f31")
			cone(n,Vector3(0,0.47,0),0.3,0.21,0.48,"bf3926" if foe else blue)
			cone(n,Vector3(0,0.8,0),0.19,0.19,0.32,"e9ae76")
			cone(n,Vector3(0,1,0),0.29,0.09,0.2,"45323b" if foe else "ffcc65")
			box(n,Vector3(0.31,0.6,0),Vector3(0.06,1,0.06),"55392a")
			box(n,Vector3(0.32,1.06,0),Vector3(0.28,0.16,0.1),"dce3db")
	return n
